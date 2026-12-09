import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocumentShell,
  type LegalSection,
} from "@/components/legal/legal-document-shell";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms governing acceptable use, code ownership, AI review quotas, BYOK responsibilities, and service availability for CodeCollab.",
  alternates: {
    canonical: "/terms",
  },
};

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "acceptance",
    title: "Acceptance of Terms",
    body: (
      <>
        <p>
          By creating an account or accessing CodeCollab, you agree to these
          Terms of Service and our{" "}
          <Link
            href="/privacy"
            className="font-medium text-[var(--signal-blue)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            Privacy Policy
          </Link>
          . If you do not agree, do not use the service.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable Use & Sandboxes",
    body: (
      <>
        <p>
          CodeCollab provides collaborative editing, sandboxed code execution,
          voice rooms, and AI code reviews for technical interviews, mentoring,
          and software pairing.
        </p>
        <p>
          You agree{" "}
          <span className="font-medium text-[var(--ink-primary)]">not</span> to
          use execution sandboxes or shared sessions to run malware, fork
          bombs, cryptocurrency miners, network scanners, unauthorized scraping,
          denial-of-service payloads, spam, harassment, or unlawful content, nor
          attempt to bypass rate limits, authentication, or Row Level Security
          controls.
        </p>
      </>
    ),
  },
  {
    id: "ownership",
    title: "Your Code & Content",
    body: (
      <>
        <p>
          You retain full ownership and all intellectual property rights to code,{" "}
          <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--ink-primary)]">
            stdin
          </code>{" "}
          test data, and chat messages you author in CodeCollab.
        </p>
        <p>
          You grant CodeCollab only the limited operational rights necessary to
          store snapshots, synchronize edits across your authorized room
          participants, execute code via sandbox providers, and process explicit
          AI review requests.
        </p>
      </>
    ),
  },
  {
    id: "quotas-byok",
    title: "AI Limits & BYOK Keys",
    body: (
      <>
        <p>
          Free accounts include a shared server limit of{" "}
          <span className="font-mono text-xs font-medium tabular-nums text-[var(--ink-primary)]">
            5
          </span>{" "}
          AI code reviews per 24-hour window plus cooldown throttling on code
          execution. Payload sizes are bounded to maintain platform stability.
        </p>
        <p>
          When you supply your own Google AI Studio Gemini API key (BYOK), you
          are solely responsible for keeping that key secure in your browser,
          complying with Google&apos;s API terms of service, and any rate
          limits or usage charges associated with your key.
        </p>
      </>
    ),
  },
  {
    id: "availability",
    title: "Service Availability",
    body: (
      <>
        <p>
          CodeCollab is provided strictly on an{" "}
          <span className="font-medium text-[var(--ink-primary)]">
            &ldquo;as-is&rdquo; and &ldquo;as-available&rdquo;
          </span>{" "}
          basis without warranties of any kind, whether express or implied,
          including merchantability, fitness for a particular purpose,
          uninterrupted availability, or error-free execution.
        </p>
        <p>
          AI-generated review findings are advisory only and may be incomplete or
          incorrect. Always validate code independently before deploying to
          production environments, and export critical code locally.
        </p>
      </>
    ),
  },
  {
    id: "termination",
    title: "Termination & Contact",
    body: (
      <>
        <p>
          We may suspend or terminate access, revoke API/sandbox execution, or
          close rooms immediately if an account engages in abuse, attempts to
          exploit execution infrastructure, or violates these Terms.
        </p>
        <p>
          For questions, abuse reports, or account deletion requests, contact{" "}
          <a
            href="mailto:codecollab-support@googlegroups.com"
            className="font-mono text-xs font-medium text-[var(--signal-blue)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            codecollab-support@googlegroups.com
          </a>
          .
        </p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalDocumentShell
      title="Terms of Service"
      subtitle="Clear rules covering sandbox usage, intellectual property ownership, free AI review limits, personal BYOK API keys, and platform availability."
      lastUpdated="December 2026"
      activeRoute="terms"
      sections={TERMS_SECTIONS}
    />
  );
}
