import { cookies } from "next/headers";
import { createPartnerToken, PARTNER_COOKIE, partnerSessionMaxAge, sessionCookieOptions } from "@/server/auth/session";
import { authenticatePartner, PartnerLoginInput } from "@/server/partner/accounts";
import { partnerHeaders } from "@/server/partner/guard";
import { clientIp, isSameOrigin, rateLimit, RULES } from "@/server/rate-limit";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return new Response(null, { status: 403, headers: partnerHeaders });
  const limit = rateLimit(`partner-login:${clientIp(req)}`, RULES.login);
  if (!limit.ok) return new Response(null, { status: 429, headers: { ...partnerHeaders, "Retry-After": String(limit.retryAfterSeconds) } });
  const input = PartnerLoginInput.safeParse(await req.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 401, headers: partnerHeaders });
  const session = await authenticatePartner(input.data);
  if (!session) return new Response(null, { status: 401, headers: partnerHeaders });
  (await cookies()).set(PARTNER_COOKIE, await createPartnerToken(session), sessionCookieOptions(partnerSessionMaxAge(session)));
  return Response.json({ mustChangePassword: session.mustChangePassword }, { headers: partnerHeaders });
}
