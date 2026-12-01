import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { queryOne } from "../db";
import { PARTNER_CACHE_CONTROL, PARTNER_COOKIE, verifyPartnerToken, type PartnerSession } from "../auth/session";

export const partnerHeaders = { "Cache-Control": PARTNER_CACHE_CONTROL };

export const getPartnerSession = cache(async () => {
  const token = (await cookies()).get(PARTNER_COOKIE)?.value;
  const session = await verifyPartnerToken(token);
  if (!session) return null;
  const user = await queryOne<{ name: string }>(
    `SELECT name FROM partner_users
      WHERE id = $1 AND activity_id = $2 AND session_version = $3 AND NOT disabled
        AND must_change_password = $4 AND (NOT must_change_password OR temporary_password_used)`,
    [session.userId, session.activityId, session.version, session.mustChangePassword],
  );
  return user ? { ...session, name: user.name } : null;
});

export async function requirePartnerPage(passwordPage = false) {
  const session = await getPartnerSession();
  if (!session) redirect("/partner/login");
  if (session.mustChangePassword && !passwordPage) redirect("/partner/password");
  if (!session.mustChangePassword && passwordPage) redirect("/partner");
  return session;
}

export async function requirePartnerAction(): Promise<PartnerSession> {
  const session = await getPartnerSession();
  if (!session || session.mustChangePassword) throw new Error("Accesso partner richiesto.");
  return session;
}

export async function requirePartnerApi(allowTemporary = false) {
  const session = await getPartnerSession();
  if (!session || (session.mustChangePassword && !allowTemporary)) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: partnerHeaders });
  }
  return session;
}
