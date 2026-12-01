"use client";

import { useEffect, useRef } from "react";
import { voiceClock, voiceLevel } from "./useVoice";
import { visemeAt, visemeFromLevel, VISEMES, type Viseme } from "./visemes";

/**
 * Taoleia, the protagonist of the page, drawn on a canvas.
 *
 * Base layer: her still rest pose. On top, real mouths cut from her own video
 * (one per shape: closed, m/b/p, a, e, i, o, u, consonant), aligned to the rest
 * pose and blended in with soft edges. While she speaks, the shape for each
 * instant comes from ElevenLabs' per-character timings, read against the audio
 * clock, so lips follow the actual words. She also blinks.
 */

const SOURCE = 720; // the rest pose and the sprite come from a 720x720 video
const FOCUS_Y = 0.2; // keep her face in view when the stage crops the image
const PATCH = { w: 140, h: 100 };
const MOUTH_AT = { x: 292, y: 226 };
const EYES_AT = { x: 290, y: 140 };
// Row order of /taoleia-visemes.webp
const SPRITE_ROW: Record<Viseme | "eyesHalf" | "eyesClosed", number> = {
  rest: 0, mbp: 1, a: 2, e: 3, i: 4, o: 5, u: 6, c: 7, eyesHalf: 8, eyesClosed: 9,
};
const BLEND_MS = 45;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Cuts one sprite row and fades its edges, so it melts into the face beneath. */
function featheredPatch(sprite: HTMLImageElement, row: number, kind: "mouth" | "eyes"): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = PATCH.w;
  c.height = PATCH.h;
  const g = c.getContext("2d")!;
  g.drawImage(sprite, 0, row * PATCH.h, PATCH.w, PATCH.h, 0, 0, PATCH.w, PATCH.h);
  g.globalCompositeOperation = "destination-in";
  const cx = PATCH.w / 2;
  // The mouth mask hugs the lips only: swapping chin and cheeks too made the mouth look bigger.
  const cy = kind === "mouth" ? 46 : 48;
  const rx = kind === "mouth" ? 46 : 66;
  const ry = kind === "mouth" ? 28 : 24;
  g.save();
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  const grad = g.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(-rx, -rx, rx * 2, rx * 2);
  g.restore();
  return c;
}

export function Avatar({ speaking, thinking }: { speaking: boolean; thinking: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speakingRef = useRef(speaking);
  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cancelled = false;
    let raf = 0;
    let rest: HTMLImageElement | null = null;
    const mouths = new Map<Viseme, HTMLCanvasElement>();
    let eyesHalf: HTMLCanvasElement | null = null;
    let eyesClosed: HTMLCanvasElement | null = null;

    // Mouth state: crossfade from `from` to `to` over BLEND_MS.
    let from: Viseme = "rest";
    let to: Viseme = "rest";
    let changedAt = 0;
    let peak = 0.05;
    let nextBlink = performance.now() + 2500;

    // Cover-fit of the 720x720 source into the canvas, face kept in view.
    let scale = 1;
    let offX = 0;
    let offY = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      scale = Math.max(canvas.width / SOURCE, canvas.height / SOURCE);
      offX = (canvas.width - SOURCE * scale) / 2;
      offY = (canvas.height - SOURCE * scale) * FOCUS_Y;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const drawPatch = (patch: HTMLCanvasElement, at: { x: number; y: number }, alpha: number) => {
      if (alpha <= 0) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(patch, offX + at.x * scale, offY + at.y * scale, PATCH.w * scale, PATCH.h * scale);
      ctx.globalAlpha = 1;
    };

    const currentViseme = (): Viseme => {
      const clock = voiceClock();
      if (!clock || !speakingRef.current) return "rest";
      if (clock.timeline?.length) return visemeAt(clock.timeline, clock.time);
      // No timings (e.g. an older server): approximate from loudness.
      const level = voiceLevel();
      if (level === null) return "c";
      peak = Math.max(peak * 0.995, level);
      return visemeFromLevel(level, peak);
    };

    const frame = (now: number) => {
      if (cancelled) return;
      if (rest) {
        const v = currentViseme();
        if (v !== to) {
          from = to;
          to = v;
          changedAt = now;
        }
        const p = Math.min(1, (now - changedAt) / BLEND_MS);

        ctx.drawImage(rest, offX, offY, SOURCE * scale, SOURCE * scale);
        // The rest pose already shows the closed mouth, so "rest" draws nothing.
        // Between two open shapes cut straight, as real video frames do: a crossfade
        // there shows two mouths at once. Fades are kept only to and from rest.
        if (from !== "rest" && to !== "rest") drawPatch(mouths.get(to)!, MOUTH_AT, 1);
        else {
          if (from !== "rest") drawPatch(mouths.get(from)!, MOUTH_AT, 1 - p);
          if (to !== "rest") drawPatch(mouths.get(to)!, MOUTH_AT, p);
        }

        // Blink: half-closed, closed, half-closed, about every 3 to 6 seconds.
        const t = now - nextBlink;
        if (t >= 0 && eyesHalf && eyesClosed) {
          if (t < 50) drawPatch(eyesHalf, EYES_AT, 1);
          else if (t < 130) drawPatch(eyesClosed, EYES_AT, 1);
          else if (t < 180) drawPatch(eyesHalf, EYES_AT, 1);
          else nextBlink = now + 3000 + Math.random() * 3000;
        }
      }
      raf = requestAnimationFrame(frame);
    };

    Promise.all([loadImage("/taoleia-rest.webp"), loadImage("/taoleia-visemes.webp")])
      .then(([restImg, sprite]) => {
        if (cancelled) return;
        rest = restImg;
        for (const v of VISEMES) if (v !== "rest") mouths.set(v, featheredPatch(sprite, SPRITE_ROW[v], "mouth"));
        eyesHalf = featheredPatch(sprite, SPRITE_ROW.eyesHalf, "eyes");
        eyesClosed = featheredPatch(sprite, SPRITE_ROW.eyesClosed, "eyes");
      })
      .catch((err) => console.warn("[avatar] assets failed to load", err));
    raf = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="relative size-full overflow-hidden rounded-[2rem] bg-lagoon-900 shadow-2xl shadow-black/40">
      {/* The still pose shows instantly, before the canvas has its assets. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/taoleia-rest.webp" alt="" aria-hidden className="absolute inset-0 size-full object-cover object-[50%_20%]" />
      <canvas ref={canvasRef} role="img" aria-label="Taoleia" className="absolute inset-0 size-full" />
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
