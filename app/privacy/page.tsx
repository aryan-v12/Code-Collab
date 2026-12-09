import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocumentShell,
  type LegalSection,
} from "@/components/legal/legal-document-shell";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How CodeCollab handles authentication, collaborative code sessions, AI reviews, sandboxed execution, WebRTC audio voice, and BYOK keys.",
  alternates: {
    canonical: "/privacy",
  },
};

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "account-data",
    title: "Account & Authentication",
    body: (
      <>
        <p>
          CodeCollab authenticates users through Google OAuth and
          Email/Password login powered by{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            Supabase Authentication
          </span>{" "}
          and{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            Supabase Postgres
          </span>
          . When you create an account, we store your user ID, email address,
          optional display name, and optional OAuth avatar URL in{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            public.profiles
          </code>
          .
        </p>
        <p>
          We do not sell personal data or collect advertising profiles. Daily AI
          review counters are stored per profile solely to enforce shared free
          usage quotas.
        </p>
      </>
    ),
  },
  {
    id: "workspace-storage",
    title: "Sessions, Snapshots & Chat",
    body: (
      <>
        <p>
          Collaborative room metadata, periodic editor state snapshots (
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            code_snapshots
          </code>
          ), and session messages (
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            chat_messages
          </code>
          ) are stored in Supabase Postgres.
        </p>
        <p>
          Access is enforced at the database layer through Postgres Row Level
          Security (RLS) so session code and chat remain strictly isolated to
          registered room participants. Private room invite codes are exposed
          exclusively to the session host.
        </p>
      </>
    ),
  },
  {
    id: "third-party-ai",
    title: "AI Code Reviews (Gemini)",
    body: (
      <>
        <p>
          CodeCollab never triggers AI reviews passively on keystrokes. Only when
          you click{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            Review File
          </span>{" "}
          or{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            Review Selection
          </span>
          , your selected code snippet, line range, and language are sent
          server-side through{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            /api/review-code
          </code>{" "}
          to the{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            Google Gemini API
          </span>{" "}
          to generate structured feedback.
        </p>
      </>
    ),
  },
  {
    id: "code-execution",
    title: "Sandboxed Execution",
    body: (
      <>
        <p>
          When you click{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            Run Code
          </span>{" "}
          (or press{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            Ctrl+Enter
          </code>
          ), your source code, language, and optional custom{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            stdin
          </code>{" "}
          input are forwarded through{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            /api/run-code
          </code>{" "}
          to{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            OnlineCompiler.io
          </span>{" "}
          for isolated sandbox compilation and execution. Only execution
          outputs, exit status, and timing are returned to your workspace.
        </p>
      </>
    ),
  },
  {
    id: "voice-calls",
    title: "Audio-Only Voice Calls",
    body: (
      <>
        <p>
          Voice channels are strictly audio-only (no camera permissions or video
          feeds) using peer-to-peer WebRTC signaling over PeerJS and Supabase
          Realtime Presence. Microphone audio flows directly between connected
          participants and is{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            never recorded, transcribed, or stored
          </span>{" "}
          on CodeCollab servers.
        </p>
      </>
    ),
  },
  {
    id: "byok-keys",
    title: "BYOK Gemini API Keys",
    body: (
      <>
        <p>
          If you enter a personal Google AI Studio Gemini API key, it is stored{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            strictly in your browser&apos;s{" "}
            <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
              localStorage
            </code>
          </span>
          . It is sent on demand via the{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            x-user-gemini-key
          </code>{" "}
          request header exclusively for your AI review requests and is{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            never written to our database or server logs
          </span>
          . You can remove it anytime with the Clear Key control.
        </p>
      </>
    ),
  },
  {
    id: "cookies-storage",
    title: "Cookies & Local Storage",
    body: (
      <>
        <p>
          CodeCollab sets essential authentication cookies (
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            sb-*
          </code>
          ) solely to maintain your signed-in session. Browser storage holds only
          your{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            codecollab-theme
          </code>{" "}
          Light/Dark preference, active session dashboard cache, and optional
          personal Gemini key. No marketing, analytics, or cross-site tracking
          cookies are used.
        </p>
      </>
    ),
  },
  {
    id: "deletion-contact",
    title: "Account Deletion & Contact",
    body: (
      <>
        <p>
          Deleting your account permanently removes your profile, hosted rooms,
          session memberships, snapshots, and chat messages via cascading
          database constraints. Any lingering browser session tied to a deleted
          account is automatically signed out.
        </p>
        <p>
          To request account deletion or ask privacy questions, email{" "}
          <a
            href="mailto:codecollab-support@googlegroups.com"
            className="font-mono text-xs font-medium text-[var(--signal-blue)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            codecollab-support@googlegroups.com
          </a>
          . You may also review our{" "}
          <Link
            href="/terms"
            className="font-medium text-[var(--signal-blue)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            Terms of Service
          </Link>
          .
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocumentShell
      title="Privacy Policy"
      subtitle="Transparent summary of what data CodeCollab collects, how workspaces stay isolated, and how AI review and execution requests are processed."
      lastUpdated="December 2026"
      activeRoute="privacy"
      sections={PRIVACY_SECTIONS}
    />
  );
}
