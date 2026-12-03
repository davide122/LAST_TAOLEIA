"use client";

import { useEffect, useRef } from "react";
import { voiceClock, voiceLevel } from "./useVoice";
import { visemeAt, visemeFromLevel, type Viseme } from "./visemes";
import { drawMouth, POSES, type MouthPose } from "./mouthRig";

/**
 * Taoleia, the protagonist of the page, drawn on a canvas.
 *
 * Base layer: her still rest pose. Her own lips are then deformed in place by
 * the mouth rig (see mouthRig.ts): the jaw drops, the lips round or spread.
 * The target shape for each instant comes from ElevenLabs' per-character
 * timings read against the audio clock; the mouth follows it like a spring,
 * so motion is continuous rather than jumping between pictures. She blinks
 * with real eyelids cut from her video.
 */

const SOURCE = 720; // the rest pose is 720x720
const FOCUS_Y = 0.2; // keep her face in view when the stage crops the image
const COMPACT_ZOOM = 1.6;
const COMPACT_FOCUS_Y = 0.27;
const PATCH = { w: 140, h: 100 };
const EYES_AT = { x: 290, y: 140 };
const SPRITE_ROW = { eyesHalf: 8, eyesClosed: 9 }; // rows of /taoleia-visemes-hd.webp
// Spring time constants: lips open a little faster than they close, as in speech.
const OPEN_TAU_MS = 32;
const CLOSE_TAU_MS = 50;
const LOOKAHEAD_S = 0.04;
const BREATH_MS = 4200; // one calm breath
const NOD_PX = 1.4; // in 720 px space: barely visible, but the face no longer looks frozen

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

let assets: Promise<readonly [HTMLImageElement, HTMLImageElement]> | undefined;

/** Cuts one eye row from the sprite and fades its edges into the face. */
function featheredEyes(sprite: HTMLImageElement, row: number): HTMLCanvasElement {
  // The sprite may be stored at a higher resolution than the 720 px layout (same factor as the rest pose).
  const k = sprite.naturalWidth / PATCH.w || 1;
  const c = document.createElement("canvas");
  c.width = Math.round(PATCH.w * k);
  c.height = Math.round(PATCH.h * k);
  const g = c.getContext("2d")!;
  g.drawImage(sprite, 0, row * PATCH.h * k, PATCH.w * k, PATCH.h * k, 0, 0, c.width, c.height);
  g.scale(k, k);
  g.globalCompositeOperation = "destination-in";
  g.save();
  g.translate(PATCH.w / 2, 48);
  g.scale(1, 24 / 66);
  const grad = g.createRadialGradient(0, 0, 66 * 0.55, 0, 0, 66);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(-66, -66, 132, 132);
  g.restore();
  return c;
}

