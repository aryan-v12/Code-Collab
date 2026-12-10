"use client";

import { useState } from "react";
import { clearDashboardSessionsCache } from "@/components/dashboard/active-sessions-client";
import { LoaderCircleIcon, LogOutIcon } from "@/components/ui/icons";
import { startRouteProgress } from "@/components/ui/route-progress-bar";
import { createClient } from "@/lib/supabase/client";
import {
  markSignOutStarted,
  redirectToLoginOnce,
} from "@/lib/supabase/client-session-guard";

export function SignOutButton() {
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    markSignOutStarted();
    clearDashboardSessionsCache();
    startRouteProgress();

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
    } catch {
      // Proceed cleanly to /login even if remote revoke fails
    }

    redirectToLoginOnce("assign");
  }

  return (
    <button
      type="button"
      onClick={() => void handleSignOut()}
      disabled={isSigningOut}
      className="wb-btn-secondary h-8 px-3 text-xs"
    >
      {isSigningOut ? (
        <LoaderCircleIcon size={14} className="animate-spin" />
      ) : (
        <LogOutIcon size={14} />
      )}
      <span>{isSigningOut ? "Signing out..." : "Sign Out"}</span>
    </button>
  );
}
