import { unsubscribeOutreach } from "@/server/outreach/contacts";

export async function POST(request: Request, { params }: RouteContext<"/api/outreach/disiscrizione/[token]">) {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
  const form = await request.formData().catch(() => null);
  if (form?.get("List-Unsubscribe") !== "One-Click") {
    return new Response(null, { status: 400, headers });
  }
  const { token } = await params;
  await unsubscribeOutreach(token);
  return new Response(null, { status: 204, headers });
}
