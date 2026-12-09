"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  ensureUserProfile,
  generateShortCode,
  normalizeInviteCode,
} from "@/lib/sessions/helpers";
import { isSessionLanguage } from "@/lib/supabase/database.types";
import { createClient, getCachedAuthIdentity } from "@/lib/supabase/server";

export interface SessionActionState {
  error: string | null;
}

export async function createSessionAction(
  _prevState: SessionActionState,
  formData: FormData
): Promise<SessionActionState> {
  const rawTitle = String(formData.get("title") ?? "").trim();
  const rawLanguage = String(formData.get("language") ?? "javascript").trim();

  if (!rawTitle) {
    return { error: "Please enter a session title." };
  }
  if (rawTitle.length > 120) {
    return { error: "Session title must be 120 characters or fewer." };
  }
  if (!isSessionLanguage(rawLanguage)) {
    return { error: "Please choose a supported programming language." };
  }

  const [supabase, identity] = await Promise.all([
    createClient(),
    getCachedAuthIdentity(),
  ]);

  if (!identity) {
    redirect("/login?next=/dashboard");
  }

  let createdSessionId: string | null = null;
  let lastError: string | null = null;
  let profileRecovered = false;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const shortCode = generateShortCode();
    const { data, error } = await supabase
      .from("sessions")
      .insert({
        short_code: shortCode,
        title: rawTitle,
        language: rawLanguage,
        host_id: identity.id,
      })
      .select("id")
      .single();

    if (!error && data) {
      createdSessionId = data.id;
      break;
    }

    if (error?.code === "23503" && !profileRecovered) {
      profileRecovered = true;
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        redirect("/login");
      }
      await ensureUserProfile(supabase, user);
      continue;
    }

    lastError = error?.message ?? "Failed to create coding session.";
    if (error?.code !== "23505") {
      break;
    }
  }

  if (!createdSessionId) {
    return { error: lastError ?? "Unable to create session." };
  }

  const { error: participantError } = await supabase
    .from("session_participants")
    .upsert(
      {
        session_id: createdSessionId,
        user_id: identity.id,
        role: "host",
      },
      { onConflict: "session_id,user_id" }
    );

  if (participantError) {
    return { error: participantError.message };
  }

  revalidatePath("/dashboard");
  redirect(`/session/${encodeURIComponent(createdSessionId)}`);
}

export async function invalidateDashboardCacheAction(): Promise<void> {
  revalidatePath("/dashboard");
}

export async function joinSessionAction(
  _prevState: SessionActionState,
  formData: FormData
): Promise<SessionActionState> {
  const inviteCode = normalizeInviteCode(
    String(formData.get("shortCode") ?? "")
  );

  if (!inviteCode) {
    return { error: "Enter the invite code shared by the session host." };
  }

  const [supabase, identity] = await Promise.all([
    createClient(),
    getCachedAuthIdentity(),
  ]);

  if (!identity) {
    redirect("/login?next=/dashboard");
  }

  let [{ data: profile, error: profileError }, { data, error }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id")
        .eq("id", identity.id)
        .maybeSingle(),
      supabase.rpc("join_session", {
        p_short_code: inviteCode,
      }),
    ]);

  if ((!profileError && !profile) || error?.code === "23503") {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      redirect("/login");
    }
    await ensureUserProfile(supabase, user);
    if (error?.code === "23503") {
      const retry = await supabase.rpc("join_session", {
        p_short_code: inviteCode,
      });
      data = retry.data;
      error = retry.error;
    }
    profile = { id: user.id };
    profileError = null;
  }

  if (error || !data || data.length === 0) {
    return {
      error:
        error?.message ||
        "Invalid invite code or this session has already ended.",
    };
  }

  revalidatePath("/dashboard");
  redirect(`/session/${encodeURIComponent(data[0].session_id)}`);
}
