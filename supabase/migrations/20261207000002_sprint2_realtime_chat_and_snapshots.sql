-- Sprint 2: Enable Supabase Realtime postgres_changes on chat_messages, session_participants,
-- and sessions, plus add covering foreign-key indexes for chat_messages and code_snapshots.

do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.session_participants;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.sessions;
exception
  when duplicate_object then null;
end $$;

create index if not exists idx_chat_messages_user_id
  on public.chat_messages (user_id);

create index if not exists idx_code_snapshots_saved_by
  on public.code_snapshots (saved_by);
