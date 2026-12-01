import "server-only";
import { query, queryOne } from "../db";

/**
 * Read-only analytics over the conversation log. Every function is
 * independent and tolerant of missing tables, so one failing query never
 * blanks the whole dashboard.
 */

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error("[insights]", err);
    return fallback;
  }
}

export type Overview = {
  activities: number;
  conversations30d: number;
  messages30d: number;
  cardsOpened30d: number;
  subscribers: number;
};

export async function getOverview(): Promise<Overview> {
  const n = (sql: string) => safe(async () => (await queryOne<{ n: number }>(sql))?.n ?? 0, 0);
  const [activities, conversations30d, messages30d, cardsOpened30d, subscribers] = await Promise.all([
    n(`SELECT count(*)::int AS n FROM activities WHERE published`),
    n(`SELECT count(*)::int AS n FROM conversations WHERE start_time > now() - interval '30 days'`),
    n(`SELECT count(*)::int AS n FROM conversation_messages WHERE role = 'user' AND timestamp > now() - interval '30 days'`),
    n(`SELECT COALESCE(sum(jsonb_array_length(metadata->'cards')), 0)::int AS n FROM conversation_messages
        WHERE metadata ? 'cards' AND timestamp > now() - interval '30 days'`),
    n(`SELECT count(*)::int AS n FROM emailnova WHERE is_verified = true`),
  ]);
  return { activities, conversations30d, messages30d, cardsOpened30d, subscribers };
}

export async function getTodayOverview(today: string, showBookings: boolean) {
  return queryOne<{ conversations: number; cards: number; bookings: number | null }>(
    `WITH bounds AS (
       SELECT $1::date::timestamp AT TIME ZONE 'Europe/Rome' AS since,
              ($1::date + 1)::timestamp AT TIME ZONE 'Europe/Rome' AS until
     )
     SELECT (SELECT count(*)::int FROM conversations, bounds WHERE start_time >= since AND start_time < until) AS conversations,
            (SELECT COALESCE(sum(jsonb_array_length(metadata->'cards')), 0)::int FROM conversation_messages, bounds
              WHERE timestamp >= since AND timestamp < until AND metadata ? 'cards'
                AND jsonb_typeof(metadata->'cards') = 'array') AS cards,
            ${showBookings ? "(SELECT count(*)::int FROM bookings WHERE status = 'pending')" : "NULL::int"} AS bookings`,
    [today],
  );
}

export async function conversationsPerDay(days = 30): Promise<{ day: string; count: number }[]> {
  return safe(
    () =>
      query(
        `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COALESCE(c.n, 0)::int AS count
           FROM generate_series(current_date - ($1::int - 1), current_date, interval '1 day') AS d(day)
           LEFT JOIN (SELECT start_time::date AS day, count(*) AS n FROM conversations
                       WHERE start_time > current_date - $1::int GROUP BY 1) c ON c.day = d.day
          ORDER BY d.day`,
        [days],
      ),
    [],
  );
}

export async function languagesSplit(): Promise<{ language: string; count: number }[]> {
  return safe(
    () =>
      query(
        `SELECT language, count(*)::int AS count FROM conversations
          WHERE start_time > now() - interval '30 days' GROUP BY language ORDER BY count DESC`,
      ),
    [],
  );
}

export async function topCards(limit = 10): Promise<{ id: number; name: string; count: number }[]> {
  return safe(
    () =>
      query(
        `SELECT (card->>'id')::int AS id, max(card->>'name') AS name, count(*)::int AS count
           FROM conversation_messages m, jsonb_array_elements(m.metadata->'cards') AS card
          WHERE m.metadata ? 'cards' AND m.timestamp > now() - interval '30 days'
          GROUP BY 1 ORDER BY count DESC LIMIT $1`,
        [limit],
      ),
    [],
  );
}

