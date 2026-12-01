import { after } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { whatsappConfig } from "@/server/whatsapp/client";
import { handleIncomingText } from "@/server/whatsapp/handle";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Meta's one-time webhook verification. */
export async function GET(req: Request) {
  const cfg = whatsappConfig();
  const url = new URL(req.url);
  if (cfg && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === cfg.verify) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("forbidden", { status: 403 });
}

type Incoming = {
  entry?: { changes?: { value?: { messages?: { from: string; id: string; type: string; text?: { body: string } }[] } }[] }[];
};

/**
 * Incoming messages. Only Meta can call it: the body must carry Meta's
 * signature (X-Hub-Signature-256, HMAC with the app secret). We answer 200 at
 * once, as Meta requires, and reply to the visitor right after.
 */
export async function POST(req: Request) {
  const cfg = whatsappConfig();
  if (!cfg) return new Response("not configured", { status: 503 });

  const raw = await req.text();
  const given = Buffer.from(req.headers.get("x-hub-signature-256") ?? "");
  const expected = Buffer.from(`sha256=${createHmac("sha256", cfg.secret).update(raw).digest("hex")}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response("forbidden", { status: 403 });

  let body: Incoming;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad request", { status: 400 });
  }
  const texts = (body.entry ?? [])
    .flatMap((e) => e.changes ?? [])
    .flatMap((c) => c.value?.messages ?? [])
    .filter((m) => m.type === "text" && m.text?.body);

  // Delivery receipts and statuses carry no text: nothing to do for them.
  if (texts.length > 0) {
    after(async () => {
      for (const m of texts) await handleIncomingText(m.from, m.id, m.text!.body);
    });
  }
  return new Response("ok", { status: 200 });
}
