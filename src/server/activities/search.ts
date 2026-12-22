import "server-only";
import type { Lang } from "@/lib/i18n";
import type { Availability } from "@/lib/availability";
import { availabilityOn } from "../availability/repository";
import type { ActivityCard } from "@/lib/types";
import { dateInRome } from "../sponsorship/dates";
import { getSponsorshipWeights } from "../sponsorship/repository";
import { findByCategory, findByExactName, findByPatterns, findCategoryMatch, toCard, type ActivityCandidate } from "./repository";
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

type PlaceOption = { id: number; name: string; category: string | null; where: string | null; short_hint: string | null; availability: Availability; reservable: boolean };

export type SearchResult =
  | { status: "found"; card: ActivityCard }
  | { status: "too_general"; topic: Topic; category: string; options: PlaceOption[] }
  | { status: "ambiguous"; candidates: string[]; options: PlaceOption[] }
  | { status: "not_found"; topic: Topic };

type ScoredCandidate = { row: ActivityCandidate; relevance: number };

const MIN_SUGGESTION_RELEVANCE = 25;
const ENTITY_RELEVANCE = 70;
const REQUEST_RELEVANCE = 45;
const AMBIGUITY_MARGIN = 12;
const MAX_OPTIONS = 3;

/** Resolves a specific activity or offers choices when a single card would be premature. */
export async function searchActivity(rawQuery: string, lang: Lang): Promise<SearchResult> {
  const cleaned = cleanQuery(rawQuery);
  if (!cleaned) return { status: "not_found", topic: null };

  return resolve(cleaned, lang, dateInRome());
}

async function resolve(cleaned: string, lang: Lang, today: string): Promise<SearchResult> {
  const tokens = tokenize(cleaned);
  const stripped = stripCommonPrefix(cleaned);
  const exact = await findByExactName(lang, cleaned);
  const named = exact.length || stripped === cleaned ? exact : await findByExactName(lang, stripped);
  if (named.length === 1) {
    const card = await toCard(named[0]!, lang);
    return card ? { status: "found", card } : { status: "not_found", topic: null };
  }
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
  const card = await toCard(best.row, lang);
  return card ? { status: "found", card } : { status: "not_found", topic };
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
  const ids = eligible.map(({ row }) => row.id);
  const [weights, availability] = await Promise.all([getSponsorshipWeights(ids, today), availabilityOn(ids, today)]);
  type RankedCandidate = ScoredCandidate & { bonus: number; availability: Availability };
  const compare = (a: RankedCandidate, b: RankedCandidate) =>
    Number(a.availability.status === "closed") - Number(b.availability.status === "closed") || compareActivityRank(a, b);
  const ranked = eligible
    .map((candidate): RankedCandidate => {
      const weight = weights.get(candidate.row.id) ?? 0;
      const rankedWeight = rotate ? Math.ceil(weight * 10) / 10 : weight;
      return {
        ...candidate, bonus: sponsorshipBonus(candidate.relevance, threshold, rankedWeight),
        availability: availability.get(candidate.row.id) ?? { status: "open" },
      };
    })
    .sort((a, b) => compare(a, b) || a.row.id - b.row.id);

  // For equal relevance and sponsor weight band, advance one place each calendar day.
  const day = Date.parse(today) / 86_400_000;
  const options: PlaceOption[] = [];
  let start = 0;
  while (start < ranked.length && options.length < limit) {
    const first = ranked[start]!;
    let end = start + 1;
    if (rotate && first.bonus > 0) {
      while (end < ranked.length && compare(first, ranked[end]!) === 0) end++;
    }
    const size = end - start;
    const offset = ((day % size) + size) % size;
    for (let i = 0; i < size && options.length < limit; i++) {
      const { row, availability } = ranked[start + (offset + i) % size]!;
      options.push({
        id: row.id,
        name: row.name,
        category: row.category,
        // The model must never guess where a place is: it gets the address and nothing else.
        where: row.address?.replace(/\s+/g, " ").trim().slice(0, 80) || null,
        reservable: row.reservable === true,
        availability,
        short_hint: (row.description || row.audio_guide_text)?.replace(/\s+/g, " ").trim().slice(0, 160) || null,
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
  const patterns = [...new Set([cleaned, ...tokens])].map((term) => `%${term}%`);
  // Italian singular and plural ("miti" finds "Mito", "leggende" finds "leggenda"):
  // also match the word's stem, but only at the start of a word.
  for (const token of tokens) {
    const stem = token.length >= 4 && /[aeio]$/.test(token) ? token.slice(0, -1) : null;
    if (stem) patterns.push(`${stem}%`, `% ${stem}%`);
  }
  return [...new Set(patterns)];
}
