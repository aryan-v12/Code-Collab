"use client";

import { useState, useSyncExternalStore } from "react";
import {
  ExternalLinkIcon,
  KeyRoundIcon,
  LoaderCircleIcon,
  SparklesIcon,
} from "@/components/ui/icons";
import type {
  AiQuotaStatus,
  AiReviewItem,
  AiReviewResult,
  AiReviewSeverity,
  SelectedCodeRange,
} from "@/lib/sessions/editor-types";
import { exceedsMaxCodeBytes } from "@/lib/sessions/validation";
import { signOutDeletedUserAndRedirect } from "@/lib/supabase/client-session-guard";
import type { SessionLanguage } from "@/lib/supabase/database.types";

const USER_GEMINI_KEY_STORAGE = "codecollab_user_gemini_api_key";
const USER_GEMINI_KEY_EVENT = "codecollab-gemini-key-changed";

function subscribeToPersonalKey(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === USER_GEMINI_KEY_STORAGE) {
      onStoreChange();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(USER_GEMINI_KEY_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(USER_GEMINI_KEY_EVENT, onStoreChange);
  };
}

function getPersonalKeySnapshot(): string {
  try {
    return window.localStorage.getItem(USER_GEMINI_KEY_STORAGE)?.trim() ?? "";
  } catch {
    return "";
  }
}

function getPersonalKeyServerSnapshot(): string {
  return "";
}

interface AiReviewPanelProps {
  sessionId: string;
  language: SessionLanguage;
  quota: AiQuotaStatus;
  onQuotaChange: (quota: AiQuotaStatus) => void;
  getFullCode: () => string;
  getSelectedCode: () => SelectedCodeRange | null;
  onJumpToLine: (line: number) => void;
  onActivity: () => void;
  disabled?: boolean;
}

const SEVERITY_STYLES: Record<AiReviewSeverity, string> = {
  high: "border-[#F43F5E]/35 bg-[#F43F5E]/10 text-[var(--signal-crimson)]",
  medium: "border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[var(--signal-amber)]",
  low: "border-[#3B82F6]/35 bg-[#3B82F6]/10 text-[var(--signal-blue)]",
};

