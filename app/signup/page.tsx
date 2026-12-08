import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "Create Account",
};

function AuthCardFallback() {
  return (
    <div className="h-[500px] w-full max-w-[400px] animate-pulse rounded-[10px] border border-[#232329] bg-[#111113]" />
  );
}

export default function SignupPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0A0A0B] px-4 py-12 text-[#F4F4F5]">
      <Suspense fallback={<AuthCardFallback />}>
        <AuthForm mode="signup" />
      </Suspense>
    </main>
  );
}
