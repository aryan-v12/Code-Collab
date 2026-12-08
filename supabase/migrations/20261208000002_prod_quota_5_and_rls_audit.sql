-- Production launch hardening:
-- 1. Lower Free AI Review daily quota default from 15 to 5 (atomic reset per 24h)
-- 2. Restrict sessions.short_code column SELECT privilege from direct participant queries
--    so only the session host can retrieve invite codes via public.get_host_invite_codes RPC
-- 3. Harden sessions update trigger so non-hosts cannot alter title

create or replace function private.guard_session_immutable_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.host_id := old.host_id;
    new.short_code := old.short_code;
    new.created_at := old.created_at;
    if (select auth.uid()) is distinct from old.host_id then
      new.title := old.title;
      if new.is_active is distinct from old.is_active then
        raise exception 'Only the session host can change session active status';
      end if;
    end if;
  end if;

  return new;
end;
$$;

-- Restrict direct SELECT on sessions.short_code from authenticated Data API role;
-- hosts retrieve their own room invite codes exclusively via get_host_invite_codes().
revoke select on public.sessions from authenticated;
revoke all on public.profiles, public.sessions, public.session_participants, public.code_snapshots, public.chat_messages from anon;

grant select (id, title, language, host_id, is_active, last_activity_at, created_at)
  on public.sessions to authenticated;

create or replace function public.get_host_invite_codes(p_session_ids uuid[] default null)
returns table (
  session_id uuid,
  short_code text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id as session_id, s.short_code
  from public.sessions s
  where s.host_id = (select auth.uid())
    and (
      p_session_ids is null
      or s.id = any(p_session_ids)
    );
$$;

revoke all on function public.get_host_invite_codes(uuid[]) from public, anon;
grant execute on function public.get_host_invite_codes(uuid[]) to authenticated;

-- Update AI review quota helpers to 5 reviews / 24h default
create or replace function public.get_ai_review_quota(p_daily_limit integer default 5)
returns table (
  used_today integer,
  remaining_quota integer,
  daily_limit integer,
  plan_tier text,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user_id uuid := (select auth.uid());
  v_limit integer := greatest(coalesce(p_daily_limit, 5), 1);
  v_profile public.profiles%rowtype;
  v_now timestamptz := timezone('utc', now());
  v_used integer := 0;
  v_reset_at timestamptz := v_now;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select *
  into v_profile
  from public.profiles
  where id = v_user_id;

  if v_profile.id is null then
    return query
    select 0, v_limit, v_limit, 'beta_free'::text, v_now;
    return;
  end if;

  if v_profile.ai_reviews_reset_at is null
     or (v_now - v_profile.ai_reviews_reset_at) >= interval '24 hours' then
    v_used := 0;
    v_reset_at := v_now;
  else
    v_used := greatest(coalesce(v_profile.ai_reviews_today, 0), 0);
    v_reset_at := v_profile.ai_reviews_reset_at;
  end if;

  return query
  select
    v_used,
    greatest(v_limit - v_used, 0),
    v_limit,
    coalesce(v_profile.plan_tier, 'beta_free'),
    v_reset_at;
end;
$$;

revoke all on function public.get_ai_review_quota(integer) from public, anon;
grant execute on function public.get_ai_review_quota(integer) to authenticated;

create or replace function public.consume_ai_review_quota(p_daily_limit integer default 5)
returns table (
  allowed boolean,
  used_today integer,
  remaining_quota integer,
  daily_limit integer,
  plan_tier text,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user_id uuid := (select auth.uid());
  v_limit integer := greatest(coalesce(p_daily_limit, 5), 1);
  v_profile public.profiles%rowtype;
  v_now timestamptz := timezone('utc', now());
  v_used integer := 0;
  v_reset_at timestamptz := v_now;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.profiles (id)
  values (v_user_id)
  on conflict (id) do nothing;

  select *
  into v_profile
  from public.profiles
  where id = v_user_id
  for update;

  if v_profile.ai_reviews_reset_at is null
     or (v_now - v_profile.ai_reviews_reset_at) >= interval '24 hours' then
    v_used := 0;
    v_reset_at := v_now;
  else
    v_used := greatest(coalesce(v_profile.ai_reviews_today, 0), 0);
    v_reset_at := v_profile.ai_reviews_reset_at;
  end if;

  if v_used >= v_limit then
    return query
    select
      false,
      v_used,
      0,
      v_limit,
      coalesce(v_profile.plan_tier, 'beta_free'),
      v_reset_at;
    return;
  end if;

  v_used := v_used + 1;

  update public.profiles
  set
    ai_reviews_today = v_used,
    ai_reviews_reset_at = v_reset_at
  where id = v_user_id;

  return query
  select
    true,
    v_used,
    greatest(v_limit - v_used, 0),
    v_limit,
    coalesce(v_profile.plan_tier, 'beta_free'),
    v_reset_at;
end;
$$;

revoke all on function public.consume_ai_review_quota(integer) from public, anon;
grant execute on function public.consume_ai_review_quota(integer) to authenticated;
