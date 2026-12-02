"use client";

import { useEffect, useRef, useState } from "react";
import { STRINGS, type Lang } from "@/lib/i18n";
import { useSpeechInput } from "./useSpeechInput";

export function Composer({
  lang,
  busy,
  onSend,
  onListenStart,
  replying,
}: {
  lang: Lang;
  busy: boolean;
  /** True while Taoleia is still answering (thinking or speaking). */
  replying: boolean;
  onSend: (text: string) => void;
  onListenStart: () => void;
}) {
  const t = STRINGS[lang];
  const [text, setText] = useState("");
  // Conversation mode: once the visitor speaks, the mic reopens after each spoken reply,
  // until they tap the mic, type instead, or stay silent for a turn.
  const conversation = useRef(false);
  const speech = useSpeechInput({
    lang,
    onInterim: setText,
    onFinal: (final) => {
      setText("");
      conversation.current = true;
      onSend(final);
    },
    onSilence: () => {
      conversation.current = false;
    },
  });

  const { start: listen, listening } = speech;
  const wasReplying = useRef(replying);
  useEffect(() => {
    const finished = wasReplying.current && !replying;
    wasReplying.current = replying;
    if (finished && conversation.current && !listening) listen();
  }, [replying, listening, listen]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    conversation.current = false;
    onSend(text);
    setText("");
  };

  return (
    <form onSubmit={submit} className="flex items-end gap-2">
      {speech.supported && (
        <button
          type="button"
          onClick={() => {
            if (speech.listening) {
              conversation.current = false;
              speech.stop();
            } else {
              onListenStart();
              speech.start();
            }
          }}
          aria-label={speech.listening ? t.stopListening : t.listen}
          aria-pressed={speech.listening}
          className={`grid size-12 shrink-0 place-items-center rounded-full transition ${
            speech.listening
              ? "animate-pulse bg-terracotta-500 text-white ring-4 ring-terracotta-500/30"
              : "bg-sand-50/10 text-sand-50 hover:bg-sand-50/20"
          }`}
        >
          <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" aria-hidden>
            <rect x="9" y="3" width="6" height="12" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
          </svg>
        </button>
      )}
      <label className="sr-only" htmlFor="taoleia-input">
        {t.placeholder}
      </label>
      <input
        id="taoleia-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={speech.listening ? "…" : t.placeholder}
        maxLength={1000}
        autoComplete="off"
        enterKeyHint="send"
        className="h-12 min-w-0 flex-1 rounded-full bg-sand-50 px-5 text-[16px] text-lagoon-900 placeholder:text-lagoon-700/50 focus:outline-none focus:ring-2 focus:ring-terracotta-400"
      />
      <button
        type="submit"
        disabled={busy || !text.trim()}
        aria-label={t.send}
        className="grid size-12 shrink-0 place-items-center rounded-full bg-terracotta-500 text-white transition hover:bg-terracotta-600 disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden>
          <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
        </svg>
      </button>
    </form>
  );
}
