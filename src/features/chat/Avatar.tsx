"use client";

import { useEffect, useRef } from "react";
import { voiceLevel } from "./useVoice";

/**
 * Taoleia, the protagonist of the page.
 *
 * Two layers: a still "rest" pose (mouth closed) and the talking clip on top.
 * While her voice plays, the loudness of the audio decides, frame by frame,
 * whether the talking layer shows: lips move on syllables and close in the
 * pauses between words, and the clip runs a little faster on louder passages.
 * This keeps timing in sync with the voice; it is not phoneme-accurate.
 */
export function Avatar({ speaking, thinking }: { speaking: boolean; thinking: boolean }) {
  const talkRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = talkRef.current;
    if (!video) return;

    if (!speaking) {
      video.style.opacity = "0";
      video.pause();
      return;
    }

    video.play().catch(() => {});
    let frame = 0;
    let peak = 0.05; // adapts to how loud this voice is
    let openUntil = 0;

    const tick = (now: number) => {
      const level = voiceLevel();
      if (level === null) {
        // No analyser (very old browser): talk for the whole clip, as before.
        video.style.opacity = "1";
      } else {
        peak = Math.max(peak * 0.995, level);
        const voiced = level > Math.max(0.012, peak * 0.18);
        // Hold briefly so the mouth does not flicker inside a single syllable.
        if (voiced) openUntil = now + 90;
        const open = now < openUntil;
        video.style.opacity = open ? "1" : "0";
        video.playbackRate = open ? 0.9 + Math.min(0.35, (level / peak) * 0.35) : 1;
        if (open && video.paused) video.play().catch(() => {});
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [speaking]);

  return (
    <div className="relative size-full overflow-hidden rounded-[2rem] bg-lagoon-900 shadow-2xl shadow-black/40">
      {/* eslint-disable-next-line @next/next/no-img-element -- a single static pose; next/image adds nothing here */}
      <img src="/taoleia-rest.webp" alt="Taoleia" className="absolute inset-0 size-full object-cover object-[50%_20%]" />
      <video
        ref={talkRef}
        src="/taoleia-talk.mp4"
        className="absolute inset-0 size-full object-cover object-[50%_20%] transition-opacity duration-75"
        style={{ opacity: 0 }}
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden
      />
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 rounded-[2rem] ring-2 ring-inset transition duration-500 ${
          speaking ? "ring-terracotta-400/80" : "ring-sand-50/10"
        }`}
      />
      {thinking && !speaking && (
        <span className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-lagoon-950/60 px-3 py-2 backdrop-blur" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-1.5 animate-bounce rounded-full bg-sand-50" style={{ animationDelay: `${i * 120}ms` }} />
          ))}
        </span>
      )}
    </div>
  );
}
