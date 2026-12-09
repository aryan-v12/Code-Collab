"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureUserProfile } from "@/lib/sessions/helpers";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

const DASHBOARD_CACHE_PREFIX = "codecollab-dashboard-sessions-v1:";
let signOutInProgress = false;

/**
 * Clears local Supabase auth state and cached dashboard sessions, then redirects to /login.
 * Uses local scope so expired or deleted-user sessions always clear immediately without waiting on remote revocation.
 */
export async function signOutDeletedUserAndRedirect(): Promise<void> {
  if (signOutInProgress) {
    return;
  }
  signOutInProgress = true;

  if (typeof window !== "undefined") {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith(DASHBOARD_CACHE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage cleanup errors
    }
  }

  try {
    const supabase = createClient();
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Proceed cleanly to /login even if local revoke errors
  }

  if (typeof window !== "undefined") {
    window.location.replace("/login");
  }
}

/**
 * Verifies with Supabase Auth (`getUser()`) when a client `profiles` lookup returns null.
 * Recovers newly created users via `ensureUserProfile` instead of logging them out on a race;
 * clears session and redirects to /login only when the auth user is actually missing/invalid.
 */
export async function ensureClientProfileOrSignOut(
  supabase: SupabaseClient<Database>
): Promise<boolean> {
  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      await signOutDeletedUserAndRedirect();
      return false;
    }

    await ensureUserProfile(supabase, user);
    return true;
  } catch {
    return true;
  }
}
