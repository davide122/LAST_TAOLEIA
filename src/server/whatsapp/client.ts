import "server-only";
import { createHmac } from "node:crypto";

/** WhatsApp Cloud API (Meta). Configuration lives in WHATSAPP_* environment variables. */

export function whatsappConfig() {
  const { WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: phoneId, WHATSAPP_APP_SECRET: secret, WHATSAPP_VERIFY_TOKEN: verify } = process.env;
  if (!token || !phoneId || !secret || !verify) return null;
  return {
    token, phoneId, secret, verify,
    version: process.env.WHATSAPP_GRAPH_VERSION || "v21.0",
    graph: (process.env.WHATSAPP_GRAPH_BASE || "https://graph.facebook.com").replace(/\/+$/, ""),
  };
}

/** Phone numbers are never stored: a keyed hash identifies the conversation. */
export function hashWaId(waId: string, secret: string): string {
  return createHmac("sha256", secret).update(waId).digest("hex");
}

type Outgoing =
  | { type: "text"; text: { body: string; preview_url?: boolean } }
  | { type: "image"; image: { link: string; caption?: string } };

export async function sendWhatsApp(to: string, message: Outgoing): Promise<boolean> {
  const cfg = whatsappConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.graph}/${cfg.version}/${cfg.phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, ...message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[whatsapp] send failed", res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (err) {
    console.error("[whatsapp] send error", err);
    return false;
  }
}

export const sendText = (to: string, body: string) => sendWhatsApp(to, { type: "text", text: { body: body.slice(0, 4096), preview_url: true } });
