import "server-only";
import type { Lang } from "@/lib/i18n";
import type { ActivityCard } from "@/lib/types";
import { searchActivity } from "../activities/search";

/**
 * Deterministic shortcut for the most common request: the visitor names a
 * place ("Teatro Antico", or taps a suggestion). Left to the model, opening
 * the card is intermittent: sometimes it chats about the place instead. When
 * our own search is certain, we open the card ourselves: always right,
 * instant, and no model call to pay for. Anything less certain goes to the model.
 */

const MAX_WORDS = 6;
const MAX_CHARS = 60;

const ACK: Record<Lang, (name: string) => string> = {
  it: (n) => `Ecco a te: ${n}`,
  en: (n) => `Here you go: ${n}`,
  fr: (n) => `Voilà : ${n}`,
  es: (n) => `Aquí tienes: ${n}`,
  de: (n) => `Bitte: ${n}`,
};

export type DirectAnswer = { card: ActivityCard; text: string; note: string };

export async function directCard(message: string, lang: Lang): Promise<DirectAnswer | null> {
  const m = message.trim();
  if (m.length > MAX_CHARS || m.split(/\s+/).length > MAX_WORDS || /\?/.test(m) && m.split(/\s+/).length > 4) return null;
  try {
    const result = await searchActivity(m, lang);
    if (result.status !== "found") return null;
    const card = result.card;
    return {
      card,
      text: ACK[lang](card.name),
      // Told to the model on the next turn, so the conversation still makes sense.
      note: `The visitor just opened the card of "${card.name}" (id ${card.id}).`,
    };
  } catch (err) {
    console.error("[agent] direct card lookup failed", err);
    return null;
  }
}
