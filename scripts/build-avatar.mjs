#!/usr/bin/env node
/**
 * Rebuilds Taoleia's avatar assets from a talking video:
 *   public/taoleia-rest-hd.webp     the still rest pose (first frame, mouth closed)
 *   public/taoleia-visemes-hd.webp  a 140x1000 sprite: 8 mouths + 2 eye states, aligned to the rest pose
 *
 * Usage:  node scripts/build-avatar.mjs path/to/talking-video.mp4
 * Needs ffmpeg on PATH (or FFMPEG=/path/to/ffmpeg).
 *
 * How it works: every frame is aligned to the rest pose by matching the nose
 * area (it does not move when she talks or blinks). Then the frames listed in
 * PICKS are cropped at the mouth and eye positions, shifted by that alignment.
 * To use a new video, look at the frames, pick one per shape, update PICKS and
 * the positions below, and check the result in src/features/chat/Avatar.tsx.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const video = process.argv[2];
if (!video) {
  console.error("usage: node scripts/build-avatar.mjs <video.mp4>");
  process.exit(1);
}

const SIZE = 720; // the video is square; Avatar.tsx assumes 720
const NOSE = { x0: 332, x1: 394, y0: 198, y1: 252 }; // alignment template
const SEARCH = 34; // max head shift in pixels
const PATCH = { w: 140, h: 100 };
const MOUTH = { x: 292, y: 226 };
const EYES = { x: 290, y: 140 };
// Sprite rows, in the order Avatar.tsx expects. Values are 1-based frame numbers.
// Pick moderate shapes: the source video over-articulates, and wide-open
// mouths read as shouting once laid over a calm face.
const PICKS = [
  ["rest", 1, MOUTH], ["mbp", 18, MOUTH], ["a", 29, MOUTH], ["e", 109, MOUTH], ["i", 4, MOUTH],
  ["o", 97, MOUTH], ["u", 50, MOUTH], ["c", 30, MOUTH], ["eyesHalf", 4, EYES], ["eyesClosed", 5, EYES],
];

const ff = (args, opts = {}) => execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", ...args], { maxBuffer: 500e6, ...opts });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "taoleia-avatar-"));
const out = path.resolve(import.meta.dirname, "../public");

const gray = ff(["-i", video, "-vf", `scale=${SIZE}:${SIZE}`, "-vsync", "0", "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
const frameAt = (n) => gray.subarray((n - 1) * SIZE * SIZE, n * SIZE * SIZE);
const rest = frameAt(1);

function align(n) {
  const f = frameAt(n);
  let best = { dx: 0, dy: 0, sad: Infinity };
  for (let dy = -SEARCH; dy <= SEARCH; dy++) {
    for (let dx = -SEARCH; dx <= SEARCH; dx++) {
      let sad = 0;
      for (let y = NOSE.y0; y < NOSE.y1; y += 2) {
        for (let x = NOSE.x0; x < NOSE.x1; x += 2) sad += Math.abs(rest[y * SIZE + x] - f[(y + dy) * SIZE + x + dx]);
        if (sad > best.sad) break;
      }
      if (sad < best.sad) best = { dx, dy, sad };
    }
  }
  return best;
}

PICKS.forEach(([name, n, at], row) => {
  const { dx, dy } = align(n);
  console.log(`${name.padEnd(10)} frame ${String(n).padStart(3)}  shift ${dx},${dy}`);
  ff(["-i", video, "-vf", `scale=${SIZE}:${SIZE},select=eq(n\\,${n - 1}),crop=${PATCH.w}:${PATCH.h}:${at.x + dx}:${at.y + dy}`, "-frames:v", "1", path.join(tmp, `p${row}.png`)]);
});

ff(["-y", "-framerate", "1", "-i", path.join(tmp, "p%d.png"), "-vf", `tile=1x${PICKS.length}`, "-frames:v", "1", "-c:v", "libwebp", "-quality", "90", path.join(out, "taoleia-visemes-hd.webp")]);
ff(["-y", "-i", video, "-vf", `scale=${SIZE}:${SIZE}`, "-frames:v", "1", "-c:v", "libwebp", "-quality", "82", path.join(out, "taoleia-rest-hd.webp")]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log("written public/taoleia-rest-hd.webp and public/taoleia-visemes-hd.webp");
