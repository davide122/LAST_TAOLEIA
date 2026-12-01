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

export const PARTNER_COOKIE = "taoleia_partner";
export const PARTNER_CACHE_CONTROL = "private, no-store";
const PARTNER_AUDIENCE = "taoleia-partner";

export type PartnerSession = {
  userId: number;
  activityId: number;
  version: number;
  mustChangePassword: boolean;
};

export function partnerSessionMaxAge(session: PartnerSession) {
  return session.mustChangePassword ? 15 * 60 : SESSION_TTL_SECONDS;
}

export async function createPartnerToken(session: PartnerSession): Promise<string> {
  const { userId, ...claims } = session;
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${partnerSessionMaxAge(session)}s`)
    .setAudience(PARTNER_AUDIENCE)
    .sign(authSecret());
}

export async function verifyPartnerToken(token?: string): Promise<PartnerSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret(), { algorithms: ["HS256"], audience: PARTNER_AUDIENCE });
    const userId = Number(payload.sub);
    const { activityId, version, mustChangePassword } = payload;
    if (!Number.isSafeInteger(userId) || userId < 1 ||
        typeof activityId !== "number" || !Number.isSafeInteger(activityId) || activityId < 1 ||
        typeof version !== "number" || !Number.isSafeInteger(version) || version < 0 ||
        typeof mustChangePassword !== "boolean") return null;
    return { userId, activityId, version, mustChangePassword };
  } catch {
    return null;
  }
}
