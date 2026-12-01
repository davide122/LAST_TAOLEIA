import { cookies } from "next/headers";
import { PARTNER_COOKIE, sessionCookieOptions } from "@/server/auth/session";
import { partnerHeaders, requirePartnerApi } from "@/server/partner/guard";
import { isSameOrigin } from "@/server/rate-limit";

export async function POST(req: Request) {
  const session = await requirePartnerApi(true);
  if (session instanceof Response) return session;
  if (!isSameOrigin(req)) return new Response(null, { status: 403, headers: partnerHeaders });
  (await cookies()).set(PARTNER_COOKIE, "", sessionCookieOptions(0));
  return new Response(null, { status: 204, headers: partnerHeaders });
}
