"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import * as monaco from "monaco-editor";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { MonacoBinding } from "y-monaco";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import * as Y from "yjs";
import type {
  AwarenessUpdatePayload,
  CollaborativeEditorHandle,
  EditorRealtimeHandlers,
  SessionSnapshotData,
  YjsSyncRequestPayload,
  YjsSyncResponsePayload,
  YjsUpdatePayload,
} from "@/lib/sessions/editor-types";
import {
  base64ToUint8Array,
  hexByteaToUint8Array,
  uint8ArrayToBase64,
  uint8ArrayToHexBytea,
} from "@/lib/sessions/yjs-encoding";
import { createClient } from "@/lib/supabase/client";
import {
  getClientThemeSnapshot,
  THEME_CHANGE_EVENT,
} from "@/components/ui/theme-toggle";
import type { SessionLanguage } from "@/lib/supabase/database.types";

if (typeof window !== "undefined" && !window.MonacoEnvironment) {
  window.MonacoEnvironment = {
    getWorker(_workerId: string, label: string) {
      if (label === "typescript" || label === "javascript") {
        return new Worker(
          new URL("monaco-editor/language/typescript/ts.worker", import.meta.url)
        );
      }
      return new Worker(
        new URL("monaco-editor/editor/editor.worker", import.meta.url)
      );
    },
  };
}

const CURSOR_PALETTE = [
  "#34d399",
  "#38bdf8",
  "#fbbf24",
  "#f472b6",
  "#a78bfa",
  "#fb7185",
  "#2dd4bf",
  "#f97316",
] as const;

function pickUserColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return CURSOR_PALETTE[hash % CURSOR_PALETTE.length];
}

function escapeCssString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]/g, " ");
}

interface CollaborativeEditorProps {
  sessionId: string;
  language: SessionLanguage;
  currentUserId: string;
  currentUserName: string;
  initialSnapshot: SessionSnapshotData;
  channelRef: React.MutableRefObject<RealtimeChannel | null>;
  isChannelSubscribedRef: React.MutableRefObject<boolean>;
  realtimeHandlersRef: React.MutableRefObject<EditorRealtimeHandlers | null>;
  readOnly?: boolean;
  onActivity?: () => void;
  onRunCodeShortcut?: () => void;
  onUndoRedoStateChange?: (canUndo: boolean, canRedo: boolean) => void;
  onSaveStatusChange?: (status: {
    isDirty: boolean;
    isSaving: boolean;
    lastSavedAt: string | null;
    error: string | null;
  }) => void;
}

/**
 * Client-only Monaco + Yjs collaborative editor bound over Supabase Realtime
 * Broadcast with Postgres snapshot recovery, 30s auto-save, and Awareness cursors.
 */
export const CollaborativeEditor = forwardRef<
  CollaborativeEditorHandle,
  CollaborativeEditorProps
