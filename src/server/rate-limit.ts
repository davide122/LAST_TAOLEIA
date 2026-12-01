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
  chat: { limit: 20, windowMs: 60_000 },
  tts: { limit: 60, windowMs: 60_000 }, // replies are spoken sentence by sentence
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
