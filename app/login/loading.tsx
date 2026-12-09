export default function LoginLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <div className="wb-card h-[440px] w-full max-w-[400px] animate-pulse p-7">
        <div className="h-6 w-28 rounded bg-[var(--bg-subtle)]" />
        <div className="mt-6 h-6 w-24 rounded bg-[var(--bg-subtle)]" />
        <div className="mt-2 h-4 w-52 rounded bg-[var(--bg-subtle)]" />
        <div className="mt-6 h-10 w-full rounded-md bg-[var(--bg-subtle)]" />
        <div className="mt-10 space-y-4">
          <div className="h-10 w-full rounded-md bg-[var(--bg-subtle)]" />
          <div className="h-10 w-full rounded-md bg-[var(--bg-subtle)]" />
          <div className="h-10 w-full rounded-md bg-[var(--bg-subtle)]" />
        </div>
      </div>
    </main>
  );
}
