import "server-only";
import type { Lang } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import type { ActivityCard, VisitorItinerary } from "@/lib/types";
import { queryOne, query } from "../db";
import { runAgentTurn } from "../agent/run";
import { directCard } from "../agent/direct";
import { detectLanguageSwitch } from "../agent/prompt";
import { ensureConversation, logMessages } from "../conversations";
import { rateLimitGlobal } from "../rate-limit";
import { detectLanguage } from "./language";
import { cardCaption, itineraryText } from "./format";
import { hashWaId, sendText, sendWhatsApp, whatsappConfig } from "./client";

const BUSY: Record<Lang, string> = {
  it: "Un attimo di pazienza: mi stai scrivendo molto velocemente. Riprova tra un minuto.",
  en: "One moment please: you are writing very fast. Try again in a minute.",
  fr: "Un instant : tu écris très vite. Réessaie dans une minute.",
  es: "Un momento: escribes muy rápido. Inténtalo de nuevo en un minuto.",
  de: "Einen Moment bitte: Du schreibst sehr schnell. Versuch es in einer Minute erneut.",
};
const SORRY: Record<Lang, string> = {
  it: "Mi dispiace, c'è stato un problema. Riprova tra poco.",
  en: "Sorry, something went wrong. Please try again shortly.",
  fr: "Désolé, un problème est survenu. Réessaie bientôt.",
  es: "Lo siento, ocurrió un problema. Inténtalo de nuevo en breve.",
  de: "Entschuldigung, es ist ein Problem aufgetreten. Bitte versuche es gleich noch einmal.",
};
const BOOK: Record<Lang, (name: string, url: string) => string> = {
  it: (n, u) => `Per prenotare da ${n} compila il modulo qui: ${u}`,
  en: (n, u) => `To book at ${n}, fill in the form here: ${u}`,
  fr: (n, u) => `Pour réserver chez ${n}, remplis le formulaire ici : ${u}`,
  es: (n, u) => `Para reservar en ${n}, rellena el formulario aquí: ${u}`,
  de: (n, u) => `Um bei ${n} zu reservieren, fülle das Formular hier aus: ${u}`,
};

// Meta may deliver the same message twice: remember recent ids (per instance).
const seen = new Map<string, number>();
function firstTime(id: string): boolean {
  const now = Date.now();
  for (const [k, t] of seen) if (now - t > 10 * 60_000) seen.delete(k);
  if (seen.has(id)) return false;
  seen.set(id, now);
  return true;
}

async function sendCard(to: string, card: ActivityCard) {
  const caption = cardCaption(card);
  const image = card.images[0]?.url;
  if (image && (await sendWhatsApp(to, { type: "image", image: { link: image, caption } }))) return;
  await sendText(to, caption);
}

/** One incoming WhatsApp text: same assistant, same cards, same memory as the website. */
export async function handleIncomingText(waId: string, messageId: string, text: string): Promise<void> {
  const cfg = whatsappConfig();
  if (!cfg || !firstTime(messageId)) return;
  const hash = hashWaId(waId, cfg.secret);
  const message = text.trim().slice(0, 1000);
  if (!message) return;

  const session =
    (await queryOne<{ session_id: string; response_id: string | null; lang: Lang; note: string | null }>(
      `SELECT session_id, response_id, lang, note FROM whatsapp_sessions WHERE wa_hash = $1`,
      [hash],
    )) ?? { session_id: crypto.randomUUID(), response_id: null, lang: "it" as Lang, note: null };
  const lang: Lang = detectLanguageSwitch(message) ?? detectLanguage(message) ?? session.lang;

  if (!(await rateLimitGlobal(`wa:${hash}`, { limit: 20, windowMs: 60_000 })).ok) {
    await sendText(waId, BUSY[lang]);
    return;
  }

  const cards: ActivityCard[] = [];
  const itineraries: VisitorItinerary[] = [];
  const bookings: { id: number; name: string }[] = [];
  let reply = "";
  let responseId = session.response_id;
  let note: string | null = null;

  try {
    const direct = await directCard(message, lang);
    if (direct) {
      cards.push(direct.card);
      reply = direct.text;
      note = direct.note;
    } else {
      const result = await runAgentTurn({
        message: session.note ? `[Context: ${session.note}]\n${message}` : message,
        lang,
        previousResponseId: session.response_id,
        signal: AbortSignal.timeout(50_000),
        feature: "whatsapp",
        callbacks: {
          onResponseId: () => {},
          onText: () => {},
          onCard: (card) => cards.push(card),
          onBooking: (activity) => bookings.push(activity),
          onItinerary: (itinerary) => itineraries.push(itinerary),
        },
      });
      reply = result.text;
      responseId = result.responseId;
    }
  } catch (err) {
    console.error("[whatsapp] turn failed", err);
    await sendText(waId, SORRY[lang]);
    return;
  }

  // A card alone speaks for itself; otherwise the reply first, then what it opened.
  const onlyAcknowledgesCard = cards.length === 1 && reply.trim().endsWith(cards[0]!.name);
  if (reply && !onlyAcknowledgesCard) await sendText(waId, reply);
  for (const card of cards.slice(0, 3)) await sendCard(waId, card);
  for (const it of itineraries.slice(0, 1)) await sendText(waId, itineraryText(it, lang));
  for (const b of bookings.slice(0, 1)) await sendText(waId, BOOK[lang](b.name, `${siteUrl()}/?book=${b.id}&lang=${lang}`));

  await query(
    `INSERT INTO whatsapp_sessions (wa_hash, session_id, response_id, lang, note, updated_at) VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (wa_hash) DO UPDATE SET response_id = EXCLUDED.response_id, lang = EXCLUDED.lang, note = EXCLUDED.note, updated_at = now()`,
    [hash, session.session_id, responseId, lang, note],
  );
  const conversationId = await ensureConversation({
    sessionId: session.session_id, responseId: responseId ?? "direct", lang, userAgent: "WhatsApp", source: "whatsapp",
  });
  await logMessages(conversationId, [
    { role: "user", content: message },
    { role: "assistant", content: reply, metadata: cards.length ? { cards: cards.map((c) => ({ id: c.id, name: c.name })) } : undefined },
  ]);
}
