export default function DashboardLoading() {
  return (
    <main className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5]">
      <div className="h-14 border-b border-[#232329] bg-[#0A0A0B]" />
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 animate-pulse">
        <div className="h-12 w-72 rounded-md bg-[#111113]" />
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="h-72 rounded-[10px] border border-[#232329] bg-[#111113]" />
          <div className="h-72 rounded-[10px] border border-[#232329] bg-[#111113]" />
        </div>
        <div className="h-44 rounded-[10px] border border-[#232329] bg-[#111113]" />
      </div>
    </main>
  );
}
