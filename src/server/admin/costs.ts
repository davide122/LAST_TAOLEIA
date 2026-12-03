import "server-only";
import { z } from "zod";
import { DEFAULT_AI_COST_SETTINGS, elevenLabsPeriodEur, type AiCostSettings } from "@/lib/ai-prices";
import { query, queryOne } from "../db";

const SETTINGS_KEY = "ai_cost_settings";

export const AiCostSettingsInput = z.object({
  usdToEur: z.coerce.number("Inserisci un numero.").positive("Il cambio deve essere positivo.").max(5),
  elevenMonthlyEur: z.coerce.number("Inserisci un numero.").min(0, "Non può essere negativo.").max(100_000),
  elevenIncludedCredits: z.coerce.number("Inserisci un numero.").int("Solo numeri interi.").min(0).max(1_000_000_000),
  elevenExtraEurPer1k: z.coerce.number("Inserisci un numero.").min(0, "Non può essere negativo.").max(1000),
  elevenRenewalDay: z.coerce.number("Inserisci un numero.").int().min(1, "Da 1 a 28.").max(28, "Da 1 a 28."),
});

export async function getAiCostSettings(): Promise<AiCostSettings> {
  const row = await queryOne<{ value: unknown }>("SELECT value FROM app_settings WHERE key = $1", [SETTINGS_KEY]);
  const parsed = AiCostSettingsInput.safeParse({ ...DEFAULT_AI_COST_SETTINGS, ...(row?.value as object | undefined) });
  return parsed.success ? parsed.data : DEFAULT_AI_COST_SETTINGS;
}

export async function setAiCostSettings(settings: AiCostSettings) {
  await query(
    `INSERT INTO app_settings (key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [SETTINGS_KEY, JSON.stringify(settings)],
  );
}

/** Start of the ElevenLabs billing period containing `today` (YYYY-MM-DD), given the renewal day. */
export function billingPeriodStart(today: string, renewalDay: number): string {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const date = d >= renewalDay ? new Date(Date.UTC(y, m - 1, renewalDay)) : new Date(Date.UTC(y, m - 2, renewalDay));
  return date.toISOString().slice(0, 10);
}

export type CostReport = Awaited<ReturnType<typeof getCostReport>>;

/** Everything the "Costi AI" page shows, for the calendar month of `today` (Europe/Rome). */
export async function getCostReport(today: string) {
  const settings = await getAiCostSettings();
  const monthStart = `${today.slice(0, 8)}01`;
  const periodStart = billingPeriodStart(today, settings.elevenRenewalDay);
  const rome = "AT TIME ZONE 'Europe/Rome'";

  const [features, days, eleven, totals, conversations, revenue, since] = await Promise.all([
    query<{ provider: "openai" | "elevenlabs"; feature: string; calls: number; tokens: number; characters: number; credits: number; usd: number }>(
      `SELECT provider, feature, count(*)::int AS calls,
              sum(input_tokens + output_tokens)::int AS tokens, sum(characters)::int AS characters,
              sum(credits)::float AS credits, sum(cost_usd)::float AS usd
         FROM ai_usage WHERE (at ${rome})::date >= $1::date
        GROUP BY provider, feature ORDER BY provider, usd DESC, credits DESC`,
      [monthStart],
    ),
    query<{ day: string; usd: number; credits: number }>(
      `SELECT d::date::text AS day,
              COALESCE(sum(u.cost_usd), 0)::float AS usd, COALESCE(sum(u.credits), 0)::float AS credits
         FROM generate_series($1::date - 29, $1::date, interval '1 day') d
         LEFT JOIN ai_usage u ON (u.at ${rome})::date = d::date
        GROUP BY d ORDER BY d`,
      [today],
    ),
    queryOne<{ credits: number; characters: number }>(
      `SELECT COALESCE(sum(credits), 0)::float AS credits, COALESCE(sum(characters), 0)::int AS characters
         FROM ai_usage WHERE provider = 'elevenlabs' AND (at ${rome})::date >= $1::date`,
      [periodStart],
    ),
    queryOne<{ usd: number; credits: number }>(
      `SELECT COALESCE(sum(cost_usd), 0)::float AS usd, COALESCE(sum(credits), 0)::float AS credits
         FROM ai_usage WHERE (at ${rome})::date >= $1::date`,
      [monthStart],
    ),
    // Only conversations since costs are tracked, or the average would be diluted.
    queryOne<{ count: number }>(
      `SELECT count(*)::int AS count FROM conversations
        WHERE (start_time ${rome})::date >= GREATEST($1::date, COALESCE((SELECT min(at ${rome})::date FROM ai_usage), $1::date))`,
      [monthStart],
    ),
    queryOne<{ cents: number }>(
      `SELECT COALESCE(sum(amount_cents), 0)::int AS cents FROM verified_activity_payments
        WHERE currency = 'EUR' AND paid_at >= $1::date AND paid_at <= $2::date`,
      [monthStart, today],
    ),
    queryOne<{ first: string | null }>(`SELECT min(at ${rome})::date::text AS first FROM ai_usage`),
  ]);

  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Project from the days actually measured this month, not from the 1st if tracking started later.
  const measuredFrom = since?.first && since.first > monthStart ? Number(since.first.slice(8, 10)) : 1;
  const measuredDays = Math.max(1, d - measuredFrom + 1);

  const openAiEur = (totals?.usd ?? 0) * settings.usdToEur;
  const openAiForecastEur = (openAiEur / measuredDays) * daysInMonth;
  const elevenPeriod = elevenLabsPeriodEur(eleven?.credits ?? 0, settings);
  // What the voice costs per credit on this plan, to share it across conversations.
  const eurPerCredit = settings.elevenIncludedCredits > 0 ? settings.elevenMonthlyEur / settings.elevenIncludedCredits : 0;
  const variableEur = openAiEur + (totals?.credits ?? 0) * eurPerCredit + elevenPeriod.extra;
  const conversationCount = conversations?.count ?? 0;

  return {
    settings,
    monthStart,
    periodStart,
    trackingSince: since?.first ?? null,
    features: features.map((f) => ({ ...f, eur: f.provider === "openai" ? f.usd * settings.usdToEur : f.credits * eurPerCredit })),
    days: days.map((day) => ({ day: day.day, openAiEur: day.usd * settings.usdToEur, voiceEur: day.credits * eurPerCredit, credits: day.credits })),
    openAi: { eur: openAiEur, forecastEur: openAiForecastEur },
    elevenLabs: {
      credits: eleven?.credits ?? 0,
      characters: eleven?.characters ?? 0,
      included: settings.elevenIncludedCredits,
      ...elevenPeriod,
    },
    monthTotalEur: openAiEur + elevenPeriod.total,
    forecastEur: openAiForecastEur + elevenPeriod.total,
    conversations: conversationCount,
    perConversationEur: conversationCount ? variableEur / conversationCount : null,
    revenueEur: (revenue?.cents ?? 0) / 100,
  };
}
