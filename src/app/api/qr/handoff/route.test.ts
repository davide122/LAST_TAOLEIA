import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

describe("totem handoff QR", () => {
  it("encodes only our own booking link and rejects anything else", async () => {
    const { GET } = await import("./route");
    const ok = await GET(new Request("https://x.test/api/qr/handoff?book=60&lang=en"));
    expect(ok.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(await ok.text()).toMatch(/^<svg/);
    expect((await GET(new Request("https://x.test/api/qr/handoff?book=https://evil.test&lang=en"))).status).toBe(400);
    expect((await GET(new Request("https://x.test/api/qr/handoff?book=60&lang=xx"))).status).toBe(400);
  });
});
