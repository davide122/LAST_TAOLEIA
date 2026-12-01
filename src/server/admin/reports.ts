import "server-only";
import { z } from "zod";
import { query, queryOne } from "../db";
import { dateInRome } from "../sponsorship/dates";

const date = z.iso.date().refine((value) => value > "0000-12-31");
export const reportPeriods = [30, 90, 365] as const;
export type ReportPeriod = { from: string; to: string };

export function reportPeriod(input: { from?: unknown; to?: unknown }, today = dateInRome()): ReportPeriod {
  const from = date.safeParse(input.from).data;
  const to = date.safeParse(input.to).data;
  if (from && to && from <= to && to <= today) return { from, to };
  return presetPeriod(30, today);
}

export function presetPeriod(days: number, to: string): ReportPeriod {
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { from: start.toISOString().slice(0, 10), to };
}

export const cardArray = `CASE WHEN jsonb_typeof(m.metadata->'cards') = 'array'
  THEN m.metadata->'cards' ELSE '[]'::jsonb END`;

// One source row per logged turn containing this card. Retain the occurrence count for legacy logs.
const OPENS_SQL = `
  SELECT m.id, m.conversation_id, m.timestamp,
         (SELECT count(*)::int FROM jsonb_array_elements(${cardArray}) AS card
           WHERE card->>'id' = $1::int::text) AS n
    FROM conversation_messages m
   WHERE m.metadata ? 'cards'
     AND ((m.metadata->'cards') @> jsonb_build_array(jsonb_build_object('id', $1::int))
          OR (m.metadata->'cards') @> jsonb_build_array(jsonb_build_object('id', $1::int::text)))
     AND m.timestamp >= (SELECT first_at FROM bounds)
     AND m.timestamp < (SELECT end_at FROM bounds)
`;

const WITH_QUESTIONS = `
  SELECT o.id, o.timestamp, o.n, u.content AS question
    FROM opens o
    JOIN LATERAL (
      SELECT content FROM conversation_messages u
       WHERE u.conversation_id = o.conversation_id AND u.role = 'user' AND u.id < o.id
       ORDER BY u.id DESC LIMIT 1
    ) u ON true
`;

export type ActivityStats = {
  weeks: { week: string; opens: number }[];
  questions: { question: string; at: string }[];
};

export async function getActivityStats(id: number, today = dateInRome()): Promise<ActivityStats> {
  const result = await queryOne<ActivityStats>(
    `WITH calendar AS (
       SELECT date_trunc('week', $2::date::timestamp) AS latest
     ), bounds AS (
       SELECT (latest - interval '11 weeks') AT TIME ZONE 'Europe/Rome' AS first_at,
              ($2::date + 1)::timestamp AT TIME ZONE 'Europe/Rome' AS end_at FROM calendar
     ), opens AS (${OPENS_SQL}), weeks AS (
       SELECT series.week::date::text AS week, COALESCE(t.n, 0)::int AS opens
         FROM calendar CROSS JOIN LATERAL generate_series(latest - interval '11 weeks', latest, interval '1 week') AS series(week)
         LEFT JOIN (SELECT date_trunc('week', timestamp AT TIME ZONE 'Europe/Rome') AS week, SUM(n) AS n
                      FROM opens GROUP BY 1) t ON t.week = series.week
     ), questions AS (
       SELECT left(question, 300) AS question, timestamp::text AS at
         FROM (${WITH_QUESTIONS}) q ORDER BY q.timestamp DESC, q.id DESC LIMIT 8
     )
     SELECT (SELECT jsonb_agg(to_jsonb(weeks) ORDER BY week) FROM weeks) AS weeks,
            COALESCE((SELECT jsonb_agg(to_jsonb(questions) ORDER BY at DESC) FROM questions), '[]') AS questions`,
    [id, today],
  );
  return result ?? { weeks: [], questions: [] };
}

export function getMonthlyPartnerMetrics(activityId: number, { from, to }: ReportPeriod) {
  return queryOne<{
    opens: number;
    questions: { question: string; opens: number }[];
    redeemed: number;
    bookings: number;
    confirmed: number;
  }>(
    `WITH bounds AS (
       SELECT $2::date::timestamp AT TIME ZONE 'Europe/Rome' AS first_at,
              ($3::date + 1)::timestamp AT TIME ZONE 'Europe/Rome' AS end_at
     ), opens AS (${OPENS_SQL}), questions AS (
       SELECT left(question, 320) AS question, sum(n)::int AS opens FROM (${WITH_QUESTIONS}) q GROUP BY 1
     ), new_bookings AS (
       SELECT count(*)::int AS bookings, count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed
         FROM bookings, bounds WHERE activity_id = $1 AND created_at >= first_at AND created_at < end_at
     )
     SELECT COALESCE((SELECT sum(n)::int FROM opens), 0) AS opens,
            COALESCE((SELECT jsonb_agg(to_jsonb(questions)) FROM questions), '[]') AS questions,
            (SELECT count(*)::int FROM offer_redemptions, bounds
              WHERE activity_id = $1 AND redeemed_at >= first_at AND redeemed_at < end_at) AS redeemed,
            new_bookings.*
       FROM new_bookings`, [activityId, from, to],
  );
}

