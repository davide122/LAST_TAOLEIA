"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { useLocalSetting } from "@/lib/use-local-setting";
import { buildTimeline, type Alignment, type Segment } from "./visemes";

/** Text the model marks as _keyword_ is shown as a chip but read without underscores. */
export function speakable(text: string): string {
  return text.replace(/_([^_\n]{1,60})_/g, "$1").replace(/[*#/]/g, " ").trim();
}

const STORAGE_KEY = "taoleia.voice";

// One <audio> element for the whole page, created lazily in the browser.
let sharedAudio: HTMLAudioElement | null = null;
const getAudio = () => (sharedAudio ??= new Audio());

// Mouth-shape timeline of the clip currently loaded, from ElevenLabs character timings.
let currentTimeline: Segment[] | null = null;

/** Where the voice is right now and which mouth shapes it needs; null when silent. */
export function voiceClock(): { time: number; timeline: Segment[] | null } | null {
  const audio = sharedAudio;
  if (!audio || audio.paused || audio.ended) return null;
  return { time: audio.currentTime, timeline: currentTimeline };
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

// Live loudness of Taoleia's voice: the fallback when no timeline is available.
let analyser: AnalyserNode | null = null;
let audioContext: AudioContext | null = null;
let samples: Float32Array<ArrayBuffer> | null = null;

/** Wires the shared audio element through an analyser. Must run inside a user gesture's call chain. */
function ensureAnalyser(audio: HTMLAudioElement) {
  if (audioContext) {
    void audioContext.resume();
    return;
  }
  try {
    audioContext = new AudioContext();
    const source = audioContext.createMediaElementSource(audio);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.2;
    source.connect(analyser);
    analyser.connect(audioContext.destination);
    samples = new Float32Array(analyser.fftSize);
    void audioContext.resume();
  } catch (err) {
    // Without Web Audio the avatar falls back to talking for the whole clip.
    console.warn("[voice] analyser unavailable", err);
    analyser = null;
  }
}

/**
 * Current voice loudness (RMS, roughly 0 to 0.5), or null when it cannot be
 * measured. Called every animation frame by the avatar: no allocation here.
 */
export function voiceLevel(): number | null {
  if (!analyser || !samples) return null;
  analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!;
  return Math.sqrt(sum / samples.length);
}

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
    /**
     * `cachedUrl`: for fixed texts (greeting, audio guides) a GET URL served by
     * the CDN, so the speech is paid for once instead of on every play.
     */
    async (text: string, lang: Lang, key = "reply", force = false, cachedUrl?: string) => {
      if (!enabled && !force) return;
      const clean = speakable(text);
      if (!clean) return;
      stop();

      const controller = new AbortController();
      requestRef.current = controller;
      setLoadingKey(key);
      // The analyser is only created inside a real tap (see the effect below); here we just wake it.
      if (audioContext?.state === "suspended") await audioContext.resume().catch(() => {});
      try {
        const res = cachedUrl
          ? await fetch(cachedUrl, { signal: controller.signal })
          : await fetch("/api/tts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: clean, lang }),
              signal: controller.signal,
            });
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const data = (await res.json()) as { audio: string; alignment: Alignment | null };
        if (controller.signal.aborted) return;
        const blob = base64ToBlob(data.audio, "audio/mpeg");
        currentTimeline = data.alignment ? buildTimeline(data.alignment) : null;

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

  // Routing audio through Web Audio is only safe from inside a user gesture:
  // created elsewhere, Safari keeps the context suspended and the voice goes silent.
  useEffect(() => {
    const unlock = () => ensureAnalyser(getAudio());
    window.addEventListener("pointerdown", unlock, { once: true, capture: true });
    window.addEventListener("keydown", unlock, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
    };
  }, []);

  return { enabled, speaking, loadingKey, activeKey, speak, stop, toggle };
}
