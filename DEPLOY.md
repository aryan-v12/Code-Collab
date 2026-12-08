# CodeCollab Production Deployment Guide (Vercel + Supabase + Cloudflare)

Follow these steps in order to deploy CodeCollab safely to production with Google OAuth + Email/Password authentication, strict Postgres RLS, Gemini AI reviews (5/day free quota + BYOK), sandboxed code execution, and custom domain DNS.

---

## 1. Supabase Database & Security Setup

1. Open your **Supabase Dashboard -> SQL Editor** (or use the Supabase CLI `supabase db push`).
2. Apply every migration in `supabase/migrations/` in chronological order:
   1. `20261206000001_init_codecollab_mvp.sql`
   2. `20261206000002_fix_join_session_conflict.sql`
   3. `20261207000001_sprint1_5_session_controls.sql`
   4. `20261207000002_sprint2_realtime_chat_and_snapshots.sql`
   5. `20261208000001_sprint3_ai_quota_rpc.sql`
   6. `20261208000002_prod_quota_5_and_rls_audit.sql`
3. Verify RLS and security settings:
   - In **Database -> Tables**, confirm Row Level Security is enabled on `profiles`, `sessions`, `session_participants`, `code_snapshots`, and `chat_messages`.
   - In **Authentication -> Providers -> Email**, enable **Leaked Password Protection** and configure custom SMTP if expecting high email signup volume.
4. Collect your Supabase API credentials from **Project Settings -> Data API / API Keys**:
   - `NEXT_PUBLIC_SUPABASE_URL` (e.g. `https://<project-ref>.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the public anon/publishable key)

---

## 2. Google Cloud Console OAuth Setup (for Supabase Auth)

CodeCollab's `/login` and `/signup` pages use **Google OAuth** and **Email/Password** authentication via Supabase Auth (`/auth/callback`).

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create or select your project.
2. Navigate to **APIs & Services -> OAuth consent screen**:
   - Choose **External**, fill in App name (`CodeCollab`), User support email, and Developer contact email.
   - Add authorized domain `<project-ref>.supabase.co` and your production domain (e.g. `codecollab.dev`).
   - Save and publish the consent screen so any public Google account can sign in.
3. Navigate to **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID**:
   - Application type: **Web application**
   - Name: `CodeCollab Web Auth`
   - **Authorized JavaScript origins**:
     - `http://localhost:3000` (local testing)
     - `https://<your-vercel-app>.vercel.app`
     - `https://<your-custom-domain>`
   - **Authorized redirect URIs** (exact Supabase Auth callback URL):
     - `https://<project-ref>.supabase.co/auth/v1/callback`
4. Copy the generated **Client ID** and **Client Secret**.
5. In **Supabase Dashboard -> Authentication -> Sign In / Providers -> Google**:
   - Toggle **Enable Sign in with Google** ON.
   - Paste the **Client ID** and **Client Secret** and save.

---

## 3. Supabase URL Configuration (Site URL & Redirect URLs)

In **Supabase Dashboard -> Authentication -> URL Configuration**:

1. Set **Site URL** to your primary production domain:
   - `https://<your-custom-domain>` (or `https://<your-vercel-app>.vercel.app` before custom domain cutover).
2. Add **Redirect URLs** for every allowed callback destination:
   - `https://<your-custom-domain>/auth/callback`
   - `https://<your-custom-domain>/**`
   - `https://<your-vercel-app>.vercel.app/auth/callback`
   - `https://*-<your-vercel-team>.vercel.app/auth/callback` *(for Vercel preview deployments)*
   - `http://localhost:3000/auth/callback` *(for local development)*

---

## 4. Vercel Deployment & Environment Variables

1. Import your repository via **Add New... -> Project** in [Vercel](https://vercel.com/new).
2. Framework preset is auto-detected as **Next.js** (Build Command: `npm run build`, Output Directory: `.next`).
3. Under **Settings -> Environment Variables**, configure all variables from `.env.example` (apply to **Production** and **Preview** as needed):

| Variable | Visibility | Required | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | Public (`NEXT_PUBLIC_`) | Yes | Canonical URL for OpenGraph/Twitter SEO metadata (`https://your-domain.com`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (`NEXT_PUBLIC_`) | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (`NEXT_PUBLIC_`) | Yes | Supabase public anon key (strictly RLS-protected) |
| `GEMINI_API_KEY` | **Server-only Secret** | Yes | Google AI Studio server key for the 5/day shared review pool |
| `CODE_EXECUTION_API_URL` | **Server-only** | No (has default) | OnlineCompiler.io / Piston endpoint (`https://api.onlinecompiler.io/api/v2/piston/execute`) |
| `CODE_EXECUTION_API_KEY` | **Server-only Secret** | Yes | OnlineCompiler.io execution API key |
| `NEXT_PUBLIC_TURN_URL` | Public (`NEXT_PUBLIC_`) | Optional | Custom TURN relay URL for restrictive corporate NATs |
| `NEXT_PUBLIC_TURN_USERNAME` | Public (`NEXT_PUBLIC_`) | Optional | TURN username |
| `NEXT_PUBLIC_TURN_CREDENTIAL` | Public (`NEXT_PUBLIC_`) | Optional | TURN credential |

> **Security Check**: Never prefix `GEMINI_API_KEY` or `CODE_EXECUTION_API_KEY` with `NEXT_PUBLIC_`. BYOK user Gemini keys are stored solely in the user's browser `localStorage` and forwarded per request via `x-user-gemini-key`.

4. Deploy and verify HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) are active from `next.config.ts`.

---

## 5. Attaching a Custom Domain via Cloudflare DNS

1. In **Vercel Project -> Settings -> Domains**, add your domain (e.g., `codecollab.dev` and `www.codecollab.dev`). Vercel will show the DNS records required.
2. Log into your **Cloudflare Dashboard -> DNS -> Records**:
   - **Apex domain (`@`)**: Add an `A` record named `@` pointing to `76.76.21.21` (or `ALIAS`/`CNAME` flattening target shown in Vercel).
   - **Subdomain (`www` or `app`)**: Add a `CNAME` record pointing to `cname.vercel-dns.com`.
   - **Proxy Status (Cloudflare Orange Cloud)**: Keep **DNS Only (grey cloud)** initially until Vercel finishes issuing TLS certificates, OR if using Cloudflare Proxy (orange cloud), set **SSL/TLS -> Overview** to **Full (strict)** and ensure Cloudflare does **not** alter `/.well-known/acme-challenge/*`.
3. Once Vercel shows **Valid Configuration**, verify:
   - `NEXT_PUBLIC_SITE_URL` matches `https://<your-custom-domain>` (redeploy if changed so metadata updates).
   - Supabase **Site URL** and Google OAuth **Authorized JavaScript origins** include your live `https://<your-custom-domain>`.

---

## 6. Post-Deploy Smoke Checklist

- Load `/` logged out -> inspect OpenGraph/Twitter tags and click **Start Coding Free** -> `/login`.
- Test both Google OAuth and Email/Password sign-in -> verify `/auth/callback` redirects cleanly to `/dashboard`.
- Open a session as Host and Participant across two browsers: confirm Invite Code is hidden from Participant, test Monaco sync, run Python/JS/TS/Java/C++ with `stdin`, test Gemini AI Review (and BYOK key save/clear), test Audio-Only Voice, and test Host End Session.
