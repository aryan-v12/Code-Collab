import Link from "next/link";
import { Suspense } from "react";
import { BrandMark } from "@/components/ui/brand-logo";
import {
  ArrowRightIcon,
  CheckIcon,
  DownloadIcon,
  LockIcon,
  MessageSquareIcon,
  MicIcon,
  PlayIcon,
  SparklesIcon,
  TerminalIcon,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/server";

const CAPABILITIES = [
  {
    icon: "editor",
    title: "Collaborative Monaco Editor",
    description:
      "Yjs CRDT synchronization over Supabase Realtime Broadcast with colored named cursors, shared undo/redo, 30-second auto-save snapshots, and file export for Python, JavaScript, TypeScript, Java, and C++.",
  },
  {
    icon: "terminal",
    title: "Sandboxed Output Terminal",
    description:
      "Execute workspace code with Ctrl+Enter or Cmd+Enter. Inspect real stdout, compiler or runtime stderr diagnostics, exit codes, millisecond timings, and custom stdin test cases.",
  },
  {
    icon: "ai",
    title: "Gemini AI Code Reviews",
    description:
      "Analyze files or highlighted selections into Bugs, Suggestions, Best Practices, and Summary with clickable line numbers. Includes 5 free daily reviews per account plus browser-only BYOK.",
  },
  {
    icon: "voice",
    title: "Audio-Only Voice & Chat",
    description:
      "Coordinate over low-latency PeerJS microphone rooms on a dedicated Realtime presence channel with active speaker indicators and zero video bandwidth overhead, alongside persisted text chat.",
  },
  {
    icon: "security",
    title: "Host-Only Invite Codes & Instant Close",
    description:
      "Invite codes are restricted to the session host by Postgres column-level privileges and Row Level Security. Ending a room immediately closes editing and blocks future joins.",
  },
] as const;

const USE_CASES = [
  {
    title: "DSA Mock Interviews",
    description:
      "Solve timed algorithm problems side by side, pass custom stdin edge cases cleanly, switch across five languages, and inspect complexity feedback right inside the sidebar.",
  },
  {
    title: "Live Technical Rounds",
    description:
      "Admit candidates with private host-controlled invite codes, track live debugging and terminal output in real time, speak without video lag, and end sessions with a single confirmation.",
  },
  {
    title: "Remote Pair Programming",
    description:
      "Tackle bugs together in an isolated room with conflict-free CRDT state recovery, automatic Postgres snapshots, persisted chat notes, and one-click local file downloads.",
  },
] as const;

function CapabilityIcon({ kind }: { kind: (typeof CAPABILITIES)[number]["icon"] }) {
  if (kind === "terminal") {
    return <TerminalIcon size={16} className="mt-0.5 text-[#10B981]" />;
  }
  if (kind === "ai") {
    return <SparklesIcon size={16} className="mt-0.5 text-[#3B82F6]" />;
  }
  if (kind === "voice") {
    return <MicIcon size={16} className="mt-0.5 text-[#10B981]" />;
  }
  if (kind === "security") {
    return <LockIcon size={16} className="mt-0.5 text-[#A1A1AA]" />;
  }
  return <DownloadIcon size={16} className="mt-0.5 text-[#F4F4F5]" />;
}

async function getCurrentUserPresent(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

async function HeaderAuthActions() {
  const isLoggedIn = await getCurrentUserPresent();

  if (isLoggedIn) {
    return (
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          prefetch={false}
          className="wb-btn-primary h-8 px-3.5 text-xs"
        >
          Open Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/login"
        prefetch={false}
        className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA] transition duration-150 hover:text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
      >
        Log in
      </Link>
      <Link
        href="/login"
        prefetch={false}
        className="wb-btn-primary h-8 px-3.5 text-xs"
      >
        Start Coding Free
      </Link>
    </div>
  );
}

async function PrimaryCtaButton() {
  const isLoggedIn = await getCurrentUserPresent();
  const targetHref = isLoggedIn ? "/dashboard" : "/login";

  return (
    <Link
      href={targetHref}
      prefetch={false}
      className="wb-btn-primary h-10 px-5 text-sm"
    >
      <span>Start Coding Free</span>
      <ArrowRightIcon size={16} />
    </Link>
  );
}

function PrimaryCtaFallback() {
  return (
    <Link
      href="/login"
      prefetch={false}
      className="wb-btn-primary h-10 px-5 text-sm"
    >
      <span>Start Coding Free</span>
      <ArrowRightIcon size={16} />
    </Link>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5]">
      <header className="sticky top-0 z-40 border-b border-[#232329] bg-[#0A0A0B]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            <BrandMark size={24} />
            <span>CodeCollab</span>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-[#A1A1AA] md:flex">
            <a
              href="#preview"
              className="rounded px-1.5 py-1 transition duration-150 hover:text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Workbench
            </a>
            <a
              href="#capabilities"
              className="rounded px-1.5 py-1 transition duration-150 hover:text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Capabilities
            </a>
            <a
              href="#use-cases"
              className="rounded px-1.5 py-1 transition duration-150 hover:text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Use Cases
            </a>
          </nav>

          <Suspense
            fallback={
              <div className="flex items-center gap-3">
                <Link
                  href="/login"
                  prefetch={false}
                  className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#A1A1AA]"
                >
                  Log in
                </Link>
                <Link
                  href="/login"
                  prefetch={false}
                  className="wb-btn-primary h-8 px-3.5 text-xs"
                >
                  Start Coding Free
                </Link>
              </div>
            }
          >
            <HeaderAuthActions />
          </Suspense>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-16 lg:px-8">
          <div className="max-w-3xl">
            <h1 className="text-[clamp(2.5rem,5vw,4rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-[#F4F4F5]">
              Multiplayer code workbench for live interviews and pairing.
            </h1>

            <p className="mt-5 max-w-[60ch] text-[1rem] leading-[1.6] text-[#A1A1AA]">
              Open an isolated Monaco workspace in seconds. Edit together with
              Yjs live cursors, run custom stdin tests in a bottom terminal,
              audit bugs line-by-line with Gemini AI, and speak over audio-only
              WebRTC voice.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Suspense fallback={<PrimaryCtaFallback />}>
                <PrimaryCtaButton />
              </Suspense>

              <a
                href="#capabilities"
                className="wb-btn-secondary h-10 px-4 text-sm"
              >
                Inspect Capabilities
              </a>
            </div>

            <p className="mt-4 text-xs text-[#71717A]">
              Google OAuth and Email/Password access. Supports Python,
              JavaScript, TypeScript, Java, and C++.
            </p>
          </div>

          <div
            id="preview"
            className="mt-12 overflow-hidden rounded-xl border border-[#232329] bg-[#111113]"
          >
            <div className="flex h-12 flex-wrap items-center justify-between gap-2 border-b border-[#232329] px-4">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs font-medium text-[#F4F4F5]">
                  two-sum-interview
                </span>
                <span className="rounded-md border border-[#232329] bg-[#18181B] px-2 py-0.5 font-mono text-[11px] text-[#A1A1AA]">
                  main.py
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#232329] bg-[#0A0A0B] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  2 online
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden rounded-md border border-[#232329] bg-[#18181B] px-2 py-1 font-mono text-[11px] text-[#10B981] sm:inline-flex">
                  Invite Code: cc-k8m4p2x9
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-[11px] font-medium text-[#10B981]">
                  <PlayIcon size={12} />
                  Run Code
                </span>
              </div>
            </div>

            <div className="grid lg:grid-cols-[1fr_310px]">
              <div className="flex min-w-0 flex-col bg-[#0A0A0B]">
                <pre className="overflow-x-auto p-4 font-mono text-xs leading-6 text-[#F4F4F5]">
                  <code>
                    <span className="select-none pr-4 text-[#71717A]">1</span>
                    <span className="text-[#A1A1AA]">def</span> two_sum(nums:
                    list[int], target: int) -&gt; list[int]:{"\n"}
                    <span className="select-none pr-4 text-[#71717A]">2</span>
                    {"  "}seen: dict[int, int] = {"{}"}
                    {"\n"}
                    <span className="select-none pr-4 text-[#71717A]">3</span>
                    {"  "}
                    <span className="text-[#A1A1AA]">for</span> idx, value{" "}
                    <span className="text-[#A1A1AA]">in</span> enumerate(nums):
                    <span className="ml-1.5 inline-flex items-center rounded bg-[#3B82F6]/20 px-1.5 font-sans text-[10px] font-medium text-[#3B82F6] ring-1 ring-[#3B82F6]/40">
                      Aria
                    </span>
                    {"\n"}
                    <span className="select-none pr-4 text-[#71717A]">4</span>
                    {"    "}complement = target - value{"\n"}
                    <span className="select-none pr-4 text-[#71717A]">5</span>
                    {"    "}
                    <span className="text-[#A1A1AA]">if</span> complement{" "}
                    <span className="text-[#A1A1AA]">in</span> seen:
                    <span className="ml-1.5 inline-flex items-center rounded bg-[#10B981]/15 px-1.5 font-sans text-[10px] font-medium text-[#10B981] ring-1 ring-[#10B981]/35">
                      Dev
                    </span>
                    {"\n"}
                    <span className="select-none pr-4 text-[#71717A]">6</span>
                    {"      "}
                    <span className="text-[#A1A1AA]">return</span>{" "}
                    [seen[complement], idx]{"\n"}
                    <span className="select-none pr-4 text-[#71717A]">7</span>
                    {"    "}seen[value] = idx{"\n"}
                    <span className="select-none pr-4 text-[#71717A]">8</span>
                    {"  "}
                    <span className="text-[#A1A1AA]">return</span> []
                  </code>
                </pre>

                <div className="border-t border-[#232329] bg-[#111113]">
                  <div className="flex items-center justify-between border-b border-[#232329] px-3 py-1.5">
                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      <span className="rounded bg-[#18181B] px-2 py-0.5 text-[#F4F4F5]">
                        Output
                      </span>
                      <span className="px-2 py-0.5 text-[#71717A]">stdin</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      <span className="rounded border border-[#10B981]/30 bg-[#10B981]/10 px-1.5 py-0.5 text-[#10B981]">
                        Exit 0 &middot; 24ms
                      </span>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 font-mono text-xs text-[#F4F4F5]">
                    [0, 1]
                  </div>
                </div>
              </div>

              <aside className="flex flex-col justify-between border-t border-[#232329] bg-[#111113] lg:border-l lg:border-t-0">
                <div>
                  <div className="grid grid-cols-2 border-b border-[#232329] text-xs">
                    <span className="flex items-center justify-center gap-1.5 py-2 text-[#71717A]">
                      <MessageSquareIcon size={14} />
                      Chat
                    </span>
                    <span className="flex items-center justify-center gap-1.5 border-b-2 border-[#FAFAFA] py-2 font-medium tabular-nums text-[#F4F4F5]">
                      <SparklesIcon size={14} />
                      AI Review 4/5
                    </span>
                  </div>

                  <div className="space-y-2.5 p-3">
                    <div className="rounded-md border border-[#232329] bg-[#0A0A0B] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-[#3B82F6]/15 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#3B82F6]">
                          L14
                        </span>
                        <span className="font-mono text-[10px] uppercase text-[#F59E0B]">
                          Medium
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-[#F4F4F5]">
                        Guard duplicate index edge case
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#A1A1AA]">
                        Dictionary check before assignment cleanly prevents
                        reusing the same element index twice.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex h-10 items-center justify-between border-t border-[#232329] px-3 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                    Voice Channel &middot; Audio-only
                  </span>
                  <span className="font-mono text-[10px] text-[#10B981]">
                    Connected
                  </span>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <section
          id="capabilities"
          className="border-t border-[#232329] py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-[1.75rem] font-semibold tracking-[-0.025em] text-[#F4F4F5] sm:text-[2.1rem]">
                Every subsystem designed for zero-friction collaboration
              </h2>
              <p className="mt-2.5 text-sm leading-[1.6] text-[#A1A1AA]">
                No placeholder toggles or bloated scripts — real CRDT state,
                sandboxed compilation, Gemini Flash reviews, and WebRTC audio.
              </p>
            </div>

            <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="divide-y divide-[#232329] border-y border-[#232329]">
                {CAPABILITIES.map((item) => (
                  <div key={item.title} className="flex gap-3.5 py-5">
                    <CapabilityIcon kind={item.icon} />
                    <div>
                      <h3 className="text-sm font-semibold text-[#F4F4F5]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-[1.6] text-[#A1A1AA]">
                        {item.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <div className="wb-card p-4">
                  <div className="flex items-center justify-between border-b border-[#232329] pb-2.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#F4F4F5]">
                      <TerminalIcon size={14} className="text-[#10B981]" />
                      Output &amp; stdin Runner
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#10B981]">
                      Exit 0 &middot; 31ms
                    </span>
                  </div>
                  <div className="mt-3 space-y-2 font-mono text-xs">
                    <div className="rounded-md border border-[#232329] bg-[#18181B] px-2.5 py-1.5 text-[#A1A1AA]">
                      stdin: 42
                    </div>
                    <div className="rounded-md border border-[#232329] bg-[#0A0A0B] px-2.5 py-2 text-[#F4F4F5]">
                      CPP_OK_42
                    </div>
                  </div>
                </div>

                <div className="wb-card p-4">
                  <div className="flex items-center justify-between border-b border-[#232329] pb-2.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#F4F4F5]">
                      <SparklesIcon size={14} className="text-[#3B82F6]" />
                      Structured AI Review
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                      4/5 free reviews left
                    </span>
                  </div>
                  <div className="mt-3 rounded-md border border-[#232329] bg-[#0A0A0B] p-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-[#3B82F6]/15 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#3B82F6]">
                        Line 14
                      </span>
                      <span className="rounded bg-[#F43F5E]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#F43F5E]">
                        High
                      </span>
                    </div>
                    <p className="mt-2 text-xs font-medium text-[#F4F4F5]">
                      Off-by-one boundary on right pointer
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                      Use <code className="font-mono text-[#F4F4F5]">right = len(arr) - 1</code> before entering the loop.
                    </p>
                  </div>
                </div>

                <div className="wb-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 font-mono text-xs text-[#10B981]">
                      <CheckIcon size={14} />
                      <span>Invite Code: cc-k8m4p2x9</span>
                    </div>
                    <span className="rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-2.5 py-1 text-[11px] font-medium text-[#F43F5E]">
                      End Session
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#71717A]">
                    Visible only to host. Column-level Postgres privileges block
                    participant `short_code` queries.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="use-cases" className="border-t border-[#232329] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-[1.75rem] font-semibold tracking-[-0.025em] text-[#F4F4F5] sm:text-[2rem]">
              Built for interviews, mentoring, and pairing
            </h2>

            <div className="mt-8 grid divide-y divide-[#232329] border-y border-[#232329] md:grid-cols-3 md:divide-x md:divide-y-0">
              {USE_CASES.map((item) => (
                <div
                  key={item.title}
                  className="py-6 md:px-6 md:first:pl-0 md:last:pr-0"
                >
                  <h3 className="text-base font-semibold text-[#F4F4F5]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-[1.6] text-[#A1A1AA]">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="wb-card mt-12 flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8">
              <div>
                <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                  Open a shared room right in your browser
                </h2>
                <p className="mt-1.5 text-sm text-[#A1A1AA]">
                  Free public access with 5 daily Gemini Flash reviews and
                  unlimited personal API key support.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/signup"
                  prefetch={false}
                  className="wb-btn-secondary h-10 px-4 text-sm"
                >
                  Create Account
                </Link>
                <Suspense fallback={<PrimaryCtaFallback />}>
                  <PrimaryCtaButton />
                </Suspense>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#232329] bg-[#0A0A0B] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#71717A] sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark size={20} />
            <span className="font-medium text-[#A1A1AA]">CodeCollab</span>
            <span>&middot; Collaborative Coding Workbench</span>
          </div>
          <div className="flex items-center gap-5">
            <Link
              href="/login"
              prefetch={false}
              className="rounded px-1 py-0.5 transition duration-150 hover:text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              prefetch={false}
              className="rounded px-1 py-0.5 transition duration-150 hover:text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
