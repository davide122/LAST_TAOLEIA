"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { useLocalSetting } from "@/lib/use-local-setting";
import { buildCaptionTrack, captionAt } from "./captions";
import { buildTimeline, type Alignment, type Segment } from "./visemes";

/** Text the model marks as _keyword_ is shown as a chip but read without underscores. */
export function speakable(text: string): string {
  return text.replace(/_([^_\n]{1,60})_/g, "$1").replace(/[*#/]/g, " ").trim();
}

const STORAGE_KEY = "taoleia.voice";

/**
 * Part of every cached speech URL: bump it when the voice or its settings change,
 * so visitors stop hearing clips the CDN kept from the old voice.
 */
export const VOICE_VERSION = "alice";

/** Cacheable speech URL for one sentence (see /api/tts/say). */
export function sentenceUrl(text: string, lang: Lang): string {
  return `/api/tts/say?lang=${lang}&voice=${VOICE_VERSION}&text=${encodeURIComponent(text)}`;
}

// One <audio> element for the whole page, created lazily in the browser.
let sharedAudio: HTMLAudioElement | null = null;
const getAudio = () => (sharedAudio ??= new Audio());

type Speech = { audio: string; alignment: Alignment | null };
let currentClip: { timeline: Segment[] | null; captions: ReturnType<typeof buildCaptionTrack> } | null = null;

/** Where the voice is right now and which mouth shapes it needs; null when silent. */
export function voiceClock(): { time: number; timeline: Segment[] | null } | null {
  const audio = sharedAudio;
  if (!audio || audio.paused || audio.ended) return null;
  return { time: audio.currentTime, timeline: currentClip?.timeline ?? null };
}

/** Read the caption with the same audio time sampled for the mouth rig. */
export function voiceCaption(time: number) {
  return currentClip ? captionAt(currentClip.captions, time) : null;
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
  // True from the moment a reply is queued for speech until its last word: covers the fetch gaps where `speaking` is false.
  const [active, setActive] = useState(false);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    const audio = sharedAudio;
    if (audio) {
      audio.onplaying = audio.onwaiting = audio.onpause = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    currentClip = null;
    setSpeaking(false);
    setActive(false);
    setActiveKey(null);
    setLoadingKey(null);
  }, []);

  const loadClip = useCallback((text: string, data: Speech) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(base64ToBlob(data.audio, "audio/mpeg"));
    urlRef.current = url;
    currentClip = {
      timeline: data.alignment ? buildTimeline(data.alignment) : null,
      captions: buildCaptionTrack(text, data.alignment),
    };
    const audio = getAudio();
    audio.src = url;
    audio.onplaying = () => setSpeaking(true);
    audio.onwaiting = audio.onpause = () => setSpeaking(false);
    return audio;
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
      setActive(true);
      setLoadingKey(key);
      // The analyser is only created inside a real tap (see the effect below); here we just wake it.
      if (audioContext?.state === "suspended") await audioContext.resume().catch(() => {});
      try {
        const res = cachedUrl
          ? await fetch(cachedUrl, { signal: controller.signal })
          : clean.length <= 600
            ? await fetch(sentenceUrl(clean, lang), { signal: controller.signal })
            : await fetch("/api/tts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: clean, lang }),
                signal: controller.signal,
              });
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const data = (await res.json()) as Speech;
        if (controller.signal.aborted) return;
        const audio = loadClip(clean, data);
        audio.onended = audio.onerror = () => {
          currentClip = null;
          setSpeaking(false);
          setActive(false);
          setActiveKey(null);
        };
        setActiveKey(key);
        await audio.play();
      } catch (err) {
        if (controller.signal.aborted) return;
        console.warn("[voice]", err);
        currentClip = null;
        setSpeaking(false);
        setActive(false);
        setActiveKey(null);
      } finally {
        if (requestRef.current === controller) {
          requestRef.current = null;
          setLoadingKey(null);
        }
      }
    },
    [enabled, loadClip, stop],
  );

  /**
   * Speech that starts before the full reply exists: the chat pushes each
   * sentence as soon as it is complete. Every sentence is synthesized as soon
   * as it arrives (so the next one is ready when the current one ends) and
   * they play back to back. Same characters billed as one long request.
   */
  const startStream = useCallback(
    (lang: Lang) => {
      if (!enabled) return null;
      stop();
      const controller = new AbortController();
      requestRef.current = controller;
      setActive(true);
      const pending: { text: string; speech: Promise<Speech | null> }[] = [];
      let closed = false;
      let playing = false;
      let wake: (() => void) | null = null;
      controller.signal.addEventListener("abort", () => wake?.(), { once: true });

      // GET per sentence: identical sentences are served from the CDN cache, paid for once.
      const fetchSpeech = (text: string): Promise<Speech | null> =>
        fetch(sentenceUrl(text, lang), { signal: controller.signal })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

      const playOne = (text: string, data: Speech) =>
        new Promise<void>((resolve) => {
          const audio = loadClip(text, data);
          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            controller.signal.removeEventListener("abort", finish);
            if (!controller.signal.aborted) {
              audio.onended = audio.onerror = null;
              currentClip = null;
              setSpeaking(false);
            }
            resolve();
          };
          controller.signal.addEventListener("abort", finish, { once: true });
          audio.onended = audio.onerror = finish;
          void audio.play().catch(finish);
        });

      const loop = async () => {
        playing = true;
        if (audioContext?.state === "suspended") await audioContext.resume().catch(() => {});
        while (!controller.signal.aborted) {
          const next = pending.shift();
          if (!next) {
            if (closed) break;
            await new Promise<void>((r) => (wake = r));
            continue;
          }
          const data = await next.speech;
          if (data && !controller.signal.aborted) {
            await playOne(next.text, data).catch((err) => console.warn("[voice]", err));
          }
        }
        playing = false;
        if (!controller.signal.aborted) {
          setSpeaking(false);
          setActive(false);
        }
        if (requestRef.current === controller) requestRef.current = null;
      };

      return {
        push(sentence: string) {
          const clean = speakable(sentence);
          if (!clean || controller.signal.aborted) return;
          pending.push({ text: clean, speech: fetchSpeech(clean) });
          if (!playing) void loop();
          wake?.();
          wake = null;
        },
        end() {
          closed = true;
          if (!playing && !controller.signal.aborted) setActive(false);
          wake?.();
          wake = null;
        },
      };
    },
    [enabled, loadClip, stop],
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

  return { enabled, speaking, active, loadingKey, activeKey, speak, startStream, stop, toggle };
}