/** Most frequent meaningful words in visitor questions: what people actually ask about. */
export async function topTerms(limit = 20): Promise<{ term: string; count: number }[]> {
  return safe(
    () =>
      query(
        `SELECT w AS term, count(*)::int AS count
           FROM conversation_messages m,
                regexp_split_to_table(lower(m.content), '[^[:alpha:]]+') AS w
          WHERE m.role = 'user' AND m.timestamp > now() - interval '30 days' AND length(w) >= 4
            AND w NOT IN ('sono','della','delle','dove','come','cosa','quale','quali','vorrei','posso','anche','questo',
                          'questa','what','where','which','there','about','would','could','with','this','that','have',
                          'taormina','ciao','grazie','hello','thanks','please','bitte','merci','gracias','dans','pour',
                          'para','nella','nelle','sulla','alla','degli','molto','fare','vedere','dimmi','parlami','tell')
          GROUP BY w ORDER BY count DESC LIMIT $1`,
        [limit],
      ),
    [],
  );
}

/** Questions where the assistant found nothing: content gaps worth filling. */
export async function unansweredHints(limit = 15): Promise<{ question: string; at: string }[]> {
  return safe(
    () =>
      query(
        `SELECT u.content AS question, u.timestamp::text AS at
           FROM conversation_messages a
           JOIN LATERAL (SELECT content, timestamp FROM conversation_messages u
                          WHERE u.conversation_id = a.conversation_id AND u.role = 'user' AND u.id < a.id
                          ORDER BY u.id DESC LIMIT 1) u ON true
          WHERE a.role = 'assistant' AND a.timestamp > now() - interval '30 days'
            AND a.content ~* '(non ho trovato|couldn''t find|could not find|n''ai rien trouvé|no encontré|nichts.*finden)'
          ORDER BY a.id DESC LIMIT $1`,
        [limit],
      ),
    [],
  );
}

/* ---------- conversation browser ---------- */

export type ConversationRow = {
  id: number;
  language: string;
  start_time: string;
  messages: number;
  first_question: string | null;
  cards: number;
};

export async function listConversations(opts: { page: number; lang?: string; q?: string }) {
  const pageSize = 30;
  const params: unknown[] = [];
  const where: string[] = [];
  if (opts.lang) {
    params.push(opts.lang);
    where.push(`c.language = $${params.length}`);
  }
  if (opts.q?.trim()) {
    params.push(`%${opts.q.trim()}%`);
    where.push(`EXISTS (SELECT 1 FROM conversation_messages s WHERE s.conversation_id = c.id AND s.content ILIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = (await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM conversations c ${whereSql}`, params))?.n ?? 0;
  params.push(pageSize, (opts.page - 1) * pageSize);
  const rows = await query<ConversationRow>(
    `SELECT c.id, c.language, c.start_time::text,
            (SELECT count(*)::int FROM conversation_messages m WHERE m.conversation_id = c.id) AS messages,
            (SELECT content FROM conversation_messages m WHERE m.conversation_id = c.id AND m.role = 'user' ORDER BY m.id LIMIT 1) AS first_question,
            (SELECT COALESCE(sum(jsonb_array_length(metadata->'cards')), 0)::int FROM conversation_messages m
              WHERE m.conversation_id = c.id AND m.metadata ? 'cards') AS cards
       FROM conversations c ${whereSql}
      ORDER BY c.start_time DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows, total, pageSize };
}

export async function getConversation(id: number) {
  const conversation = await queryOne<{ id: number; language: string; start_time: string; user_agent: string | null }>(
    `SELECT id, language, start_time::text, user_agent FROM conversations WHERE id = $1`,
    [id],
  );
  if (!conversation) return null;
  const messages = await query<{ id: number; role: string; content: string; metadata: { cards?: { id: number; name: string }[] } | null; timestamp: string }>(
    `SELECT id, role, content, metadata, timestamp::text FROM conversation_messages WHERE conversation_id = $1 ORDER BY id`,
    [id],
  );
  return { conversation, messages };
}
