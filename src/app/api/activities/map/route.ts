import { toLang } from "@/lib/i18n";
import { getPublicMap } from "@/server/activities/repository";
import { publicActivityHeaders } from "@/server/activities/public-cache";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const lang = toLang(new URL(req.url).searchParams.get("lang"));
  try {
    return Response.json(await getPublicMap(lang), { headers: publicActivityHeaders });
  } catch (err) {
    console.error("[map] failed", err);
    return Response.json({ error: "unavailable" }, { status: 500 });
  }
}