function ReviewSection({
  title,
  emptyLabel,
  items,
  accentClass,
  onJumpToLine,
}: {
  title: string;
  emptyLabel: string;
  items: AiReviewItem[];
  accentClass: string;
  onJumpToLine: (line: number) => void;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className={`text-xs font-semibold ${accentClass}`}>{title}</h3>
        <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--ink-secondary)]">
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] text-[var(--ink-muted)]">
          {emptyLabel}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, idx) => (
            <li
              key={`${title}-${item.line}-${idx}`}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-xs transition duration-150 hover:border-[var(--border-strong)]"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToLine(item.line)}
                  className="inline-flex items-center rounded border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[var(--signal-blue)] transition duration-150 hover:border-[#3B82F6]/60 hover:bg-[#3B82F6]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
                  title={`Jump to line ${item.line}`}
                >
                  Line {item.line}
                </button>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${SEVERITY_STYLES[item.severity]}`}
                >
                  {item.severity}
                </span>
              </div>
              <p className="mt-2 font-medium text-[var(--ink-primary)]">{item.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                {item.explanation}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AiReviewPanel({
  sessionId,
  language,
  quota,
  onQuotaChange,
  getFullCode,
  getSelectedCode,
  onJumpToLine,
  onActivity,
  disabled = false,
}: AiReviewPanelProps) {
  const [isReviewing, setIsReviewing] = useState(false);
  const [lastMode, setLastMode] = useState<"file" | "selection" | null>(null);
  const [result, setResult] = useState<AiReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const personalKey = useSyncExternalStore(
    subscribeToPersonalKey,
    getPersonalKeySnapshot,
    getPersonalKeyServerSnapshot
  );
  const [keyDraft, setKeyDraft] = useState("");
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [upstreamPoolBusy, setUpstreamPoolBusy] = useState(false);

  const hasPersonalKey = personalKey.length > 0;
  const isLimitReached = quota.remainingQuota <= 0;
  const needsByokPrompt = !hasPersonalKey && (isLimitReached || upstreamPoolBusy);
  const reviewBlockedByQuota = isLimitReached && !hasPersonalKey;

  function handleSavePersonalKey() {
    const trimmed = keyDraft.trim();
    if (!trimmed) {
      setError("Paste a valid Gemini API key from Google AI Studio.");
      return;
    }

    try {
      window.localStorage.setItem(USER_GEMINI_KEY_STORAGE, trimmed);
      window.dispatchEvent(new Event(USER_GEMINI_KEY_EVENT));
    } catch {
      // Proceed cleanly even if storage write is blocked
    }

    setKeyDraft("");
    setShowKeyForm(false);
    setUpstreamPoolBusy(false);
    setError(null);
  }

  function handleClearPersonalKey() {
    try {
      window.localStorage.removeItem(USER_GEMINI_KEY_STORAGE);
      window.dispatchEvent(new Event(USER_GEMINI_KEY_EVENT));
    } catch {
      // Ignore storage cleanup errors
    }
    setKeyDraft("");
    setError(null);
  }

  async function triggerReview(mode: "file" | "selection") {
    if (disabled || isReviewing || reviewBlockedByQuota) {
      return;
    }

    onActivity();
    setError(null);

    let codeToReview = "";
    let selectionStartLine: number | undefined;
    let selectionEndLine: number | undefined;

    if (mode === "selection") {
      const selected = getSelectedCode();
      if (!selected) {
        setError("Select lines in the editor first to review a selection.");
        return;
      }
      codeToReview = selected.text;
      selectionStartLine = selected.startLine;
      selectionEndLine = selected.endLine;
    } else {
      codeToReview = getFullCode();
      if (!codeToReview.trim()) {
        setError("Write some code in the editor before running AI Review.");
        return;
      }
    }

    if (exceedsMaxCodeBytes(codeToReview)) {
      setError("Code exceeds the maximum review limit of 25 KB.");
      return;
    }

    setIsReviewing(true);
    setLastMode(mode);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (hasPersonalKey) {
        headers["x-user-gemini-key"] = personalKey;
      }

      const response = await fetch("/api/review-code", {
        method: "POST",
        headers,
        body: JSON.stringify({
          sessionId,
          language,
          mode,
          code: codeToReview,
          selectionStartLine,
          selectionEndLine,
        }),
      });

      if (response.status === 401) {
        await signOutDeletedUserAndRedirect();
        return;
      }

      const payload = (await response.json()) as Partial<AiReviewResult> & {
        error?: string;
        daily_limit?: number;
        reset_at?: string;
        byok_required?: boolean;
        upstream_rate_limited?: boolean;
        invalid_byok_key?: boolean;
      };

      if (!hasPersonalKey && typeof payload.remaining_quota === "number") {
        const nextRemaining = Math.max(0, payload.remaining_quota);
        const dailyLimit = payload.daily_limit ?? quota.dailyLimit;
        onQuotaChange({
          usedToday: Math.max(0, dailyLimit - nextRemaining),
          remainingQuota: nextRemaining,
          dailyLimit,
          resetAt: payload.reset_at ?? quota.resetAt,
        });
      }

      if (response.status === 429) {
        if (
          !hasPersonalKey ||
          payload.byok_required ||
          payload.upstream_rate_limited
        ) {
          setUpstreamPoolBusy(true);
          setShowKeyForm(true);
        }
        setError(
          payload.error ||
            "Daily free review limit reached (5/5). Add your own Gemini API key to continue."
        );
        return;
      }

      if (!response.ok) {
        if (payload.invalid_byok_key) {
          setShowKeyForm(true);
        }
        setError(payload.error || "Unable to complete AI review.");
        return;
      }

      setUpstreamPoolBusy(false);
      setResult({
        bugs: Array.isArray(payload.bugs) ? payload.bugs : [],
        suggestions: Array.isArray(payload.suggestions)
          ? payload.suggestions
          : [],
        best_practices: Array.isArray(payload.best_practices)
          ? payload.best_practices
          : [],
        summary:
          typeof payload.summary === "string"
            ? payload.summary
            : "Review complete.",
        remaining_quota:
          typeof payload.remaining_quota === "number"
            ? payload.remaining_quota
            : null,
        byok: Boolean(payload.byok),
        model: typeof payload.model === "string" ? payload.model : undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reach AI review service."
      );
    } finally {
      setIsReviewing(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-surface)]">
      <div className="shrink-0 space-y-2.5 border-b border-[var(--border-hairline)] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
            <SparklesIcon size={14} className="text-[var(--signal-blue)]" />
            <span>Gemini AI</span>
          </span>
          <span
            data-testid="ai-quota-badge"
            className={`rounded border px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
              hasPersonalKey
                ? "border-[#3B82F6]/35 bg-[#3B82F6]/10 text-[var(--signal-blue)]"
                : isLimitReached
                  ? "border-[#F43F5E]/35 bg-[#F43F5E]/10 text-[var(--signal-crimson)]"
                  : "border-[#10B981]/30 bg-[#10B981]/10 text-[var(--signal-emerald)]"
            }`}
          >
            {hasPersonalKey
              ? "Unlimited (Your Key)"
              : `${quota.remainingQuota}/${quota.dailyLimit} free reviews left today`}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void triggerReview("file")}
            disabled={disabled || isReviewing || reviewBlockedByQuota}
            className="wb-btn-primary h-8 px-2.5 text-xs"
          >
            {isReviewing && lastMode === "file" ? (
              <>
                <LoaderCircleIcon size={13} className="animate-spin" />
                <span>Reviewing...</span>
              </>
            ) : (
              "Review File"
            )}
          </button>
          <button
            type="button"
            onClick={() => void triggerReview("selection")}
            disabled={disabled || isReviewing || reviewBlockedByQuota}
            className="wb-btn-secondary h-8 px-2.5 text-xs"
          >
            {isReviewing && lastMode === "selection" ? (
              <>
                <LoaderCircleIcon size={13} className="animate-spin" />
                <span>Reviewing...</span>
              </>
            ) : (
              "Review Selection"
            )}
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px]">
          {hasPersonalKey ? (
            <>
              <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
                <KeyRoundIcon size={12} className="text-[var(--signal-emerald)]" />
                <span>Using browser key (saved locally)</span>
              </span>
              <button
                type="button"
                onClick={handleClearPersonalKey}
                className="rounded px-1 py-0.5 font-medium text-[var(--signal-crimson)] transition duration-150 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/40"
              >
                Clear Key
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setShowKeyForm((prev) => !prev)}
              className="rounded px-0.5 text-[var(--ink-secondary)] underline-offset-2 transition duration-150 hover:text-[var(--ink-primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            >
              {showKeyForm
                ? "Hide personal key settings"
                : "Use your own Gemini API key"}
            </button>
          )}
        </div>

        {needsByokPrompt || showKeyForm ? (
          <div
            data-testid="byok-key-card"
            className="space-y-2 rounded-md border border-[#F59E0B]/35 bg-[var(--bg-subtle)] p-2.5 text-[11px]"
          >
            <p className="font-medium leading-relaxed text-[var(--signal-amber)]">
              {needsByokPrompt
                ? "Free daily limit reached — add your own free Google AI Studio API key for unlimited reviews"
                : "Use your personal Google AI Studio key for unlimited reviews (stored only in your browser)."}
            </p>
            <div className="flex gap-1.5">
              <input
                type="password"
                aria-label="Personal Gemini API Key"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="AIza..."
                className="wb-input h-8 min-w-0 flex-1 px-2.5 font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={handleSavePersonalKey}
                className="wb-btn-primary h-8 shrink-0 px-2.5 text-[11px]"
              >
                Save Key
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded font-medium text-[var(--signal-blue)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
              >
                <span>Get free API key at Google AI Studio</span>
                <ExternalLinkIcon size={11} />
              </a>
              {hasPersonalKey ? (
                <button
                  type="button"
                  onClick={handleClearPersonalKey}
                  className="rounded px-1 font-medium text-[var(--signal-crimson)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/40"
                >
                  Clear Key
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {error && !needsByokPrompt ? (
          <div
            role="alert"
            className="rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-2.5 py-2 text-[11px] text-[var(--signal-crimson)]"
          >
            {error}
          </div>
        ) : null}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {!result ? (
          <div className="rounded-md border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-center text-xs leading-relaxed text-[var(--ink-muted)]">
            Click <span className="text-[var(--ink-primary)]">Review File</span> or highlight
            lines and click{" "}
            <span className="text-[var(--ink-primary)]">Review Selection</span> for
            structured AI feedback.
          </div>
        ) : (
          <>
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--ink-primary)]">Summary</p>
                {result.model ? (
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    {result.model}
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {result.summary}
              </p>
            </div>

            <ReviewSection
              title="Bugs"
              emptyLabel="No critical bugs spotted."
              items={result.bugs}
              accentClass="text-[var(--signal-crimson)]"
              onJumpToLine={onJumpToLine}
            />

            <ReviewSection
              title="Suggestions"
              emptyLabel="No refactoring suggestions."
              items={result.suggestions}
              accentClass="text-[var(--signal-amber)]"
              onJumpToLine={onJumpToLine}
            />

            <ReviewSection
              title="Best Practices"
              emptyLabel="Looks idiomatic and clean."
              items={result.best_practices}
              accentClass="text-[var(--signal-emerald)]"
              onJumpToLine={onJumpToLine}
            />
          </>
        )}
      </div>
    </div>
  );
}
