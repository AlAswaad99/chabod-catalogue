import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { safeNext } from "@/lib/safe-next";

// /offline only shows songs already saved on the device.
const PUBLIC_PATHS = ["/login", "/api/auth/", "/offline"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // IMPORTANT: do not remove — this refreshes the auth token and must run
  // before any route logic that depends on the session. getClaims() verifies
  // the JWT locally (cached JWKS) instead of calling the Auth server on
  // every request like getUser() does — see src/lib/auth.ts.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;
  const role = (user?.app_metadata as { role?: string } | undefined)?.role;

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((path) => pathname.startsWith(path));

  // A shared link opened while signed out comes back to that page after sign-in.
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (!pathname.startsWith("/api/") && pathname !== "/" && pathname !== "/catalogue") {
      url.searchParams.set("next", pathname + request.nextUrl.search);
    }
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    const next = safeNext(request.nextUrl.searchParams.get("next"));
    url.search = "";
    url.pathname = "/catalogue";
    return NextResponse.redirect(next ? new URL(next, request.url) : url);
  }

  const mayEnter = pathname.startsWith("/admin")
    ? role === "admin"
    : !pathname.startsWith("/worship") || role === "admin" || role === "leader";
  if (user && !mayEnter) {
    const url = request.nextUrl.clone();
    url.pathname = "/catalogue";
    return NextResponse.redirect(url);
  }

  return response;
}
