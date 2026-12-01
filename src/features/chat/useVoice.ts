"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { useLocalSetting } from "@/lib/use-local-setting";

/** Text the model marks as _keyword_ is shown as a chip but read without underscores. */
export function speakable(text: string): string {
  return text.replace(/_([^_\n]{1,60})_/g, "$1").replace(/[*#/]/g, " ").trim();
}

const STORAGE_KEY = "taoleia.voice";

// One <audio> element for the whole page, created lazily in the browser.
let sharedAudio: HTMLAudioElement | null = null;
const getAudio = () => (sharedAudio ??= new Audio());

/**
 * One audio channel for the whole app: Taoleia's replies and audio guides share
 * it, so two voices never talk over each other.
 */
export function useVoice() {
  const [stored, setStored] = useLocalSetting(STORAGE_KEY);
  const enabled = stored !== "off";
  const [speaking, setSpeaking] = useState(false);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    const audio = sharedAudio;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setSpeaking(false);
    setActiveKey(null);
    setLoadingKey(null);
  }, []);

  const speak = useCallback(
    async (text: string, lang: Lang, key = "reply", force = false) => {
      if (!enabled && !force) return;
      const clean = speakable(text);
      if (!clean) return;
      stop();

      const controller = new AbortController();
      requestRef.current = controller;
      setLoadingKey(key);
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: clean, lang }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const blob = await res.blob();
        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const audio = getAudio();
        audio.src = url;
        audio.onplay = () => setSpeaking(true);
        audio.onended = audio.onerror = () => {
          setSpeaking(false);
          setActiveKey(null);
        };
        setActiveKey(key);
        await audio.play();
      } catch (err) {
        if (!controller.signal.aborted) console.warn("[voice]", err);
        setSpeaking(false);
        setActiveKey(null);
      } finally {
        if (requestRef.current === controller) requestRef.current = null;
        setLoadingKey((k) => (k === key ? null : k));
      }
    },
    [enabled, stop],
  );

  const toggle = useCallback(() => {
    if (enabled) stop();
    setStored(enabled ? "off" : "on");
  }, [enabled, setStored, stop]);

  useEffect(() => stop, [stop]);

  return { enabled, speaking, loadingKey, activeKey, speak, stop, toggle };
}
