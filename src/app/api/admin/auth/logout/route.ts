import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/session";

export const runtime = "nodejs";

export async function POST() {
  (await cookies()).set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return Response.json({ ok: true });
}
