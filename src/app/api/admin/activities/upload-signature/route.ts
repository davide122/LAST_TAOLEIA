import { z } from "zod";
import { IMAGE_FORMATS, MAX_IMAGE_BYTES } from "@/lib/image-url";
import { signActivityUpload } from "@/server/activities/cloudinary";
import { EntityId } from "@/server/admin/validation";
import { requireAdminApi } from "@/server/auth/guard";
import { queryOne } from "@/server/db";
import { isSameOrigin, rateLimit } from "@/server/rate-limit";

const Upload = z.object({
  activityId: EntityId,
  size: z.number().int().positive().max(MAX_IMAGE_BYTES),
  format: z.enum(IMAGE_FORMATS),
});

export async function POST(req: Request) {
  const staff = await requireAdminApi();
  if (staff instanceof Response) return staff;
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const parsed = Upload.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_file" }, { status: 400 });
  const limit = rateLimit(`uploads:${staff.userId}`, { limit: 60, windowMs: 60_000 });
  if (!limit.ok) return Response.json({ error: "rate_limited" }, { status: 429 });
  const { activityId } = parsed.data;
  if (!await queryOne("SELECT id FROM activities WHERE id = $1", [activityId])) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  const upload = signActivityUpload(activityId);
  if (!upload) return Response.json({ error: "upload_unavailable" }, { status: 503 });
  return Response.json(upload, { headers: { "Cache-Control": "private, no-store" } });
}
