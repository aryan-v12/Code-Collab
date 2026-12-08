"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { LoaderCircleIcon, SendIcon } from "@/components/ui/icons";
import type { SessionChatMessage } from "@/lib/sessions/editor-types";
import { createClient } from "@/lib/supabase/client";

const emptySubscribe = () => () => {};

interface SessionChatProps {
  sessionId: string;
  currentUserId: string;
  currentUserName: string;
  messages: SessionChatMessage[];
  onMessageCreated: (message: SessionChatMessage) => void;
  disabled?: boolean;
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function SessionChat({
  sessionId,
  currentUserId,
  currentUserName,
  messages,
  onMessageCreated,
  disabled = false,
}: SessionChatProps) {
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || isSending || disabled) {
      return;
    }

    setSendError(null);
    setIsSending(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("chat_messages")
        .insert({
          session_id: sessionId,
          user_id: currentUserId,
          content,
        })
        .select("id, user_id, content, created_at")
        .single();

      if (error || !data) {
        setSendError(error?.message ?? "Failed to send message.");
        return;
      }

      onMessageCreated({
        id: data.id,
        userId: data.user_id,
        senderName: currentUserName,
        content: data.content,
        createdAt: data.created_at,
      });
      setDraft("");
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Failed to send message."
      );
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#111113]">
      <div className="flex items-center justify-between border-b border-[#232329] px-3.5 py-2">
        <h2 className="text-xs font-semibold text-[#F4F4F5]">Session Chat</h2>
        <span className="rounded border border-[#232329] bg-[#18181B] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#A1A1AA]">
          {messages.length}
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <p className="rounded-md border border-dashed border-[#232329] bg-[#0A0A0B] p-4 text-center text-xs leading-relaxed text-[#71717A]">
            No messages yet. Share notes or problem constraints with your
            collaborator.
          </p>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.userId === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isOwn ? "items-end" : "items-start"}`}
              >
                <div className="mb-1 flex items-center gap-1.5 px-0.5 text-[11px] text-[#71717A]">
                  <span className="font-medium text-[#A1A1AA]">
                    {isOwn ? "You" : msg.senderName}
                  </span>
                  <time
                    dateTime={msg.createdAt}
                    className="font-mono text-[10px] tabular-nums text-[#71717A]"
                  >
                    {isClient ? formatMessageTime(msg.createdAt) : ""}
                  </time>
                </div>
                <div
                  className={`max-w-[90%] break-words rounded-md border px-3 py-2 text-xs leading-relaxed ${
                    isOwn
                      ? "border-[#34343D] bg-[#18181B] text-[#F4F4F5]"
                      : "border-[#232329] bg-[#0A0A0B] text-[#F4F4F5]"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {sendError ? (
        <div
          role="alert"
          className="border-t border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-1.5 text-xs text-[#F43F5E]"
        >
          {sendError}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[#232329] bg-[#111113] p-2.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message session..."
          aria-label="Chat message"
          maxLength={4000}
          disabled={disabled || isSending}
          className="wb-input h-8 px-2.5 text-xs"
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={disabled || isSending || !draft.trim()}
          className="wb-btn-primary h-8 shrink-0 px-3 text-xs"
        >
          {isSending ? (
            <LoaderCircleIcon size={14} className="animate-spin" />
          ) : (
            <SendIcon size={14} />
          )}
          <span>{isSending ? "..." : "Send"}</span>
        </button>
      </form>
    </div>
  );
}
