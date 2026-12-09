import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionWorkspaceLoader } from "@/components/session/session-workspace-loader";

export const metadata: Metadata = {
  title: "Workspace",
};

function SessionWorkspaceSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <div className="h-12 animate-pulse border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[1fr_320px]">
        <div className="animate-pulse border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] lg:border-b-0 lg:border-r" />
        <div className="animate-pulse bg-[var(--bg-surface)] p-4" />
      </div>
    </div>
  );
}

export default function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <Suspense fallback={<SessionWorkspaceSkeleton />}>
        <SessionWorkspaceLoader params={params} />
      </Suspense>
    </main>
  );
}
