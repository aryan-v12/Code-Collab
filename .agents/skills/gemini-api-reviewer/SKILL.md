---
name: gemini-api-reviewer
description: >-
  Enforces server-only GEMINI_API_KEY handling, routing all AI code reviews
  through app/api/review-code/route.ts using @google/genai (Gemini Flash) with
  streaming or Edge Runtime, structured JSON output, non-keystroke triggers, and
  per-user daily quota enforcement in Supabase profiles. Use whenever
  implementing or modifying AI code review endpoints, prompts, schemas, or UI.
---

# Gemini API Reviewer

This skill enforces CodeCollab's server-side AI code review architecture, latency/timeout safety, structured output format, and Free Beta cost controls from `CodeCollab_PRD_v1.2.md`.

## Security & Secret Handling

1. **`GEMINI_API_KEY` Must Be Server-Only**:
   - Never expose Gemini keys with a `NEXT_PUBLIC_` prefix.
   - Never import `@google/genai` or read `process.env.GEMINI_API_KEY` inside `'use client'` components or browser utilities.
   - Every AI review request from the UI MUST call the Next.js Route Handler `/api/review-code` (`app/api/review-code/route.ts`).

## Route Handler Implementation (`app/api/review-code/route.ts`)

1. **SDK & Model**:
   - Use the official `@google/genai` SDK (`GoogleGenAI`).
   - Target a low-latency **Gemini Flash** model (e.g., `gemini-2.5-flash`) suited for fast code review during Free Beta.
2. **Timeout Safety**:
   - Use streaming responses (`ai.models.generateContentStream` piped to a `ReadableStream` / `Response`) **OR** configure Edge Runtime (`export const runtime = 'edge';`) so large file reviews never hit Vercel's 10-second Hobby serverless timeout.
   - Note: if using `@supabase/ssr` and standard Node APIs in the route handler, prefer streaming response on Node runtime or verify every imported helper is Edge-compatible before enabling `runtime = 'edge'`.
3. **Authentication & Participation Check**:
   - Authenticate the caller with `@supabase/ssr` (`await supabase.auth.getUser()`). Reject unauthenticated requests with `401 Unauthorized`.
   - Validate request body (`code`, `language`, optional `sessionId`, optional `selectionRange` / `mode`: `'file' | 'selection'`). Reject empty or oversized payloads (`400`).
4. **Daily Quota Guard (`profiles.ai_reviews_today`)**:
   - Before calling Gemini, check the user's `profiles` row (`ai_reviews_today`, `ai_reviews_reset_at`, `plan_tier`).
   - If `ai_reviews_reset_at` is null or earlier than the current daily reset window (e.g., >24h old or prior UTC day), reset `ai_reviews_today = 0` and update `ai_reviews_reset_at`.
   - Compare against the Free Beta daily cap (e.g., configurable server constant such as `15` or `20` reviews/day for `beta_free`). If at or above the limit, return `429 Too Many Requests` with clear quota reset metadata without calling Gemini.
   - Increment `ai_reviews_today` in Postgres for the authenticated user and return `remaining_quota` (and `daily_limit`) so the UI can display remaining daily reviews.

## Structured JSON Output Contract

Configure Gemini structured JSON output (`responseMimeType: 'application/json'` and `responseSchema`) returning exactly these top-level keys:

- `bugs`: array of `{ line_start: number, line_end: number, severity: 'high' | 'medium' | 'low', title: string, description: string, fix_suggestion: string }`
- `suggestions`: array of `{ line_start: number, line_end: number, title: string, description: string }`
- `best_practices`: array of `{ line_start: number, line_end: number, title: string, description: string }`
- `explanations`: `{ summary: string, beginner_notes: string[] }` (plain-language explanations geared toward both remote developers and CS students)

## Trigger Policy (Client UI)

1. **No Per-Keystroke Triggers**:
   - NEVER call `/api/review-code` inside `onChange` / Yjs text observation on every keystroke.
2. **Allowed Triggers Only**:
   - Primary on-demand buttons: **Review File** and **Review Selection** (when editor text is highlighted).
   - Optional opt-in **3-second idle debounce** toggle: only fires 3000ms after editing stops, cancels pending timers on new edits, and respects remaining quota.
3. **UI Panel Requirements**:
   - Render categorized tabs/sections for Bugs, Suggestions (Improvements), Best Practices, and Explanations with clickable line references that highlight/jump in Monaco.
   - Display remaining daily Free Beta review quota and clear error states when quota (`429`) is reached.

## Verification Checklist

- Confirm `GEMINI_API_KEY` appears only in server code and `.env.example` (never `NEXT_PUBLIC_GEMINI_API_KEY`).
- Confirm `app/api/review-code/route.ts` authenticates via `getUser()`, checks/increments `profiles.ai_reviews_today`, uses `@google/genai` Gemini Flash, and uses streaming or Edge Runtime.
- Confirm client components only trigger reviews via explicit buttons or an opt-in >=3000ms idle debounce.
