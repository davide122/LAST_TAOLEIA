import "server-only";
import { query, queryOne } from "../db";
import { siteUrl } from "@/lib/site";
import { extractEntries, type Extraction } from "./extract";
import { mentionsTaormina, parseFeed, parseRobots, robotsAllows, type FeedEntry, type RobotsRules } from "./parse";

/**
 * Daily press review. For each enabled source: honour robots.txt (and its
 * crawl-delay), fetch the feed once with conditional headers, keep only new
 * entries about Taormina, classify them with one batched model call, and store
 * title + link + our own one-line summary. Events become unpublished drafts in
 * the agenda, never public until a person approves them.
 */

export const USER_AGENT = () => `TaoleiaBot/1.0 (+${siteUrl()}/come-funziona#fonti)`;
const MAX_FEED_BYTES = 2_000_000;
const MAX_NEW_PER_SOURCE = 30;
const MAX_AGE_DAYS = 45;
const BATCH = 10;

type Source = { id: number; name: string; url: string; needs_keyword: boolean; etag: string | null; last_modified: string | null };
type Pending = FeedEntry & { source: Source };

export type FeedRunResult = {
  sources: { name: string; status: string; newItems: number }[];
  newItems: number;
  events: number;
  notices: number;
  failedBatches: number;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, headers: Record<string, string> = {}) {
  return fetch(url, {
    headers: { "User-Agent": USER_AGENT(), Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.1", ...headers },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
}

async function robotsFor(origin: string, cache: Map<string, RobotsRules | null>): Promise<RobotsRules | null> {
  if (cache.has(origin)) return cache.get(origin)!;
  let rules: RobotsRules | null;
  try {
    const res = await get(`${origin}/robots.txt`, { Accept: "text/plain" });
    // 4xx: no robots file, everything allowed. 5xx or network error: be safe and skip the host this run.
    rules = res.ok ? parseRobots((await res.text()).slice(0, 500_000)) : res.status < 500 ? { allow: [], disallow: [], crawlDelaySeconds: 0 } : null;
  } catch {
    rules = null;
  }
  cache.set(origin, rules);
  return rules;
}

export async function runFeeds(options: { now?: Date; sourceId?: number; delays?: boolean } = {}): Promise<FeedRunResult> {
  const now = options.now ?? new Date();
  const delays = options.delays ?? true;
  const sources = await query<Source>(
    `SELECT id::int, name, url, needs_keyword, etag, last_modified FROM feed_sources
      WHERE enabled AND ($1::int IS NULL OR id = $1) ORDER BY id`, [options.sourceId ?? null],
  );
  const robots = new Map<string, RobotsRules | null>();
  const result: FeedRunResult = { sources: [], newItems: 0, events: 0, notices: 0, failedBatches: 0 };
  const pending: Pending[] = [];

  for (const source of sources) {
    const report = (status: string, newItems = 0) => {
      result.sources.push({ name: source.name, status, newItems });
      return query("UPDATE feed_sources SET last_fetched_at = now(), last_status = $2 WHERE id = $1", [source.id, status]);
    };
    let url: URL;
    try {
      url = new URL(source.url);
    } catch {
      await report("indirizzo non valido");
      continue;
    }
    const rules = await robotsFor(url.origin, robots);
    if (!rules) { await report("robots.txt non raggiungibile, riprovo domani"); continue; }
    if (!robotsAllows(rules, url.pathname + url.search)) { await report("non consentito da robots.txt"); continue; }
    if (delays && rules.crawlDelaySeconds) await sleep(Math.min(rules.crawlDelaySeconds, 15) * 1000);

    let entries: FeedEntry[];
    try {
      const res = await get(source.url, {
        ...(source.etag ? { "If-None-Match": source.etag } : {}),
        ...(source.last_modified ? { "If-Modified-Since": source.last_modified } : {}),
      });
      if (res.status === 304) { await report("nessuna novità"); continue; }
      if (!res.ok) { await report(`errore HTTP ${res.status}`); continue; }
      const body = await res.text();
      if (body.length > MAX_FEED_BYTES) { await report("feed troppo grande"); continue; }
      entries = parseFeed(body);
      await query("UPDATE feed_sources SET etag = $2, last_modified = $3 WHERE id = $1",
        [source.id, res.headers.get("etag"), res.headers.get("last-modified")]);
    } catch (err) {
      await report(`non raggiungibile (${(err as Error).name === "TimeoutError" ? "timeout" : "rete"})`);
      continue;
    }

    const oldest = now.getTime() - MAX_AGE_DAYS * 86_400_000;
    const fresh = entries.filter((e) => (!e.publishedAt || e.publishedAt.getTime() >= oldest) && (!source.needs_keyword || mentionsTaormina(e)));
    const known = new Set((await query<{ url: string }>("SELECT url FROM feed_items WHERE url = ANY($1::text[])", [fresh.map((e) => e.url)])).map((r) => r.url));
    const queued = new Set(pending.map((p) => p.url));
    const unseen = fresh.filter((e) => !known.has(e.url) && !queued.has(e.url)).slice(0, MAX_NEW_PER_SOURCE);
    pending.push(...unseen.map((e) => ({ ...e, source })));
    await report(entries.length ? `ok, ${entries.length} articoli letti` : "feed vuoto", unseen.length);
  }

  const today = now.toLocaleDateString("it-IT", { timeZone: "Europe/Rome", weekday: "long", year: "numeric", month: "long", day: "numeric" });
  for (let i = 0; i < pending.length; i += BATCH) {
    const batch = pending.slice(i, i + BATCH);
    let extracted: Extraction[];
    try {
      extracted = await extractEntries(batch, today);
    } catch (err) {
      // Nothing stored: the same entries are tried again on the next run.
      console.warn("[feeds] extraction failed", (err as Error).message);
      result.failedBatches += 1;
      continue;
    }
    const byIndex = new Map(extracted.map((x) => [x.index, x]));
    for (const [index, entry] of batch.entries()) {
      const x = byIndex.get(index);
      if (!x) continue;
      const saved = await store(entry, x, now);
      if (!saved) continue;
      result.newItems += 1;
      if (saved.kind === "event") result.events += 1;
      if (saved.kind === "notice") result.notices += 1;
    }
  }
  return result;
}

const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

async function store(entry: Pending, x: Extraction, now: Date): Promise<{ kind: Extraction["kind"] } | null> {
  const item = await queryOne<{ id: number }>(
    `INSERT INTO feed_items (source_id, url, title, published_at, kind, summary)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (url) DO NOTHING RETURNING id::int`,
    [entry.source.id, entry.url, entry.title.slice(0, 300), entry.publishedAt, x.kind, x.summary.slice(0, 300) || null],
  );
  if (!item) return null;
  if (x.kind !== "event" || !x.event?.starts_at || !LOCAL.test(x.event.starts_at)) return { kind: x.kind === "event" ? "other" : x.kind };

  const ev = { ...x.event, starts_at: x.event.starts_at };
  const window = await queryOne<{ starts: string; ok: boolean }>(
    `SELECT ($1::timestamp AT TIME ZONE 'Europe/Rome')::text AS starts,
            ($1::timestamp AT TIME ZONE 'Europe/Rome') BETWEEN $2::timestamptz - interval '2 hours' AND $2::timestamptz + interval '400 days' AS ok`,
    [ev.starts_at, now.toISOString()],
  );
  if (!window?.ok) return { kind: "other" };

  // Same event already in the agenda (typed by staff or found in another paper)?
  const sameDay = await query<{ id: number; title: string; source_url: string | null }>(
    `SELECT id::int, title, source_url FROM taormina_events
      WHERE (starts_at AT TIME ZONE 'Europe/Rome')::date = ($1::timestamp)::date OR source_url = $2`,
    [ev.starts_at, entry.url],
  );
  const twin = sameDay.find((e) => e.source_url === entry.url || similarTitles(e.title, ev.title));
  const ends = ev.ends_at && LOCAL.test(ev.ends_at) && ev.ends_at >= ev.starts_at ? ev.ends_at : null;
  const eventId = twin?.id ?? (await queryOne<{ id: number }>(
    `INSERT INTO taormina_events (title, description, category, starts_at, ends_at, venue_name, price_label,
        published, source_name, source_url)
     VALUES ($1, $2, $3, $4::timestamp AT TIME ZONE 'Europe/Rome', $5::timestamp AT TIME ZONE 'Europe/Rome',
             $6, $7, false, $8, $9) RETURNING id::int`,
    [ev.title.slice(0, 200), x.summary.slice(0, 300) || null, ev.category, ev.starts_at, ends,
      ev.venue_name?.slice(0, 200) || null, ev.price_label?.slice(0, 100) || null, entry.source.name, entry.url],
  ))?.id;
  await query("UPDATE feed_items SET event_id = $2 WHERE id = $1", [item.id, eventId ?? null]);
  return { kind: "event" };
}

function words(s: string): Set<string> {
  return new Set(s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length >= 3));
}

/** Two titles name the same event when most of their meaningful words match. */
export function similarTitles(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return false;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.min(x.size, y.size) >= 0.6;
}
