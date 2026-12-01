import { toLang } from "@/lib/i18n";
import { getActivityCardById } from "@/server/activities/repository";

export const runtime = "nodejs";

/** One visitor card by id: used when a visitor taps a stop of an itinerary. Public data only. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const card = await getActivityCardById(id, toLang(url.searchParams.get("lang")));
    if (!card) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json({ card }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch (err) {
    console.error("[card]", err);
    return Response.json({ error: "unavailable" }, { status: 500 });
  }
}
