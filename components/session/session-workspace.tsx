"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invalidateDashboardCacheAction } from "@/app/dashboard/actions";
import {
  removeSessionFromDashboardCache,
  upsertSessionInDashboardCache,
} from "@/components/dashboard/active-sessions-client";
import { AiReviewPanel } from "@/components/session/ai-review-panel";
import { CopyCodeButton } from "@/components/session/copy-code-button";
import { OutputTerminal } from "@/components/session/output-terminal";
import { SessionChat } from "@/components/session/session-chat";
import {
  ArrowLeftIcon,
  DownloadIcon,
  LoaderCircleIcon,
  PanelRightIcon,
  PlayIcon,
  Redo2Icon,
  SaveIcon,
  TerminalIcon,
  Undo2Icon,
} from "@/components/ui/icons";
import { startRouteProgress } from "@/components/ui/route-progress-bar";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import type {
  AiQuotaStatus,
  AwarenessUpdatePayload,
  ChatMessageBroadcastPayload,
  CodeRunResult,
  CollaborativeEditorHandle,
  EditorRealtimeHandlers,
  LanguageChangedPayload,
  SessionChatMessage,
  SessionParticipantItem,
  SessionSnapshotData,
  YjsSyncRequestPayload,
  YjsSyncResponsePayload,
  YjsUpdatePayload,
} from "@/lib/sessions/editor-types";
import { createClient } from "@/lib/supabase/client";
import {
  clearDashboardSessionStorage,
  ensureClientProfileOrSignOut,
  isSignOutInProgress,
  redirectToLoginOnce,
  signOutDeletedUserAndRedirect,
} from "@/lib/supabase/client-session-guard";
import {
  SESSION_LANGUAGES,
  isSessionLanguage,
  type SessionLanguage,
} from "@/lib/supabase/database.types";

const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

const CollaborativeEditor = dynamic(
  () =>
    import("@/components/session/collaborative-editor").then(
      (mod) => mod.CollaborativeEditor
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-[420px] flex-1 items-center justify-center bg-[var(--bg-canvas)] font-mono text-xs text-[var(--ink-muted)]">
        Loading Monaco + Yjs collaborative editor...
      </div>
    ),
  }
);

const VoiceCallBar = dynamic(
  () =>
    import("@/components/session/voice-call-bar").then(
      (mod) => mod.VoiceCallBar
    ),
  {
    ssr: false,
    loading: () => (
      <footer className="flex h-10 shrink-0 items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs text-[var(--ink-muted)]">
        <span>Loading audio voice bar...</span>
      </footer>
    ),
  }
);

const LANGUAGE_INFO_MAP = new Map(
  SESSION_LANGUAGES.map((item) => [item.value, item])
);

