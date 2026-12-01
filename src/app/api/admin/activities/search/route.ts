import { z } from "zod";
import { requireAdminApi } from "@/server/auth/guard";
import { searchAdminActivities } from "@/server/admin/activities";

export async function GET(request: Request) {
  const session = await requireAdminApi();
  if (session instanceof Response) return session;
  const term = z.string().trim().min(1).max(100).safeParse(new URL(request.url).searchParams.get("q"));
  const places = term.success ? await searchAdminActivities(term.data) : [];
  return Response.json({ places }, { headers: { "Cache-Control": "private, no-store" } });
}
