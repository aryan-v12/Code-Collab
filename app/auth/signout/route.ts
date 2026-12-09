import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSupabaseEnvOptional } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

async function clearSessionAndRedirect(
  request: Request,
  scope: "global" | "local"
) {
  const { origin } = new URL(request.url);

  if (getSupabaseEnvOptional()) {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope }).catch(() => {});
  }

  const response = NextResponse.redirect(`${origin}/login`, { status: 303 });
  const cookieStore = await cookies();
  for (const cookie of cookieStore.getAll()) {
    if (cookie.name.startsWith("sb-")) {
      response.cookies.set(cookie.name, "", {
        path: "/",
        maxAge: 0,
      });
    }
  }

  return response;
}

export async function GET(request: Request) {
  return clearSessionAndRedirect(request, "local");
}

export async function POST(request: Request) {
  return clearSessionAndRedirect(request, "global");
}
