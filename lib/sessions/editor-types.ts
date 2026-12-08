import type { SessionLanguage } from "@/lib/supabase/database.types";

export interface SessionSnapshotData {
  content: string;
  yjsState: string | null;
  savedAt: string | null;
}

export interface SessionChatMessage {
  id: string;
  userId: string;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface SessionParticipantItem {
  userId: string;
  name: string;
  role: "host" | "editor" | "viewer";
}

export interface SelectedCodeRange {
  text: string;
  startLine: number;
  endLine: number;
}

export interface CollaborativeEditorHandle {
  getCode: () => string;
  getSelectedCode: () => SelectedCodeRange | null;
  revealLine: (line: number) => void;
  undo: () => void;
  redo: () => void;
  saveSnapshotNow: (force?: boolean) => Promise<boolean>;
}

export type AiReviewSeverity = "high" | "medium" | "low";

export interface AiReviewItem {
  line: number;
  title: string;
  severity: AiReviewSeverity;
  explanation: string;
}

export interface AiReviewResult {
  bugs: AiReviewItem[];
  suggestions: AiReviewItem[];
  best_practices: AiReviewItem[];
  summary: string;
  remaining_quota: number | null;
  byok?: boolean;
  model?: string;
}

export interface AiQuotaStatus {
  usedToday: number;
  remainingQuota: number;
  dailyLimit: number;
  resetAt: string | null;
}

export interface CodeRunResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  executionTimeMs: number | null;
  language: SessionLanguage;
  version?: string;
}

export interface VoicePeerPresenceState {
  userId: string;
  name: string;
  voicePeerId: string | null;
  voiceMuted: boolean;
  voiceSpeaking: boolean;
}

export interface YjsSyncRequestPayload {
  requesterClientId: number;
  stateVector: string;
}

export interface YjsSyncResponsePayload {
  targetClientId: number;
  update: string;
  awarenessUpdate?: string;
}

export interface YjsUpdatePayload {
  update: string;
}

export interface AwarenessUpdatePayload {
  update: string;
}

export interface LanguageChangedPayload {
  language: SessionLanguage;
  changedBy: string;
}

export interface ChatMessageBroadcastPayload {
  message: SessionChatMessage;
}

export interface EditorRealtimeHandlers {
  onChannelSubscribed: () => void;
  onYjsUpdate: (payload: YjsUpdatePayload) => void;
  onYjsSyncRequest: (payload: YjsSyncRequestPayload) => void;
  onYjsSyncResponse: (payload: YjsSyncResponsePayload) => void;
  onAwarenessUpdate: (payload: AwarenessUpdatePayload) => void;
  onPeerLeave: (userId: string) => void;
}
