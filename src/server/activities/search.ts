import "server-only";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard } from "@/lib/types";
import { dateInRome } from "../sponsorship/dates";
import { getSponsorshipWeights } from "../sponsorship/repository";
import { findByCategory, findByExactName, findByPatterns, findCategoryMatch, getPartnerFlag, toCard, type ActivityCandidate } from "./repository";
import {
  cleanQuery,
  compareActivityRank,
  detectTopic,
  isShortGeneric,
  looksLikeEntity,
  normalize,
  scoreActivity,
  sponsorshipBonus,
  stripCommonPrefix,
  tokenize,
  type Topic,
} from "./text";

type PlaceOption = { id: number; name: string; category: string | null; short_hint: string | null };

export type SearchResult =
  | { status: "found"; card: ActivityCard }
  | { status: "too_general"; topic: Topic; category: string; options: PlaceOption[] }
  | { status: "ambiguous"; candidates: string[]; options: PlaceOption[] }
  | { status: "not_found"; topic: Topic };

type ScoredCandidate = { row: ActivityCandidate; relevance: number };
type CacheableResult = Extract<SearchResult, { status: "found" | "not_found" }>;

const CACHE_TTL_MS = 5 * 60_000;
const MIN_SUGGESTION_RELEVANCE = 25;
const ENTITY_RELEVANCE = 70;
const REQUEST_RELEVANCE = 45;
const AMBIGUITY_MARGIN = 12;
const MAX_OPTIONS = 3;
const cache = new Map<string, { at: number; result: CacheableResult }>();

