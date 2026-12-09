import type { User, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

const SHORT_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/**
 * Normalizes a host-shared invite short code entered on the dashboard.
 */
export function normalizeInviteCode(rawInput: string): string {
  return rawInput.trim();
}

/**
 * Checks whether a string is a valid UUID v1-v5 format before querying uuid columns.
 */
export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

/**
 * Generates an 8-character readable short code (e.g. "cc-k8m4p2x9").
 */
export function generateShortCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = "";
  for (let i = 0; i < bytes.length; i += 1) {
    code += SHORT_CODE_ALPHABET[bytes[i] % SHORT_CODE_ALPHABET.length];
  }
  return `cc-${code}`;
}

/**
 * Guarantees a profiles row exists for an authenticated user (handles users created
 * before the auth.users signup trigger was applied).
 */
export async function ensureUserProfile(
  supabase: SupabaseClient<Database>,
  user: Pick<User, "id" | "email"> & {
    user_metadata?: Record<string, unknown> | null;
  }
): Promise<void> {
  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    (typeof metadata?.full_name === "string" && metadata.full_name) ||
    (typeof metadata?.name === "string" && metadata.name) ||
    user.email?.split("@")[0] ||
    null;
  const avatarUrl =
    typeof metadata?.avatar_url === "string" ? metadata.avatar_url : null;

  await supabase.from("profiles").upsert(
    {
      id: user.id,
      full_name: rawName,
      avatar_url: avatarUrl,
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
}
