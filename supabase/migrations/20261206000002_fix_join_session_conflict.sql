-- Fix ambiguous PL/pgSQL output column reference ("session_id") in join_session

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
