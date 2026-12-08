import Link from "next/link";
import { redirect } from "next/navigation";
import { SessionForms } from "@/components/dashboard/session-forms";
import { CopyCodeButton } from "@/components/session/copy-code-button";
import { BrandMark } from "@/components/ui/brand-logo";
import { LogOutIcon } from "@/components/ui/icons";
import { ensureUserProfile } from "@/lib/sessions/helpers";
import { SESSION_LANGUAGES } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const LANGUAGE_LABEL_MAP = new Map(
  SESSION_LANGUAGES.map((item) => [item.value, item.label])
);

const NOTICE_MESSAGES: Record<string, string> = {
  session_ended: "That coding session was ended by the host.",
  left_session: "You have left the coding session.",
  access_denied:
    "You do not have access to that workspace. Join with the host's invite code first.",
};

interface DashboardContentProps {
  searchParams: Promise<{ notice?: string }>;
}

export async function DashboardContent({
  searchParams,
}: DashboardContentProps) {
  const supabase = await createClient();
  const [{ notice }, { data: authData }] = await Promise.all([
    searchParams,
    supabase.auth.getUser(),
  ]);

  const user = authData.user;
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  await ensureUserProfile(supabase, user);

  const [{ data: profile }, { data: participations }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, avatar_url, plan_tier, ai_reviews_today")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("session_participants")
      .select(
        "role, joined_at, sessions(id, title, language, host_id, is_active, last_activity_at)"
      )
      .eq("user_id", user.id)
      .order("joined_at", { ascending: false })
      .limit(12),
  ]);

  const rawActiveEntries = (participations ?? [])
    .map((entry) => {
      const session = Array.isArray(entry.sessions)
        ? entry.sessions[0]
        : entry.sessions;
      if (!session || !session.is_active) {
        return null;
      }
      return {
        id: session.id,
        title: session.title,
        language: session.language,
        role: entry.role,
        isHost: session.host_id === user.id,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const hostedSessionIds = rawActiveEntries
    .filter((entry) => entry.isHost)
    .map((entry) => entry.id);

  const hostCodeMap = new Map<string, string>();
  if (hostedSessionIds.length > 0) {
    const { data: hostCodes } = await supabase.rpc("get_host_invite_codes", {
      p_session_ids: hostedSessionIds,
    });
    for (const row of hostCodes ?? []) {
      hostCodeMap.set(row.session_id, row.short_code);
    }
  }

  const activeSessions = rawActiveEntries.map((entry) => ({
    ...entry,
    shortCode: entry.isHost ? hostCodeMap.get(entry.id) ?? null : null,
  }));

  const userMeta = user.user_metadata as Record<string, unknown> | undefined;
  const avatarUrl =
    profile?.avatar_url ||
    (typeof userMeta?.avatar_url === "string" ? userMeta.avatar_url : null);
  const displayName =
    profile?.full_name || user.email?.split("@")[0] || "Developer";
  const noticeText = notice ? NOTICE_MESSAGES[notice] ?? null : null;

  return (
    <div>
      <header className="border-b border-[#232329] bg-[#0A0A0B]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight text-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          >
            <BrandMark size={24} />
            <span>CodeCollab</span>
          </Link>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-md border border-[#232329] bg-[#111113] px-2.5 py-1">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#18181B] text-[10px] font-semibold uppercase text-[#F4F4F5] ring-1 ring-[#34343D]">
                  {displayName.charAt(0)}
                </span>
              )}
              <span className="hidden text-xs font-medium text-[#F4F4F5] sm:inline">
                {displayName}
              </span>
              <span className="hidden text-xs text-[#71717A] md:inline">
                &middot; {user.email}
              </span>
            </div>

            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="wb-btn-secondary h-8 px-3 text-xs"
              >
                <LogOutIcon size={14} />
                <span>Sign Out</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5]">
            Workspaces
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Create a private collaborative room or enter a host invite code to
            join an active session.
          </p>
        </div>

        {noticeText ? (
          <div
            role="status"
            className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[#F59E0B]"
          >
            {noticeText}
          </div>
        ) : null}

        <SessionForms />

        <section className="wb-card p-6">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#232329] pb-3.5">
            <div>
              <h2 className="text-base font-semibold tracking-[-0.015em] text-[#F4F4F5]">
                Your Active Sessions
              </h2>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Resume active rooms you host or joined.
              </p>
            </div>
            <span className="rounded-md border border-[#232329] bg-[#18181B] px-2.5 py-1 font-mono text-xs tabular-nums text-[#A1A1AA]">
              {activeSessions.length} active
            </span>
          </div>

          {activeSessions.length === 0 ? (
            <div className="rounded-md border border-dashed border-[#232329] bg-[#0A0A0B] p-8 text-center text-sm text-[#71717A]">
              No active sessions yet. Create a room on the left or join using a
              host invite code on the right.
            </div>
          ) : (
            <ul className="divide-y divide-[#232329]">
              {activeSessions.map((session) => (
                <li
                  key={session.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/session/${encodeURIComponent(session.id)}`}
                        prefetch={false}
                        className="truncate rounded text-sm font-medium text-[#F4F4F5] transition duration-150 hover:text-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
                      >
                        {session.title}
                      </Link>
                      <span className="rounded-md border border-[#232329] bg-[#18181B] px-2 py-0.5 font-mono text-[11px] text-[#A1A1AA]">
                        {LANGUAGE_LABEL_MAP.get(session.language) ??
                          session.language}
                      </span>
                      <span className="rounded-md border border-[#232329] bg-[#0A0A0B] px-2 py-0.5 text-[11px] capitalize text-[#71717A]">
                        {session.role}
                      </span>
                    </div>
                    {session.isHost && session.shortCode ? (
                      <p className="mt-1 font-mono text-xs text-[#71717A]">
                        Invite Code:{" "}
                        <span className="text-[#10B981]">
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
      </div>
    </div>
  );
}
