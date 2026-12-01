"use client";

import { useEffect, useRef } from "react";

/**
 * Taoleia's face. The talking clip plays only while her voice is audible and
 * rests on its first frame otherwise, so lips and audio stay in step.
 */
export function Avatar({ speaking, compact }: { speaking: boolean; compact: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (speaking) {
      video.play().catch(() => {});
    } else {
      video.pause();
      video.currentTime = 0;
    }
  }, [speaking]);

  return (
    <div
      className={`relative mx-auto overflow-hidden rounded-full ring-2 transition-all duration-500 ease-out ${
        speaking ? "ring-terracotta-400 shadow-[0_0_40px_-4px] shadow-terracotta-500/60" : "ring-sand-100/30"
      } ${compact ? "size-16" : "size-40 sm:size-48 [@media(max-height:780px)]:size-28"}`}
    >
      <video
        ref={videoRef}
        src="/parla.mp4"
        className="size-full object-cover object-top"
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden
      />
      {speaking && (
        <span className="absolute inset-x-0 bottom-2 flex justify-center gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2 w-1 animate-pulse rounded-full bg-terracotta-400"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </span>
      )}
    </div>
  );
}
