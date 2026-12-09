export default function DashboardLoading() {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <div className="h-14 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]" />
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 animate-pulse">
        <div className="h-12 w-72 rounded-md bg-[var(--bg-surface)]" />
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="h-72 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
          <div className="h-72 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
        </div>
        <div className="h-44 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      </div>
    </main>
  );
}
