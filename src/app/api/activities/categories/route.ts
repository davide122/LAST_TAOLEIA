import { listCategories } from "@/server/activities/categories";
import { publicActivityHeaders } from "@/server/activities/public-cache";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({ categories: await listCategories() }, { headers: publicActivityHeaders });
}