function buildExportFilename(title: string, extension: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${slug || "main"}${extension}`;
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    }),
  ]);
}

interface SessionWorkspaceProps {
  session: {
    id: string;
    title: string;
    language: SessionLanguage;
  };
  isHost: boolean;
  inviteCode: string | null;
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarUrl: string | null;
  initialParticipants: SessionParticipantItem[];
  initialSnapshot: SessionSnapshotData;
  initialMessages: SessionChatMessage[];
  initialQuota: AiQuotaStatus;
}

export function SessionWorkspace({
  session,
  isHost,
  inviteCode,
  currentUserId,
  currentUserName,
  currentUserAvatarUrl,
  initialParticipants,
  initialSnapshot,
  initialMessages,
  initialQuota,
}: SessionWorkspaceProps) {
  const router = useRouter();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const pendingChannelCleanupRef = useRef<Promise<unknown> | null>(null);
  const isChannelSubscribedRef = useRef(false);
  const realtimeHandlersRef = useRef<EditorRealtimeHandlers | null>(null);
  const editorHandleRef = useRef<CollaborativeEditorHandle | null>(null);
  const redirectTimerRef = useRef<number | null>(null);
  const lastActivityAtRef = useRef<number | null>(null);

  const [language, setLanguage] = useState<SessionLanguage>(session.language);
  const [participants, setParticipants] =
    useState<SessionParticipantItem[]>(initialParticipants);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([currentUserId]);
  const [messages, setMessages] =
    useState<SessionChatMessage[]>(initialMessages);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<"chat" | "ai">("chat");
  const [unreadCount, setSidebarUnreadCount] = useState(0);
  const [aiQuota, setAiQuota] = useState<AiQuotaStatus>(initialQuota);

  const [terminalOpen, setTerminalOpen] = useState(false);
  const [terminalHeight, setTerminalHeight] = useState(210);
  const [terminalStdin, setTerminalStdin] = useState("");
  const [isRunningCode, setIsRunningCode] = useState(false);
  const [runResult, setRunResult] = useState<
    (CodeRunResult & { error?: string }) | null
  >(null);

  const [inactivityWarning, setInactivityWarning] = useState(false);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{
    isDirty: boolean;
    isSaving: boolean;
    lastSavedAt: string | null;
    error: string | null;
  }>({
    isDirty: false,
    isSaving: false,
    lastSavedAt: initialSnapshot.savedAt,
    error: null,
  });

  const [showEndModal, setShowEndModal] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [endedNotice, setEndedNotice] = useState(false);

  const participantsRef = useRef(participants);
  const sidebarOpenRef = useRef(sidebarOpen);
  const sidebarTabRef = useRef(sidebarTab);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  useEffect(() => {
    sidebarOpenRef.current = sidebarOpen;
  }, [sidebarOpen]);

  useEffect(() => {
    sidebarTabRef.current = sidebarTab;
  }, [sidebarTab]);

  const markLocalActivity = useCallback(() => {
    lastActivityAtRef.current = Date.now();
    setInactivityWarning(false);
  }, []);

  useEffect(() => {
    lastActivityAtRef.current = Date.now();
    const intervalId = window.setInterval(() => {
      if (endedNotice || lastActivityAtRef.current === null) {
        return;
      }
      if (Date.now() - lastActivityAtRef.current >= INACTIVITY_TIMEOUT_MS) {
        setInactivityWarning(true);
      }
    }, 15_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [endedNotice]);

  const languageInfo = useMemo(
    () =>
      LANGUAGE_INFO_MAP.get(language) ?? {
        value: language,
        label: language,
        extension: ".txt",
      },
    [language]
  );

  const appendChatMessage = useCallback(
    (incoming: SessionChatMessage) => {
      setMessages((prev) => {
        if (prev.some((item) => item.id === incoming.id)) {
          return prev;
        }
        return [...prev, incoming];
      });
      if (
        (!sidebarOpenRef.current || sidebarTabRef.current !== "chat") &&
        incoming.userId !== currentUserId
      ) {
        setSidebarUnreadCount((count) => count + 1);
      }
    },
    [currentUserId]
  );

  const handleLocalMessageCreated = useCallback(
    (message: SessionChatMessage) => {
      markLocalActivity();
      appendChatMessage(message);
      if (channelRef.current && isChannelSubscribedRef.current) {
        void channelRef.current.send({
          type: "broadcast",
          event: "chat_message",
          payload: {
            message,
          } satisfies ChatMessageBroadcastPayload,
        });
      }
    },
    [appendChatMessage, markLocalActivity]
  );

  const triggerSessionEndedNotice = useCallback(
    (supabase: ReturnType<typeof createClient>) => {
      setEndedNotice(true);
      removeSessionFromDashboardCache(currentUserId, session.id);
      isChannelSubscribedRef.current = false;
      if (channelRef.current) {
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
      redirectTimerRef.current = window.setTimeout(() => {
        startRouteProgress();
        void invalidateDashboardCacheAction().catch(() => {});
        router.push("/dashboard?notice=session_ended");
      }, 1500);
    },
    [currentUserId, router, session.id]
  );

  useEffect(() => {
    router.prefetch("/dashboard");
  }, [router]);

  useEffect(() => {
    upsertSessionInDashboardCache(currentUserId, {
      id: session.id,
      title: session.title,
      language,
      role: isHost ? "host" : "editor",
      isHost,
      shortCode: inviteCode,
    });
  }, [currentUserId, inviteCode, isHost, language, session.id, session.title]);

  useEffect(() => {
    let lastCheckedAt = 0;
    let stopped = false;
    const supabase = createClient();

    const verifyProfileActive = async (force = false) => {
      if (stopped || isSignOutInProgress()) {
        return;
      }

      const now = Date.now();
      if (!force && now - lastCheckedAt < 5000) {
        return;
      }
      lastCheckedAt = now;

      try {
        const {
          data: { session: authSession },
        } = await supabase.auth.getSession();

        if (!authSession || stopped || isSignOutInProgress()) {
          stopped = true;
          clearDashboardSessionStorage();
          if (!authSession && !isSignOutInProgress()) {
            redirectToLoginOnce("replace");
          }
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id")
          .eq("id", currentUserId)
          .maybeSingle();

        if (stopped || isSignOutInProgress()) {
          return;
        }

        if (!profileError && !profile) {
          await ensureClientProfileOrSignOut(supabase);
        }
      } catch {
        // Ignore transient network failures
      }
    };

    const handleFocus = () => {
      if (!stopped && !isSignOutInProgress()) {
        void verifyProfileActive(false);
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        stopped = true;
        window.removeEventListener("focus", handleFocus);
        clearDashboardSessionStorage();
        if (!isSignOutInProgress()) {
          redirectToLoginOnce("assign");
        }
      }
    });

    void verifyProfileActive(true);
    window.addEventListener("focus", handleFocus);
    return () => {
      stopped = true;
      subscription.unsubscribe();
      window.removeEventListener("focus", handleFocus);
    };
  }, [currentUserId]);

  // Guard against Next.js Activity / browser bfcache retaining transient navigation states
  useEffect(() => {
    const resetNavigationFlags = () => {
      setIsLeaving(false);
      setIsEnding(false);
      setShowEndModal(false);
      setEndedNotice(false);
      setActionError(null);
    };
    window.addEventListener("pageshow", resetNavigationFlags);
    return () => {
      resetNavigationFlags();
      window.removeEventListener("pageshow", resetNavigationFlags);
    };
  }, [session.id]);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let activeChannel: RealtimeChannel | null = null;

    const refreshParticipants = async () => {
      const { data } = await supabase
        .from("session_participants")
        .select("user_id, role, joined_at, profiles(full_name)")
        .eq("session_id", session.id)
        .order("joined_at", { ascending: true });

      if (!data) return;
      const mapped: SessionParticipantItem[] = data.map((member) => {
        const profile = Array.isArray(member.profiles)
          ? member.profiles[0]
          : member.profiles;
        return {
          userId: member.user_id,
          name: profile?.full_name || "Participant",
          role: member.role,
        };
      });
      setParticipants(mapped);
    };

    const connectRealtimeChannel = async () => {
      // Wait for any in-flight StrictMode / SPA unmount cleanup before subscribing
      if (pendingChannelCleanupRef.current) {
        await pendingChannelCleanupRef.current;
      }

      const staleChannel = supabase
        .getChannels()
        .find((ch) => ch.topic === `realtime:session:${session.id}`);
      if (staleChannel) {
        await supabase.removeChannel(staleChannel);
      }

      const { data: authData } = await supabase.auth.getSession();
      if (authData.session?.access_token) {
        await supabase.realtime.setAuth(authData.session.access_token);
      }

      if (cancelled) {
        return;
      }

      // Reconcile fresh session language/active state & chat history if Router Cache served a stale RSC snapshot
      void (async () => {
        const [{ data: freshSession }, { data: freshMessages }] =
          await Promise.all([
            supabase
              .from("sessions")
              .select("language, is_active")
              .eq("id", session.id)
              .maybeSingle(),
            supabase
              .from("chat_messages")
              .select("id, user_id, content, created_at, profiles(full_name)")
              .eq("session_id", session.id)
              .order("created_at", { ascending: true })
              .limit(100),
          ]);
        if (cancelled) return;
        if (freshSession?.language && isSessionLanguage(freshSession.language)) {
          setLanguage(freshSession.language);
        }
        if (freshSession?.is_active === false && !isHost) {
          triggerSessionEndedNotice(supabase);
        }
        if (freshMessages) {
          freshMessages.forEach((row) => {
            const profile = Array.isArray(row.profiles)
              ? row.profiles[0]
              : row.profiles;
            const known = participantsRef.current.find(
              (p) => p.userId === row.user_id
            )?.name;
            appendChatMessage({
              id: row.id,
              userId: row.user_id,
              senderName: profile?.full_name || known || "Participant",
              content: row.content,
              createdAt: row.created_at,
            });
          });
        }
      })();

      const channel = supabase.channel(`session:${session.id}`, {
        config: {
          broadcast: { self: false },
          presence: { key: currentUserId },
        },
      });
      activeChannel = channel;

      channel.on("broadcast", { event: "session_ended" }, () => {
        triggerSessionEndedNotice(supabase);
      });

      channel.on("broadcast", { event: "yjs-update" }, ({ payload }) => {
        realtimeHandlersRef.current?.onYjsUpdate(payload as YjsUpdatePayload);
      });

      channel.on("broadcast", { event: "yjs-sync-request" }, ({ payload }) => {
        realtimeHandlersRef.current?.onYjsSyncRequest(
          payload as YjsSyncRequestPayload
        );
      });

      channel.on(
        "broadcast",
        { event: "yjs-sync-response" },
        ({ payload }) => {
          realtimeHandlersRef.current?.onYjsSyncResponse(
            payload as YjsSyncResponsePayload
          );
        }
      );

      channel.on("broadcast", { event: "awareness-update" }, ({ payload }) => {
        realtimeHandlersRef.current?.onAwarenessUpdate(
          payload as AwarenessUpdatePayload
        );
      });

      channel.on("broadcast", { event: "language_changed" }, ({ payload }) => {
        const next = (payload as LanguageChangedPayload | undefined)?.language;
        if (next && isSessionLanguage(next)) {
          setLanguage(next);
        }
      });

      channel.on("broadcast", { event: "chat_message" }, ({ payload }) => {
        const msg = (payload as ChatMessageBroadcastPayload | undefined)
          ?.message;
        if (msg?.id && msg?.content) {
          appendChatMessage(msg);
        }
      });

      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setOnlineUserIds(Object.keys(state));
      });

      channel.on("presence", { event: "leave" }, ({ key }) => {
        if (key) {
          realtimeHandlersRef.current?.onPeerLeave(key);
        }
      });

      channel.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `session_id=eq.${session.id}`,
        },
        async (payload) => {
          const row = payload.new as {
            id: string;
            user_id: string;
            content: string;
            created_at: string;
          };
          const knownSender = participantsRef.current.find(
            (p) => p.userId === row.user_id
          )?.name;

          let senderName = knownSender ?? "Participant";
          if (!knownSender) {
            const { data: profileRow } = await supabase
              .from("profiles")
              .select("full_name")
              .eq("id", row.user_id)
              .maybeSingle();
            if (profileRow?.full_name) {
              senderName = profileRow.full_name;
            }
          }

          appendChatMessage({
            id: row.id,
            userId: row.user_id,
            senderName,
            content: row.content,
            createdAt: row.created_at,
          });
        }
      );

      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "session_participants",
          filter: `session_id=eq.${session.id}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { user_id?: string };
            if (oldRow?.user_id) {
              realtimeHandlersRef.current?.onPeerLeave(oldRow.user_id);
            }
          }
          void refreshParticipants();
        }
      );

      channel.on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "sessions",
          filter: `id=eq.${session.id}`,
        },
        (payload) => {
          const updated = payload.new as {
            language?: string;
            is_active?: boolean;
          };
          if (updated.language && isSessionLanguage(updated.language)) {
            setLanguage(updated.language);
          }
          if (updated.is_active === false && !isHost) {
            triggerSessionEndedNotice(supabase);
          }
        }
      );

      channelRef.current = channel;
      channel.subscribe((status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") {
          isChannelSubscribedRef.current = true;
          void channel.track({
            userId: currentUserId,
            name: currentUserName,
            onlineAt: new Date().toISOString(),
          });
          realtimeHandlersRef.current?.onChannelSubscribed();
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR") {
          isChannelSubscribedRef.current = false;
        }
      });
    };

    void connectRealtimeChannel();

    return () => {
      cancelled = true;
      isChannelSubscribedRef.current = false;
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      const targetChannel = activeChannel ?? channelRef.current;
      if (targetChannel) {
        pendingChannelCleanupRef.current = supabase.removeChannel(targetChannel);
        if (channelRef.current === targetChannel) {
          channelRef.current = null;
        }
      }
    };
  }, [
    appendChatMessage,
    currentUserId,
    currentUserName,
    isHost,
    session.id,
    triggerSessionEndedNotice,
  ]);

  const handleLanguageChange = useCallback(
    async (nextLanguage: string) => {
      if (!isSessionLanguage(nextLanguage) || nextLanguage === language) {
        return;
      }

      const previousLanguage = language;
      setActionError(null);
      setLanguage(nextLanguage);

      try {
        const supabase = createClient();
        const { error } = await supabase
          .from("sessions")
          .update({
            language: nextLanguage,
            last_activity_at: new Date().toISOString(),
          })
          .eq("id", session.id);

        if (error) {
          setLanguage(previousLanguage);
          setActionError(error.message);
          return;
        }

        if (channelRef.current && isChannelSubscribedRef.current) {
          await channelRef.current.send({
            type: "broadcast",
            event: "language_changed",
            payload: {
              language: nextLanguage,
              changedBy: currentUserId,
            } satisfies LanguageChangedPayload,
          });
        }
      } catch (err) {
        setLanguage(previousLanguage);
        setActionError(
          err instanceof Error ? err.message : "Failed to switch language."
        );
      }
    },
    [currentUserId, language, session.id]
  );

  const handleExportCode = useCallback(() => {
    const code = editorHandleRef.current?.getCode() ?? initialSnapshot.content;
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = buildExportFilename(session.title, languageInfo.extension);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, [initialSnapshot.content, languageInfo.extension, session.title]);

  const handleUndoRedoStateChange = useCallback(
    (nextCanUndo: boolean, nextCanRedo: boolean) => {
      setCanUndo(nextCanUndo);
      setCanRedo(nextCanRedo);
    },
    []
  );

  async function handleConfirmEndSession() {
    if (!isHost || isEnding) return;
    setActionError(null);
    setIsEnding(true);
    let navigating = false;

    try {
      const supabase = createClient();
      const activeChannel = channelRef.current;

      const snapshotPromise = editorHandleRef.current
        ? withTimeout(editorHandleRef.current.saveSnapshotNow(true), 1200)
        : Promise.resolve(null);

      const deactivatePromise = Promise.resolve(
        supabase
          .from("sessions")
          .update({ is_active: false })
          .eq("id", session.id)
      );

      const broadcastPromise = activeChannel
        ? activeChannel
            .send({
              type: "broadcast",
              event: "session_ended",
              payload: {
                sessionId: session.id,
                endedBy: currentUserId,
              },
            })
            .catch(() => null)
        : Promise.resolve(null);

      const [, deactivateResult] = await Promise.allSettled([
        snapshotPromise,
        deactivatePromise,
        broadcastPromise,
      ]);

      if (deactivateResult.status === "rejected") {
        setActionError("Failed to deactivate session.");
        return;
      }

      if (deactivateResult.value.error) {
        setActionError(deactivateResult.value.error.message);
        return;
      }

      isChannelSubscribedRef.current = false;
      if (activeChannel) {
        if (channelRef.current === activeChannel) {
          channelRef.current = null;
        }
        void supabase.removeChannel(activeChannel);
      }

      removeSessionFromDashboardCache(currentUserId, session.id);
      void invalidateDashboardCacheAction().catch(() => {});
      navigating = true;
      setShowEndModal(false);
      startRouteProgress();
      router.push("/dashboard");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to end session."
      );
    } finally {
      if (!navigating) {
        setIsEnding(false);
      }
    }
  }

  async function handleBackToDashboard() {
    startRouteProgress();
    if (editorHandleRef.current) {
      await withTimeout(editorHandleRef.current.saveSnapshotNow(false), 1200);
    }
    void invalidateDashboardCacheAction().catch(() => {});
    router.push("/dashboard");
  }

  const handleStayActive = useCallback(async () => {
    markLocalActivity();
    try {
      const supabase = createClient();
      await supabase
        .from("sessions")
        .update({ last_activity_at: new Date().toISOString() })
        .eq("id", session.id);
    } catch {
      // Ignore transient activity heartbeat failure
    }
  }, [markLocalActivity, session.id]);

  const handleRunCode = useCallback(async () => {
    if (isRunningCode || endedNotice) {
      return;
    }

    markLocalActivity();
    setTerminalOpen(true);

    const code = editorHandleRef.current?.getCode() ?? initialSnapshot.content;
    if (!code.trim()) {
      setRunResult({
        stdout: "",
        stderr: "Editor is empty. Write some code before running.",
        exitCode: 1,
        executionTimeMs: null,
        language,
        error: "Editor is empty. Write some code before running.",
      });
      return;
    }

    setIsRunningCode(true);

    try {
      const response = await fetch("/api/run-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          language,
          code,
          stdin: terminalStdin,
        }),
      });

      if (response.status === 401) {
        await signOutDeletedUserAndRedirect();
        return;
      }

      const payload = (await response.json()) as Partial<CodeRunResult> & {
        error?: string;
      };

      if (!response.ok) {
        const errText = payload.error || "Code execution failed.";
        setRunResult({
          stdout: payload.stdout ?? "",
          stderr: payload.stderr || errText,
          exitCode: payload.exitCode ?? 1,
          executionTimeMs: payload.executionTimeMs ?? null,
          language,
          error: errText,
        });
        return;
      }

      setRunResult({
        stdout: payload.stdout ?? "",
        stderr: payload.stderr ?? "",
        exitCode: payload.exitCode ?? 0,
        executionTimeMs: payload.executionTimeMs ?? null,
        language: payload.language ?? language,
        version: payload.version,
      });
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : "Failed to run code.";
      setRunResult({
        stdout: "",
        stderr: errText,
        exitCode: 1,
        executionTimeMs: null,
        language,
        error: errText,
      });
    } finally {
      setIsRunningCode(false);
    }
  }, [
    endedNotice,
    initialSnapshot.content,
    isRunningCode,
    language,
    markLocalActivity,
    session.id,
    terminalStdin,
  ]);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        const target = event.target as HTMLElement | null;
        if (target?.tagName === "INPUT" || target?.tagName === "SELECT") {
          return;
        }
        event.preventDefault();
        void handleRunCode();
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [handleRunCode]);

  async function handleLeaveSession() {
    if (isHost || isLeaving) return;
    setActionError(null);
    setIsLeaving(true);
    let navigating = false;

    try {
      const supabase = createClient();
      const [, deleteResult] = await Promise.all([
        editorHandleRef.current
          ? withTimeout(editorHandleRef.current.saveSnapshotNow(false), 800)
          : Promise.resolve(null),
        supabase
          .from("session_participants")
          .delete()
          .eq("session_id", session.id)
          .eq("user_id", currentUserId),
      ]);

      if (deleteResult.error) {
        setActionError(deleteResult.error.message);
        return;
      }

      isChannelSubscribedRef.current = false;
      const activeChannel = channelRef.current;
      if (activeChannel) {
        channelRef.current = null;
        void supabase.removeChannel(activeChannel);
      }

      removeSessionFromDashboardCache(currentUserId, session.id);
      void invalidateDashboardCacheAction().catch(() => {});
      navigating = true;
      startRouteProgress();
      router.push("/dashboard?notice=left_session");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to leave session."
      );
    } finally {
      if (!navigating) {
        setIsLeaving(false);
      }
    }
  }

  const saveIndicatorText = saveStatus.error
    ? "Save failed"
    : saveStatus.isSaving
      ? "Saving snapshot..."
      : saveStatus.isDirty
        ? "Unsaved changes"
        : saveStatus.lastSavedAt
          ? "Snapshot saved"
          : "Synced";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleBackToDashboard()}
            className="wb-btn-secondary h-8 px-2.5 text-xs"
          >
            <ArrowLeftIcon size={14} />
            <span>Dashboard</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                {session.title}
              </h1>
              <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                {languageInfo.label}
              </span>
              <span className="hidden text-[11px] text-[var(--ink-muted)] sm:inline">
                {isHost ? "Host" : "Participant"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs tabular-nums text-[var(--ink-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--signal-emerald)]" />
            <span>
              {participants.length}{" "}
              {participants.length === 1 ? "participant" : "participants"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen((open) => {
                if (!open && sidebarTab === "chat") setSidebarUnreadCount(0);
                return !open;
              });
            }}
            aria-expanded={sidebarOpen}
            className="wb-btn-secondary h-8 px-2.5 text-xs"
          >
            <PanelRightIcon size={14} />
            <span>{sidebarOpen ? "Hide Sidebar" : "Show Sidebar"}</span>
            {(!sidebarOpen || sidebarTab !== "chat") && unreadCount > 0 ? (
              <span className="rounded bg-[#10B981] px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums text-[#09090B]">
                {unreadCount}
              </span>
            ) : null}
          </button>

          <ThemeToggle compact />

          {isHost && inviteCode ? (
            <>
              <div
                data-testid="host-invite-badge"
                className="inline-flex h-8 items-center rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 font-mono text-xs text-[var(--signal-emerald)]"
              >
                <span>Invite Code: {inviteCode}</span>
              </div>
              <CopyCodeButton code={inviteCode} />
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setShowEndModal(true);
                }}
                disabled={isEnding || endedNotice}
                className="wb-btn-danger h-8 px-3 text-xs"
              >
                End Session
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleLeaveSession}
              disabled={isLeaving || endedNotice}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--ink-primary)] transition duration-150 hover:border-[#F43F5E]/40 hover:bg-[#F43F5E]/10 hover:text-[var(--signal-crimson)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLeaving ? (
                <LoaderCircleIcon size={13} className="animate-spin" />
              ) : null}
              <span>{isLeaving ? "Leaving..." : "Leave Session"}</span>
            </button>
          )}
        </div>
      </header>

      {actionError ? (
        <div
          role="alert"
          className="shrink-0 border-b border-[#F43F5E]/30 bg-[#F43F5E]/10 px-4 py-2 text-xs text-[var(--signal-crimson)] sm:px-5"
        >
          {actionError}
        </div>
      ) : null}

      {inactivityWarning && !endedNotice ? (
        <div
          role="status"
          data-testid="inactivity-warning-banner"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-2 text-xs text-[var(--signal-amber)] sm:px-5"
        >
          <span>
            You have been inactive for 30 minutes. Edit code, send a message, or
            confirm to keep this session active.
          </span>
          <button
            type="button"
            onClick={() => void handleStayActive()}
            className="inline-flex h-7 items-center rounded-md bg-[#F59E0B] px-2.5 text-[11px] font-semibold text-[#09090B] transition duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            Stay Active
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--ink-secondary)] sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[var(--ink-primary)]">
                main{languageInfo.extension}
              </span>
              <label className="sr-only" htmlFor="workspace-language-select">
                Programming Language
              </label>
              <select
                id="workspace-language-select"
                aria-label="Programming Language"
                value={language}
                onChange={(e) => void handleLanguageChange(e.target.value)}
                disabled={endedNotice}
                className="h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 font-mono text-xs text-[var(--ink-primary)] transition duration-150 hover:border-[var(--border-strong)] focus-visible:border-[var(--signal-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {SESSION_LANGUAGES.map((lang) => (
                  <option key={lang.value} value={lang.value}>
                    {lang.label} ({lang.extension})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => editorHandleRef.current?.undo()}
                  disabled={!canUndo || endedNotice}
                  title="Undo (Ctrl+Z)"
                  className="wb-btn-secondary h-7 px-2 text-[11px]"
                >
                  <Undo2Icon size={13} />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={() => editorHandleRef.current?.redo()}
                  disabled={!canRedo || endedNotice}
                  title="Redo (Ctrl+Shift+Z)"
                  className="wb-btn-secondary h-7 px-2 text-[11px]"
                >
                  <Redo2Icon size={13} />
                  <span>Redo</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRunCode()}
                disabled={isRunningCode || endedNotice}
                title="Run Code (Ctrl+Enter / Cmd+Enter)"
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-2.5 text-[11px] font-medium text-[var(--signal-emerald)] transition duration-150 hover:bg-[#10B981]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isRunningCode ? (
                  <LoaderCircleIcon size={12} className="animate-spin" />
                ) : (
                  <PlayIcon size={12} />
                )}
                <span>{isRunningCode ? "Running..." : "Run Code"}</span>
              </button>
              <button
                type="button"
                onClick={() => setTerminalOpen((open) => !open)}
                className="wb-btn-secondary h-7 px-2.5 text-[11px]"
              >
                <TerminalIcon size={13} />
                <span>{terminalOpen ? "Hide Terminal" : "Terminal"}</span>
              </button>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  saveStatus.error
                    ? "text-[var(--signal-crimson)]"
                    : saveStatus.isDirty
                      ? "text-[var(--signal-amber)]"
                      : "text-[var(--ink-muted)]"
                }`}
                title={saveStatus.error ?? undefined}
              >
                {saveIndicatorText}
              </span>
              <button
                type="button"
                onClick={() => void editorHandleRef.current?.saveSnapshotNow(true)}
                disabled={saveStatus.isSaving || endedNotice}
                className="wb-btn-secondary h-7 px-2.5 text-[11px]"
              >
                <SaveIcon size={13} />
                <span>Save Snapshot</span>
              </button>
              <button
                type="button"
                onClick={handleExportCode}
                className="wb-btn-primary h-7 px-2.5 text-[11px]"
              >
                <DownloadIcon size={13} />
                <span>Export Code</span>
              </button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <CollaborativeEditor
              ref={editorHandleRef}
              sessionId={session.id}
              language={language}
              currentUserId={currentUserId}
              currentUserName={currentUserName}
              initialSnapshot={initialSnapshot}
              channelRef={channelRef}
              isChannelSubscribedRef={isChannelSubscribedRef}
              realtimeHandlersRef={realtimeHandlersRef}
              readOnly={endedNotice}
              onActivity={markLocalActivity}
              onRunCodeShortcut={() => void handleRunCode()}
              onUndoRedoStateChange={handleUndoRedoStateChange}
              onSaveStatusChange={setSaveStatus}
            />

            <OutputTerminal
              isOpen={terminalOpen}
              isRunning={isRunningCode}
              language={language}
              stdin={terminalStdin}
              onStdinChange={setTerminalStdin}
              result={runResult}
              height={terminalHeight}
              onHeightChange={setTerminalHeight}
              onClear={() => setRunResult(null)}
              onClose={() => setTerminalOpen(false)}
            />
          </div>
        </section>

        {sidebarOpen ? (
          <aside className="flex h-72 w-full shrink-0 flex-col border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:h-auto lg:w-80 lg:border-l lg:border-t-0">
            <div className="shrink-0 border-b border-[var(--border-hairline)] p-3">
              <h2 className="text-xs font-semibold text-[var(--ink-primary)]">
                Participants
              </h2>
              <ul className="mt-2 max-h-28 space-y-1.5 overflow-y-auto">
                {participants.map((member) => {
                  const isOnline = onlineUserIds.includes(member.userId);
                  return (
                    <li
                      key={member.userId}
                      className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--ink-primary)]">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            isOnline ? "bg-[var(--signal-emerald)]" : "bg-[var(--ink-muted)]"
                          }`}
                        />
                        <span className="truncate">
                          {member.name}
                          {member.userId === currentUserId ? " (you)" : ""}
                        </span>
                      </span>
                      <span className="ml-2 shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] capitalize text-[var(--ink-secondary)]">
                        {member.role}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5">
              <div className="grid grid-cols-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSidebarTab("chat");
                    setSidebarUnreadCount(0);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-medium transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 ${
                    sidebarTab === "chat"
                      ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span>Chat</span>
                  {sidebarTab !== "chat" && unreadCount > 0 ? (
                    <span className="rounded bg-[#10B981] px-1.5 font-mono text-[10px] font-semibold tabular-nums text-[#09090B]">
                      {unreadCount}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab("ai")}
                  className={`flex items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-medium transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 ${
                    sidebarTab === "ai"
                      ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span>AI Review</span>
                  <span className="font-mono text-[10px] tabular-nums text-[var(--signal-emerald)]">
                    {aiQuota.remainingQuota}/{aiQuota.dailyLimit}
                  </span>
                </button>
              </div>
            </div>

            {sidebarTab === "chat" ? (
              <SessionChat
                sessionId={session.id}
                currentUserId={currentUserId}
                currentUserName={currentUserName}
                messages={messages}
                onMessageCreated={handleLocalMessageCreated}
                disabled={endedNotice}
              />
            ) : (
              <AiReviewPanel
                sessionId={session.id}
                language={language}
                quota={aiQuota}
                onQuotaChange={setAiQuota}
                getFullCode={() =>
                  editorHandleRef.current?.getCode() ?? initialSnapshot.content
                }
                getSelectedCode={() =>
                  editorHandleRef.current?.getSelectedCode() ?? null
                }
                onJumpToLine={(line) => editorHandleRef.current?.revealLine(line)}
                onActivity={markLocalActivity}
                disabled={endedNotice}
              />
            )}
          </aside>
        ) : null}
      </div>

      <VoiceCallBar
        sessionId={session.id}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        currentUserAvatarUrl={currentUserAvatarUrl}
        disabled={endedNotice}
      />

      {showEndModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-session-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4"
        >
          <div className="wb-card w-full max-w-md p-6">
            <h2
              id="end-session-dialog-title"
              className="text-base font-semibold tracking-[-0.02em] text-[var(--ink-primary)]"
            >
              End this coding session?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
              Your latest code snapshot will be saved, and all connected
              participants will be notified immediately and redirected to their
              dashboard.
            </p>

            {actionError ? (
              <div
                role="alert"
                className="mt-4 rounded-md border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs text-[var(--signal-crimson)]"
              >
                {actionError}
              </div>
            ) : null}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowEndModal(false)}
                disabled={isEnding}
                className="wb-btn-secondary h-9 px-3.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmEndSession}
                disabled={isEnding}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--signal-crimson)] px-3.5 text-xs font-semibold text-white transition duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isEnding ? (
                  <>
                    <LoaderCircleIcon size={14} className="animate-spin" />
                    <span>Ending session...</span>
                  </>
                ) : (
                  "Confirm End Session"
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {endedNotice ? (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
        >
          <div className="wb-card w-full max-w-md border-[#F59E0B]/40 p-6 text-center">
            <p className="font-mono text-xs font-medium text-[var(--signal-amber)]">
              Session Closed
            </p>
            <h2 className="mt-2 text-lg font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Session ended by host
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              The host has terminated this session. Redirecting you back to the
              dashboard...
            </p>
            <button
              type="button"
              onClick={() => {
                startRouteProgress();
                void invalidateDashboardCacheAction().catch(() => {});
                router.push("/dashboard?notice=session_ended");
              }}
              className="wb-btn-primary mt-5 h-9 px-4 text-xs"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