/** Resolves a specific activity or offers choices when a single card would be premature. */
export async function searchActivity(rawQuery: string, lang: Lang): Promise<SearchResult> {
  const cleaned = cleanQuery(rawQuery);
  if (!cleaned) return { status: "not_found", topic: null };

  const key = `${lang}:${cleaned.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    if (hit.result.status !== "found") return hit.result;
    // Disclosure follows live payments and settings even when a card is cached.
    const card = { ...hit.result.card };
    delete card.partner;
    if (await getPartnerFlag(card.id)) card.partner = true;
    return { status: "found", card };
  }

  const result = await resolve(cleaned, lang, dateInRome());
  // Ranked options use live payments and the current calendar date.
  if (result.status === "found" || result.status === "not_found") {
    cache.set(key, { at: Date.now(), result });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return result;
}

async function resolve(cleaned: string, lang: Lang, today: string): Promise<SearchResult> {
  const tokens = tokenize(cleaned);
  const stripped = stripCommonPrefix(cleaned);
  const exact = await findByExactName(lang, cleaned);
  const named = exact.length || stripped === cleaned ? exact : await findByExactName(lang, stripped);
  if (named.length === 1) return { status: "found", card: await toCard(named[0]!, lang) };
  if (named.length > 1) {
    return ambiguous(named.map((row) => ({ row, relevance: ENTITY_RELEVANCE })), ENTITY_RELEVANCE, today);
  }

  const category = await findCategoryMatch(lang, normalize(cleaned), tokens);
  const topic = detectTopic([cleaned, ...tokens, category?.category ?? "", category?.display ?? ""]);

  if (category?.direct && isShortGeneric(cleaned, tokens)) {
    const options = await rankOptions(await categoryCandidates(lang, category.category), MIN_SUGGESTION_RELEVANCE, today);
    return { status: "too_general", topic, category: category.display, options };
  }

  const candidates = await findByPatterns(lang, queryPatterns(cleaned, tokens));
  const scored = candidates
    .map((row) => scoreCandidate(row, cleaned, tokens, category?.category))
    .sort((a, b) => b.relevance - a.relevance);
  const [best, second] = scored;
  const threshold = looksLikeEntity(cleaned, tokens) ? ENTITY_RELEVANCE : REQUEST_RELEVANCE;

  if (!best || best.relevance < threshold) return { status: "not_found", topic };
  if (second && best.relevance - second.relevance < AMBIGUITY_MARGIN) return ambiguous(scored, threshold, today);
  return { status: "found", card: await toCard(best.row, lang) };
}

export async function suggestPlaces(rawTopic: string, max: number, lang: Lang, today = dateInRome()): Promise<PlaceOption[]> {
  const topic = cleanQuery(rawTopic);
  const limit = Math.min(MAX_OPTIONS, Math.floor(max));
  if (!topic || limit < 1) return [];

  const tokens = tokenize(topic);
  const category = await findCategoryMatch(lang, normalize(topic), tokens);

  // Categories are Italian free-form lists: try the matched category, the topic itself
  // and its Italian equivalents ("restaurants" -> "ristorante", "Strände" -> "spiaggia").
  const terms = [...new Set([category?.category, topic, ...topicSynonyms(topic)].filter((t): t is string => Boolean(t)))];
  const byId = new Map<number, ScoredCandidate>();
  for (const term of terms) {
    for (const candidate of await categoryCandidates(lang, term)) byId.set(candidate.row.id, candidate);
  }
  const candidates = byId.size
    ? [...byId.values()]
    : (await findByPatterns(lang, queryPatterns(topic, tokens))).map((row) => {
        const description = [row.description, row.specialties, row.offers, row.proposals].filter(Boolean).join(" ");
        return { row, relevance: scoreCandidate({ ...row, description }, topic, tokens).relevance };
      });
  return rankOptions(candidates, MIN_SUGGESTION_RELEVANCE, today, limit, true);
}

/** Common visitor topics in five languages, mapped to how categories are written in the database. */
const TOPIC_SYNONYMS: [RegExp, string[]][] = [
  [/\b(ristorant|restaurant|restaurante|essen|eat|dinner|cena|pranzo|lunch|diner|dîner|mangiare|cenar|comer)/, ["ristorante", "food"]],
  [/\b(spiagg|beach|plage|playa|strand|lido|mare|sea|mer)/, ["spiaggia"]],
  [/\b(muse)/, ["museo"]],
  [/\b(chies|church|église|eglise|iglesia|kirche)/, ["chiesa"]],
  [/\b(pizz)/, ["pizzeria"]],
  [/\b(gelat|ice cream|glace|helado|eis)/, ["gelateria"]],
  [/\b(bar|drink|aperitiv|cocktail)/, ["bar"]],
  [/\b(vino|wine|vin|wein|degust)/, ["enoteca", "degustazione vini"]],
  [/\b(hotel|dormire|sleep|alloggi|hébergement|unterkunft)/, ["hotel"]],
  [/\b(storic|histor|archeolog|ruin|monument)/, ["siti storici", "monumenti"]],
  [/\b(tour|escursion|excursion|ausflug|experience|esperienz)/, ["tour", "experience"]],
  [/\b(shop|negozi|boutique|einkauf|compras)/, ["shopping"]],
];

export function topicSynonyms(topic: string): string[] {
  const t = normalize(topic);
  return TOPIC_SYNONYMS.flatMap(([re, terms]) => (re.test(t) ? terms : []));
}

async function categoryCandidates(lang: Lang, category: string): Promise<ScoredCandidate[]> {
  const rows = await findByCategory(lang, category);
  return rows.map((row) => ({ row, relevance: MIN_SUGGESTION_RELEVANCE }));
}

async function ambiguous(scored: ScoredCandidate[], threshold: number, today: string): Promise<SearchResult> {
  const options = await rankOptions(scored, threshold, today);
  return { status: "ambiguous", candidates: options.slice(0, 2).map((option) => option.name), options };
}

async function rankOptions(
  scored: ScoredCandidate[], threshold: number, today: string, limit = MAX_OPTIONS, rotate = false,
): Promise<PlaceOption[]> {
  const eligible = scored.filter((candidate) => candidate.relevance >= threshold);
  const weights = await getSponsorshipWeights(eligible.map(({ row }) => row.id), today);
  const ranked = eligible
    .map((candidate) => {
      const weight = weights.get(candidate.row.id) ?? 0;
      const rankedWeight = rotate ? Math.ceil(weight * 10) / 10 : weight;
      return { ...candidate, bonus: sponsorshipBonus(candidate.relevance, threshold, rankedWeight) };
    })
    .sort((a, b) => compareActivityRank(a, b) || a.row.id - b.row.id);

  // For equal relevance and sponsor weight band, advance one place each calendar day.
  const day = Date.parse(today) / 86_400_000;
  const options: PlaceOption[] = [];
  let start = 0;
  while (start < ranked.length && options.length < limit) {
    const first = ranked[start]!;
    let end = start + 1;
    if (rotate && first.bonus > 0) {
      while (end < ranked.length && compareActivityRank(first, ranked[end]!) === 0) end++;
    }
    const size = end - start;
    const offset = ((day % size) + size) % size;
    for (let i = 0; i < size && options.length < limit; i++) {
      const { row } = ranked[start + (offset + i) % size]!;
      options.push({
        id: row.id,
        name: row.name,
        category: row.category,
        short_hint: row.description?.replace(/\s+/g, " ").trim().slice(0, 120) || null,
      });
    }
    start = end;
  }
  return options;
}

function scoreCandidate(row: ActivityCandidate, query: string, tokens: string[], hint?: string): ScoredCandidate {
  return {
    row,
    relevance: Math.max(
      scoreActivity(row, query, tokens, hint),
      row.base_name === row.name ? 0 : scoreActivity({ ...row, name: row.base_name }, query, tokens, hint),
    ),
  };
}

function queryPatterns(cleaned: string, tokens: string[]): string[] {
  return [...new Set([cleaned, ...tokens])].map((term) => `%${term}%`);
}
