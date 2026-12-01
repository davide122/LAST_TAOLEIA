import { cookies } from "next/headers";
import { z } from "zod";
import { createPartnerToken, PARTNER_COOKIE, sessionCookieOptions } from "@/server/auth/session";
import { NewPartnerPassword, replaceTemporaryPassword } from "@/server/partner/accounts";
import { partnerHeaders, requirePartnerApi } from "@/server/partner/guard";
import { isSameOrigin, rateLimit, RULES } from "@/server/rate-limit";

const Body = z.object({ password: NewPartnerPassword, repeat: z.string() }).refine((value) => value.password === value.repeat);

export async function POST(req: Request) {
  const session = await requirePartnerApi(true);
  if (session instanceof Response) return session;
  if (!session.mustChangePassword || !isSameOrigin(req)) return new Response(null, { status: 403, headers: partnerHeaders });
  if (!rateLimit(`partner-password:${session.userId}`, RULES.login).ok) return new Response(null, { status: 429, headers: partnerHeaders });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400, headers: partnerHeaders });
  const updated = await replaceTemporaryPassword(session, parsed.data.password);
  if (!updated) return new Response(null, { status: 409, headers: partnerHeaders });
  (await cookies()).set(PARTNER_COOKIE, await createPartnerToken(updated), sessionCookieOptions());
  return Response.json({ ok: true }, { headers: partnerHeaders });
}
