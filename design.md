# CodeCollab — DESIGN.md (Taste-Inspired Anti-Slop Design System)

Single source of truth for every page (`/`, `/login`, `/signup`, `/dashboard`, `/session/[id]`) and UI component. Inspired by high-craft developer tools (Zed, Linear, Resend, Raycast): precision, restraint, and zero decorative noise.

---

## 1. Visual Theme & Atmosphere

- **Archetype:** Swiss-precision Dark Developer Workbench (flat, tactile, editorial).
- **Calibrated Profile:** Density `8/10` (high information clarity, zero bloat) · Layout Variance `7/10` (asymmetric editorial sections, never repetitive 3-card grids) · Motion `3/10` (crisp, functional 150ms state transitions only).
- **Core Rule:** Start from the product (code, terminal, voice, live cursors), not from decorative gradients. If an element doesn't serve navigation, hierarchy, or comprehension, delete it.

---

## 2. Color Palette (Strict Functional Roles)

Every color has one explicit role. Do NOT invent extra accent colors or glowing gradients.

| Token Name | Hex | Strict Functional Role |
| :--- | :--- | :--- |
| **Obsidian Base** | `#0A0A0B` | Primary page canvas across all routes |
| **Graphite Surface** | `#111113` | Elevated cards, sidebar panels, auth card, terminal drawer |
| **Slate Subtle** | `#18181B` | Input backgrounds, hover surfaces, secondary buttons |
| **Hairline Border** | `#232329` | Crisp `1px` borders on cards, dividers, toolbars |
| **Border Strong** | `#34343D` | Hover & active border emphasis |
| **Ink Primary** | `#F4F4F5` | Headings, primary copy, active tab labels |
| **Ink Secondary** | `#A1A1AA` | Body copy, subtitles, secondary labels |
| **Ink Muted** | `#71717A` | Placeholders, timestamps, keyboard shortcuts, metadata |
| **Pure Action (Primary CTA)** | `#FAFAFA` (text `#09090B`) | High-contrast monochrome primary buttons ("Start Coding Free", "Create Session", "Sign In") |
| **Signal Emerald** | `#10B981` | Live status dots, "Run Code" icon/badge, `Exit 0` success, active voice indicator |
| **Signal Amber** | `#F59E0B` | Warnings, inactivity banner, medium AI severity, quota caution |
| **Signal Crimson** | `#F43F5E` | Destructive actions ("End Session"), `stderr` errors, high AI severity |
| **Cursor / Focus Blue** | `#3B82F6` | Focus-visible rings (`ring-blue-500/40`), clickable line-number jumps, active links |

---

## 3. Typography Rules

- **UI Sans:** `Geist` (via `next/font/google`) or `Plus Jakarta Sans` — clean, geometric, never default raw Inter without tracking adjustments.
- **Code & Technical Metadata:** `JetBrains Mono` (via `next/font/google`) for code previews, terminal output, execution ms (`24ms`), invite codes, line pills (`L14`), and keyboard shortcuts (`Ctrl+Enter`).
- **Display Scale:**
  - Hero `h1`: `clamp(2.5rem, 5vw, 4rem)`, `font-semibold`, `tracking-[-0.035em]`, `leading-[1.06]`, solid `#F4F4F5` (NO gradient text, NO colored single words).
  - Section `h2`: `1.75rem`–`2.25rem`, `font-semibold`, `tracking-[-0.025em]`.
  - Body: `0.95rem`–`1.05rem`, `leading-[1.6]`, `#A1A1AA`, max measure `60ch`.
- **Numbers:** Always use `tabular-nums` for timers, quota counters (`4/5`), exit codes, and latency badges.

---

## 4. Component Styling

- **Borders over Shadows:** Use flat `#111113` surfaces with `1px solid #232329` borders. Avoid blurred drop shadows and neon outer glows.
- **Border Radius:** Tight, deliberate radii — `6px` (`rounded-md`) for buttons/inputs/pills, `10px` (`rounded-lg`) for cards/panels, `12px` for the IDE frame. Never oversized `rounded-3xl` bubbles.
- **Buttons (Full State Matrix Required):**
  - **Primary:** Solid `#FAFAFA` bg, `#09090B` text, hover `#E4E4E7`, active `scale-[0.99]`.
  - **Secondary:** `#18181B` bg, `#F4F4F5` text, `1px solid #232329`, hover `#232329`.
  - **Destructive:** Subtle `#F43F5E/10` bg with `#F43F5E` text & `#F43F5E/30` border; solid `#F43F5E` only inside confirmation modal.
  - Every button & input MUST implement `hover`, `focus-visible` (2px crisp ring), `active`, `loading` (spinner + locked width), and `disabled` (`opacity-50 cursor-not-allowed`) states.
