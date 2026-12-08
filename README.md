# CodeCollab

Real-time multiplayer coding workspace built for **DSA mock interviews**, **live technical rounds**, and **remote pair programming**.

## Core Features

- **Collaborative Monaco Editor**: Conflict-free multi-user editing via Yjs CRDTs over Supabase Realtime Broadcast, live colored named cursors (`y-protocols/awareness`), collaborative undo/redo, 30-second Postgres snapshots, and one-click code export across **Python**, **JavaScript**, **TypeScript**, **Java**, and **C++**.
- **VS Code-Style Output Terminal**: Instant server-side code execution via OnlineCompiler.io / Piston (`Ctrl+Enter` / `Cmd+Enter`) with custom `stdin`, `stdout` / `stderr` diagnostics, exit code badges, and timing.
- **Gemini AI Code Reviews**: Server-side structured JSON reviews (Bugs, Suggestions, Best Practices, Summary) with clickable line numbers, automatic fallback across Gemini Flash models, **5 free daily reviews per user**, and browser-only **BYOK** (`localStorage` + `x-user-gemini-key`).
- **Audio-Only Voice Call & Persisted Chat**: Discord-style PeerJS WebRTC voice bar on a dedicated Realtime presence channel (`voice:<sessionId>`) with speaking rings and zero video lag, plus persisted real-time session chat.
- **Host Controls & Strict RLS**: Host-only private invite codes protected at the Postgres layer, instant session termination broadcast across participants, and isolated room membership checks.

## Architecture & Tech Stack

- **Framework**: Next.js 16 (App Router, Server Components, Turbopack, Route Handlers, `proxy.ts`) + React 19 + TypeScript + Tailwind CSS
- **Editor & Sync**: `@monaco-editor/react`, `monaco-editor`, `yjs`, `y-monaco`, `y-protocols`, `peerjs` (`next/dynamic` with `ssr: false`)
- **Backend, Auth & Realtime**: Supabase (`@supabase/ssr`, Postgres Row Level Security, Realtime Broadcast & Presence, Google OAuth + Email/Password)
- **AI & Execution**: `@google/genai` (server-side `/api/review-code`) and Piston-compatible execution (`/api/run-code`)

## Quick Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local` and fill in your credentials:

   ```bash
   cp .env.example .env.local
   ```

3. **Apply Supabase SQL migrations**

   Run every file inside `supabase/migrations/` in chronological order in your Supabase SQL Editor (or via `supabase db push`).

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Production Deployment

See [DEPLOY.md](./DEPLOY.md) for the complete Vercel, Supabase, Google OAuth, and Cloudflare custom domain setup guide.
