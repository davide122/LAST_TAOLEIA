import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("rateLimitGlobal", () => {
  it("counts through the Redis pipeline and blocks over the limit", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://upstash.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    let count = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("https://upstash.test/pipeline");
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-token");
      expect(JSON.parse(String(init.body))).toEqual([
        ["INCR", "rl:t:a"],
        ["PEXPIRE", "rl:t:a", "60000", "NX"],
        ["PTTL", "rl:t:a"],
      ]);
      return Response.json([{ result: ++count }, { result: 1 }, { result: 55_000 }]);
    }));
    const { rateLimitGlobal } = await import("./rate-limit");
    const rule = { limit: 2, windowMs: 60_000 };
    expect((await rateLimitGlobal("t:a", rule)).ok).toBe(true);
    expect((await rateLimitGlobal("t:a", rule)).ok).toBe(true);
    expect(await rateLimitGlobal("t:a", rule)).toEqual({ ok: false, retryAfterSeconds: 55 });
    expect(count).toBe(3);
  });

  it("falls back to the per-instance limiter when Redis is unreachable", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://upstash.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Redis unavailable")));
    const { rateLimitGlobal } = await import("./rate-limit");
    const rule = { limit: 1, windowMs: 60_000 };
    expect((await rateLimitGlobal("t:down", rule)).ok).toBe(true);
    expect((await rateLimitGlobal("t:down", rule)).ok).toBe(false);
  });
});
