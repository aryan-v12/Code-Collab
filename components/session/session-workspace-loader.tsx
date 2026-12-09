import Link from "next/link";
import { redirect } from "next/navigation";
import { SessionWorkspace } from "@/components/session/session-workspace";
import type {
  AiQuotaStatus,
  SessionChatMessage,
  SessionParticipantItem,
  SessionSnapshotData,
} from "@/lib/sessions/editor-types";
import { ensureUserProfile, isValidUuid } from "@/lib/sessions/helpers";
import {
  getCachedAuthIdentity,
  getCachedServerClient,
} from "@/lib/supabase/server";

interface SessionWorkspaceLoaderProps {
  params: Promise<{ id: string }>;
}

function AccessDeniedCard({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div className="wb-card w-full max-w-md p-6 text-center">
        <h1 className="text-lg font-semibold text-[var(--ink-primary)]">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">{message}</p>
        <Link
          href="/dashboard"
          prefetch={false}
          className="wb-btn-primary mt-5 h-9 px-4 text-xs"
        >
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}

export async function SessionWorkspaceLoader({
  params,
}: SessionWorkspaceLoaderProps) {
  const { id } = await params;
  const sessionId = decodeURIComponent(id);

  const [supabase, identity] = await Promise.all([
    getCachedServerClient(),
    getCachedAuthIdentity(),
  ]);

  if (!identity) {
    redirect(`/login?next=${encodeURIComponent(`/session/${id}`)}`);
  }

  if (!isValidUuid(sessionId)) {
    return (
      <AccessDeniedCard
        title="Access restricted"
        message="Join sessions from your dashboard using the host's invite code."
      />
    );
  }

  const [{ data: membership }, { data: session }, { data: existingProfile }] =
    await Promise.all([
      supabase
        .from("session_participants")
        .select("role")
        .eq("session_id", sessionId)
        .eq("user_id", identity.id)
        .maybeSingle(),
      supabase
        .from("sessions")
        .select("id, title, language, host_id, is_active")
        .eq("id", sessionId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("id")
        .eq("id", identity.id)
        .maybeSingle(),
    ]);

  if (!membership || !session) {
    return (
      <AccessDeniedCard
        title="Access denied"
        message="Only registered session participants can access this workspace. Join from the dashboard with the host's invite code."
      />
    );
  }

  if (!session.is_active) {
    return (
      <AccessDeniedCard
        title="Session ended by host"
        message="This coding session has already ended and is closed."
      />
    );
  }

  if (!existingProfile) {
    await ensureUserProfile(supabase, {
      id: identity.id,
      email: identity.email ?? undefined,
      user_metadata: identity.userMetadata ?? null,
    });
  }

  const isHost = session.host_id === identity.id;

  const [
    inviteCodeResult,
    participantsResult,
    latestSnapshotResult,
    chatMessagesResult,
    quotaResult,
  ] = await Promise.all([
    isHost
      ? supabase.rpc("get_host_invite_codes", {
          p_session_ids: [session.id],
        })
      : Promise.resolve({ data: null }),
    supabase
      .from("session_participants")
      .select("user_id, role, joined_at, profiles(full_name, avatar_url)")
      .eq("session_id", session.id)
      .order("joined_at", { ascending: true }),
    supabase
      .from("code_snapshots")
      .select("content, yjs_state, created_at")
      .eq("session_id", session.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("chat_messages")
      .select("id, user_id, content, created_at, profiles(full_name)")
      .eq("session_id", session.id)
      .order("created_at", { ascending: true })
      .limit(100),
    supabase.rpc("get_ai_review_quota", { p_daily_limit: 5 }),
  ]);

  const inviteCodeRow = Array.isArray(inviteCodeResult.data)
    ? inviteCodeResult.data[0]
    : inviteCodeResult.data;
  const inviteCode = isHost ? inviteCodeRow?.short_code ?? null : null;

  const participants: SessionParticipantItem[] = (
    participantsResult.data ?? []
  ).map((member) => {
    const profile = Array.isArray(member.profiles)
      ? member.profiles[0]
      : member.profiles;
    const name =
      profile?.full_name ||
      (member.user_id === identity.id ? identity.email : null) ||
      "Participant";
    return {
      userId: member.user_id,
      name,
      role: member.role,
    };
  });

  const currentUserParticipant = participantsResult.data?.find(
    (member) => member.user_id === identity.id
  );
  const currentUserProfile = Array.isArray(currentUserParticipant?.profiles)
    ? currentUserParticipant.profiles[0]
    : currentUserParticipant?.profiles;
  const userMetadata = identity.userMetadata;
  const currentUserAvatarUrl =
    currentUserProfile?.avatar_url ||
    (typeof userMetadata?.avatar_url === "string"
      ? userMetadata.avatar_url
      : null);

  const currentUserName =
    participants.find((p) => p.userId === identity.id)?.name ||
    identity.email?.split("@")[0] ||
    "Collaborator";

  const initialSnapshot: SessionSnapshotData = {
    content: latestSnapshotResult.data?.content ?? "",
    yjsState: latestSnapshotResult.data?.yjs_state ?? null,
    savedAt: latestSnapshotResult.data?.created_at ?? null,
  };

  const participantNameById = new Map(
    participants.map((member) => [member.userId, member.name])
  );

  const initialMessages: SessionChatMessage[] = (
    chatMessagesResult.data ?? []
  ).map((row) => {
    const profile = Array.isArray(row.profiles)
      ? row.profiles[0]
      : row.profiles;
    const senderName =
      profile?.full_name ||
      participantNameById.get(row.user_id) ||
      "Participant";
    return {
      id: row.id,
      userId: row.user_id,
      senderName,
      content: row.content,
      createdAt: row.created_at,
    };
  });

  const quotaRow = Array.isArray(quotaResult.data)
    ? quotaResult.data[0]
    : quotaResult.data;

  const initialQuota: AiQuotaStatus = {
    usedToday: quotaRow?.used_today ?? 0,
    remainingQuota: quotaRow?.remaining_quota ?? 5,
    dailyLimit: quotaRow?.daily_limit ?? 5,
    resetAt: quotaRow?.reset_at ?? null,
  };

  return (
    <SessionWorkspace
      key={session.id}
      session={{
        id: session.id,
        title: session.title,
        language: session.language,
      }}
      isHost={isHost}
      inviteCode={inviteCode}
      currentUserId={identity.id}
      currentUserName={currentUserName}
      currentUserAvatarUrl={currentUserAvatarUrl}
      initialParticipants={participants}
      initialSnapshot={initialSnapshot}
      initialMessages={initialMessages}
      initialQuota={initialQuota}
    />
  );
}
