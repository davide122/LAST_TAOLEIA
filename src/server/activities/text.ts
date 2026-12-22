/** Pure text helpers for activity search. No I/O here, so it is unit-tested directly. */

const STOPWORDS = new Set([
  // it
  "il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "di", "a", "da", "in", "con", "su", "per", "tra", "fra",
  "questo", "questa", "questi", "queste", "quello", "quella", "quelli", "quelle", "che", "chi", "cui", "come",
  "dove", "dov", "quando", "qual", "cos", "c", "l", "un", "all", "dell", "nell", "sull", "perche", "quale", "quali", "quanto", "quanta", "quanti", "quante", "e", "ed", "ma", "se", "o", "oppure",
  "nel", "nella", "nei", "nelle", "del", "della", "dei", "delle", "al", "allo", "alla", "ai", "agli", "alle",
  "dal", "dallo", "dalla", "dai", "dagli", "dalle",
  // en
  "the", "an", "and", "or", "but", "if", "because", "as", "what", "which", "this", "that", "these", "those", "then",
  "so", "than", "such", "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "having", "do", "does",
  "did", "doing", "at", "by", "with", "from", "to", "into", "on", "off", "about", "here", "there", "when", "where",
  "why", "how", "all", "any", "each", "few", "more", "most", "other", "some", "no", "nor", "not", "only", "own",
  "same", "too", "very",
]);

const COMMON_PREFIXES = /^(ristorante|restaurant|hotel|bar|cafe|caffe|caffè|cafè|gelateria|lido)\s+/i;
const REQUEST_VERBS = ["parlami", "dimmi", "consigliami", "raccontami", "tell", "recommend", "show", "open"];

export function normalize(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function cleanQuery(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[{}%_\\]/g, " ") // strip LIKE wildcards and template braces
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export function tokenize(raw: string): string[] {
  const tokens = normalize(raw).split(/[^a-z0-9]+/g);
  return Array.from(new Set(tokens.filter((t) => t.length >= 3 && !STOPWORDS.has(t))));
}

export function stripCommonPrefix(s: string): string {
  return s.replace(COMMON_PREFIXES, "").trim();
}

/** A short noun phrase that looks like the name of a place, not a request. */
export function looksLikeEntity(cleaned: string, tokens: string[]): boolean {
  if (!cleaned || cleaned.length > 60) return false;
  if (tokens.length === 0 || tokens.length > 6) return false;
  const lowered = normalize(cleaned);
  return !REQUEST_VERBS.some((v) => lowered.includes(v));
}

export function isShortGeneric(cleaned: string, tokens: string[]): boolean {
  return cleaned.length <= 32 && tokens.length > 0 && tokens.length <= 4 && !/[0-9]/.test(cleaned);
}

export type Topic = "museums" | "beaches" | "historic_sites" | null;

export function detectTopic(words: string[]): Topic {
  const all = new Set(words.map(normalize));
  const has = (list: string[]) => list.some((w) => all.has(w));
  if (has(["museo", "musei", "museum", "museums", "galleria", "gallerie", "gallery", "galleries"])) return "museums";
  if (has(["spiaggia", "spiagge", "beach", "beaches"])) return "beaches";
  if (has(["siti", "storici", "historic", "history", "sites", "site"])) return "historic_sites";
  return null;
}

export type Scorable = { name: string | null; description: string | null; category: string | null; audio_guide_text?: string | null };

export function scoreActivity(a: Scorable, query: string, tokens: string[], categoryHint?: string | null): number {
  const q = normalize(query);
  const name = normalize(a.name);
  // Editorial pages have no description: their text is the audio guide.
  const desc = normalize(a.description || a.audio_guide_text);
  const cat = normalize(a.category);
  const hint = categoryHint ? normalize(categoryHint) : "";

  let score = 0;
  if (q) {
    if (name === q) score += 200;
    if (name.startsWith(q)) score += 90;
    if (name.includes(q)) score += 70;
    if (desc.includes(q)) score += 35;
    if (cat.includes(q)) score += 25;
    // The request is one of the card's own category labels ("Miti e Leggende", "Spiagge"):
    // the editors filed this card exactly for it.
    const labels = cat.split(/\s*[,;/]\s*|\s+-\s+/).map((l) => l.trim()).filter(Boolean);
    if (labels.includes(q)) score += 80;
    else if (q.length >= 5 && labels.some((l) => new RegExp(`(^|\\s)${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`).test(l))) score += 45;
  }
  // A token also matches its Italian singular/plural at the start of a word ("miti" ~ "mito").
  const has = (text: string, t: string) => text.includes(t) || (t.length >= 4 && /[aeio]$/.test(t)
    && new RegExp(`(^|[^a-z0-9])${t.slice(0, -1)}[aeio]([^a-z0-9]|$)`).test(text));
  if (tokens.length > 0 && tokens.every((t) => has(name, t))) score += 45;
  for (const t of tokens) {
    if (has(name, t)) score += 18;
    else if (has(desc, t)) score += 8;
    else if (has(cat, t)) score += 10;
  }
  if (hint && cat.includes(hint)) score += 12;
  return score;
}

export function sponsorshipBonus(relevance: number, threshold: number, weight: number): number {
  return relevance >= threshold ? (threshold / 10) * weight : 0;
}

type ActivityRank = { relevance: number; bonus: number };

/** Relevance determines eligibility and comes first even when the scores differ by one point. */
export function compareActivityRank(a: ActivityRank, b: ActivityRank): number {
  return b.relevance - a.relevance || b.bonus - a.bonus;
}

/** Extracts "lat,lng" from the many Google Maps URL formats stored in the database. */
export function latLngFromMapsUrl(url: string | null | undefined): [number, number] | null {
  const s = String(url ?? "");
  if (!s) return null;
  const patterns = [
    // The place pin first; "@lat,lng" is only where the camera was.
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng];
    }
  }
  return null;
}
