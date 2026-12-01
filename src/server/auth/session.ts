import { SignJWT, jwtVerify } from "jose";
import { authSecret } from "../env";

export const SESSION_COOKIE = "taoleia_admin";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // one working day

export type AdminSession = { userId: number; email: string };

export async function createSessionToken(session: AdminSession): Promise<string> {
  return new SignJWT({ email: session.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(session.userId))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .setAudience("taoleia-admin")
    .sign(authSecret());
}

/** Returns the session, or null for a missing, expired, tampered or misconfigured token. */
export async function verifySessionToken(token: string | undefined | null): Promise<AdminSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), {
      algorithms: ["HS256"],
      audience: "taoleia-admin",
    });
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || typeof payload.email !== "string") return null;
    return { userId, email: payload.email };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
