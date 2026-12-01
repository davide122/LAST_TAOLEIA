import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken, type AdminSession } from "./session";

/**
 * Data-access guards. The proxy already blocks unauthenticated requests, but every
 * admin page and admin route handler checks again here, so a matcher mistake can
 * never expose data.
 */

export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

/** For server components: redirects to the login page when there is no session. */
export async function requireAdminPage(): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  return session;
}

/** For route handlers: returns a 401 response to send back, or the session. */
export async function requireAdminApi(): Promise<AdminSession | Response> {
  const session = await getAdminSession();
  if (!session) return Response.json({ error: "unauthorized" }, { status: 401 });
  return session;
}
