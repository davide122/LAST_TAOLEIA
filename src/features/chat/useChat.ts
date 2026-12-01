"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { STRINGS, type Lang } from "@/lib/i18n";
import type { ActivityCard, ChatEvent, VisitorItinerary } from "@/lib/types";
import { takeSentences } from "./sentences";
import { currentSource } from "./source";

export type ChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string; pending: boolean; error?: boolean }
  | { id: string; role: "card"; card: ActivityCard }
  | { id: string; role: "booking"; activityId: number; activityName: string; done?: boolean }
  | { id: string; role: "itinerary"; itinerary: VisitorItinerary };

const SESSION_KEY = "taoleia.session";

type Session = { sessionId?: string; responseId?: string; note?: string };

function loadSession(): Session {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "{}");
  } catch {
    return {};
  }
}

const newId = () => Math.random().toString(36).slice(2, 10);

/**
 * Talks to /api/chat over Server-Sent Events. Conversation memory lives server
 * side; the browser keeps only the opaque session and last response ids, in
 * sessionStorage so a reload continues the same conversation.
 */
export function useChat(opts: {
  lang: Lang;
  onLanguage: (lang: Lang) => void;
  /** Called once per reply, before the first sentence; returns the sink sentences are spoken into. */
  onSpeechStart: (lang: Lang) => { push: (sentence: string) => void; end: () => void } | null;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  const send = useCallback(async (raw: string) => {
    const text = raw.trim();
    if (!text) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let lang = optsRef.current.lang;
    const assistantId = newId();
    setBusy(true);
    setMessages((m) => [
      ...m,
      { id: newId(), role: "user", text },
      { id: assistantId, role: "assistant", text: "", pending: true },
    ]);

    const update = (fn: (msg: Extract<ChatMessage, { role: "assistant" }>) => Partial<ChatMessage>) =>
      setMessages((all) =>
        all.map((msg) => (msg.id === assistantId && msg.role === "assistant" ? ({ ...msg, ...fn(msg) } as ChatMessage) : msg)),
      );

    // Cards, booking forms and itineraries go right after the reply that produced them, in order.
    let inserted = 0;
    const placeAfterReply = (item: ChatMessage) =>
      setMessages((all) => {
        const i = all.findIndex((m) => m.id === assistantId);
        if (i < 0) return [...all, item];
        const at = i + 1 + inserted++;
        return [...all.slice(0, at), item, ...all.slice(at)];
      });

    let full = "";
    let failed: ChatEvent | null = null;
    // Speak sentence by sentence while the reply is still streaming.
    let spoken = 0;
    let speech: { push: (s: string) => void; end: () => void } | null | undefined;
    const speakReady = (final: boolean) => {
      const pending = full.slice(spoken);
      const { ready, consumed } = final ? { ready: pending.trim(), consumed: pending.length } : takeSentences(pending);
      if (!ready) return;
      if (speech === undefined) speech = optsRef.current.onSpeechStart(lang);
      speech?.push(ready);
      spoken += consumed;
    };
    try {
      const session = loadSession();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          lang,
          sessionId: session.sessionId,
          responseId: session.responseId || undefined,
          note: session.note || undefined,
          source: currentSource(),
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          if (!block.startsWith("data:")) continue;
          const event = JSON.parse(block.slice(5).trim()) as ChatEvent;
          switch (event.type) {
            case "delta":
              full += event.text;
              update(() => ({ text: full }));
              speakReady(false);
              break;
            case "card":
              placeAfterReply({ id: newId(), role: "card", card: event.card });
              break;
            case "booking":
              placeAfterReply({ id: newId(), role: "booking", activityId: event.activityId, activityName: event.activityName });
              break;
            case "itinerary":
              placeAfterReply({ id: newId(), role: "itinerary", itinerary: event.itinerary });
              break;
            case "language":
              lang = event.lang;
              optsRef.current.onLanguage(event.lang);
              break;
            case "session":
              sessionStorage.setItem(
                SESSION_KEY,
                JSON.stringify({ sessionId: event.sessionId, responseId: event.responseId || undefined, note: event.note }),
              );
              break;
            case "error":
              failed = event;
              break;
          }
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error("[chat]", err);
      failed = { type: "error", code: "upstream" };
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }

    if (failed && !full) {
      // Never stay stuck on a conversation the server can no longer continue:
      // keep the session id (for the log) but drop the upstream conversation id.
      const session = loadSession();
      if (session.responseId) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sessionId: session.sessionId }));
      }
      const s = STRINGS[lang];
      update(() => ({ text: failed?.type === "error" && failed.code === "rate_limited" ? s.rateLimited : s.error, pending: false, error: true }));
      return;
    }
    update(() => ({ pending: false }));
    speakReady(true);
    speech?.end();
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    sessionStorage.removeItem(SESSION_KEY);
    setMessages([]);
  }, []);

  /** Opens a place by id (a stop of an itinerary) without asking the model. */
  const openCard = useCallback(async (activityId: number, lang: Lang) => {
    const res = await fetch(`/api/activities/card?id=${activityId}&lang=${lang}`).catch(() => null);
    if (!res?.ok) return;
    const { card } = (await res.json()) as { card: ActivityCard };
    setMessages((all) => [...all, { id: newId(), role: "card", card }]);
  }, []);

  const markBookingDone = useCallback((id: string) => {
    setMessages((all) => all.map((m) => (m.id === id && m.role === "booking" ? { ...m, done: true } : m)));
  }, []);

  /** Shows the booking form for a place directly (a link from WhatsApp: /?book=<id>). */
  const showBooking = useCallback(async (activityId: number, lang: Lang) => {
    const res = await fetch(`/api/activities/card?id=${activityId}&lang=${lang}`).catch(() => null);
    if (!res?.ok) return;
    const { card } = (await res.json()) as { card: ActivityCard };
    setMessages((all) => [...all, { id: newId(), role: "card", card }, { id: newId(), role: "booking", activityId, activityName: card.name }]);
  }, []);

  return { messages, busy, send, reset, openCard, markBookingDone, showBooking };
}
