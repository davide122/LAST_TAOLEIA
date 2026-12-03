import { NextResponse, type NextRequest } from "next/server";
import { PUBLIC_LANG_HEADER, publicLanguage } from "./lib/public-links";
import { PARTNER_CACHE_CONTROL, PARTNER_COOKIE, SESSION_COOKIE, verifyPartnerToken, verifySessionToken } from "./server/auth/session";

/**
 * First line of defence for the admin area. Every admin page and API handler
 * also re-checks the session itself (see server/auth/guard.ts).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (/^\/(place|itinerary|event)\/[^/]+\/?$/.test(pathname)) {
    const headers = new Headers(request.headers);
    headers.set(PUBLIC_LANG_HEADER, publicLanguage(request.nextUrl.searchParams.get("lang")));
    return NextResponse.next({ request: { headers } });
  }

  const partner = pathname === "/partner" || pathname.startsWith("/partner/") || pathname.startsWith("/api/partner/");
  const area = partner ? "partner" : "admin";
  const headers = partner ? { "Cache-Control": PARTNER_CACHE_CONTROL } : undefined;
  const isPublic = pathname === `/${area}/login` || pathname === `/api/${area}/auth/login`;
  if (isPublic) return NextResponse.next({ headers });

  const session = partner
    ? await verifyPartnerToken(request.cookies.get(PARTNER_COOKIE)?.value)
    : await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next({ headers });

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
  }
  const login = new URL(`/${area}/login`, request.url);
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login, { headers });
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/partner/:path*", "/api/partner/:path*", "/place/:slug", "/itinerary/:slug", "/event/:slug"],
};
