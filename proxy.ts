import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/login", "/auth/", "/api/webhooks/", "/api/public/", "/api/cron/", "/api/health"];

/**
 * Optimistic check only: refreshes the Supabase session cookie and sends visitors
 * without one to /login. Real authorization happens in lib/auth.ts on every page and action.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next(); // local dev mode (see lib/auth.ts)

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const { pathname } = request.nextUrl;
  // Webhooks and public endpoints never carry a session: skip the auth check entirely.
  if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p)) && pathname !== "/login") return response;

  // Refreshes an expiring session and verifies the JWT (locally, with asymmetric keys).
  // If Supabase is slow to answer (e.g. a token refresh), don't hold the page hostage:
  // let the request through and let the page's own check (lib/auth.ts) decide.
  const result = await Promise.race([
    supabase.auth.getClaims().then(({ data }) => ({ claims: data?.claims ?? null })),
    new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 5_000)),
  ]).catch(() => ({ claims: null }));
  if (result === "timeout") {
    console.warn("[proxy] session check timed out for", pathname);
    return response;
  }
  if (!result.claims &&!PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.png|bavexa-logo.png).*)"],
};
