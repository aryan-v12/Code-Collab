---
name: codecollab-taste
description: >-
  Enforces CodeCollab's Swiss-precision dark developer workbench UI defined in
  DESIGN.md (Obsidian/Graphite tokens, Geist + JetBrains Mono typography,
  full button/input state matrix, page-by-page layouts, and zero AI clichés).
  ALWAYS activate whenever creating or editing any page, layout, stylesheet,
  component, or visual preview in CodeCollab.
---

# CodeCollab Taste & Anti-Slop Design Skill

Before writing or modifying ANY UI code in CodeCollab (`app/`, `components/`, CSS tokens, logos, or layout), you **MUST** read [`DESIGN.md`](../../../DESIGN.md) in the project root and strictly enforce all 7 sections below.

## Mandatory Pre-Edit Protocol

1. **Read `DESIGN.md` First**: Verify current hex tokens, font variables, radius bounds, and page layout specifications before editing JSX/CSS.
2. **Preserve Product Logic**: Restyling must never break or remove backend routes, Supabase RLS queries, Yjs CRDT / Monaco bindings, Host vs Participant controls, Execution Terminal, Gemini AI Review + BYOK, or Audio-Only Voice Call behavior.

## Strict Enforcement Rules (`DESIGN.md` Sections 1–7)

1. **Exact Color Roles Only (Section 2)**:
   - Canvas `#0A0A0B`, Surface `#111113`, Subtle `#18181B`, Hairline Border `#232329`, Strong Border `#34343D`.
   - Ink `#F4F4F5` (primary), `#A1A1AA` (secondary), `#71717A` (muted).
   - Primary CTA solid `#FAFAFA` with `#09090B` text (`hover:#E4E4E7`, `active:scale-[0.99]`).
   - Functional semantic signals ONLY: `#10B981` (live/Run/Exit 0/voice), `#F59E0B` (warnings/medium severity), `#F43F5E` (End Session/stderr/high severity), `#3B82F6` (`focus-visible` rings, clickable line jumps, active links).
   - Never add purple/indigo/cyan decorative washes or off-palette gradients.

2. **Typography & Numbers (Section 3)**:
   - Sans via `next/font/google` (`Geist` or `Plus Jakarta Sans`), Monospace via `next/font/google` (`JetBrains Mono`).
   - Headings use tight negative tracking (`-0.035em` on hero `h1`, `-0.025em` on section `h2`) and solid `#F4F4F5` ink.
   - Apply `tabular-nums` to all counters (`4/5`), timers, latency (`24ms`), and exit codes.

3. **Surfaces, Radii, Buttons & Icons (Section 4)**:
   - Flat `#111113` surfaces with `1px solid #232329` borders over shadows. Tight radii (`6px` buttons/inputs/pills, `10px` panels, `12px` IDE frame).
   - Every interactive button and input MUST define `hover`, `focus-visible`, `active`, `loading`, and `disabled` states.
   - Icons MUST use single-weight `lucide-react` SVGs (`strokeWidth={1.75}` at `16px` or `18px`), or crisp custom brand SVGs (`public/code-collab-logo.svg`).

4. **Page-by-Page Architecture (Section 5)**:
   - `/` Landing Page: `56px` hairline navbar (`code-collab-logo.svg`), left-aligned editorial Hero + immediate IDE Workbench preview, asymmetric 2-column feature showcase with real micro-previews (never cookie-cutter 3-card grids), hairline-divided 3-column Use Cases strip, single-row footer.
   - `/login` & `/signup`: flat `400px` `#111113` card with `1px solid #232329`, Google OAuth + Email/Password only (zero GitHub OAuth), solid white CTA.
   - `/dashboard`: `56px` top bar + asymmetric Host Create / Join panels, zero filler stats.
   - `/session/[id]`: `48px` top bar, `1px` dividers between Monaco, `Chat | AI Review` sidebar, `Output | Stdin` terminal drawer, and `40px` bottom Audio Voice footer.

5. **Banned AI Cliché Audit Checklist (Section 7 — Zero Tolerance)**:
   Verify none of these exist in any changed or rendered UI before finishing:
   1. NO purple/indigo-to-cyan radial background blobs or spotlight orbs.
   2. NO gradient text or single colored/italicized gimmick words in `h1`/`h2`.
   3. NO glassmorphism (`backdrop-blur-xl` + translucent milky cards) on content cards/modals.
   4. NO uppercase tracked eyebrow pills stacked above every section heading.
   5. NO cookie-cutter 3-column rounded feature cards with giant centered colored icon circles.
   6. NO raw emojis used as UI icons.
   7. NO fabricated vanity metrics or fake testimonials.
   8. NO giant faded `01 / 02 / 03` background step numbers.
   9. NO hover-only buttons/inputs lacking `focus-visible`, `loading`, or `disabled` states.
