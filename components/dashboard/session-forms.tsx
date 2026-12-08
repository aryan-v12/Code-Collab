"use client";

import { useActionState, useState } from "react";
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

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="wb-card p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[#F4F4F5]">
            Create Session
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
            Launch an isolated workspace with a private host-only invite code.
          </p>
        </div>

        {createState.error ? (
          <div
            role="alert"
            className="mb-4 rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs text-[#F43F5E]"
          >
            {createState.error}
          </div>
        ) : null}

        <form action={createAction} className="space-y-4">
          <div>
            <label
              htmlFor="session-title"
              className="mb-1.5 block text-xs font-medium text-[#A1A1AA]"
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
              className="block text-xs font-medium text-[#A1A1AA]"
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
                        ? "border-[#FAFAFA] bg-[#FAFAFA] font-semibold text-[#09090B]"
                        : "border-[#232329] bg-[#18181B] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]"
                    }`}
                  >
                    {lang.label}
                    <span
                      className={`ml-1 ${active ? "text-[#09090B]/70" : "text-[#71717A]"}`}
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
            <h2 className="text-base font-semibold tracking-[-0.015em] text-[#F4F4F5]">
              Join with Invite Code
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
              Enter the invite code shared by your session host.
            </p>
          </div>

          {joinState.error ? (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs text-[#F43F5E]"
            >
              {joinState.error}
            </div>
          ) : null}

          <form
            id="join-session-form"
            action={joinAction}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="session-short-code"
                className="mb-1.5 block text-xs font-medium text-[#A1A1AA]"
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

            <div className="rounded-md border border-[#232329] bg-[#0A0A0B] px-3 py-2.5 text-xs leading-relaxed text-[#71717A]">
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
