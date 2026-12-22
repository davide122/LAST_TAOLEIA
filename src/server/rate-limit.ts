import "server-only";

/**
 * Fixed-window rate limiter kept in memory.
 *
 * On serverless hosting each instance has its own memory, so this limits bursts
 * per instance rather than globally. It is enough to stop casual abuse of the
 * paid OpenAI and ElevenLabs endpoints; for a hard global cap, swap the store for
 * Redis (for example Upstash) behind the same function.
 */

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

export type RateLimitRule = { limit: number; windowMs: number };

export const RULES = {
  chat: { limit: 20, windowMs: 60_000 }, // per conversation
  // A totem, a hotel lobby or the town's public Wi-Fi put many visitors behind one IP:
  // the per-IP ceilings only stop abuse, they must never block a busy info point.
  chatPerIp: { limit: 150, windowMs: 60_000 },
  tts: { limit: 180, windowMs: 60_000 }, // replies are spoken sentence by sentence
  bookingsPerIp: { limit: 30, windowMs: 15 * 60_000 },
  login: { limit: 5, windowMs: 15 * 60_000 },
} satisfies Record<string, RateLimitRule>;

export function rateLimit(key: string, rule: RateLimitRule): { ok: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  sweep(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
    return { ok: true, retryAfterSeconds: 0 };
  }
  bucket.count += 1;
  if (bucket.count > rule.limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfterSeconds: 0 };
}

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Global limit shared by every server instance, for the endpoints that spend
 * money (chat, voice) or send email. Uses Upstash Redis over REST when
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set; otherwise, or
 * if Redis does not answer within 500 ms, falls back to the per-instance
 * limiter above, so visitors are never blocked by an outage of the limiter.
 */
export async function rateLimitGlobal(key: string, rule: RateLimitRule): Promise<{ ok: boolean; retryAfterSeconds: number }> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return rateLimit(key, rule);
  const redisKey = `rl:${key}`;
  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // Fixed window: count, start the window on the first hit, read the time left.
      body: JSON.stringify([["INCR", redisKey], ["PEXPIRE", redisKey, String(rule.windowMs), "NX"], ["PTTL", redisKey]]),
      signal: AbortSignal.timeout(500),
    });
    if (!res.ok) throw new Error(`Upstash ${res.status}`);
    const [count, , ttl] = ((await res.json()) as { result: number }[]).map((r) => r.result);
    if (count! > rule.limit) return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil(ttl! / 1000)) };
    return { ok: true, retryAfterSeconds: 0 };
  } catch (err) {
    console.warn("[rate-limit] global store unavailable, using per-instance limit", (err as Error).message);
    return rateLimit(key, rule);
  }
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Rejects cross-site calls to the public paid endpoints. Browsers always send
 * Origin on POST, so a page on another domain cannot use our API keys through us.
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
