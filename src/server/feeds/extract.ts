import "server-only";
import { z } from "zod";
import { openAiConfig } from "../env";
import { recordOpenAi, type OpenAiUsage } from "../usage";
import type { FeedEntry } from "./parse";

export const EVENT_CATEGORIES = ["musica", "teatro", "danza", "cinema", "mostra", "festa", "sagra", "sport", "visita", "altro"] as const;

const Extracted = z.object({
  items: z.array(z.object({
    index: z.number().int(),
    kind: z.enum(["event", "notice", "other"]),
    summary: z.string(),
    event: z.object({
      title: z.string(),
      category: z.enum(EVENT_CATEGORIES),
      starts_at: z.string().nullable(),
      ends_at: z.string().nullable(),
      venue_name: z.string().nullable(),
      price_label: z.string().nullable(),
    }).nullable(),
  })),
});
export type Extraction = z.infer<typeof Extracted>["items"][number];

const nullableString = { type: ["string", "null"] };
const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          kind: { type: "string", enum: ["event", "notice", "other"] },
          summary: { type: "string" },
          event: {
            type: ["object", "null"],
            properties: {
              title: { type: "string" },
              category: { type: "string", enum: EVENT_CATEGORIES },
              starts_at: nullableString,
              ends_at: nullableString,
              venue_name: nullableString,
              price_label: nullableString,
            },
            required: ["title", "category", "starts_at", "ends_at", "venue_name", "price_label"],
            additionalProperties: false,
          },
        },
        required: ["index", "kind", "summary", "event"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};

const INSTRUCTIONS = `You read headlines and teasers from local news feeds about Taormina (Sicily) for the staff of a visitor concierge.
For each numbered entry decide:
- "event": it announces a public event a visitor could attend in Taormina or nearby (concert, show, festival, exhibition, procession, market, sport event, guided visit) with a date that is not in the past.
- "notice": practical news that matters to visitors right now (closures, cable car or road works, strikes, transport changes, weather alerts, new rules).
- "other": anything else (politics, crime, obituaries, opinions, past events, advertising).
"summary": ONE neutral sentence in Italian, max 160 characters, in your own words. Never copy phrases from the source.
"event" (only when kind is "event", otherwise null):
- title: short name of the event in Italian, max 80 characters, own words, no quotes, no clickbait.
- starts_at / ends_at: local time in Taormina as "YYYY-MM-DDTHH:MM". Resolve relative dates ("sabato", "domani") from the entry's publication date. If the time is unknown use T21:00 for shows/concerts and T10:00 otherwise. If the date is unknown, null.
- venue_name: the venue as written (e.g. "Teatro Antico"), or null.
- price_label: e.g. "Ingresso libero", "da 35 €", or null.
Never invent facts that are not in the entry.`;

/** Classifies up to ~10 feed entries in one call. Returns [] on any model failure (the run simply retries tomorrow). */
export async function extractEntries(entries: FeedEntry[], today: string): Promise<Extraction[]> {
  if (!entries.length) return [];
  const { apiKey, model, baseUrl } = openAiConfig();
  const input = entries.map((e, index) => ({
    index,
    published: e.publishedAt?.toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "full", timeStyle: "short" }) ?? "sconosciuta",
    title: e.title,
    teaser: e.text.slice(0, 700),
  }));
  const res = await fetch(`${baseUrl}/responses`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      instructions: `${INSTRUCTIONS}\nToday in Taormina is ${today}.`,
      input: JSON.stringify(input),
      max_output_tokens: 3000,
      text: { format: { type: "json_schema", name: "feed_review", strict: true, schema: SCHEMA } },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`OpenAI feed extraction failed: HTTP ${res.status}`);
  const data = (await res.json()) as { output?: { type: string; content?: { type: string; text?: string }[] }[]; usage?: OpenAiUsage };
  recordOpenAi("rassegna", model, data.usage);
  const text = data.output?.flatMap((o) => (o.type === "message" ? (o.content ?? []) : [])).find((c) => c.type === "output_text")?.text;
  const parsed = Extracted.safeParse(text ? JSON.parse(text) : null);
  if (!parsed.success) throw new Error("OpenAI feed extraction returned an unexpected shape");
  return parsed.data.items.filter((i) => i.index >= 0 && i.index < entries.length);
}
