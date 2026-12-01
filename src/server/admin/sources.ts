import "server-only";
import { z } from "zod";
import type { StaffSession } from "../auth/guard";
import { query, queryOne } from "../db";
import { auditedTransaction } from "./audit";
import { optionalEntity, optionalText, shortText } from "./editorial-input";
import { cardArray } from "./reports";

export const sourceKinds = {
  hotel: "Hotel", bnb: "B&B", infopoint: "Info point", other: "Altro",
} as const;

export const SourceInput = z.object({
  slug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, "Usa al massimo 63 caratteri tra lettere minuscole, numeri e trattini."),
  name: shortText,
  kind: z.enum(Object.keys(sourceKinds) as (keyof typeof sourceKinds)[]),
  activity_id: optionalEntity,
  notes: optionalText(4000),
});
type SourceInput = z.infer<typeof SourceInput>;

export type TrafficSource = SourceInput & { id: number; activity_name: string | null };
export type TrafficStats = TrafficSource & { conversations: number; questions: number; cards: number };

export async function createSource(input: SourceInput, actor: StaffSession) {
  return auditedTransaction(actor, async (tx) => {
    const [row] = await tx.query<{ id: number }>(
      `INSERT INTO traffic_sources (slug, name, kind, activity_id, notes) VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [input.slug, input.name, input.kind, input.activity_id, input.notes],
    );
    return row?.id;
  });
}

export function getSource(id: number) {
  return queryOne<TrafficSource>(
    `SELECT s.id, s.slug, s.name, s.kind, s.activity_id, s.notes, a.name AS activity_name
       FROM traffic_sources s LEFT JOIN activities a ON a.id = s.activity_id WHERE s.id = $1`, [id],
  );
}

export function listSourceStats() {
  return query<TrafficStats>(
    `WITH conversations_30d AS (
       SELECT c.source, count(*)::int AS conversations
         FROM conversations c JOIN traffic_sources s ON s.slug = c.source
        WHERE c.start_time >= now() - interval '30 days' AND c.start_time <= now()
        GROUP BY c.source
     ), messages_30d AS (
       SELECT c.source, count(*) FILTER (WHERE m.role = 'user')::int AS questions,
              sum(jsonb_array_length(${cardArray}))::int AS cards
         FROM conversation_messages m JOIN conversations c ON c.id = m.conversation_id
         JOIN traffic_sources s ON s.slug = c.source
        WHERE m.timestamp >= now() - interval '30 days' AND m.timestamp <= now()
        GROUP BY c.source
     )
     SELECT s.id, s.slug, s.name, s.kind, s.activity_id, s.notes, a.name AS activity_name,
            COALESCE(c.conversations, 0) AS conversations, COALESCE(m.questions, 0) AS questions, COALESCE(m.cards, 0) AS cards
       FROM traffic_sources s LEFT JOIN activities a ON a.id = s.activity_id
       LEFT JOIN conversations_30d c ON c.source = s.slug LEFT JOIN messages_30d m ON m.source = s.slug
      ORDER BY conversations DESC, s.name, s.id`,
  );
}
