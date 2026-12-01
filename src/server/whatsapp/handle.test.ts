import http from "node:http";
import type { AddressInfo } from "node:net";
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// A stand-in for Meta's Graph API that records what Taoleia sends.
const sent: { to: string; type: string; text?: { body: string }; image?: { link: string; caption?: string } }[] = [];
let graph: http.Server;

beforeAll(async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  graph = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      sent.push(JSON.parse(raw));
      res.writeHead(200, { "Content-Type": "application/json" }).end('{"messages":[{"id":"x"}]}');
    });
  });
  await new Promise<void>((r) => graph.listen(0, "127.0.0.1", r));
  Object.assign(process.env, {
    WHATSAPP_ACCESS_TOKEN: "test-token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_APP_SECRET: "test-app-secret",
    WHATSAPP_VERIFY_TOKEN: "verify-me",
    WHATSAPP_GRAPH_BASE: `http://127.0.0.1:${(graph.address() as AddressInfo).port}`,
  });
});
afterAll(() => graph?.close());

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
