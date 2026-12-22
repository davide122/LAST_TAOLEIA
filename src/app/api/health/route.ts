import { query } from "@/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Check = "ok" | "missing" | "down";

/**
 * For uptime monitors (and the totem's operators): 200 when a visitor can be served,
 * 503 otherwise. Says what is wrong, never any value or secret.
 */
export async function GET() {
  const started = Date.now();
  const checks: Record<string, Check> = {
    database: "down",
    openai: process.env.OPENAI_API_KEY?.trim() ? "ok" : "missing",
    voice: process.env.ELEVENLABS_API_KEY?.trim() ? "ok" : "missing",
    email: process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS ? "ok" : "missing",
  };
  try {
    await Promise.race([query("SELECT 1"), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000))]);
    checks.database = "ok";
  } catch {
    checks.database = "down";
  }
  // The chat needs the database and OpenAI; voice and e-mail degrade gracefully.
  const ok = checks.database === "ok" && checks.openai === "ok";
  return Response.json({ ok, checks, ms: Date.now() - started }, {
    status: ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