type Report = {
  name: string;
  opens: number;
  questions: { question: string; opens: number }[];
  payments: { id: number; paid_at: string; amount_cents: number; currency: string; period_start: string; period_end: string }[];
};

export async function getActivityReport(id: number, { from, to }: ReportPeriod) {
  return queryOne<Report>(
    `WITH bounds AS (
       SELECT $2::date::timestamp AT TIME ZONE 'Europe/Rome' AS first_at,
              ($3::date + 1)::timestamp AT TIME ZONE 'Europe/Rome' AS end_at
     ), opens AS (${OPENS_SQL}), questions AS (
       SELECT min(question) AS question, sum(n)::int AS opens FROM (
         SELECT left(regexp_replace(
                         regexp_replace(question, '[^[:space:]@]+@[^[:space:]@]+', '[email]', 'g'),
                         '[+]?[0-9][0-9 .()-]{6,}[0-9]', '[numero]', 'g'), 300) AS question, n
           FROM (${WITH_QUESTIONS}) q
       ) shortened GROUP BY lower(btrim(question))
       ORDER BY opens DESC, min(question) LIMIT 8
     ), payments AS (
       SELECT id, paid_at::text, amount_cents, currency, period_start::text, period_end::text
         FROM verified_activity_payments WHERE activity_id = $1 AND paid_at BETWEEN $2::date AND $3::date
     )
     SELECT a.name, COALESCE((SELECT SUM(n)::int FROM opens), 0) AS opens,
            COALESCE((SELECT jsonb_agg(to_jsonb(questions) ORDER BY opens DESC, question) FROM questions), '[]') AS questions,
            COALESCE((SELECT jsonb_agg(to_jsonb(payments) ORDER BY paid_at DESC, id DESC) FROM payments), '[]') AS payments
       FROM activities a WHERE a.id = $1`,
    [id, from, to],
  );
}

export async function listPartners(today = dateInRome()) {
  const { from } = presetPeriod(30, today);
  return query<{
    id: number; name: string; all_cents: number; year_cents: number; cost_per_open: number | null;
    active_from: string | null; active_until: string | null; opens: number;
  }>(
    `WITH payments AS (
       SELECT activity_id,
              COALESCE(SUM(amount_cents) FILTER (WHERE currency = 'EUR'), 0)::float8 AS all_cents,
              COALESCE(SUM(amount_cents) FILTER (WHERE currency = 'EUR'
                AND paid_at BETWEEN date_trunc('year', $1::date::timestamp)::date AND $1::date), 0)::float8 AS year_cents,
              MIN(period_start) FILTER (WHERE $1::date BETWEEN period_start AND period_end) AS active_from,
              MAX(period_end) FILTER (WHERE $1::date BETWEEN period_start AND period_end) AS active_until,
              SUM(amount_cents::numeric * (LEAST(period_end, $1::date) - GREATEST(period_start, $2::date) + 1)
                  / (period_end - period_start + 1))
                  FILTER (WHERE currency = 'EUR' AND period_start <= $1::date AND period_end >= $2::date) AS attributable
         FROM verified_activity_payments GROUP BY activity_id
     ), opens AS (
       SELECT card->>'id' AS activity_id, count(*)::int AS n
         FROM conversation_messages m
         CROSS JOIN LATERAL jsonb_array_elements(${cardArray}) AS card
        WHERE m.metadata ? 'cards' AND m.timestamp >= $2::date::timestamp AT TIME ZONE 'Europe/Rome'
          AND m.timestamp < ($1::date + 1)::timestamp AT TIME ZONE 'Europe/Rome'
        GROUP BY 1
     )
     SELECT a.id, a.name, p.all_cents, p.year_cents, p.active_from::text, p.active_until::text,
            COALESCE(o.n, 0) AS opens, (COALESCE(p.attributable, 0) / NULLIF(o.n, 0))::float8 AS cost_per_open
       FROM payments p JOIN activities a ON a.id = p.activity_id
       LEFT JOIN opens o ON o.activity_id = a.id::text
      ORDER BY a.name, a.id`,
    [today, from],
  );
}
