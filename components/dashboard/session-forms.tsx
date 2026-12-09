"use client";

import { useActionState, useEffect, useState } from "react";
import {
  createSessionAction,
  joinSessionAction,
  type SessionActionState,
} from "@/app/dashboard/actions";
import {
  ArrowRightIcon,
  LoaderCircleIcon,
  PlusIcon,
} from "@/components/ui/icons";
import {
  startRouteProgress,
  stopRouteProgress,
} from "@/components/ui/route-progress-bar";
import {
  SESSION_LANGUAGES,
  type SessionLanguage,
} from "@/lib/supabase/database.types";

const initialState: SessionActionState = { error: null };

export function SessionForms() {
  const [selectedLanguage, setSelectedLanguage] =
    useState<SessionLanguage>("javascript");
  const [createState, createAction, isCreating] = useActionState(
    createSessionAction,
    initialState
  );
  const [joinState, joinAction, isJoining] = useActionState(
    joinSessionAction,
    initialState
  );

  useEffect(() => {
    if (!isCreating && !isJoining && (createState.error || joinState.error)) {
      stopRouteProgress();
    }
  }, [createState.error, isCreating, isJoining, joinState.error]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="wb-card p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            Create Session
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
            Launch an isolated workspace with a private host-only invite code.
          </p>
        </div>

        {createState.error ? (
          <div
            role="alert"
            className="mb-4 rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs text-[var(--signal-crimson)]"
          >
            {createState.error}
          </div>
        ) : null}

        <form
          action={createAction}
          onSubmit={() => startRouteProgress()}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="session-title"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]"
            >
              Session title
            </label>
            <input
              id="session-title"
              name="title"
              type="text"
              required
              maxLength={120}
              disabled={isCreating}
              placeholder="e.g. Binary Search Mock or PR #42 Pairing"
              className="wb-input"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="session-language"
              className="block text-xs font-medium text-[var(--ink-secondary)]"
            >
              Language
            </label>

            <div className="flex flex-wrap gap-1.5">
              {SESSION_LANGUAGES.map((lang) => {
                const active = selectedLanguage === lang.value;
                return (
                  <button
                    key={lang.value}
                    type="button"
                    disabled={isCreating}
                    onClick={() => setSelectedLanguage(lang.value)}
                    className={`rounded-md border px-2.5 py-1.5 font-mono text-[11px] transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
                      active
                        ? "border-[var(--cta-bg)] bg-[var(--cta-bg)] font-semibold text-[var(--cta-fg)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {lang.label}
                    <span
                      className={`ml-1 ${active ? "opacity-75" : "text-[var(--ink-muted)]"}`}
                    >
                      {lang.extension}
                    </span>
                  </button>
                );
              })}
            </div>

            <select
              id="session-language"
              name="language"
              value={selectedLanguage}
              disabled={isCreating}
              onChange={(e) =>
                setSelectedLanguage(e.target.value as SessionLanguage)
              }
              className="wb-input font-mono text-xs"
            >
              {SESSION_LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label} ({lang.extension})
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={isCreating}
            className="wb-btn-primary h-10 w-full px-4 text-sm"
          >
            {isCreating ? (
              <>
                <LoaderCircleIcon size={16} className="animate-spin" />
                <span>Creating session...</span>
              </>
            ) : (
              <>
                <PlusIcon size={16} />
                <span>Create &amp; Open Workspace</span>
              </>
            )}
          </button>
        </form>
      </section>

      <section className="wb-card flex flex-col justify-between p-6">
        <div>
          <div className="mb-5">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Join with Invite Code
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Enter the invite code shared by your session host.
            </p>
          </div>

          {joinState.error ? (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs text-[var(--signal-crimson)]"
            >
              {joinState.error}
            </div>
          ) : null}

          <form
            id="join-session-form"
            action={joinAction}
            onSubmit={() => startRouteProgress()}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="session-short-code"
                className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Host Invite Code
              </label>
              <input
                id="session-short-code"
                name="shortCode"
                type="text"
                required
                disabled={isJoining}
                placeholder="e.g. cc-k8m4p2x9"
                className="wb-input font-mono"
              />
            </div>

            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              Only active rooms accept new collaborators. Sessions terminated by
              the host reject further joins.
            </div>

            <button
              type="submit"
              disabled={isJoining}
              className="wb-btn-secondary h-10 w-full px-4 text-sm"
            >
              {isJoining ? (
                <>
                  <LoaderCircleIcon size={16} className="animate-spin" />
                  <span>Joining session...</span>
                </>
              ) : (
                <>
                  <span>Join Session</span>
                  <ArrowRightIcon size={16} />
                </>
              )}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
