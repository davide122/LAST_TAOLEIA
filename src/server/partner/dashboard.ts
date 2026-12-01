import "server-only";
import type { PartnerSession } from "../auth/session";
import { cardArray, presetPeriod, type ReportPeriod } from "../admin/reports";
import { query, queryOne } from "../db";
import { dateInRome } from "../sponsorship/dates";
import { anonymizeQuestion } from "./questions";

export const partnerPeriods = [7, 30, 90] as const;
export type PartnerPeriod = (typeof partnerPeriods)[number];

const activityCardMatch = `m.metadata ? 'cards'
  AND ((m.metadata->'cards') @> jsonb_build_array(jsonb_build_object('id', $1::int))
       OR (m.metadata->'cards') @> jsonb_build_array(jsonb_build_object('id', $1::int::text)))`;

export async function getPartnerStats(session: PartnerSession, period: PartnerPeriod, today = dateInRome()) {
  const { from } = presetPeriod(period, today);
  const previous = presetPeriod(period * 2, today).from;
  const stats = await queryOne<{
    current: number; previous: number; weeks: { week: string; opens: number }[];
  }>(
    `WITH opens AS (
       SELECT (m.timestamp AT TIME ZONE 'Europe/Rome')::date AS opened_on,
              (SELECT count(*)::int FROM jsonb_array_elements(${cardArray}) c WHERE c->>'id' = $1::int::text) AS n
         FROM conversation_messages m
        WHERE ${activityCardMatch}
          AND m.timestamp >= $3::date::timestamp AT TIME ZONE 'Europe/Rome'
          AND m.timestamp < ($4::date + 1)::timestamp AT TIME ZONE 'Europe/Rome'
     ), weeks AS (
       SELECT calendar.week::date::text AS week, COALESCE(t.n, 0)::int AS opens
         FROM generate_series(date_trunc('week', $2::date::timestamp), date_trunc('week', $4::date::timestamp),
                              interval '1 week') calendar(week)
         LEFT JOIN (SELECT date_trunc('week', opened_on::timestamp) AS week, sum(n) AS n
                      FROM opens WHERE opened_on >= $2::date GROUP BY 1) t ON t.week = calendar.week
     )
     SELECT COALESCE((SELECT sum(n)::int FROM opens WHERE opened_on >= $2::date), 0) AS current,
            COALESCE((SELECT sum(n)::int FROM opens WHERE opened_on < $2::date), 0) AS previous,
            (SELECT jsonb_agg(to_jsonb(weeks) ORDER BY week) FROM weeks) AS weeks`,
    [session.activityId, from, previous, today],
  );
  return stats ?? { current: 0, previous: 0, weeks: [] };
}

export async function getPartnerQuestions(session: PartnerSession) {
  const rows = await query<{ question: string }>(
    `SELECT left(u.content, 320) AS question
       FROM (SELECT m.conversation_id, m.id, m.timestamp FROM conversation_messages m
              WHERE ${activityCardMatch} ORDER BY m.timestamp DESC NULLS LAST, m.id DESC) opened
       JOIN LATERAL (
         SELECT content FROM conversation_messages u
          WHERE u.conversation_id = opened.conversation_id AND u.id < opened.id AND u.role = 'user'
          ORDER BY id DESC LIMIT 1
       ) u ON true
       ORDER BY opened.timestamp DESC NULLS LAST, opened.id DESC LIMIT 20`, [session.activityId],
  );
  return rows.map(({ question }) => anonymizeQuestion(question));
}

export function getPartnerPosition(session: PartnerSession, today = dateInRome()) {
  return getCategoryPosition(session.activityId, presetPeriod(30, today));
}

export function getCategoryPosition(activityId: number, { from, to }: ReportPeriod) {
  return queryOne<{
    category: string; rank: number; places: number; share: number | null;
  }>(
    `WITH peers AS (
       SELECT a.id, owner.category
         FROM activities owner JOIN activities a ON a.category = owner.category AND a.published
        WHERE owner.id = $1 AND NULLIF(owner.category, '') IS NOT NULL
     ), card_opens AS (
       SELECT p.id AS activity, count(*)::int AS n
         FROM conversation_messages m CROSS JOIN LATERAL jsonb_array_elements(${cardArray}) card
         JOIN peers p ON p.id::text = card->>'id'
        WHERE m.metadata ? 'cards' AND m.timestamp >= $2::date::timestamp AT TIME ZONE 'Europe/Rome'
          AND m.timestamp < ($3::date + 1)::timestamp AT TIME ZONE 'Europe/Rome'
        GROUP BY 1
     ), shares AS (
       SELECT p.id AS activity, count(*)::int AS n
         FROM conversation_messages m CROSS JOIN LATERAL jsonb_array_elements_text(
           CASE WHEN jsonb_typeof(m.metadata->'suggestions') = 'array' THEN m.metadata->'suggestions' ELSE '[]'::jsonb END
         ) option_id
         JOIN peers p ON p.id::text = option_id
        WHERE m.metadata ? 'suggestions' AND m.timestamp >= $2::date::timestamp AT TIME ZONE 'Europe/Rome'
          AND m.timestamp < ($3::date + 1)::timestamp AT TIME ZONE 'Europe/Rome'
        GROUP BY 1
     ), ranked AS (
       SELECT p.id, p.category, rank() OVER (ORDER BY COALESCE(o.n, 0) DESC)::int AS rank,
              count(*) OVER ()::int AS places, (COALESCE(s.n, 0)::numeric / NULLIF(sum(s.n) OVER (), 0))::float8 AS share
         FROM peers p LEFT JOIN card_opens o ON o.activity = p.id LEFT JOIN shares s ON s.activity = p.id
     )
     SELECT category, rank, places, share FROM ranked WHERE id = $1`,
    [activityId, from, to],
  );
}

export function getPartnerSponsorship(session: PartnerSession, today = dateInRome()) {
  return queryOne<{ name: string; starts: string | null; ends: string | null; plan: string | null; amount_cents: number | null; currency: string | null }>(
    `SELECT a.name, p.period_start::text AS starts, p.period_end::text AS ends, p.plan, p.currency,
            CASE WHEN COALESCE((SELECT value <> 'false'::jsonb FROM app_settings WHERE key = $3), true)
                 THEN p.amount_cents END AS amount_cents
       FROM activities a LEFT JOIN LATERAL (
         SELECT period_start, period_end, plan, currency, amount_cents
           FROM verified_activity_payments p
          WHERE p.activity_id = $1 AND p.currency = 'EUR' AND $2::date BETWEEN p.period_start AND p.period_end
          ORDER BY p.period_end DESC, p.paid_at DESC, p.id DESC LIMIT 1
       ) p ON true WHERE a.id = $1`,
    [session.activityId, today, "show_partner_amounts"],
  );
}
