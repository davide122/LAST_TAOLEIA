import { z } from "zod";
import { isLang } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import { qrDrawing } from "@/server/qr/svg";

export const runtime = "nodejs";

const Query = z.object({ book: z.coerce.number().int().positive().max(2_147_483_647), lang: z.string().refine(isLang) });

/**
 * QR shown on a totem to continue on the visitor's own phone (booking requests need
 * personal details, which must never be typed on a public screen). Only our own URLs.
 */
export async function GET(req: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return new Response("invalid", { status: 400 });
  const url = new URL("/", siteUrl());
  url.searchParams.set("lang", parsed.data.lang);
  url.searchParams.set("book", String(parsed.data.book));
  url.searchParams.set("src", "totem-handoff");
  const { size, path } = qrDrawing(url.href);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#061f24"/></svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
}
