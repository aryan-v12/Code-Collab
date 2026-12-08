---
name: supabase-rls-guard
description: >-
  Enforces strict Supabase Row Level Security (RLS), snake_case schema design,
  explicit primary keys, and @supabase/ssr auth patterns for Next.js App Router.
  Use whenever creating or modifying database migrations, SQL policies, auth
  helpers, Next.js middleware, or Supabase queries in CodeCollab.
---

# Supabase RLS Guard

This skill enforces CodeCollab's security, database schema, and Next.js App Router authentication rules from `CodeCollab_PRD_v1.2.md`.

## Non-Negotiable Database Rules

1. **RLS Enabled on Every Table**:
   - Every table in the `public` schema MUST execute `alter table public.<table_name> enable row level security;`.
   - Never rely solely on client filtering or application-level checks; Postgres RLS policies must enforce authorization.
2. **Participant-Only Session Access**:
   - Only authenticated users (`auth.uid() is not null`) who belong to `session_participants` for a given `session_id` (or are the `host_id` where explicitly required for initial creation) may read or write `sessions`, `code_snapshots`, and `chat_messages`.
   - When writing policies on `session_participants` or referencing it from other tables, avoid infinite policy recursion by checking membership via a `security definer` helper function (e.g., `public.is_session_participant(target_session_id uuid)` with `set search_path = public`) or direct `user_id = auth.uid()` ownership rules.
   - Joining an existing session by `short_code` or `session_id` must go through a validated Server Action / Route Handler or `security definer` RPC that inserts only `(session_id, auth.uid())` after checking the session is active, rather than exposing broad `SELECT` on all `sessions`.
3. **Snake Case Naming**:
   - All table names, column names, constraints, indexes, triggers, and RPC function names MUST use `snake_case` (e.g., `session_participants`, `short_code`, `ai_reviews_today`, `last_activity_at`).
4. **Explicit Primary Keys**:
   - Every table MUST define a primary key (`id uuid primary key default gen_random_uuid()`, `id uuid primary key references auth.users(id) on delete cascade` for `profiles`, or `primary key (session_id, user_id)` for `session_participants`).

## MVP Tables & Expected Policy Boundaries

1. `profiles` (`id uuid PK references auth.users`, `full_name`, `avatar_url`, `plan_tier text default 'beta_free'`, `ai_reviews_today int default 0`, `ai_reviews_reset_at timestamptz`, `created_at`)
   - Auto-create row via Postgres trigger on `auth.users` insert.
   - `SELECT`: user can read own profile; co-participants in an active session may read non-sensitive display fields (`full_name`, `avatar_url`) via view/RPC or scoped policy.
   - `UPDATE`: user may update display fields only (`full_name`, `avatar_url`), NEVER `plan_tier`, `ai_reviews_today`, or `ai_reviews_reset_at` directly from the client. Quota updates must run server-side or via guarded `security definer` RPC.
2. `sessions` (`id uuid PK`, `short_code text unique`, `title text`, `language text default 'javascript'`, `host_id uuid references profiles(id)`, `is_active boolean default true`, `last_activity_at timestamptz`, `created_at`)
   - `INSERT`: authenticated user where `host_id = auth.uid()`.
   - `SELECT` / `UPDATE`: authenticated participants (or `host_id = auth.uid()`).
3. `session_participants` (`session_id uuid references sessions(id)`, `user_id uuid references profiles(id)`, `role text default 'editor'`, `joined_at`, composite PK `(session_id, user_id)`)
   - `SELECT`: authenticated users who are participants of `session_id`.
   - `INSERT`: authenticated user inserting their own `user_id = auth.uid()`.
4. `code_snapshots` (`id uuid PK`, `session_id uuid references sessions(id)`, `content text`, `yjs_state bytea`, `saved_by uuid`, `created_at`)
   - `SELECT` / `INSERT`: authenticated session participants only (with `saved_by = auth.uid()` on insert).
5. `chat_messages` (`id uuid PK`, `session_id uuid references sessions(id)`, `user_id uuid references profiles(id)`, `content text`, `created_at`)
   - `SELECT` / `INSERT`: authenticated session participants only (with `user_id = auth.uid()` on insert).
6. `waitlist` (`id uuid PK`, `email text unique`, `role text`, `created_at`)
   - `INSERT`: allowed for `anon` and `authenticated` (public beta waitlist form).
   - `SELECT` / `UPDATE` / `DELETE`: denied to `anon` and regular `authenticated` users so subscriber emails cannot be enumerated.

## `@supabase/ssr` Auth & Middleware Rules (Next.js App Router)

1. **Always use `@supabase/ssr`**:
   - Never use deprecated `@supabase/auth-helpers-nextjs`.
   - Browser client: `createBrowserClient` in a dedicated client utility (`lib/supabase/client.ts`).
   - Server client: `createServerClient` in a dedicated server utility (`lib/supabase/server.ts`) wrapping Next.js `await cookies()` with proper `getAll` / `setAll` cookie handling.
   - Service role key (if ever needed for admin/quota updates) MUST remain server-only (never `NEXT_PUBLIC_`) and never imported in client modules.
2. **Session Refresh & Route Protection (`proxy.ts` / `middleware.ts`)**:
   - In Next.js 16+, use `proxy.ts` (which replaces the deprecated `middleware.ts` convention referenced in older docs) to refresh the Supabase session via `createServerClient` and `await supabase.auth.getUser()` (never trust `getSession()` alone on the server).
   - Protect `/dashboard` and `/session/*` for authenticated users only; redirect unauthenticated requests to `/login` (preserving the target path via `?next=` if helpful).
   - Keep `/`, `/login`, `/signup`, `/auth/callback`, and public static assets accessible without auth redirect loops.

## Verification Checklist

Before finishing any schema, auth, or query change:
- Verify every table in migrations has `PRIMARY KEY` and `ENABLE ROW LEVEL SECURITY`.
- Verify all identifiers in SQL migrations use `snake_case`.
- Verify all server components, route handlers, and `middleware.ts` call `supabase.auth.getUser()` via `@supabase/ssr` rather than `getSession()` or client-only tokens.
- Confirm no `SUPABASE_SERVICE_ROLE_KEY` or unauthenticated data leaks exist in client bundles.