- **Icons:** Single-weight vector SVG icons (`lucide-react`, `strokeWidth={1.75}`) at consistent `16px` or `18px` sizing. Zero raw emojis as UI icons.

---

## 5. Layout Principles (Page-by-Page)

- **1-to-3 Hierarchy Rule:** Every screen zone has **1 primary action** and at most **3 secondary actions**.
- **Landing Page (`/`):**
  - **Navbar:** Minimal `56px` height, `1px` bottom hairline `#232329`, transparent-to-`#0A0A0B/90` backdrop. Brand mark (`codecollab-logo.svg` + `CodeCollab`) left; 3 clean nav links center; `Log in` + solid white `Start Coding Free` right.
  - **Hero (Asymmetric / Product-First):** Left-aligned or tight editorial header (no centered generic eyebrow pill!) followed immediately by a crisp, high-density **CodeCollab Workbench Preview** framed in a `1px solid #232329` window showing real code, 2 live cursors, bottom terminal output (`Exit 0 · 24ms`), right AI review finding (`L14`), and audio voice bar.
  - **Capabilities Section (Asymmetric 2-Column Split / Editorial List — NOT a 3-card grid):** Present the 5 real features with sharp 1px ruled rows or a 2-column asymmetric feature showcase with real UI micro-previews (e.g., actual terminal snippet, actual AI JSON finding card, actual Host-only invite pill).
  - **Use Cases Strip:** Compact 3-column hairline-divided table/strip (no thick floating cards) for DSA Mock Interviews, Live Technical Rounds, and Remote Pair Programming.
  - **Footer:** Clean single-row hairline footer with logo, copyright, and links.
- **Auth (`/login`, `/signup`):** Ultra-clean `400px` flat `#111113` card on `#0A0A0B` with `1px solid #232329`, `codecollab-logo.svg` at top, prominent Google OAuth button, crisp `or` hairline, Email/Password inputs, and solid white submit button.
- **Dashboard (`/dashboard`):** Crisp `56px` top bar + clean asymmetric 2-column layout (Create Session primary panel on left, Join with Invite Code panel on right), zero filler stats or fake metrics.
- **Coding Workspace (`/session/[id]`):** Dense, distraction-free IDE chrome (`48px` top bar, crisp `1px` panel dividers between Monaco, right `Chat | AI Review` sidebar, bottom `Output | Stdin` terminal drawer, and `40px` bottom Audio Voice bar). Every pixel maximizes editor space.

---

## 6. Motion Philosophy

- Fast, functional CSS transitions only (`150ms cubic-bezier(0.2, 0, 0, 1)`) for hover borders, tab switches, drawer resize/collapse, and modal open/close.
- Zero continuous floating animations, zero pulsing background orbs, zero scroll-jacking, zero heavy 3D/GSAP libraries.

---

## 7. Strictly Banned AI Design Clichés (Zero Tolerance)

1. **NO** purple/indigo-to-cyan glowing radial background blobs or spotlight orbs.
2. **NO** gradient text inside headlines or single italic/colored gimmick words in `h1`/`h2`.
3. **NO** glassmorphism (`backdrop-blur-xl` + translucent milky cards) everywhere.
4. **NO** uppercase tracked eyebrow pills (`"✨ NEXT-GEN AI CODING"`) stacked above every section heading.
5. **NO** cookie-cutter 3-column rounded feature cards with giant centered icons in colored circles.
6. **NO** raw emojis (`🚀`, `🔥`, `⚡`, `💡`) used as UI icons.
7. **NO** fabricated vanity metrics (`"99.99% uptime"`, `"10,000+ devs"`, fake testimonials).
8. **NO** decorative `01 / 02 / 03` giant faded background numbers.
9. **NO** hover-only interactive elements missing `focus-visible`, `loading`, or `disabled` states.
