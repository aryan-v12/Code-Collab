"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { CopyCodeButton } from "@/components/session/copy-code-button";
import { createClient } from "@/lib/supabase/client";
import {
  ensureClientProfileOrSignOut,
  isSignOutInProgress,
  redirectToLoginOnce,
} from "@/lib/supabase/client-session-guard";
import {
  SESSION_LANGUAGES,
  type SessionLanguage,
} from "@/lib/supabase/database.types";

export interface DashboardSessionItem {
  id: string;
  title: string;
  language: SessionLanguage;
  role: "host" | "editor" | "viewer";
  isHost: boolean;
  shortCode: string | null;
}

const LANGUAGE_LABEL_MAP = new Map(
  SESSION_LANGUAGES.map((item) => [item.value, item.label])
);

const STORAGE_KEY_PREFIX = "codecollab-dashboard-sessions-v1:";
const CACHE_UPDATE_EVENT = "codecollab-dashboard-cache-updated";

let memoryCache: { userId: string; sessions: DashboardSessionItem[] } | null =
  null;
let lastAppliedServerRenderId: string | null = null;

function getStorageKey(userId: string): string {
  return `${STORAGE_KEY_PREFIX}${userId}`;
}

export function clearDashboardSessionsCache() {
  memoryCache = null;
  lastAppliedServerRenderId = null;
  if (typeof window !== "undefined") {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith(STORAGE_KEY_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        window.sessionStorage.removeItem(key);
      }
      window.dispatchEvent(new Event(CACHE_UPDATE_EVENT));
    } catch {
      // Ignore storage errors
    }
  }
}

export function writeDashboardSessionsCache(
  userId: string,
  sessions: DashboardSessionItem[]
) {
  memoryCache = { userId, sessions };
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(
        getStorageKey(userId),
        JSON.stringify(sessions)
      );
      window.dispatchEvent(new Event(CACHE_UPDATE_EVENT));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
}

export function upsertSessionInDashboardCache(
  userId: string,
  item: DashboardSessionItem
) {
  const current = readDashboardSessionsCache(userId) ?? [];
  const next = [item, ...current.filter((existing) => existing.id !== item.id)].slice(
    0,
    12
  );
  writeDashboardSessionsCache(userId, next);
}

export function removeSessionFromDashboardCache(
  userId: string,
  sessionId: string
) {
  const current = readDashboardSessionsCache(userId);
  if (!current) return;
  const next = current.filter((item) => item.id !== sessionId);
  writeDashboardSessionsCache(userId, next);
}

