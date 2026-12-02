"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SPEECH_LOCALES, type Lang } from "@/lib/i18n";
import { useIsClient } from "@/lib/use-local-setting";

// The Web Speech API is not in TypeScript's DOM lib yet.
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Push-to-talk dictation. Shows live text while speaking and sends the final phrase. */
export function useSpeechInput(opts: { lang: Lang; onInterim: (t: string) => void; onFinal: (t: string) => void; onSilence?: () => void }) {
  const isClient = useIsClient();
  const supported = isClient && getCtor() !== null;
  const [listening, setListening] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  const stop = useCallback(() => recRef.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    recRef.current?.abort();
    const rec = new Ctor();
    rec.lang = SPEECH_LOCALES[optsRef.current.lang];
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) finalText += r[0]!.transcript;
        else interim += r[0]!.transcript;
      }
      optsRef.current.onInterim((finalText + interim).trim());
    };
    rec.onerror = (e) => {
      if (e.error !== "aborted" && e.error !== "no-speech") console.warn("[speech]", e.error);
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      if (finalText.trim()) optsRef.current.onFinal(finalText.trim());
      else optsRef.current.onSilence?.();
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }, []);

  useEffect(() => () => recRef.current?.abort(), []);

  return { supported, listening, start, stop };
}
