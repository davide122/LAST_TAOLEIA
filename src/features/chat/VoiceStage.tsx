"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { STRINGS, type Lang } from "@/lib/i18n";
import { useLocalSetting } from "@/lib/use-local-setting";
import { Avatar } from "./Avatar";
import type { CaptionPhrase } from "./captions";
import { LanguageSelect } from "./LanguagePicker";
import { voiceCaption, type useVoice } from "./useVoice";

export function VoiceStage({ lang, tab, thinking, voice, onLanguageChange }: {
  lang: Lang;
  tab: "chat" | "map";
  thinking: boolean;
  voice: Pick<ReturnType<typeof useVoice>, "enabled" | "speaking" | "active" | "stop" | "toggle">;
  onLanguageChange: (lang: Lang) => void;
}) {
  const t = STRINGS[lang];
  const [stored, setStored] = useLocalSetting("taoleia.captions");
  const captionsEnabled = stored !== "off";
  const showCaptions = captionsEnabled && voice.enabled;
  const [caption, setCaption] = useState<{ phrase: CaptionPhrase; visible: boolean } | null>(null);
  const lastPhrase = useRef<CaptionPhrase | null>(null);

  const onFrame = useCallback((time: number) => {
    if (!showCaptions) return;
    const phrase = voiceCaption(time)?.phrase;
    if (!phrase || phrase === lastPhrase.current) return;
    lastPhrase.current = phrase;
    setCaption({ phrase, visible: true });
  }, [showCaptions]);

  useEffect(() => {
    if (showCaptions && voice.speaking) return;
    const hide = () => {
      lastPhrase.current = null;
      setCaption((current) => current?.visible ? { ...current, visible: false } : current);
    };
    const timer = window.setTimeout(hide, showCaptions ? 1240 : 0);
    return () => window.clearTimeout(timer);
  }, [showCaptions, voice.speaking]);

  const line = caption?.phrase[tab];
  const captionVisible = showCaptions && caption?.visible;

  return (
    <section aria-label="Taoleia" className="taoleia-stage relative min-h-0 min-w-0">
      {tab === "chat" && (
        <div className="taoleia-stage-portrait h-full px-3 pt-[max(env(safe-area-inset-top),0.75rem)] lg:p-6">
          <Avatar speaking={voice.speaking} thinking={thinking && !captionVisible} onFrame={onFrame} />
        </div>
      )}

      <header className="taoleia-header absolute flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {tab === "map" && (
            <button type="button" className="taoleia-header-portrait" data-speaking={voice.speaking}
              onClick={voice.stop} disabled={!voice.active} aria-label={t.stopVoice}>
              <Avatar compact speaking={voice.speaking} onFrame={onFrame} />
            </button>
          )}
          <div>
            <p className="font-display text-2xl leading-none drop-shadow">Taoleia</p>
            <p className="text-xs text-sand-100/80 drop-shadow">That&apos;s Taormina</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={voice.toggle} aria-pressed={voice.enabled}
            aria-label={voice.enabled ? t.voiceOn : t.voiceOff} title={voice.enabled ? t.voiceOn : t.voiceOff}
            className="grid size-10 place-items-center rounded-full bg-sand-50/10 ring-1 ring-sand-50/15 transition hover:bg-sand-50/20">
            <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" aria-hidden>
              <path d="M11 5 6 9H3v6h3l5 4z" strokeLinejoin="round" />
              {voice.enabled ? (
                <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" strokeLinecap="round" />
              ) : (
                <path d="m16 9 6 6m0-6-6 6" strokeLinecap="round" />
              )}
            </svg>
          </button>
          <button type="button" onClick={() => setStored(captionsEnabled ? "off" : "on")}
            aria-pressed={captionsEnabled} aria-label={t.captions} title={t.captions}
            className="grid size-10 place-items-center rounded-full bg-sand-50/10 ring-1 ring-sand-50/15 transition hover:bg-sand-50/20 aria-pressed:bg-sand-50 aria-pressed:text-lagoon-950">
            <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.7" aria-hidden>
              <rect x="2.5" y="5" width="19" height="14" rx="3" />
              <path d="M10 10a2.5 2.5 0 1 0 0 4m7-4a2.5 2.5 0 1 0 0 4" strokeLinecap="round" />
            </svg>
          </button>
          <LanguageSelect lang={lang} onChange={onLanguageChange} />
        </div>
      </header>

      {showCaptions && line && (
        <div className="taoleia-caption" data-visible={captionVisible} aria-hidden="true">
          <span className="taoleia-caption-line">
            {line.before && <span className="taoleia-caption-before">{line.before}{line.word && " "}</span>}
            {line.word && <strong className="taoleia-caption-word">{line.word}</strong>}
          </span>
        </div>
      )}
    </section>
  );
}
