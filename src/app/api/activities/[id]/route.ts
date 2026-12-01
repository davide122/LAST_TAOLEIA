import { toLang } from "@/lib/i18n";
import { EntityId } from "@/server/admin/validation";
import { getActivityCardById } from "@/server/activities/repository";
import { publicActivityHeaders } from "@/server/activities/public-cache";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = EntityId.safeParse(Number((await params).id)).data;
  if (!id) return Response.json({ error: "not_found" }, { status: 404 });
  const lang = toLang(new URL(req.url).searchParams.get("lang"));
  const card = await getActivityCardById(id, lang);
  if (!card) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ card }, { headers: publicActivityHeaders });
}
