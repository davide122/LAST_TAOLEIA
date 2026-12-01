/**
 * Minimal, dependency-free readers for RSS 2.0 / Atom feeds and robots.txt.
 * Pure functions: unit tested in parse.test.ts.
 */

export type FeedEntry = { title: string; url: string; publishedAt: Date | null; text: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Text content of an HTML/XML fragment: CDATA unwrapped, tags removed, whitespace collapsed. */
export function plainText(s: string): string {
  const unwrapped = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  // Entity-escaped HTML inside RSS descriptions: decode once, strip tags, decode again.
  const once = decodeEntities(unwrapped).replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ");
  return decodeEntities(once).replace(/\s+/g, " ").trim();
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1]! : null;
}

function date(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(plainText(s));
  return Number.isNaN(d.getTime()) ? null : d;
}

function httpUrl(s: string | null | undefined): string | null {
  if (!s) return null;
  try {
    const u = new URL(plainText(s));
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseFeed(xml: string): FeedEntry[] {
  const out: FeedEntry[] = [];
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const item of items) {
    const url = httpUrl(tag(item, "link")) ?? httpUrl(tag(item, "guid"));
    const title = plainText(tag(item, "title") ?? "");
    if (!url || !title) continue;
    out.push({
      title,
      url,
      publishedAt: date(tag(item, "pubDate") ?? tag(item, "dc:date")),
      text: plainText(tag(item, "description") ?? ""),
    });
  }
  const entries = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  for (const entry of entries) {
    const links = [...entry.matchAll(/<link\s[^>]*>/gi)].map((m) => m[0]);
    const href = (links.find((l) => /rel=["']alternate["']/i.test(l)) ?? links.find((l) => !/rel=/i.test(l)) ?? links[0])
      ?.match(/href=["']([^"']+)["']/i)?.[1];
    const url = httpUrl(href);
    const title = plainText(tag(entry, "title") ?? "");
    if (!url || !title) continue;
    out.push({
      title,
      url,
      publishedAt: date(tag(entry, "published") ?? tag(entry, "updated")),
      text: plainText(tag(entry, "summary") ?? tag(entry, "content") ?? ""),
    });
  }
  return out;
}

export type RobotsRules = { allow: string[]; disallow: string[]; crawlDelaySeconds: number };

/**
 * The rules that apply to our bot: the group naming "taoleiabot" if any,
 * otherwise the "*" group. Unknown or broken files allow everything.
 */
export function parseRobots(text: string, agent = "taoleiabot"): RobotsRules {
  type Group = { agents: string[]; allow: string[]; disallow: string[]; delay: number };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) groups.push((current = { agents: [], allow: [], disallow: [], delay: 0 }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "allow" && value) current.allow.push(value);
    else if (key === "disallow" && value) current.disallow.push(value);
    else if (key === "crawl-delay") current.delay = Math.min(60, Math.max(0, Number(value) || 0));
  }
  const group = groups.find((g) => g.agents.some((a) => a !== "*" && agent.includes(a)))
    ?? groups.find((g) => g.agents.includes("*"));
  return { allow: group?.allow ?? [], disallow: group?.disallow ?? [], crawlDelaySeconds: group?.delay ?? 0 };
}

function ruleMatches(rule: string, path: string): number {
  const anchored = rule.endsWith("$");
  const pattern = rule.replace(/\$$/, "").split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${pattern}${anchored ? "$" : ""}`).test(path) ? rule.length : -1;
}

/** Longest matching rule wins; on a tie, Allow wins (RFC 9309). */
export function robotsAllows(rules: RobotsRules, pathWithQuery: string): boolean {
  const allow = Math.max(-1, ...rules.allow.map((r) => ruleMatches(r, pathWithQuery)));
  const disallow = Math.max(-1, ...rules.disallow.map((r) => ruleMatches(r, pathWithQuery)));
  return disallow < 0 || allow >= disallow;
}

const PLACES = ["taormina", "castelmola", "giardini naxos", "giardini-naxos", "isola bella", "mazzarò", "mazzaro", "letojanni", "teatro antico", "spisone", "villagonia", "trappitello"];

/** True when the entry is about Taormina and its surroundings. */
export function mentionsTaormina(entry: Pick<FeedEntry, "title" | "text">): boolean {
  const s = `${entry.title} ${entry.text}`.toLowerCase();
  return PLACES.some((p) => s.includes(p));
}