>(function CollaborativeEditor(
  {
    sessionId,
    language,
    currentUserId,
    currentUserName,
    initialSnapshot,
    channelRef,
    isChannelSubscribedRef,
    realtimeHandlersRef,
    readOnly = false,
    onActivity,
    onRunCodeShortcut,
    onUndoRedoStateChange,
    onSaveStatusChange,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ydocRef = useRef<Y.Doc | null>(null);
  const ytextRef = useRef<Y.Text | null>(null);
  const awarenessRef = useRef<Awareness | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  const undoManagerRef = useRef<Y.UndoManager | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const modelRef = useRef<monaco.editor.ITextModel | null>(null);
  const styleElRef = useRef<HTMLStyleElement | null>(null);

  const isDirtyRef = useRef(false);
  const isSavingRef = useRef(false);
  const initialSnapshotRef = useRef(initialSnapshot);
  const lastSavedAtRef = useRef<string | null>(initialSnapshot.savedAt);
  const pendingLocalUpdatesRef = useRef<Uint8Array[]>([]);
  const languageRef = useRef<SessionLanguage>(language);
  const readOnlyRef = useRef<boolean>(readOnly);
  const onActivityRef = useRef(onActivity);
  const onRunCodeShortcutRef = useRef(onRunCodeShortcut);
  const onUndoRedoStateChangeRef = useRef(onUndoRedoStateChange);
  const onSaveStatusChangeRef = useRef(onSaveStatusChange);

  useEffect(() => {
    languageRef.current = language;
    const model = modelRef.current;
    if (model && !model.isDisposed()) {
      monaco.editor.setModelLanguage(model, language);
    }
  }, [language]);

  useEffect(() => {
    readOnlyRef.current = readOnly;
    editorRef.current?.updateOptions({ readOnly });
  }, [readOnly]);

  useEffect(() => {
    initialSnapshotRef.current = initialSnapshot;
  }, [initialSnapshot]);

  useEffect(() => {
    onActivityRef.current = onActivity;
  }, [onActivity]);

  useEffect(() => {
    onRunCodeShortcutRef.current = onRunCodeShortcut;
  }, [onRunCodeShortcut]);

  useEffect(() => {
    onUndoRedoStateChangeRef.current = onUndoRedoStateChange;
  }, [onUndoRedoStateChange]);

  useEffect(() => {
    onSaveStatusChangeRef.current = onSaveStatusChange;
  }, [onSaveStatusChange]);

  const emitSaveStatus = useCallback((error: string | null = null) => {
    onSaveStatusChangeRef.current?.({
      isDirty: isDirtyRef.current,
      isSaving: isSavingRef.current,
      lastSavedAt: lastSavedAtRef.current,
      error,
    });
  }, []);

  const saveSnapshotNow = useCallback(
    async (force = false): Promise<boolean> => {
      const ydoc = ydocRef.current;
      const ytext = ytextRef.current;
      if (!ydoc || !ytext) {
        return false;
      }
      if (!force && !isDirtyRef.current) {
        return true;
      }
      if (isSavingRef.current) {
        return true;
      }

      isSavingRef.current = true;
      emitSaveStatus(null);

      try {
        const supabase = createClient();
        const nowIso = new Date().toISOString();
        const encodedState = Y.encodeStateAsUpdate(ydoc);
        const content = ytext.toString();

        const { error: snapError } = await supabase
          .from("code_snapshots")
          .insert({
            session_id: sessionId,
            content,
            yjs_state: uint8ArrayToHexBytea(encodedState),
            saved_by: currentUserId,
          });

        if (snapError) {
          isSavingRef.current = false;
          emitSaveStatus(snapError.message);
          return false;
        }

        await supabase
          .from("sessions")
          .update({ last_activity_at: nowIso })
          .eq("id", sessionId);

        isDirtyRef.current = false;
        isSavingRef.current = false;
        lastSavedAtRef.current = nowIso;
        emitSaveStatus(null);
        return true;
      } catch (err) {
        isSavingRef.current = false;
        emitSaveStatus(
          err instanceof Error ? err.message : "Failed to save snapshot."
        );
        return false;
      }
    },
    [currentUserId, emitSaveStatus, sessionId]
  );

  useImperativeHandle(
    ref,
    () => ({
      getCode: () =>
        ytextRef.current?.toString() ??
        editorRef.current?.getValue() ??
        initialSnapshotRef.current.content,
      getSelectedCode: () => {
        const editor = editorRef.current;
        const model = modelRef.current;
        if (!editor || !model || model.isDisposed()) {
          return null;
        }
        const selection = editor.getSelection();
        if (!selection || selection.isEmpty()) {
          return null;
        }
        const text = model.getValueInRange(selection);
        if (!text.trim()) {
          return null;
        }
        return {
          text,
          startLine: selection.startLineNumber,
          endLine: selection.endLineNumber,
        };
      },
      revealLine: (line: number) => {
        const editor = editorRef.current;
        const model = modelRef.current;
        if (!editor || !model || model.isDisposed()) {
          return;
        }
        const targetLine = Math.min(
          Math.max(1, Math.round(line)),
          model.getLineCount()
        );
        editor.revealLineInCenter(targetLine);
        editor.setPosition({ lineNumber: targetLine, column: 1 });
        editor.focus();
      },
      undo: () => {
        undoManagerRef.current?.undo();
      },
      redo: () => {
        undoManagerRef.current?.redo();
      },
      saveSnapshotNow,
    }),
    [saveSnapshotNow]
  );

  const updateRemoteCursorStyles = useCallback(
    (awareness: Awareness, localClientId: number) => {
      const styleEl = styleElRef.current;
      if (!styleEl) return;

      const rules: string[] = [];
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === localClientId) return;
        const userState = state?.user as
          | { name?: string; color?: string }
          | undefined;
        const color =
          typeof userState?.color === "string" ? userState.color : "#38bdf8";
        const displayName = escapeCssString(
          typeof userState?.name === "string" && userState.name.trim()
            ? userState.name.trim()
            : "Collaborator"
        );

        rules.push(`
          .yRemoteSelection-${clientId} {
            background-color: ${color}33;
          }
          .yRemoteSelectionHead-${clientId} {
            border-left: 2px solid ${color};
          }
          .yRemoteSelectionHead-${clientId}::after {
            content: "${displayName}";
            position: absolute;
            top: -1.3em;
            left: -2px;
            background-color: ${color};
            color: #09090b;
            font-family: ui-sans-serif, system-ui, sans-serif;
            font-size: 10px;
            font-weight: 600;
            line-height: 1.3;
            padding: 1px 5px;
            border-radius: 3px;
            white-space: nowrap;
            pointer-events: none;
            z-index: 30;
          }
        `);
      });

      styleEl.textContent = rules.join("\n");
    },
    []
  );

  const broadcastSyncHandshake = useCallback(() => {
    const channel = channelRef.current;
    const ydoc = ydocRef.current;
    const awareness = awarenessRef.current;
    if (!channel || !isChannelSubscribedRef.current || !ydoc || !awareness) {
      return;
    }

    if (pendingLocalUpdatesRef.current.length > 0) {
      const merged = Y.mergeUpdates(pendingLocalUpdatesRef.current);
      pendingLocalUpdatesRef.current = [];
      void channel.send({
        type: "broadcast",
        event: "yjs-update",
        payload: {
          update: uint8ArrayToBase64(merged),
        } satisfies YjsUpdatePayload,
      });
    }

    const stateVector = Y.encodeStateVector(ydoc);
    void channel.send({
      type: "broadcast",
      event: "yjs-sync-request",
      payload: {
        requesterClientId: ydoc.clientID,
        stateVector: uint8ArrayToBase64(stateVector),
      } satisfies YjsSyncRequestPayload,
    });

    const awarenessUpdate = encodeAwarenessUpdate(awareness, [ydoc.clientID]);
    void channel.send({
      type: "broadcast",
      event: "awareness-update",
      payload: {
        update: uint8ArrayToBase64(awarenessUpdate),
      } satisfies AwarenessUpdatePayload,
    });
  }, [channelRef, isChannelSubscribedRef]);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl) {
      return;
    }

    let disposed = false;

    const styleEl = document.createElement("style");
    styleEl.setAttribute("data-yjs-awareness", sessionId);
    document.head.appendChild(styleEl);
    styleElRef.current = styleEl;

    const ydoc = new Y.Doc();
    const ytext = ydoc.getText("monaco");
    const awareness = new Awareness(ydoc);

    ydocRef.current = ydoc;
    ytextRef.current = ytext;
    awarenessRef.current = awareness;

    // 1. Recover latest Postgres snapshot on mount
    const snapshot = initialSnapshotRef.current;
    const decodedBytes = hexByteaToUint8Array(snapshot.yjsState);
    if (decodedBytes && decodedBytes.length > 0) {
      Y.applyUpdate(ydoc, decodedBytes, "snapshot");
    } else if (snapshot.content && ytext.length === 0) {
      ydoc.transact(() => {
        ytext.insert(0, snapshot.content.replace(/\r\n/g, "\n"));
      }, "snapshot");
    }

    isDirtyRef.current = false;
    emitSaveStatus(null);

    const userColor = pickUserColor(currentUserId);
    awareness.setLocalStateField("user", {
      id: currentUserId,
      name: currentUserName,
      color: userColor,
    });

    // 2. Mount fresh Monaco model + standalone editor directly (safe under StrictMode & Next.js SPA cache)
    const model = monaco.editor.createModel("", languageRef.current);
    model.setEOL(monaco.editor.EndOfLineSequence.LF);
    modelRef.current = model;

    const initialMonacoTheme =
      getClientThemeSnapshot() === "light" ? "vs" : "vs-dark";
    monaco.editor.setTheme(initialMonacoTheme);
    const editor = monaco.editor.create(containerEl, {
      model,
      theme: initialMonacoTheme,
      readOnly: readOnlyRef.current,
      fontSize: 14,
      fontFamily:
        "var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
      minimap: { enabled: false },
      automaticLayout: true,
      scrollBeyondLastLine: false,
      tabSize: 2,
      wordWrap: "on",
      padding: { top: 20, bottom: 16 },
      cursorSmoothCaretAnimation: "off",
    });
    editorRef.current = editor;

    const binding = new MonacoBinding(
      ytext,
      model,
      new Set([editor]),
      awareness
    );
    bindingRef.current = binding;

    const undoManager = new Y.UndoManager(ytext, {
      trackedOrigins: new Set([binding]),
    });
    undoManagerRef.current = undoManager;

    const notifyUndoRedo = () => {
      onUndoRedoStateChangeRef.current?.(
        undoManager.undoStack.length > 0,
        undoManager.redoStack.length > 0
      );
    };
    undoManager.on("stack-item-added", notifyUndoRedo);
    undoManager.on("stack-item-popped", notifyUndoRedo);
    undoManager.on("stack-cleared", notifyUndoRedo);
    notifyUndoRedo();

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyZ, () => {
      undoManager.undo();
    });
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyZ,
      () => {
        undoManager.redo();
      }
    );
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyY, () => {
      undoManager.redo();
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunCodeShortcutRef.current?.();
    });

    const handleDocUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === "remote" || origin === "snapshot") {
        return;
      }

      onActivityRef.current?.();
      isDirtyRef.current = true;
      emitSaveStatus(null);

      const channel = channelRef.current;
      if (channel && isChannelSubscribedRef.current) {
        void channel.send({
          type: "broadcast",
          event: "yjs-update",
          payload: {
            update: uint8ArrayToBase64(update),
          } satisfies YjsUpdatePayload,
        });
      } else {
        pendingLocalUpdatesRef.current.push(update);
      }
    };

    const handleAwarenessUpdate = (
      {
        added,
        updated,
        removed,
      }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown
    ) => {
      updateRemoteCursorStyles(awareness, ydoc.clientID);

      if (origin === "remote") {
        return;
      }

      const changed = added.concat(updated, removed);
      if (changed.length === 0) {
        return;
      }

      const channel = channelRef.current;
      if (channel && isChannelSubscribedRef.current) {
        const encoded = encodeAwarenessUpdate(awareness, changed);
        void channel.send({
          type: "broadcast",
          event: "awareness-update",
          payload: {
            update: uint8ArrayToBase64(encoded),
          } satisfies AwarenessUpdatePayload,
        });
      }
    };

    ydoc.on("update", handleDocUpdate);
    awareness.on("update", handleAwarenessUpdate);

    // Seed initial cursor selection + styles once bound
    updateRemoteCursorStyles(awareness, ydoc.clientID);
    const initialSelection = editor.getSelection();
    if (initialSelection) {
      const anchor = model.getOffsetAt(initialSelection.getStartPosition());
      const head = model.getOffsetAt(initialSelection.getEndPosition());
      awareness.setLocalStateField("selection", {
        anchor: Y.createRelativePositionFromTypeIndex(ytext, anchor),
        head: Y.createRelativePositionFromTypeIndex(ytext, head),
      });
    }

    // 3. Register Realtime sync handlers on shared session:<id> channel
    realtimeHandlersRef.current = {
      onChannelSubscribed: () => {
        broadcastSyncHandshake();
      },
      onYjsUpdate: (payload) => {
        if (!payload?.update) return;
        try {
          const bytes = base64ToUint8Array(payload.update);
          Y.applyUpdate(ydoc, bytes, "remote");
        } catch {
          // Ignore malformed broadcast packet
        }
      },
      onYjsSyncRequest: (payload) => {
        if (
          !payload?.stateVector ||
          payload.requesterClientId === ydoc.clientID
        ) {
          return;
        }
        const channel = channelRef.current;
        if (!channel || !isChannelSubscribedRef.current) return;

        try {
          const remoteVector = base64ToUint8Array(payload.stateVector);
          const diffUpdate = Y.encodeStateAsUpdate(ydoc, remoteVector);
          const awarenessUpdate = encodeAwarenessUpdate(awareness, [
            ydoc.clientID,
          ]);
          void channel.send({
            type: "broadcast",
            event: "yjs-sync-response",
            payload: {
              targetClientId: payload.requesterClientId,
              update: uint8ArrayToBase64(diffUpdate),
              awarenessUpdate: uint8ArrayToBase64(awarenessUpdate),
            } satisfies YjsSyncResponsePayload,
          });
        } catch {
          // Ignore malformed sync request
        }
      },
      onYjsSyncResponse: (payload) => {
        if (
          !payload?.update ||
          (payload.targetClientId !== undefined &&
            payload.targetClientId !== ydoc.clientID)
        ) {
          return;
        }
        try {
          Y.applyUpdate(ydoc, base64ToUint8Array(payload.update), "remote");
          if (payload.awarenessUpdate) {
            applyAwarenessUpdate(
              awareness,
              base64ToUint8Array(payload.awarenessUpdate),
              "remote"
            );
          }
        } catch {
          // Ignore malformed sync response
        }
      },
      onAwarenessUpdate: (payload) => {
        if (!payload?.update) return;
        try {
          applyAwarenessUpdate(
            awareness,
            base64ToUint8Array(payload.update),
            "remote"
          );
        } catch {
          // Ignore malformed awareness update
        }
      },
      onPeerLeave: (leftUserId) => {
        const staleClientIds: number[] = [];
        awareness.getStates().forEach((state, clientId) => {
          if (clientId === ydoc.clientID) return;
          const userState = state?.user as { id?: string } | undefined;
          if (userState?.id === leftUserId) {
            staleClientIds.push(clientId);
          }
        });
        if (staleClientIds.length > 0) {
          removeAwarenessStates(awareness, staleClientIds, "remote");
        }
      },
    };

    if (isChannelSubscribedRef.current) {
      broadcastSyncHandshake();
    }

    // 4. Reconcile authoritative latest Postgres snapshot on mount/SPA re-open
    void (async () => {
      try {
        const supabase = createClient();
        const { data: latest } = await supabase
          .from("code_snapshots")
          .select("content, yjs_state, created_at")
          .eq("session_id", sessionId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (disposed || !latest) return;

        const latestBytes = hexByteaToUint8Array(latest.yjs_state);
        if (latestBytes && latestBytes.length > 0) {
          Y.applyUpdate(ydoc, latestBytes, "snapshot");
        } else if (latest.content && ytext.length === 0) {
          ydoc.transact(() => {
            ytext.insert(0, latest.content.replace(/\r\n/g, "\n"));
          }, "snapshot");
        }

        if (!isDirtyRef.current) {
          lastSavedAtRef.current = latest.created_at;
          emitSaveStatus(null);
        }
      } catch {
        // Ignore transient snapshot reconciliation errors
      }
    })();

    // 5. Auto-save snapshot to Postgres every 30 seconds
    const autosaveIntervalId = window.setInterval(() => {
      if (isDirtyRef.current) {
        void saveSnapshotNow(false);
      }
    }, 30_000);

    const handleBeforeUnload = () => {
      removeAwarenessStates(awareness, [ydoc.clientID], "local");
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      disposed = true;
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.clearInterval(autosaveIntervalId);
      realtimeHandlersRef.current = null;

      try {
        removeAwarenessStates(awareness, [ydoc.clientID], "local");
      } catch {
        // Ignore cleanup errors
      }

      binding.destroy();
      bindingRef.current = null;
      undoManager.destroy();
      undoManagerRef.current = null;

      editor.dispose();
      editorRef.current = null;
      model.dispose();
      modelRef.current = null;

      ydoc.off("update", handleDocUpdate);
      awareness.off("update", handleAwarenessUpdate);
      awareness.destroy();
      ydoc.destroy();

      ydocRef.current = null;
      ytextRef.current = null;
      awarenessRef.current = null;

      styleEl.remove();
      styleElRef.current = null;
    };
  }, [
    broadcastSyncHandshake,
    channelRef,
    currentUserId,
    currentUserName,
    emitSaveStatus,
    isChannelSubscribedRef,
    realtimeHandlersRef,
    saveSnapshotNow,
    sessionId,
    updateRemoteCursorStyles,
  ]);

  useEffect(() => {
    const applyTheme = () => {
      const nextTheme =
        getClientThemeSnapshot() === "light" ? "vs" : "vs-dark";
      monaco.editor.setTheme(nextTheme);
    };

    applyTheme();

    const observer = new MutationObserver(applyTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    window.addEventListener(THEME_CHANGE_EVENT, applyTheme);
    window.addEventListener("storage", applyTheme);

    return () => {
      observer.disconnect();
      window.removeEventListener(THEME_CHANGE_EVENT, applyTheme);
      window.removeEventListener("storage", applyTheme);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[420px] w-full flex-1 bg-[var(--bg-canvas)]"
    />
  );
});
