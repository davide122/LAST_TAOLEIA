import { homeImage, jpegResponse, renderSocialImage } from "@/server/sharing/social-image";

export const runtime = "nodejs";
export const dynamic = "force-static";

export async function GET() {
  return jpegResponse(await renderSocialImage(homeImage), 86400);
}
