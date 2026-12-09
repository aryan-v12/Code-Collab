import type { Metadata } from "next";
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
    <main className="relative flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--ink-primary)]">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-5">
        <ThemeToggle compact />
      </div>
      <Suspense fallback={<AuthCardFallback />}>
        <AuthForm mode="signup" />
      </Suspense>
    </main>
  );
}
