import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { z } from "zod";
import { queryOne } from "@/server/db";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/session";
import { clientIp, isSameOrigin, rateLimitGlobal, RULES } from "@/server/rate-limit";

export const runtime = "nodejs";

const Body = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

// A valid bcrypt hash of a random string: comparing against it when the user does
// not exist keeps response time equal, so attackers cannot probe which emails exist.
const DUMMY_HASH = "$2b$10$e6eSM4jaw0tyuq3zyDDd2.ggXQjQQFq1/vO4XJ0.eKOM9aHlEuvjq";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });

  const limit = await rateLimitGlobal(`login:${clientIp(req)}`, RULES.login);
  if (!limit.ok) {
    return Response.json(
      { error: "too_many_attempts" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_credentials" }, { status: 401 });

  const email = parsed.data.email.toLowerCase().trim();
  let user: { id: number; email: string; password: string } | null;
  try {
    user = await queryOne(`SELECT id, email, password FROM users WHERE lower(email) = $1 LIMIT 1`, [email]);
  } catch (err) {
    console.error("[login] database unavailable", err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }

  const valid = await bcrypt.compare(parsed.data.password, user?.password ?? DUMMY_HASH);
  if (!user || !valid) return Response.json({ error: "invalid_credentials" }, { status: 401 });

  const token = await createSessionToken({ userId: user.id, email: user.email });
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
  return Response.json({ ok: true });
}
