-- CodeCollab MVP Initial Schema & Strict Row Level Security (Sprint 1)
-- Covers: profiles, sessions, session_participants, code_snapshots, chat_messages, waitlist

create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Tables (all snake_case, explicit primary keys)
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  plan_tier text not null default 'beta_free' check (plan_tier in ('beta_free', 'pro')),
  ai_reviews_today integer not null default 0 check (ai_reviews_today >= 0),
  ai_reviews_reset_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  short_code text not null unique,
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 120),
  language text not null default 'javascript' check (language in ('python', 'javascript', 'typescript', 'java', 'cpp')),
  host_id uuid not null references public.profiles(id) on delete cascade,
  is_active boolean not null default true,
  last_activity_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.session_participants (
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'editor' check (role in ('host', 'editor', 'viewer')),
  joined_at timestamptz not null default timezone('utc', now()),
  primary key (session_id, user_id)
);

create table if not exists public.code_snapshots (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  content text not null default '',
  yjs_state bytea,
  saved_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 4000),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (position('@' in email) > 1),
  role text not null default 'developer',
  created_at timestamptz not null default timezone('utc', now())
);

-- Indexes for common lookup and RLS predicates
create index if not exists idx_sessions_host_id on public.sessions (host_id);
create index if not exists idx_sessions_short_code_lower on public.sessions (lower(short_code));
create index if not exists idx_session_participants_user_id on public.session_participants (user_id);
create index if not exists idx_code_snapshots_session_created on public.code_snapshots (session_id, created_at desc);
create index if not exists idx_chat_messages_session_created on public.chat_messages (session_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 2. Private Helper Functions & Triggers
-- ---------------------------------------------------------------------------

create or replace function private.is_session_participant(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.session_participants sp
    where sp.session_id = target_session_id
      and sp.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_active_session(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.sessions s
    where s.id = target_session_id
      and s.is_active = true
  );
$$;

create or replace function private.shares_session_with(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.session_participants me
    join public.session_participants them
      on them.session_id = me.session_id
    where me.user_id = (select auth.uid())
      and them.user_id = target_user_id
  );
$$;

revoke all on function private.is_session_participant(uuid) from public;
revoke all on function private.is_active_session(uuid) from public;
revoke all on function private.shares_session_with(uuid) from public;
grant execute on function private.is_session_participant(uuid) to authenticated;
grant execute on function private.is_active_session(uuid) to authenticated;
grant execute on function private.shares_session_with(uuid) to authenticated;

-- Auto-create profile row when a new user signs up in auth.users
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    nullif(
      trim(
        coalesce(
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'name',
          split_part(coalesce(new.email, ''), '@', 1)
        )
      ),
      ''
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

-- Prevent client roles from mutating server-managed quota/plan fields
create or replace function private.guard_profile_quota_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.plan_tier := old.plan_tier;
    new.ai_reviews_today := old.ai_reviews_today;
    new.ai_reviews_reset_at := old.ai_reviews_reset_at;
    new.created_at := old.created_at;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_quota_fields_trigger on public.profiles;
create trigger guard_profile_quota_fields_trigger
  before update on public.profiles
  for each row
  execute function private.guard_profile_quota_fields();

-- Prevent non-host participants from reassigning session host_id or created_at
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
      new.is_active := old.is_active;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_session_immutable_fields_trigger on public.sessions;
create trigger guard_session_immutable_fields_trigger
  before update on public.sessions
  for each row
  execute function private.guard_session_immutable_fields();

-- ---------------------------------------------------------------------------
-- 3. Enable Row Level Security & Define Strict Policies
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.session_participants enable row level security;
alter table public.code_snapshots enable row level security;
alter table public.chat_messages enable row level security;
alter table public.waitlist enable row level security;

-- Explicit table privileges for Supabase Data API roles
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.sessions to authenticated;
grant select, insert, delete on public.session_participants to authenticated;
grant select, insert on public.code_snapshots to authenticated;
grant select, insert on public.chat_messages to authenticated;
grant insert on public.waitlist to anon, authenticated;

-- profiles policies
create policy "profiles_select_self_or_coparticipant"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or private.shares_session_with(id)
  );

create policy "profiles_insert_self"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_self"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- sessions policies
create policy "sessions_select_participant_or_host"
  on public.sessions
  for select
  to authenticated
  using (
    host_id = (select auth.uid())
    or private.is_session_participant(id)
  );

create policy "sessions_insert_host"
  on public.sessions
  for insert
  to authenticated
  with check (host_id = (select auth.uid()));

create policy "sessions_update_participant_or_host"
  on public.sessions
  for update
  to authenticated
  using (
    host_id = (select auth.uid())
    or private.is_session_participant(id)
  )
  with check (
    host_id = (select auth.uid())
    or private.is_session_participant(id)
  );

create policy "sessions_delete_host"
  on public.sessions
  for delete
  to authenticated
  using (host_id = (select auth.uid()));

-- session_participants policies
create policy "session_participants_select_member"
  on public.session_participants
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_session_participant(session_id)
  );

create policy "session_participants_insert_self_active"
  on public.session_participants
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and private.is_active_session(session_id)
  );

create policy "session_participants_delete_self_or_host"
  on public.session_participants
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.sessions s
      where s.id = session_id
        and s.host_id = (select auth.uid())
    )
  );

-- code_snapshots policies
create policy "code_snapshots_select_participant"
  on public.code_snapshots
  for select
  to authenticated
  using (private.is_session_participant(session_id));

create policy "code_snapshots_insert_participant"
  on public.code_snapshots
  for insert
  to authenticated
  with check (
    saved_by = (select auth.uid())
    and private.is_session_participant(session_id)
  );

-- chat_messages policies
create policy "chat_messages_select_participant"
  on public.chat_messages
  for select
  to authenticated
  using (private.is_session_participant(session_id));

create policy "chat_messages_insert_participant"
  on public.chat_messages
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and private.is_session_participant(session_id)
  );

-- waitlist policies (public insert only; no public read/modify/delete)
create policy "waitlist_insert_public"
  on public.waitlist
  for insert
  to anon, authenticated
  with check (char_length(trim(email)) > 3);

-- ---------------------------------------------------------------------------
-- 4. Authenticated RPC to Join an Active Session via Session UUID or Short Code
-- ---------------------------------------------------------------------------

create or replace function public.join_session(p_identifier text)
returns table (
  session_id uuid,
  short_code text,
  title text,
  language text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user_id uuid := (select auth.uid());
  v_clean text := trim(coalesce(p_identifier, ''));
  v_session public.sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_clean = '' then
    raise exception 'Session identifier is required';
  end if;

  select *
  into v_session
  from public.sessions s
  where s.is_active = true
    and (
      s.id::text = lower(v_clean)
      or lower(s.short_code) = lower(v_clean)
    )
  limit 1;

  if v_session.id is null then
    raise exception 'Active session not found';
  end if;

  insert into public.session_participants (session_id, user_id, role)
  values (
    v_session.id,
    v_user_id,
    case when v_session.host_id = v_user_id then 'host' else 'editor' end
  )
  on conflict (session_id, user_id) do nothing;

  update public.sessions
  set last_activity_at = timezone('utc', now())
  where id = v_session.id;

  return query
  select v_session.id, v_session.short_code, v_session.title, v_session.language;
end;
$$;

revoke all on function public.join_session(text) from public, anon;
grant execute on function public.join_session(text) to authenticated;
