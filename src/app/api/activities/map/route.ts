import { toLang } from "@/lib/i18n";
import { listMapPoints } from "@/server/activities/repository";

export const runtime = "nodejs";

/** Geolocated activities for the public map. Contains no private fields. */
export async function GET(req: Request) {
  const lang = toLang(new URL(req.url).searchParams.get("lang"));
  try {
    const points = await listMapPoints(lang);
    return Response.json(
      { points },
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=3600" } },
    );
  } catch (err) {
    console.error("[map] failed", err);
    return Response.json({ error: "unavailable" }, { status: 500 });
  }
}
