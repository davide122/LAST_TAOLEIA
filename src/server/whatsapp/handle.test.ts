import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// A stand-in for Meta's Graph API that records what Taoleia sends.
const sent: { to: string; type: string; text?: { body: string }; image?: { link: string; caption?: string } }[] = [];

beforeAll(() => {
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "123");
  vi.stubEnv("WHATSAPP_APP_SECRET", "test-app-secret");
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "verify-me");
  vi.stubEnv("WHATSAPP_GRAPH_BASE", "https://graph.example.test");
  vi.stubEnv("WHATSAPP_GRAPH_VERSION", "v21.0");
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== "https://graph.example.test/v21.0/123/messages" || init?.method !== "POST") {
      throw new Error(`Unexpected fetch in WhatsApp test: ${url}`);
    }
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ messages: [{ id: "x" }] });
  }));
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("WhatsApp channel", () => {
  it("answers Meta's verification only with the right token", async () => {
    const { GET } = await import("@/app/api/whatsapp/route");
    const ok = await GET(new Request("http://x/api/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42"));
    expect(await ok.text()).toBe("42");
    expect((await GET(new Request("http://x/api/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42"))).status).toBe(403);
  });

  it("rejects messages without Meta's signature", async () => {
    const { POST } = await import("@/app/api/whatsapp/route");
    const res = await POST(new Request("http://x/api/whatsapp", { method: "POST", body: "{}", headers: { "x-hub-signature-256": "sha256=forged" } }));
    expect(res.status).toBe(403);
    const signed = "sha256=" + createHmac("sha256", "test-app-secret").update("{}").digest("hex");
    expect((await POST(new Request("http://x/api/whatsapp", { method: "POST", body: "{}", headers: { "x-hub-signature-256": signed } }))).status).toBe(200);
  });

  it("sends a named place as a photo with caption and never stores the phone number", async () => {
    const { handleIncomingText } = await import("./handle");
    const { query } = await import("../db");
    sent.length = 0;
    await handleIncomingText("393331234567", "wamid.1", "Teatro Antico di Taormina");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "393331234567", type: "image" });
    expect(sent[0]!.image!.caption).toContain("*Teatro Antico di Taormina*");

    // Same message id again (Meta retry): ignored.
    await handleIncomingText("393331234567", "wamid.1", "Teatro Antico di Taormina");
    expect(sent).toHaveLength(1);

    const rows = await query<{ wa_hash: string }>(`SELECT wa_hash FROM whatsapp_sessions`);
    expect(rows.map((r) => r.wa_hash).join()).not.toContain("3331234567");
    const conv = await query<{ source: string }>(`SELECT source FROM conversations WHERE user_agent = 'WhatsApp'`);
    expect(conv[0]?.source).toBe("whatsapp");
  });
});
