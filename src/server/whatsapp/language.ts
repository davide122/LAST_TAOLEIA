import type { Lang } from "@/lib/i18n";

/**
 * WhatsApp has no language picker: guess the language from the message itself.
 * Counts very common words per language; returns null when it is not sure, so
 * the conversation keeps its current language.
 */
const WORDS: Record<Lang, string[]> = {
  it: ["ciao", "dove", "cosa", "posso", "vorrei", "sono", "che", "per", "una", "il", "di", "grazie", "buongiorno", "buonasera", "mangiare", "spiaggia", "come", "è", "un", "della"],
  en: ["hi", "hello", "where", "what", "can", "the", "is", "i", "to", "a", "and", "eat", "beach", "thanks", "please", "would", "like", "how", "do", "you"],
  fr: ["bonjour", "salut", "où", "quoi", "je", "le", "la", "les", "est", "pour", "un", "une", "merci", "manger", "plage", "voudrais", "comment", "des", "et", "vous"],
  es: ["hola", "dónde", "donde", "qué", "que", "quiero", "el", "la", "los", "es", "para", "un", "una", "gracias", "comer", "playa", "puedo", "cómo", "y", "usted"],
  de: ["hallo", "wo", "was", "ich", "der", "die", "das", "ist", "und", "ein", "eine", "danke", "essen", "strand", "möchte", "kann", "wie", "bitte", "sie", "zu"],
};

export function detectLanguage(text: string): Lang | null {
  const tokens = text.toLowerCase().normalize("NFC").split(/[^\p{L}]+/u).filter(Boolean);
  if (tokens.length === 0) return null;
  const scores = (Object.keys(WORDS) as Lang[])
    .map((lang) => ({ lang, score: tokens.filter((t) => WORDS[lang].includes(t)).length }))
    .sort((a, b) => b.score - a.score);
  const [best, second] = scores;
  if (!best || best.score === 0) return null;
  // Short greetings are distinctive ("ciao", "hola"); longer texts need a clear margin.
  return best.score - (second?.score ?? 0) >= (tokens.length <= 2 ? 1 : 2) ? best.lang : null;
}
