import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

export async function createClient() {
  await io();
  const cookieStore = await cookies();
  const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();

  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component where response cookies cannot be mutated directly;
          // session token refreshes are persisted by proxy.ts.
        }
      },
    },
  });
}

export const getCachedServerClient = cache(async () => createClient());

export interface ServerAuthIdentity {
  id: string;
  email: string | null;
  userMetadata: Record<string, unknown> | undefined;
}

/**
 * Deduplicates authentication across all Server Components within a single RSC pass
 * using React cache() + fast local JWT claims verification when supported.
 */
export const getCachedAuthIdentity = cache(
  async (): Promise<ServerAuthIdentity | null> => {
    const supabase = await getCachedServerClient();
    try {
      const { data: claimsData } = await supabase.auth.getClaims();
      if (claimsData?.claims?.sub) {
        const claims = claimsData.claims;
        return {
          id: String(claims.sub),
          email: typeof claims.email === "string" ? claims.email : null,
          userMetadata:
            claims.user_metadata && typeof claims.user_metadata === "object"
              ? (claims.user_metadata as Record<string, unknown>)
              : undefined,
        };
      }
    } catch {
      // Fall back cleanly to getUser()
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return null;
    }

    return {
      id: user.id,
      email: user.email ?? null,
      userMetadata: user.user_metadata as Record<string, unknown> | undefined,
    };
  }
);
