import { NextResponse, type NextRequest } from "next/server";

/**
 * - CORS for the Chrome extension API (Bearer-key auth only, no cookies).
 * - Redirect unauthenticated users away from app pages (cheap cookie presence check;
 *   real validation happens server-side).
 */
const APP_PREFIXES = ["/dashboard", "/discover", "/companies", "/contacts", "/campaigns", "/inbox", "/resume", "/opportunities", "/settings", "/onboarding"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/ext/")) {
    const origin = req.headers.get("origin") ?? "";
    const allowed = origin.startsWith("chrome-extension://") ? origin : "";
    if (req.method === "OPTIONS") {
      return new NextResponse(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": allowed,
          "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
          "Access-Control-Allow-Headers": "Authorization,Content-Type",
          "Access-Control-Max-Age": "86400",
        },
      });
    }
    const res = NextResponse.next();
    if (allowed) res.headers.set("Access-Control-Allow-Origin", allowed);
    return res;
  }
  if (APP_PREFIXES.some((p) => pathname.startsWith(p)) && !req.cookies.get("hr_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/api/ext/:path*", "/((?!_next|favicon|api).*)"] };
