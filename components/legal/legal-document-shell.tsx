import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui/brand-logo";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

interface LegalDocumentShellProps {
  title: string;
  subtitle: string;
  lastUpdated: string;
  activeRoute: "privacy" | "terms";
  sections: LegalSection[];
}

export function LegalDocumentShell({
  title,
  subtitle,
  lastUpdated,
  activeRoute,
  sections,
}: LegalDocumentShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[color-mix(in_srgb,var(--bg-canvas)_92%,transparent)] backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              <BrandMark size={24} />
              <span>CodeCollab</span>
            </Link>
            <span className="h-4 w-px bg-[var(--border-hairline)]" />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] transition duration-150 hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              <ArrowLeftIcon size={14} />
              <span>Back to Home</span>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <nav
              aria-label="Legal documents"
              className="hidden items-center gap-1 text-xs font-medium sm:flex"
            >
              <Link
                href="/privacy"
                className={`rounded-md px-2.5 py-1 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 ${
                  activeRoute === "privacy"
                    ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Privacy
              </Link>
              <Link
                href="/terms"
                className={`rounded-md px-2.5 py-1 transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 ${
                  activeRoute === "terms"
                    ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Terms
              </Link>
            </nav>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="max-w-2xl pb-8">
          <p className="font-mono text-xs text-[var(--ink-muted)]">
            Last Updated: {lastUpdated}
          </p>
          <h1 className="mt-3 text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--ink-primary)]">
            {title}
          </h1>
          <p className="mt-3 max-w-[60ch] text-sm leading-[1.6] text-[var(--ink-secondary)] sm:text-base">
            {subtitle}
          </p>
        </div>

        <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              className="grid gap-3 py-7 sm:grid-cols-[220px_1fr] sm:gap-8"
            >
              <h2 className="font-mono text-xs font-semibold leading-relaxed text-[var(--ink-primary)]">
                <span className="mr-2 tabular-nums text-[var(--ink-muted)]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>{section.title}</span>
              </h2>
              <div className="max-w-[65ch] space-y-3 text-sm leading-[1.6] text-[var(--ink-secondary)]">
                {section.body}
              </div>
            </section>
          ))}
        </div>
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-6">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--ink-muted)] sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark size={18} />
            <span className="font-medium text-[var(--ink-secondary)]">
              CodeCollab
            </span>
            <span>&middot; Collaborative Coding Workbench</span>
          </div>
          <div className="flex items-center gap-5">
            <Link
              href="/privacy"
              className="rounded px-1 py-0.5 transition duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="rounded px-1 py-0.5 transition duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Terms
            </Link>
            <Link
              href="/login"
              prefetch={false}
              className="rounded px-1 py-0.5 transition duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
