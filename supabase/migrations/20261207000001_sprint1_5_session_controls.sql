-- Sprint 1.5: Host vs Participant session controls, strict termination & leave RLS,
-- and short_code-only joining for active sessions.

-- 1. Guard sessions UPDATE so only host_id can terminate (is_active = false)
drop policy if exists "sessions_update_participant_or_host" on public.sessions;
drop policy if exists "sessions_update_host" on public.sessions;
drop policy if exists "sessions_update_participant_active" on public.sessions;

create policy "sessions_update_host"
  on public.sessions
  for update
  to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

create policy "sessions_update_participant_active"
  on public.sessions
  for update
  to authenticated
  using (
    is_active = true
    and private.is_session_participant(id)
  )
  with check (
    is_active = true
    and private.is_session_participant(id)
  );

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
    if new.is_active is distinct from old.is_active
      and (select auth.uid()) is distinct from old.host_id then
      raise exception 'Only the session host can change session active status';
    end if;
  end if;

  return new;
end;
$$;

-- 2. Lock down session_participants INSERT to host-only initial creation (non-hosts must use join_session RPC)
--    and provide explicit self-DELETE policy for participants leaving a session.
drop policy if exists "session_participants_insert_self_active" on public.session_participants;
drop policy if exists "session_participants_delete_self_or_host" on public.session_participants;
drop policy if exists "session_participants_insert_host_self" on public.session_participants;
drop policy if exists "session_participants_delete_self" on public.session_participants;
drop policy if exists "session_participants_delete_host" on public.session_participants;

create policy "session_participants_insert_host_self"
  on public.session_participants
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'host'
    and exists (
      select 1
      from public.sessions s
      where s.id = session_id
        and s.host_id = (select auth.uid())
        and s.is_active = true
    )
  );

create policy "session_participants_delete_self"
  on public.session_participants
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy "session_participants_delete_host"
  on public.session_participants
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = session_id
        and s.host_id = (select auth.uid())
    )
  );

-- 3. Require host's short_code in join_session (block UUID bypasses & inactive sessions)
drop function if exists public.join_session(text);

create function public.join_session(p_short_code text)
returns table (
  session_id uuid,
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
  v_clean text := trim(coalesce(p_short_code, ''));
  v_session public.sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_clean = '' then
    raise exception 'Invite code is required';
  end if;

  select *
  into v_session
  from public.sessions s
  where lower(s.short_code) = lower(v_clean)
  limit 1;

  if v_session.id is null then
    raise exception 'Invalid invite code. No matching session found.';
  end if;

  if not v_session.is_active then
    raise exception 'This session has ended and can no longer be joined.';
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
  select v_session.id, v_session.title, v_session.language;
end;
$$;

revoke all on function public.join_session(text) from public, anon;
grant execute on function public.join_session(text) to authenticated;
