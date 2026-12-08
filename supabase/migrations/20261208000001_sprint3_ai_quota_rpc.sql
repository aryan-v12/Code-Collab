-- Sprint 3: Atomic Free Beta AI review quota helpers (15 reviews / 24 hours per user)
-- Uses security definer so guard_profile_quota_fields_trigger continues to block direct client mutations.

create or replace function public.get_ai_review_quota(p_daily_limit integer default 15)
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
  v_limit integer := greatest(coalesce(p_daily_limit, 15), 1);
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

create or replace function public.consume_ai_review_quota(p_daily_limit integer default 15)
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
  v_limit integer := greatest(coalesce(p_daily_limit, 15), 1);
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
