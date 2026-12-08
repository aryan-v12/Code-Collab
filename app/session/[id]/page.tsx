import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionWorkspaceLoader } from "@/components/session/session-workspace-loader";

export const metadata: Metadata = {
  title: "Workspace",
};

function SessionWorkspaceSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0A0A0B] text-[#F4F4F5]">
      <div className="h-12 animate-pulse border-b border-[#232329] bg-[#111113]" />
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[1fr_320px]">
        <div className="animate-pulse border-b border-[#232329] bg-[#0A0A0B] lg:border-b-0 lg:border-r" />
        <div className="animate-pulse bg-[#111113] p-4" />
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
    <main className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5]">
      <Suspense fallback={<SessionWorkspaceSkeleton />}>
        <SessionWorkspaceLoader params={params} />
      </Suspense>
    </main>
  );
}
