import { z } from "zod";
import { toLang, type Lang } from "@/lib/i18n";
import type { ChatEvent } from "@/lib/types";
import { normalize } from "@/server/activities/text";
import { runAgentTurn } from "@/server/agent/run";
import { detectLanguageSwitch } from "@/server/agent/prompt";
import { directCard } from "@/server/agent/direct";
import { scheduleBookingFollowups } from "@/server/bookings/followups";
import { streamCardIntro } from "@/server/agent/intro";
import { momentInTaormina } from "@/server/context/now";
import { ensureConversation, logMessages } from "@/server/conversations";
import { clientIp, isSameOrigin, rateLimitGlobal, RULES } from "@/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({
  message: z.string().trim().min(1).max(1000),
  lang: z.string().optional(),
  sessionId: z.uuid().optional(),
  responseId: z.string().regex(/^resp_[A-Za-z0-9]+$/).max(200).optional(),
  // What happened outside the model since its last reply (a card we opened directly).
  note: z.string().max(300).optional(),
  // QR code / totem that brought the visitor (?src=). Slugs only.
  source: z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/).optional(),
});

export async function POST(req: Request) {
  scheduleBookingFollowups();
  if (!isSameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return sse([{ type: "error", code: "bad_request" }, { type: "done" }]);

  const ip = clientIp(req);
  const [perConversation, perIp] = await Promise.all([
    rateLimitGlobal(`chat:${ip}:${parsed.data.sessionId ?? "new"}`, RULES.chat),
    rateLimitGlobal(`chat-ip:${ip}`, RULES.chatPerIp),
  ]);
  const limit = perConversation.ok ? perIp : perConversation;
  if (!limit.ok) return sse([{ type: "error", code: "rate_limited" }, { type: "done" }]);

  const { message } = parsed.data;
  const switched = detectLanguageSwitch(message);
  const lang: Lang = switched ?? toLang(parsed.data.lang);
  const sessionId = parsed.data.sessionId ?? crypto.randomUUID();
  const userAgent = req.headers.get("user-agent");

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: ChatEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          open = false;
        }
      };
      req.signal.addEventListener("abort", () => (open = false));

      if (switched) send({ type: "language", lang: switched });

      const cards: { id: number; name: string }[] = [];
      const candidates = new Map<string, number>();
      try {
        // A place named outright: open its card ourselves, no model call.
        const direct = switched ? null : await directCard(message, lang);
        if (direct) {
          send({ type: "card", card: direct.card });
          // A few lively words about the place, streamed right after the card; the fixed line only if the model is slow.
          const intro = await streamCardIntro({
            card: direct.card,
            lang,
            moment: await momentInTaormina(),
            signal: req.signal,
            onText: (delta) => send({ type: "delta", text: delta }),
          });
          if (!intro) send({ type: "delta", text: direct.text });
          const spoken = intro ?? direct.text;
          // The model's conversation is unchanged: keep its id, and pass the note on next turn.
          const previous = parsed.data.responseId ?? "";
          send({ type: "session", sessionId, responseId: previous, note: direct.note });
          const conversationId = await ensureConversation({ sessionId, responseId: previous || "direct", lang, userAgent, source: parsed.data.source });
          await logMessages(conversationId, [
            { role: "user", content: message },
            { role: "assistant", content: spoken, metadata: { cards: [{ id: direct.card.id, name: direct.card.name }], direct: true } },
          ]);
          return;
        }

        const { responseId, text } = await runAgentTurn({
          // The visitor's words, preceded by what the model missed (never logged as theirs).
          message: parsed.data.note ? `[Context: ${parsed.data.note}]\n${message}` : message,
          lang,
          previousResponseId: parsed.data.responseId ?? null,
          signal: req.signal,
          callbacks: {
            onResponseId: () => {},
            onSuggestions: (options) => {
              for (const option of options) {
                const name = normalize(option.name);
                const previous = candidates.get(name);
                candidates.set(name, previous === undefined || previous === option.id ? option.id : 0);
              }
            },
            onBooking: (activity) => send({ type: "booking", activityId: activity.id, activityName: activity.name }),
            onItinerary: (itinerary) => send({ type: "itinerary", itinerary }),
            onText: (delta) => send({ type: "delta", text: delta }),
            onCard: (card) => {
              cards.push({ id: card.id, name: card.name });
              send({ type: "card", card });
            },
          },
        });
        send({ type: "session", sessionId, responseId });

        const conversationId = await ensureConversation({ sessionId, responseId, lang, userAgent, source: parsed.data.source });
        // Count only returned place names that actually became tappable suggestions.
        const suggestionIds = new Set<number>();
        for (const match of text.matchAll(/_([^_\n]{1,60})_/g)) {
          const id = candidates.get(normalize(match[1]));
          if (id) suggestionIds.add(id);
        }
        const metadata = {
          ...(cards.length && { cards }),
          ...(suggestionIds.size && { suggestions: [...suggestionIds] }),
        };
        await logMessages(conversationId, [
          { role: "user", content: message },
          { role: "assistant", content: text, metadata: cards.length || suggestionIds.size ? metadata : undefined },
        ]);
      } catch (err) {
        if (!req.signal.aborted) {
          console.error("[chat] turn failed", err);
          send({ type: "error", code: "upstream" });
        }
      } finally {
        send({ type: "done" });
        open = false;
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}

const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
};

function sse(events: ChatEvent[]): Response {
  const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
  return new Response(body, { headers: SSE_HEADERS });
}
