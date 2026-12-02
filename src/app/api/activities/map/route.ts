import { after } from "next/server";
import { toLang } from "@/lib/i18n";
import { fillMissingCoordinates } from "@/server/activities/coordinates";
import { getPublicMap } from "@/server/activities/repository";
import { publicActivityHeaders } from "@/server/activities/public-cache";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const lang = toLang(new URL(req.url).searchParams.get("lang"));
  try {
    // Places with only a short Maps link get their coordinates resolved once and saved.
    // Wait a little so the first visitor already sees them; anything slower finishes after the response.
    const filling = fillMissingCoordinates(60).catch((err) => { console.error("[map] coordinates", err); return 0; });
    await Promise.race([filling, new Promise((resolve) => setTimeout(resolve, 8_000))]);
    after(() => filling);
    return Response.json(await getPublicMap(lang), { headers: publicActivityHeaders });
  } catch (err) {
    console.error("[map] failed", err);
    return Response.json({ error: "unavailable" }, { status: 500 });
  }
}
