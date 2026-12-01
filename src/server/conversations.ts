import "server-only";
import { query, queryOne } from "./db";
import type { Lang } from "@/lib/i18n";

/**
 * Server-side conversation log, written into the existing `conversations` and
 * `conversation_messages` tables. Logging is best-effort: a database hiccup
 * must never break the chat, so every function swallows and reports errors.
 *
 * The browser only ever holds an opaque random `sessionId`, never a database id,
 * so it cannot write into someone else's conversation.
 */

export async function ensureConversation(opts: {
  sessionId: string;
  responseId: string;
  lang: Lang;
  userAgent: string | null;
  /** Where the visitor came from (?src= of a QR code or totem), already validated. */
  source?: string | null;
}): Promise<number | null> {
  try {
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM conversations WHERE session_id = $1 ORDER BY id DESC LIMIT 1`,
      [opts.sessionId],
    );
    if (existing) {
      await query(`UPDATE conversations SET thread_id = $2, language = $3 WHERE id = $1`, [
        existing.id,
        opts.responseId,
        opts.lang,
      ]);
      return existing.id;
    }
    // ip_address is deliberately not stored: it is personal data we do not need.
    const created = await queryOne<{ id: number }>(
      `INSERT INTO conversations (thread_id, language, session_id, user_agent, status, source)
       VALUES ($1, $2, $3, $4, 'active', $5) RETURNING id`,
      [opts.responseId, opts.lang, opts.sessionId, opts.userAgent?.slice(0, 500) ?? null, opts.source ?? null],
    );
    return created?.id ?? null;
  } catch (err) {
    console.error("[conversations] ensureConversation failed", err);
    return null;
  }
}

export async function logMessages(
  conversationId: number | null,
  messages: { role: "user" | "assistant" | "tool" | "error"; content: string; metadata?: unknown }[],
): Promise<void> {
  if (!conversationId || messages.length === 0) return;
  try {
    const values: unknown[] = [];
    const rows = messages.map((m, i) => {
      values.push(conversationId, m.role, m.content.slice(0, 8000), m.metadata ? JSON.stringify(m.metadata) : null);
      const o = i * 4;
      return `($${o + 1}, $${o + 2}, $${o + 3}, $${o + 4}::jsonb)`;
    });
    await query(
      `INSERT INTO conversation_messages (conversation_id, role, content, metadata) VALUES ${rows.join(", ")}`,
      values,
    );
  } catch (err) {
    console.error("[conversations] logMessages failed", err);
  }
}
