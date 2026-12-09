import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { getSupabaseEnvOptional } from "./env";

const PROTECTED_PREFIXES = ["/dashboard", "/session"];
const AUTH_ROUTES = ["/login", "/signup"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

function isBypassedRoute(pathname: string): boolean {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/auth/signout" ||
    pathname.startsWith("/auth/signout/") ||
    pathname === "/privacy" ||
    pathname === "/terms"
  );
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(
      (cookie) =>
        cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token")
    );
}

export function sanitizeRedirectPath(
  nextPath: string | null | undefined
): string {
  if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return "/dashboard";
  }
  return nextPath;
}

export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Sensitive API routes enforce strict remote supabase.auth.getUser() directly,
  // and /auth/signout clears cookies directly without extra auth overhead.
  if (isBypassedRoute(pathname)) {
    return NextResponse.next({ request });
  }

  const env = getSupabaseEnvOptional();
  if (!env) {
    if (isProtectedPath(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      loginUrl.searchParams.set(
        "error",
        "Supabase environment variables are not configured."
      );
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  const hasAuthCookie = hasSupabaseAuthCookie(request);

  // Zero-hop fast path: skip auth work completely on public/auth routes without cookies
  if (!hasAuthCookie && !isProtectedPath(pathname)) {
    return NextResponse.next({ request });
  }

  // Zero-hop fast redirect for clearly unauthenticated requests to protected routes
  if (!hasAuthCookie && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.supabaseUrl,
    env.supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Local JWT claim check (uses JWKS verification locally; falls back cleanly if needed)
  let isAuthenticated = false;
  try {
    const { data: claimsData } = await supabase.auth.getClaims();
    isAuthenticated = Boolean(claimsData?.claims?.sub);
  } catch {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);
  }

  if (!isAuthenticated && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    const redirectResponse = NextResponse.redirect(loginUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  const isPrefetch =
    request.headers.has("next-router-prefetch") ||
    request.headers.has("next-router-segment-prefetch");

  if (isAuthenticated && isAuthRoute(pathname) && !isPrefetch) {
    const destination = sanitizeRedirectPath(
      request.nextUrl.searchParams.get("next")
    );
    const redirectUrl = new URL(destination, request.url);
    const redirectResponse = NextResponse.redirect(redirectUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  return supabaseResponse;
}