export function readDashboardSessionsCache(
  userId?: string
): DashboardSessionItem[] | null {
  if (memoryCache && (!userId || memoryCache.userId === userId)) {
    return memoryCache.sessions;
  }
  if (typeof window === "undefined") {
    return null;
  }
  try {
    if (userId) {
      const raw = window.sessionStorage.getItem(getStorageKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as DashboardSessionItem[];
      if (Array.isArray(parsed)) {
        memoryCache = { userId, sessions: parsed };
        return parsed;
      }
      return null;
    }

    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(STORAGE_KEY_PREFIX)) {
        const raw = window.sessionStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as DashboardSessionItem[];
        if (Array.isArray(parsed)) {
          const cachedUserId = key.slice(STORAGE_KEY_PREFIX.length);
          memoryCache = { userId: cachedUserId, sessions: parsed };
          return parsed;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function subscribeCache(onChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener(CACHE_UPDATE_EVENT, onChange);
  return () => {
    window.removeEventListener(CACHE_UPDATE_EVENT, onChange);
  };
}

function renderSessionRows(sessions: DashboardSessionItem[]) {
  return (
    <section className="wb-card p-6">
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
        <div>
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
            Your Active Sessions
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Resume active rooms you host or joined.
          </p>
        </div>
        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
          {sessions.length} active
        </span>
      </div>

      {sessions.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-8 text-center text-sm text-[var(--ink-muted)]">
          No active sessions yet. Create a room on the left or join using a host
          invite code on the right.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)]">
          {sessions.map((session) => (
            <li
              key={session.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/session/${encodeURIComponent(session.id)}`}
                    prefetch={false}
                    className="truncate rounded text-sm font-medium text-[var(--ink-primary)] transition duration-150 hover:text-[var(--signal-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
                  >
                    {session.title}
                  </Link>
                  <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                    {LANGUAGE_LABEL_MAP.get(session.language) ??
                      session.language}
                  </span>
                  <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] capitalize text-[var(--ink-muted)]">
                    {session.role}
                  </span>
                </div>
                {session.isHost && session.shortCode ? (
                  <p className="mt-1 font-mono text-xs text-[var(--ink-muted)]">
                    Invite Code:{" "}
                    <span className="text-[var(--signal-emerald)]">
                      {session.shortCode}
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                {session.isHost && session.shortCode ? (
                  <CopyCodeButton code={session.shortCode} />
                ) : null}
                <Link
                  href={`/session/${encodeURIComponent(session.id)}`}
                  prefetch={false}
                  className="wb-btn-primary h-8 px-3.5 text-xs"
                >
                  Open
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Rendered inside <Suspense> while fresh server session data streams in,
 * immediately showing stale-while-revalidate sessions from sessionStorage if available.
 */
export function DashboardCachedFallback() {
  const cached = useSyncExternalStore(
    subscribeCache,
    () => readDashboardSessionsCache(),
    () => null
  );

  if (cached !== null) {
    return renderSessionRows(cached);
  }

  return (
    <div className="wb-card h-44 animate-pulse p-6">
      <div className="h-5 w-40 rounded bg-[var(--bg-subtle)]" />
      <div className="mt-4 h-16 rounded bg-[var(--bg-subtle)]" />
    </div>
  );
}

export function ActiveSessionsClient({
  userId,
  initialSessions,
  renderId,
}: {
  userId: string;
  initialSessions: DashboardSessionItem[];
  renderId: string;
}) {
  const sessions = useSyncExternalStore(
    subscribeCache,
    () => readDashboardSessionsCache(userId) ?? initialSessions,
    () => initialSessions
  );

  const stoppedRef = useRef(false);

  const revalidateSessions = useCallback(async () => {
    if (stoppedRef.current || isSignOutInProgress()) {
      return;
    }

    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session || stoppedRef.current || isSignOutInProgress()) {
        stoppedRef.current = true;
        clearDashboardSessionsCache();
        if (!session && !isSignOutInProgress()) {
          redirectToLoginOnce("replace");
        }
        return;
      }

      const [
        { data: profile, error: profileError },
        { data: participations },
        { data: hostCodes },
      ] = await Promise.all([
        supabase.from("profiles").select("id").eq("id", userId).maybeSingle(),
        supabase
          .from("session_participants")
          .select(
            "role, joined_at, sessions(id, title, language, host_id, is_active, last_activity_at)"
          )
          .eq("user_id", userId)
          .order("joined_at", { ascending: false })
          .limit(12),
        supabase.rpc("get_host_invite_codes", { p_session_ids: null }),
      ]);

      if (stoppedRef.current || isSignOutInProgress()) {
        return;
      }

      if (!profileError && !profile) {
        const recovered = await ensureClientProfileOrSignOut(supabase);
        if (!recovered) {
          stoppedRef.current = true;
          clearDashboardSessionsCache();
          return;
        }
      }

      if (!participations) return;

      const hostCodeMap = new Map<string, string>();
      for (const row of hostCodes ?? []) {
        hostCodeMap.set(row.session_id, row.short_code);
      }

      const fresh: DashboardSessionItem[] = participations
        .map((entry) => {
          const session = Array.isArray(entry.sessions)
            ? entry.sessions[0]
            : entry.sessions;
          if (!session || !session.is_active) {
            return null;
          }
          const isHost = session.host_id === userId;
          return {
            id: session.id,
            title: session.title,
            language: session.language,
            role: entry.role,
            isHost,
            shortCode: isHost ? hostCodeMap.get(session.id) ?? null : null,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (!stoppedRef.current && !isSignOutInProgress()) {
        writeDashboardSessionsCache(userId, fresh);
      }
    } catch {
      // Keep current list on transient offline error
    }
  }, [userId]);

  useEffect(() => {
    stoppedRef.current = false;
    const supabase = createClient();

    const handlePageShow = () => {
      if (!stoppedRef.current && !isSignOutInProgress()) {
        void revalidateSessions();
      }
    };

    const handleFocus = () => {
      if (!stoppedRef.current && !isSignOutInProgress()) {
        void revalidateSessions();
      }
    };

    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("focus", handleFocus);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        stoppedRef.current = true;
        window.removeEventListener("pageshow", handlePageShow);
        window.removeEventListener("focus", handleFocus);
        clearDashboardSessionsCache();
        if (!isSignOutInProgress()) {
          redirectToLoginOnce("assign");
        }
      }
    });

    if (lastAppliedServerRenderId !== renderId) {
      lastAppliedServerRenderId = renderId;
      writeDashboardSessionsCache(userId, initialSessions);
    }
    void revalidateSessions();

    return () => {
      stoppedRef.current = true;
      subscription.unsubscribe();
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("focus", handleFocus);
    };
  }, [initialSessions, renderId, revalidateSessions, userId]);

  return renderSessionRows(sessions);
}
