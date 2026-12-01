import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { query, queryOne } from "../db";
import { runFeeds, similarTitles } from "./ingest";

const NOW = new Date("2026-12-01T09:00:00Z");
const FEED = "https://news.test/tag/taormina/feed";
const BLOCKED = "https://blocked.test/feed";

const rss = (items: string) => `<rss><channel>${items}</channel></rss>`;
const item = (n: number, title: string) =>
  `<item><title>${title}</title><link>https://news.test/articolo-${n}</link><pubDate>Mon, 30 Nov 2026 08:00:00 +0000</pubDate><description>Testo ${n}</description></item>`;

let modelCalls = 0;
let failModel = false;

function respond(body: unknown, status = 200, headers: Record<string, string> = {}) {
  const text = status === 304 ? null : typeof body === "string" ? body : JSON.stringify(body);
  return new Response(text, { status, headers });
}

beforeAll(async () => {
  process.env.OPENAI_API_KEY ??= "test-key";
  await query("UPDATE feed_sources SET enabled = false");
  await query(`INSERT INTO feed_sources (name, url) VALUES ('Giornale test', $1), ('Sito che non vuole bot', $2)`, [FEED, BLOCKED]);
  // An event already typed by staff on the same evening: the paper's copy must not be duplicated.
  await query(`INSERT INTO taormina_events (title, category, starts_at, published)
               VALUES ('Concerto di Natale al Duomo', 'musica', '2026-12-20 21:00'::timestamp AT TIME ZONE 'Europe/Rome', true)`);

  vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    if (!url.endsWith("/responses") && !/^TaoleiaBot\/1\.0/.test(headers.get("user-agent") ?? "")) throw new Error("bot must identify itself");
    if (url === "https://news.test/robots.txt") return respond("User-agent: *\nDisallow: /wp-admin/\nCrawl-delay: 5");
    if (url === "https://blocked.test/robots.txt") return respond("User-agent: TaoleiaBot\nDisallow: /");
    if (url === BLOCKED) throw new Error("a disallowed feed must never be fetched");
    if (url === FEED) {
      if (headers.get("if-none-match") === '"v1"') return respond("", 304);
      return respond(rss([
        item(1, "Taormina, a Natale concerto gospel al Teatro Antico"),
        item(2, "Taormina, funivia chiusa per manutenzione"),
        item(3, "Taormina, polemica in consiglio comunale"),
        item(4, "Concerto di Natale nel Duomo di Taormina"),
      ].join("")), 200, { etag: '"v1"' });
    }
    if (url.endsWith("/responses")) {
      modelCalls += 1;
      if (failModel) return respond({ error: "down" }, 500);
      const event = (title: string, starts_at: string) => ({ title, category: "musica", starts_at, ends_at: null, venue_name: "Teatro Antico", price_label: null });
      return respond({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ items: [
        { index: 0, kind: "event", summary: "Concerto gospel di Natale al Teatro Antico.", event: event("Concerto gospel di Natale", "2026-12-24T21:30") },
        { index: 1, kind: "notice", summary: "La funivia resta chiusa per lavori.", event: null },
        { index: 2, kind: "other", summary: "Discussione politica in consiglio.", event: null },
        { index: 3, kind: "event", summary: "Concerto natalizio nel Duomo.", event: event("Concerto di Natale al Duomo", "2026-12-20T21:00") },
      ] }) }] }] });
    }
    throw new Error(`unexpected fetch ${url}`);
  }));
});

afterEach(() => { failModel = false; });

it("leaves everything retryable when the model is down", async () => {
  failModel = true;
  const result = await runFeeds({ now: NOW, delays: false });
  expect(result).toMatchObject({ newItems: 0, failedBatches: 1 });
  expect(await query("SELECT 1 FROM feed_items")).toHaveLength(0);
  // Retry: forget the etag the failed run saved, as a fresh response would.
  await query("UPDATE feed_sources SET etag = NULL WHERE url = $1", [FEED]);
});

it("stores the review, drafts new events, links duplicates and honours robots.txt", async () => {
  const result = await runFeeds({ now: NOW, delays: false });
  expect(result).toMatchObject({ newItems: 4, events: 2, notices: 1, failedBatches: 0 });
  expect(result.sources).toContainEqual({ name: "Sito che non vuole bot", status: "non consentito da robots.txt", newItems: 0 });

  const drafted = await queryOne<{ title: string; published: boolean; source_name: string; local: string; created_by: number | null }>(
    `SELECT title, published, source_name, created_by, to_char(starts_at AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD HH24:MI') AS local
       FROM taormina_events WHERE source_url = 'https://news.test/articolo-1'`);
  expect(drafted).toEqual({ title: "Concerto gospel di Natale", published: false, source_name: "Giornale test", created_by: null, local: "2026-12-24 21:30" });

  // The Duomo concert was already in the agenda: linked, not duplicated.
  expect(await query("SELECT 1 FROM taormina_events WHERE title ILIKE '%Duomo%'")).toHaveLength(1);
  const linked = await queryOne<{ published: boolean }>(
    `SELECT e.published FROM feed_items i JOIN taormina_events e ON e.id = i.event_id WHERE i.url = 'https://news.test/articolo-4'`);
  expect(linked?.published).toBe(true);
});

it("asks only for what changed and never reprocesses known articles", async () => {
  const calls = modelCalls;
  const result = await runFeeds({ now: NOW, delays: false });
  expect(result.sources).toContainEqual({ name: "Giornale test", status: "nessuna novità", newItems: 0 });
  expect(modelCalls).toBe(calls);
  expect(await query("SELECT 1 FROM feed_items")).toHaveLength(4);
});

it("matches titles of the same event written differently", () => {
  expect(similarTitles("Concerto di Natale nel Duomo di Taormina", "Concerto di Natale al Duomo")).toBe(true);
  expect(similarTitles("Concerto gospel al Teatro Antico", "Mostra di pittura a Castelmola")).toBe(false);
});
