---
name: mvp-scope-keeper
description: >-
  Enforces strict adherence to CodeCollab Sprint 1-4 MVP scope from
  CodeCollab_PRD_v1.2.md, keeps /session/[sessionId] free of heavy animation
  or 3D libraries (no Three.js, GSAP, or Lenis), and prevents Phase 2 feature
  creep. Use before planning new features, installing packages, or building
  landing and workspace pages.
---

# MVP Scope Keeper

This skill keeps the CodeCollab build fast, focused, and strictly within the Sprint 1–4 Free Beta MVP defined in `CodeCollab_PRD_v1.2.md`.

## In-Scope MVP Roadmap (Sprints 1–4)

Only implement features belonging to these four sprints:

- **Sprint 1 — Foundation & Sessions**:
  - Next.js App Router + TypeScript + Tailwind CSS (dark-first IDE UI).
  - Supabase Postgres schema + strict RLS (`profiles`, `sessions`, `session_participants`, `code_snapshots`, `chat_messages`, `waitlist`).
  - `@supabase/ssr` Auth (Email/Password, Google OAuth, GitHub OAuth) + `proxy.ts` (`middleware.ts`) protecting `/dashboard` and `/session/[sessionId]`.
  - `/dashboard` with Create Session (language selector: Python, JavaScript, TypeScript, Java, C++) and Join Session (by link or `short_code`).
- **Sprint 2 — Collaborative Editor & Chat**:
  - Client-only Monaco Editor (`ssr: false`) + Yjs + `y-monaco` + Supabase Realtime Broadcast (`session:<id>`) + live colored named cursors (`Awareness`) + collaborative undo/redo + synced language switching.
  - Postgres snapshot load on join + Yjs state handshake + 30-second auto-save to `code_snapshots`.
  - **Export Code** button downloading `.py`, `.js`, `.ts`, `.java`, or `.cpp`.
  - Integrated session text chat sidebar persisted in `chat_messages`.
- **Sprint 3 — AI Review, WebRTC Media & Inactivity**:
  - `app/api/review-code/route.ts` (Gemini Flash + daily quota guard in `profiles`) + AI Review sidebar (**Review File**, **Review Selection**, optional 3s debounce toggle, quota display).
  - PeerJS WebRTC (`ssr: false`) 1-on-1 / small-room **Join Call** with Mic, Camera, and Screen Share controls in non-obstructive floating/dockable tiles + `NEXT_PUBLIC_TURN_*` STUN/TURN configuration.
  - Inactivity timeout warning after 30–45 minutes without edits/chat.
- **Sprint 4 — Beta Launch & Waitlist**:
  - Server-rendered SEO-optimized landing page (`/`) with OpenGraph metadata, value prop, product preview, **Start Free Beta** CTA, and **Join Waitlist** form (`waitlist` table).
  - Production deployment prep (Vercel + Supabase) and lightweight analytics.

## Performance & Dependency Rules

1. **Zero Heavy Visual/Animation Libraries**:
   - **DO NOT** install or import `three`, `@react-three/fiber`, `@react-three/drei`, `gsap`, `lenis`, or similar 3D/heavy scroll-jacking libraries anywhere in the MVP—especially NEVER inside `/session/[sessionId]`.
   - Use CSS transitions and lightweight Tailwind utilities to maintain **< 2s** page load times.
2. **Package Discipline**:
   - Before adding any npm dependency, verify it is strictly required by Sprints 1–4.

## Explicitly Deferred to Phase 2 (Do NOT Build Now)

Reject or defer requests to implement any of the following unless the user explicitly overrides MVP scope:

- Paid billing, pricing checkout flows, or payment webhooks (Dodo Payments, Lemon Squeezy, Paddle, Razorpay, Stripe).
- Three.js / GSAP / Lenis landing page visuals (deferred to v1.5 / Phase 2).
- Live code execution, remote sandboxed runners, terminals, or step-through debuggers.
- Session recording & playback or full saved-session history browsers.
- Team/organization workspace management, GitHub/GitLab repository sync, or enterprise SSO/SAML.
- Native mobile applications (keep the web layout responsive instead).

## Verification Checklist

- Confirm `package.json` contains no `three`, `gsap`, `lenis`, or payment SDKs.
- Confirm `/session/[sessionId]` imports only core editor, collaboration, chat, AI review, and WebRTC components.
- Confirm new routes and database tables map directly to Sections 4–6 of `CodeCollab_PRD_v1.2.md`.
