import "server-only";
import { z } from "zod";
import { query } from "../db";
import type { StaffSession } from "../auth/guard";
import { auditedTransaction } from "./audit";

export const FeedFilter = z.enum(["all", "event", "notice"]).catch("all");

export type FeedItemRow = {
  id: number; title: string; url: string; summary: string | null; kind: "event" | "notice" | "other";
  published_at: string | null; fetched_at: string; source_name: string;
  event_id: number | null; event_published: boolean | null; event_starts_at: string | null;
};

/** Press review, newest first; read-only "other" items are kept out unless asked for. */
export function listFeedItems(filter: z.infer<typeof FeedFilter>) {
  return query<FeedItemRow>(
    `SELECT i.id::int, i.title, i.url, i.summary, i.kind, i.published_at::text, i.fetched_at::text, s.name AS source_name,
            i.event_id::int, e.published AS event_published, e.starts_at::text AS event_starts_at
       FROM feed_items i JOIN feed_sources s ON s.id = i.source_id
       LEFT JOIN taormina_events e ON e.id = i.event_id
      WHERE NOT i.dismissed AND i.fetched_at > now() - interval '60 days'
        AND ($1 = 'all' OR i.kind = $1)
      ORDER BY COALESCE(i.published_at, i.fetched_at) DESC, i.id DESC LIMIT 150`,
    [filter],
  );
}

export function countFeedItems() {
  return query<{ kind: string; count: number }>(
    `SELECT kind, count(*)::int AS count FROM feed_items
      WHERE NOT dismissed AND fetched_at > now() - interval '60 days' GROUP BY kind`,
  );
}

export function listFeedSources() {
  return query<{
    id: number; name: string; url: string; needs_keyword: boolean; enabled: boolean; note: string | null;
    last_fetched_at: string | null; last_status: string | null; items: number;
  }>(
    `SELECT s.id::int, s.name, s.url, s.needs_keyword, s.enabled, s.note, s.last_fetched_at::text, s.last_status,
            (SELECT count(*)::int FROM feed_items i WHERE i.source_id = s.id) AS items
       FROM feed_sources s ORDER BY s.enabled DESC, s.name`,
  );
}

export const FeedSourceInput = z.object({
  name: z.string().trim().min(2, "Indica il nome della testata.").max(100),
  url: z.url({ protocol: /^https$/, message: "Serve l’indirizzo https del feed RSS." }).max(500),
  needs_keyword: z.literal("on").optional().transform(Boolean),
  note: z.string().trim().max(500).optional().transform((v) => v || null),
});

export async function createFeedSource(data: z.infer<typeof FeedSourceInput>, actor: StaffSession) {
  return auditedTransaction(actor, async (tx) => {
    const [row] = await tx.query<{ id: number }>(
      `INSERT INTO feed_sources (name, url, needs_keyword, note) VALUES ($1, $2, $3, $4)
       ON CONFLICT (url) DO NOTHING RETURNING id::int`,
      [data.name, data.url, data.needs_keyword, data.note],
    );
    return row?.id ?? null;
  });
}

export async function setFeedSourceEnabled(id: number, enabled: boolean, actor: StaffSession) {
  return auditedTransaction(actor, async (tx) => {
    const [row] = await tx.query("UPDATE feed_sources SET enabled = $2 WHERE id = $1 RETURNING id", [id, enabled]);
    return Boolean(row);
  });
}

export async function dismissFeedItem(id: number) {
  const rows = await query("UPDATE feed_items SET dismissed = true WHERE id = $1 RETURNING id", [id]);
  return rows.length > 0;
}
