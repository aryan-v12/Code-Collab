import { redirect } from "next/navigation";
import {
  ActiveSessionsClient,
  type DashboardSessionItem,
} from "@/components/dashboard/active-sessions-client";
import { LogOutIcon } from "@/components/ui/icons";
import {
  getCachedAuthIdentity,
  getCachedServerClient,
  verifyOrRecoverMissingProfile,
} from "@/lib/supabase/server";

const NOTICE_MESSAGES: Record<string, string> = {
  session_ended: "That coding session was ended by the host.",
  left_session: "You have left the coding session.",
  access_denied:
    "You do not have access to that workspace. Join with the host's invite code first.",
};

export async function DashboardUserBar() {
  const [supabase, identity] = await Promise.all([
    getCachedServerClient(),
    getCachedAuthIdentity(),
  ]);

  if (!identity) {
    redirect("/login?next=/dashboard");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, avatar_url")
    .eq("id", identity.id)
    .maybeSingle();

  if (!profileError && !profile) {
    const recovered = await verifyOrRecoverMissingProfile();
    if (!recovered) {
      redirect("/auth/signout");
    }
  }

  const avatarUrl =
    profile?.avatar_url ||
    (typeof identity.userMetadata?.avatar_url === "string"
      ? identity.userMetadata.avatar_url
      : null);
  const displayName =
    profile?.full_name || identity.email?.split("@")[0] || "Developer";

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={displayName}
            className="h-5 w-5 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[10px] font-semibold uppercase text-[var(--ink-primary)] ring-1 ring-[var(--border-strong)]">
            {displayName.charAt(0)}
          </span>
        )}
        <span className="hidden text-xs font-medium text-[var(--ink-primary)] sm:inline">
          {displayName}
        </span>
        {identity.email ? (
          <span className="hidden text-xs text-[var(--ink-muted)] md:inline">
            &middot; {identity.email}
          </span>
        ) : null}
      </div>

      <form action="/auth/signout" method="post">
        <button type="submit" className="wb-btn-secondary h-8 px-3 text-xs">
          <LogOutIcon size={14} />
          <span>Sign Out</span>
        </button>
      </form>
    </div>
  );
}

export async function DashboardNoticeBanner({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const noticeText = notice ? NOTICE_MESSAGES[notice] ?? null : null;
  if (!noticeText) {
    return null;
  }

  return (
    <div
      role="status"
      className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[var(--signal-amber)]"
    >
      {noticeText}
    </div>
  );
}

export async function DashboardActiveSessions() {
  const [supabase, identity] = await Promise.all([
    getCachedServerClient(),
    getCachedAuthIdentity(),
  ]);

  if (!identity) {
    redirect("/login?next=/dashboard");
  }

  // Parallelized single-round-trip data fetch for active sessions + host codes
  const [
    { data: profile, error: profileError },
    { data: participations },
    { data: hostCodes },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id")
      .eq("id", identity.id)
      .maybeSingle(),
    supabase
      .from("session_participants")
      .select(
        "role, joined_at, sessions(id, title, language, host_id, is_active, last_activity_at)"
      )
      .eq("user_id", identity.id)
      .order("joined_at", { ascending: false })
      .limit(12),
    supabase.rpc("get_host_invite_codes", { p_session_ids: null }),
  ]);

  if (!profileError && !profile) {
    const recovered = await verifyOrRecoverMissingProfile();
    if (!recovered) {
      redirect("/auth/signout");
    }
  }

  const hostCodeMap = new Map<string, string>();
  for (const row of hostCodes ?? []) {
    hostCodeMap.set(row.session_id, row.short_code);
  }

  const activeSessions: DashboardSessionItem[] = (participations ?? [])
    .map((entry) => {
      const session = Array.isArray(entry.sessions)
        ? entry.sessions[0]
        : entry.sessions;
      if (!session || !session.is_active) {
        return null;
      }
      const isHost = session.host_id === identity.id;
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

  return (
    <ActiveSessionsClient
      userId={identity.id}
      initialSessions={activeSessions}
      renderId={crypto.randomUUID()}
    />
  );
}
