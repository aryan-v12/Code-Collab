import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardCachedFallback } from "@/components/dashboard/active-sessions-client";
import {
  DashboardActiveSessions,
  DashboardNoticeBanner,
  DashboardUserBar,
} from "@/components/dashboard/dashboard-content";
import { SessionForms } from "@/components/dashboard/session-forms";
import { BrandMark } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export const metadata: Metadata = {
  title: "Dashboard",
};

function UserBarFallback() {
  return (
    <div className="flex items-center gap-2.5 animate-pulse">
      <div className="h-8 w-36 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      <div className="h-8 w-24 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
    </div>
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            prefetch={false}
            className="inline-flex items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            <BrandMark size={24} />
            <span>CodeCollab</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Suspense fallback={<UserBarFallback />}>
              <DashboardUserBar />
            </Suspense>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
            Workspaces
          </h1>
          <p className="mt-1 text-sm leading-[1.6] text-[var(--ink-secondary)]">
            Create a private collaborative room or enter a host invite code to
            join an active session.
          </p>
        </div>

        <Suspense fallback={null}>
          <DashboardNoticeBanner searchParams={searchParams} />
        </Suspense>

        <SessionForms />

        <Suspense fallback={<DashboardCachedFallback />}>
          <DashboardActiveSessions />
        </Suspense>
      </div>
    </main>
  );
}
