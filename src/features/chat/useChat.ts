"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { STRINGS, type Lang } from "@/lib/i18n";
import type { ActivityCard, ChatEvent } from "@/lib/types";
import { takeSentences } from "./sentences";

export type ChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string; pending: boolean; error?: boolean }
  | { id: string; role: "card"; card: ActivityCard };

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
            case "card": {
              // Cards go right after the assistant bubble that opened them.
              const card: ChatMessage = { id: newId(), role: "card", card: event.card };
              setMessages((all) => {
                const i = all.findIndex((m) => m.id === assistantId);
                return i < 0 ? [...all, card] : [...all.slice(0, i + 1), card, ...all.slice(i + 1)];
              });
              break;
            }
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

  return { messages, busy, send, reset };
}