export function Avatar({
  speaking,
  thinking = false,
  compact = false,
  onFrame,
}: {
  speaking: boolean;
  thinking?: boolean;
  compact?: boolean;
  onFrame: (time: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speakingRef = useRef(speaking);
  const animate = !compact || speaking;
  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  useEffect(() => {
    if (!animate) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let cancelled = false;
    let raf = 0;
    let rest: HTMLImageElement | null = null;
    let eyesHalf: HTMLCanvasElement | null = null;
    let eyesClosed: HTMLCanvasElement | null = null;

    const pose: MouthPose = { open: 0, width: 1 };
    let last = performance.now();
    let peak = 0.05;
    let nextBlink = last + 2500;
    let dirty = true;

    // Cover-fit of the 720x720 source into the canvas, face kept in view.
    let scale = 1;
    let offX = 0;
    let offY = 0;
    const resize = () => {
      // Full device resolution (iPhones are 3x): a 2x canvas is stretched and blurs the HD portrait.
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      // Resizing resets the context: ask again for the best resampling of the large source.
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
      }
      scale = Math.max(canvas.width / SOURCE, canvas.height / SOURCE) * (compact ? COMPACT_ZOOM : 1);
      offX = (canvas.width - SOURCE * scale) / 2;
      offY = (canvas.height - SOURCE * scale) * (compact ? COMPACT_FOCUS_Y : FOCUS_Y);
      dirty = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    // Loudness relative to the recent peak, smoothed: how strongly she is speaking right now.
    let energy = 0;
    const readEnergy = (dt: number) => {
      const level = voiceLevel();
      if (level === null) return null;
      peak = Math.max(peak * 0.995, level, 0.02);
      const target = speakingRef.current ? Math.min(1, level / peak) : 0;
      energy += (target - energy) * (1 - Math.exp(-dt / 60));
      return energy;
    };

    const targetViseme = (clock: ReturnType<typeof voiceClock>): Viseme => {
      if (!clock) return "rest";
      // Lips get ready slightly before the sound (and audio output has latency): look ahead.
      if (clock.timeline?.length) return visemeAt(clock.timeline, clock.time + LOOKAHEAD_S);
      // No timings (e.g. an older server): approximate from loudness.
      const level = voiceLevel();
      if (level === null) return "c";
      return visemeFromLevel(level, peak);
    };

    const target: MouthPose = { open: 0, width: 1 };
    let lastPaint = 0;

    const frame = (now: number) => {
      if (cancelled) return;
      const clock = speakingRef.current ? voiceClock() : null;
      if (clock) onFrame(clock.time);
      const dt = Math.min(64, now - last);
      last = now;

      if (rest && ctx && !reducedMotion.matches) {
        const shape = POSES[targetViseme(clock)]!;
        const e = readEnergy(dt);
        // Stressed syllables open wider, weak ones less, instead of one fixed size per letter.
        const intensity = e === null ? 1 : 0.75 + 0.6 * e;
        target.open = shape.open * intensity;
        target.width = 1 + (shape.width - 1) * Math.min(1, 0.7 + 0.4 * (e ?? 1));

        const tau = target.open > pose.open ? OPEN_TAU_MS : CLOSE_TAU_MS;
        const k = 1 - Math.exp(-dt / tau);
        pose.open += (target.open - pose.open) * k;
        pose.width += (target.width - pose.width) * k;

        const t = now - nextBlink;
        const blinking = t >= 0 && t < 180;
        if (t >= 180) nextBlink = now + 3000 + Math.random() * 3000;

        // Always alive: slow breathing, and a small nod with the stress of her voice.
        // Idle she only breathes, so 30 frames per second are plenty and save battery.
        const idle = !speakingRef.current && pose.open < 0.01 && !blinking;
        if (dirty || !idle || now - lastPaint > 33) {
          dirty = false;
          lastPaint = now;
          const breath = (1 + Math.sin((now / BREATH_MS) * Math.PI * 2)) / 2;
          const zoom = compact ? 1 : 1.008 + 0.004 * breath; // a little overscan for the large portrait
          const nod = (e ?? 0) * NOD_PX;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.setTransform(scale, 0, 0, scale, offX, offY);
          // Pivot at her chest, so the head moves and the frame stays put.
          ctx.translate(SOURCE / 2, SOURCE * 0.62);
          ctx.scale(zoom, zoom);
          ctx.translate(-SOURCE / 2, -SOURCE * 0.62 + nod);
          ctx.drawImage(rest, 0, 0, SOURCE, SOURCE);
          drawMouth(ctx, rest, pose);
          if (blinking && eyesHalf && eyesClosed) {
            const eyes = t < 50 || t >= 130 ? eyesHalf : eyesClosed;
            ctx.drawImage(eyes, EYES_AT.x, EYES_AT.y, PATCH.w, PATCH.h);
          }
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
      }
      raf = requestAnimationFrame(frame);
    };

    (assets ??= Promise.all([loadImage("/taoleia-rest-hd.webp?v=2"), loadImage("/taoleia-visemes-hd.webp?v=2")]))
      .then(([restImg, sprite]) => {
        if (cancelled) return;
        rest = restImg;
        eyesHalf = featheredEyes(sprite, SPRITE_ROW.eyesHalf);
        eyesClosed = featheredEyes(sprite, SPRITE_ROW.eyesClosed);
        dirty = true;
      })
      .catch((err) => {
        assets = undefined;
        console.warn("[avatar] assets failed to load", err);
      });
    raf = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [animate, compact, onFrame]);

  return (
    <span className={`relative block size-full overflow-hidden bg-lagoon-900 ${compact ? "rounded-full" : "rounded-[2rem] shadow-2xl shadow-black/40"}`}>
      {/* The still pose shows instantly, before the canvas has its assets. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/taoleia-rest-hd.webp?v=2" alt="" aria-hidden fetchPriority="high" decoding="async" className="absolute inset-0 size-full object-cover object-[50%_20%]" />
      <canvas ref={canvasRef} role={compact ? undefined : "img"} aria-label={compact ? undefined : "Taoleia"}
        aria-hidden={compact || undefined} className="taoleia-avatar-canvas absolute inset-0 size-full" hidden={!animate} />
      {!compact && <span
        aria-hidden
        className={`pointer-events-none absolute inset-0 rounded-[2rem] ring-2 ring-inset transition duration-500 ${
          speaking ? "ring-terracotta-400/80" : "ring-sand-50/10"
        }`}
      />}
      {thinking && !speaking && (
        <span className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-lagoon-950/60 px-3 py-2 backdrop-blur" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-1.5 animate-bounce rounded-full bg-sand-50" style={{ animationDelay: `${i * 120}ms` }} />
          ))}
        </span>
      )}
    </span>
  );
}
