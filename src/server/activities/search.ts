import "server-only";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard } from "@/lib/types";
import {
  findByExactName,
  findByPatterns,
  findCategoryMatch,
  toCard,
} from "./repository";
import {
  cleanQuery,
  detectTopic,
  isShortGeneric,
  looksLikeEntity,
  normalize,
  scoreActivity,
  stripCommonPrefix,
  tokenize,
  type Topic,
} from "./text";

export type SearchResult =
  | { status: "found"; card: ActivityCard }
  | { status: "too_general"; topic: Topic; category: string }
  | { status: "ambiguous"; candidates: string[] }
  | { status: "not_found"; topic: Topic };

const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<string, { at: number; result: SearchResult }>();

/**
 * Resolves a free-text query to exactly one activity, or explains why it cannot.
 * The assistant only opens a card on "found"; otherwise it asks a short question.
 */
export async function searchActivity(rawQuery: string, lang: Lang): Promise<SearchResult> {
  const cleaned = cleanQuery(rawQuery);
  if (!cleaned) return { status: "not_found", topic: null };

  const key = `${lang}:${normalize(cleaned)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.result;

  const result = await resolve(cleaned, lang);
  cache.set(key, { at: Date.now(), result });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return result;
}

async function resolve(cleaned: string, lang: Lang): Promise<SearchResult> {
  const tokens = tokenize(cleaned);
  const category = await findCategoryMatch(lang, normalize(cleaned), tokens);
  const topic = detectTopic([cleaned, ...tokens, category?.category ?? "", category?.display ?? ""]);
  const generic = isShortGeneric(cleaned, tokens);

  // 1. Exact name, with and without "Ristorante", "Bar", ...
  const exact = await findByExactName(lang, unique([cleaned, stripCommonPrefix(cleaned)]));
  if (exact.length === 1) return { status: "found", card: await toCard(exact[0]!, lang) };

  // 2. A bare category word ("musei", "beaches") is too general to open a single card,
  //    unless an activity is literally named like the category.
  // Generic only when the whole request IS a category or keyword ("musei", "beaches"),
  // not when it merely contains one: "Teatro Antico" contains the keyword "teatro"
  // but names one specific place.
  const isExactlyCategory =
    category !== null && [category.display, category.category].some((c) => normalize(c) === normalize(cleaned));
  if (category && generic && isExactlyCategory) {
    const named = await findByExactName(lang, unique([cleaned, category.display, category.category]));
    if (named.length === 1) return { status: "found", card: await toCard(named[0]!, lang) };
    return { status: "too_general", topic, category: category.display };
  }

  // 3. Fuzzy search, then score.
  const patterns = unique([cleaned, ...tokens]).map((p) => `%${p}%`);
  const candidates = await findByPatterns(lang, patterns);
  if (candidates.length === 0) return { status: "not_found", topic };

  const scored = candidates
    .map((c) => {
      const hint = category?.category ?? category?.display;
      // Score against both the localized and the original Italian name, keep the best.
      const score = Math.max(
        scoreActivity(c, cleaned, tokens, hint),
        c.base_name !== c.name ? scoreActivity({ ...c, name: c.base_name }, cleaned, tokens, hint) : 0,
      );
      return { row: c, score };
    })
    .sort((a, b) => b.score - a.score);

  const [best, second] = scored;
  const tooAmbiguous = second !== undefined && best!.score - second.score < 12;
  const tooWeak = best!.score < (looksLikeEntity(cleaned, tokens) ? 70 : 45);

  if (!tooAmbiguous && !tooWeak) return { status: "found", card: await toCard(best!.row, lang) };
  if (tooAmbiguous) return { status: "ambiguous", candidates: [best!.row.name, second!.row.name] };
  return { status: "not_found", topic };
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
}
