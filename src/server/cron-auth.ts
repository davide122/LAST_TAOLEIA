import "server-only";
import { timingSafeEqual } from "node:crypto";

/**
 * Vercel Cron calls our routes with `Authorization: Bearer $CRON_SECRET`.
 * Anything else is refused, so nobody can trigger jobs from outside.
 */
export function isCronRequest(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
