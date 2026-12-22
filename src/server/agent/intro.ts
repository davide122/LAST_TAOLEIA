import "server-only";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard } from "@/lib/types";
import { modelParams, openAiConfig } from "../env";
import { recordOpenAi, type OpenAiUsage } from "../usage";

/**
 * When a card opens straight from our own search (no model turn), Taoleia
 * still says something alive about the place instead of a fixed "Here you go".
 * One small, stateless model call with the card's own facts: it streams in
 * right after the card appears. If it is slow or fails, the caller falls back
 * to the short fixed line, so the card is never held back.
 */

const LANGUAGE: Record<Lang, string> = { it: "Italian", en: "English", fr: "French", es: "Spanish", de: "German" };

const clip = (text: string | null | undefined, max: number) => {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
};

/** What the model may draw on. No phone, URLs or sponsorship: it must never read those aloud. */
export function cardFacts(card: ActivityCard): string {
  const lines = [
    `Name: ${card.name}`,
    card.category && `Category: ${card.category}`,
    card.description && `Description: ${clip(card.description, 700)}`,
    // Editorial pages (legends, beaches, top five...) keep their whole text in the audio guide.
    card.audioGuideText && `Guide text: ${clip(card.audioGuideText, card.description ? 600 : 1800)}`,
    card.specialties && `Specialties: ${clip(card.specialties, 300)}`,
    card.ticketInfo && `Tickets: ${clip(card.ticketInfo, 200)}`,
    card.availability && card.availability.status !== "open" && `Reported today: ${card.availability.status}`,
    card.exclusiveOffers?.length && `Has an exclusive Taoleia offer shown on the card: ${clip(card.exclusiveOffers[0]!.title, 80)}`,
    card.reservable && "Bookable: the card has a button that sends a booking request to the venue, who confirms by email",
  ];
  return lines.filter(Boolean).join("\n");
}

export function introInstructions(lang: Lang, moment: string): string {
  return `
You are Taoleia, a warm local guide in Taormina with a light touch of irony. The visitor just opened the card of a place: it is already on screen with photos, hours, prices and contacts.
Say one or two short spoken sentences, at most 170 characters, in ${LANGUAGE[lang]} only, the way a friend who lives here would: calm, warm, precise. Pick ONE concrete, specific detail from the facts (a dish, a view, a story, a feature) and say why it is worth it.
Mention the time of day or the weather only if it truly changes the advice and makes sense (no hot drinks from a granita, no sunrise at night). Otherwise ignore it.
Right now: ${moment}
Rules: use only the facts given, never invent, never say where the place is or what is near it unless the facts say so; no exclamation marks, no advertising clichés like "da non perdere", "un sogno", "incanto", "perla", "imperdibile", "must"; do not start with the place's name or with "Here you go"-style phrases; vary your wording; no lists, markdown, emoji, parentheses, numbers in digits, phone numbers, URLs, prices or opening hours; never mention sponsorship or payments. If the place is reported closed or full today, say so gently. If it is bookable, you may close by saying a booking request can be sent right from the card (it is a request, the venue confirms). End with a statement, not a question.
`.trim();
}

/**
 * Streams the intro to `onText`. Resolves with the full text, or null if nothing
 * arrived in time (the caller then sends its fallback). Never throws.
 */
export async function streamCardIntro(opts: {
  card: ActivityCard;
  lang: Lang;
  moment: string;
  signal: AbortSignal;
  onText: (delta: string) => void;
  firstTokenMs?: number;
}): Promise<string | null> {
  const { apiKey, model, baseUrl } = openAiConfig();
  const controller = new AbortController();
  const abort = () => controller.abort();
  opts.signal.addEventListener("abort", abort);
  // Give up quickly if the model has not started: the visitor is waiting.
  let started = false;
  const timer = setTimeout(() => { if (!started) controller.abort(); }, opts.firstTokenMs ?? 3500);
  let text = "";
  try {
    const res = await fetch(`${baseUrl}/responses`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        instructions: introInstructions(opts.lang, opts.moment),
        input: [{ role: "user", content: cardFacts(opts.card) }],
        stream: true,
        store: false,
        ...modelParams(model),
        max_output_tokens: 120,
      }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const data = block.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (!data || data === "[DONE]") continue;
        let event: { type?: string; delta?: unknown; response?: { usage?: OpenAiUsage } };
        try {
          event = JSON.parse(data);
        } catch {
          continue;
        }
        if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
          started = true;
          text += event.delta;
          opts.onText(event.delta);
        } else if (event.type === "response.completed") {
          recordOpenAi("scheda", model, event.response?.usage);
        } else if (event.type === "response.failed" || event.type === "error") {
          return text || null;
        }
      }
    }
    return text.trim() || null;
  } catch {
    // Timed out or aborted: whatever already streamed stays, otherwise the caller falls back.
    return text.trim() || null;
  } finally {
    clearTimeout(timer);
    opts.signal.removeEventListener("abort", abort);
  }
}
