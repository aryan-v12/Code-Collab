"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { clearDashboardSessionsCache } from "@/components/dashboard/active-sessions-client";
import { BrandMark } from "@/components/ui/brand-logo";
import { LoaderCircleIcon } from "@/components/ui/icons";
import { startRouteProgress } from "@/components/ui/route-progress-bar";
import { createClient } from "@/lib/supabase/client";
import { sanitizeRedirectPath } from "@/lib/supabase/middleware";

interface AuthFormProps {
  mode: "login" | "signup";
}

function formatAuthError(err: {
  message: string;
  code?: string;
  status?: number;
}): string {
  if (
    err.code === "over_email_send_rate_limit" ||
    err.status === 429 ||
    err.message.toLowerCase().includes("rate limit")
  ) {
    return "Email rate limit reached. Wait before retrying, or continue with Google sign-in.";
  }
  if (err.code === "email_not_confirmed") {
    return "Your email is not confirmed yet. Open the confirmation link sent to your inbox, then sign in.";
  }
  return err.message;
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeRedirectPath(searchParams.get("next"));
  const urlError = searchParams.get("error");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(urlError);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const isSignup = mode === "signup";
  const busy = loading || googleLoading;

  useEffect(() => {
    clearDashboardSessionsCache();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    let navigating = false;

    try {
      const supabase = createClient();

      if (isSignup) {
        const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: callbackUrl,
            data: {
              full_name: fullName.trim() || undefined,
            },
          },
        });

        if (signUpError) {
          setError(formatAuthError(signUpError));
          return;
        }

        if (data.session) {
          clearDashboardSessionsCache();
          navigating = true;
          startRouteProgress();
          router.push(nextPath);
          return;
        }

        setNotice(
          "Account created. Check your inbox for the confirmation link, then sign in."
        );
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) {
          setError(formatAuthError(signInError));
          return;
        }

        clearDashboardSessionsCache();
        navigating = true;
        startRouteProgress();
        router.push(nextPath);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to authenticate right now."
      );
    } finally {
      if (!navigating) {
        setLoading(false);
      }
    }
  }

  async function handleGoogleOAuth() {
    if (busy) return;
    setError(null);
    setNotice(null);
    setGoogleLoading(true);
    clearDashboardSessionsCache();
    startRouteProgress();

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });

      if (oauthError) {
        setError(oauthError.message);
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Google sign-in failed to start."
      );
      setGoogleLoading(false);
    }
  }

  const alternateHref =
    nextPath !== "/dashboard"
      ? `${isSignup ? "/login" : "/signup"}?next=${encodeURIComponent(nextPath)}`
      : isSignup
        ? "/login"
        : "/signup";

  return (
    <div className="wb-card w-full max-w-[400px] p-6 sm:p-7">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-md text-sm font-semibold tracking-tight text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
        >
          <BrandMark size={24} />
          <span>CodeCollab</span>
        </Link>
        <h1 className="mt-5 text-xl font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
          {isSignup ? "Create account" : "Sign in"}
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          {isSignup
            ? "Open collaborative rooms with AI code review."
            : "Continue to your collaborative workspace."}
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs leading-relaxed text-[var(--signal-crimson)]"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="mb-4 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-2 text-xs leading-relaxed text-[var(--signal-emerald)]"
        >
          {notice}
        </div>
      ) : null}

      <button
        type="button"
        onClick={handleGoogleOAuth}
        disabled={busy}
        className="wb-btn-secondary h-10 w-full px-4 text-sm"
      >
        {googleLoading ? (
          <LoaderCircleIcon size={16} className="animate-spin text-[var(--ink-secondary)]" />
        ) : (
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.25 0-6.01-2.19-6.995-5.14H1.01v3.14C3.03 21.18 7.21 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.005 14.03A7.22 7.22 0 0 1 4.62 12c0-.7.13-1.38.385-2.03V6.83H1.01A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.01 5.17l3.995-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.075 1.19 15.295 0 12 0 7.21 0 3.03 2.82 1.01 6.83l3.995 3.14C5.99 6.94 8.75 4.75 12 4.75Z"
            />
          </svg>
        )}
        <span>
          {googleLoading ? "Connecting..." : "Continue with Google"}
        </span>
      </button>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
        <span className="text-[11px] font-medium text-[var(--ink-muted)]">or</span>
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {isSignup ? (
          <div>
            <label
              htmlFor="full-name"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]"
            >
              Full name
            </label>
            <input
              id="full-name"
              name="fullName"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={busy}
              placeholder="Ada Lovelace"
              className="wb-input"
            />
          </div>
        ) : null}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]"
          >
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            placeholder="you@example.com"
            className="wb-input"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            placeholder="At least 6 characters"
            className="wb-input"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="wb-btn-primary h-10 w-full px-4 text-sm"
        >
          {loading ? (
            <>
              <LoaderCircleIcon size={16} className="animate-spin" />
              <span>{isSignup ? "Creating..." : "Signing in..."}</span>
            </>
          ) : isSignup ? (
            "Create Account"
          ) : (
            "Sign In"
          )}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-[var(--ink-secondary)]">
        {isSignup ? "Already have an account?" : "Need an account?"}{" "}
        <Link
          href={alternateHref}
          prefetch={false}
          className="rounded font-medium text-[var(--signal-blue)] transition duration-150 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
        >
          {isSignup ? "Sign in" : "Create account"}
        </Link>
      </p>
    </div>
  );
}
