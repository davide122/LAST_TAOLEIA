import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// A tiny stand-in for Upstash's REST pipeline: INCR, PEXPIRE NX, PTTL.
const store = new Map<string, { n: number; expires: number }>();
let server: http.Server;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.headers.authorization !== "Bearer test-token") return void res.writeHead(401).end();
      const out = (JSON.parse(raw) as string[][]).map(([cmd, key, arg]) => {
        const now = Date.now();
        const e = store.get(key!);
        if (e && e.expires && e.expires <= now) store.delete(key!);
        const cur = store.get(key!) ?? { n: 0, expires: 0 };
        if (cmd === "INCR") { cur.n++; store.set(key!, cur); return { result: cur.n }; }
        if (cmd === "PEXPIRE") { if (!cur.expires) cur.expires = now + Number(arg); return { result: 1 }; }
        return { result: cur.expires ? cur.expires - now : -1 };
      });
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(out));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
});
afterAll(() => server?.close());

describe("rateLimitGlobal", () => {
  it("counts across instances through Redis and blocks over the limit", async () => {
    process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
    const { rateLimitGlobal } = await import("./rate-limit");
    const rule = { limit: 2, windowMs: 60_000 };
    expect((await rateLimitGlobal("t:a", rule)).ok).toBe(true);
    expect((await rateLimitGlobal("t:a", rule)).ok).toBe(true);
    const third = await rateLimitGlobal("t:a", rule);
    expect(third.ok).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
    expect(store.get("rl:t:a")?.n).toBe(3); // the count lives in Redis, not in this process
  });

  it("falls back to the per-instance limiter when Redis is unreachable", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:1";
    const { rateLimitGlobal } = await import("./rate-limit");
    const rule = { limit: 1, windowMs: 60_000 };
    expect((await rateLimitGlobal("t:down", rule)).ok).toBe(true);
    expect((await rateLimitGlobal("t:down", rule)).ok).toBe(false);
  });
});
