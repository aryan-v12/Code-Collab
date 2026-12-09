import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export const metadata: Metadata = {
  title: "Create Account",
};

function AuthCardFallback() {
  return (
    <div className="h-[500px] w-full max-w-[400px] animate-pulse rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
  );
}

export default function SignupPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--ink-primary)]">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-5">
        <ThemeToggle compact />
      </div>
      <Suspense fallback={<AuthCardFallback />}>
        <AuthForm mode="signup" />
      </Suspense>
      <footer className="mt-5 flex items-center gap-3 text-xs text-[var(--ink-muted)]">
        <Link
          href="/privacy"
          className="rounded px-1 py-0.5 transition duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
        >
          Privacy
        </Link>
        <span aria-hidden="true">&middot;</span>
        <Link
          href="/terms"
          className="rounded px-1 py-0.5 transition duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
        >
          Terms
        </Link>
      </footer>
    </main>
  );
}
