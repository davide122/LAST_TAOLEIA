/**
 * Taoleia's mouth rig: her own lips, deformed.
 *
 * A mesh is laid over the mouth of the rest pose. Two parameters move it:
 *   open  0..1  the jaw drops and the lips part (A is about 1)
 *   width ~0.8..1.1  lips round (O, U) or spread (E, I)
 * The mesh is split along the line between the lips, so when the lower half
 * drops, the dark lip line stretches into the mouth opening. Every mesh edge
 * stays put, so the warped patch melts into the untouched face around it.
 *
 * All coordinates are pixels of the 720x720 rest pose. Landmarks measured on
 * public/taoleia-rest-hd.webp; if that image changes, re-measure them.
 */

export type MouthPose = { open: number; width: number };

export const LANDMARKS = {
  left: { x: 328, y: 264 },
  right: { x: 395, y: 261 },
  seamCenterY: 269, // the line between the lips (darkest row), lowest at the centre: she smiles
};
const CX = (LANDMARKS.left.x + LANDMARKS.right.x) / 2;
const HALF_W = (LANDMARKS.right.x - LANDMARKS.left.x) / 2;
const CORNER_Y = (LANDMARKS.left.y + LANDMARKS.right.y) / 2;

const JAW_DROP = 10; // px at open = 1: a clearly readable A, still conversational
const UPPER_LIFT = 0.18; // the upper lip rises a little when the mouth opens

/** Bounds of the region the rig may change; outside it the face is untouched. */
export const RIG_BOX = { x: 296, y: 226, w: 132, h: 108 };

export function seamY(x: number): number {
  const t = (x - CX) / HALF_W;
  return LANDMARKS.seamCenterY - (LANDMARKS.seamCenterY - CORNER_Y) * Math.min(1, t * t);
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Where a rest-pose point moves for a given pose. Pure: unit tested. */
export function displace(x: number, y: number, pose: MouthPose): { x: number; y: number } {
  const s = y - seamY(x); // signed distance from the lip line
  const dxNorm = Math.abs(x - CX) / (HALF_W + 16);
  const fx = 1 - smooth(dxNorm); // 1 in the middle, 0 a little past the corners

  let dy = 0;
  if (s >= 0) {
    // Lower lip and chin drop together, fading out down the chin.
    const fall = s <= 22 ? 1 : 1 - smooth((s - 22) / 34);
    dy = pose.open * JAW_DROP * fx * fall;
  } else {
    const fall = 1 - smooth(-s / 16);
    dy = -pose.open * JAW_DROP * UPPER_LIFT * fx * fall;
  }

  // Rounding / spreading acts on the lips only, not the cheeks.
  const nearLips = 1 - smooth(Math.abs(s) / 18);
  const dx = (pose.width - 1) * (x - CX) * nearLips * (1 - smooth(Math.abs(x - CX) / (HALF_W + 22)));

  return { x: x + dx, y: y + dy };
}

export type Mesh = { cols: number[]; rows: number[] }; // rows are offsets from the lip line

export const MESH: Mesh = {
  cols: [296, 306, 316, 324, 330, 337, 344, 351, 358, 362, 366, 373, 380, 387, 393, 399, 407, 417, 428],
  // Dense around 0 so the cut between the lips is sharp.
  rows: [-40, -24, -14, -8, -4, -1.2, 1.2, 4, 8, 14, 22, 32, 44, 60],
};

type Pt = { x: number; y: number };

function grid(pose: MouthPose | null): Pt[][] {
  return MESH.rows.map((r) =>
    MESH.cols.map((x) => {
      const y = seamY(x) + r;
      return pose ? displace(x, y, pose) : { x, y };
    }),
  );
}

/** Canvas transform that maps triangle (s0,s1,s2) onto (d0,d1,d2). */
function affine(s0: Pt, s1: Pt, s2: Pt, d0: Pt, d1: Pt, d2: Pt) {
  const den = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y);
  if (Math.abs(den) < 1e-6) return null;
  const a = (d0.x * (s1.y - s2.y) + d1.x * (s2.y - s0.y) + d2.x * (s0.y - s1.y)) / den;
  const c = (d0.x * (s2.x - s1.x) + d1.x * (s0.x - s2.x) + d2.x * (s1.x - s0.x)) / den;
  const e = (d0.x * (s1.x * s2.y - s2.x * s1.y) + d1.x * (s2.x * s0.y - s0.x * s2.y) + d2.x * (s0.x * s1.y - s1.x * s0.y)) / den;
  const b = (d0.y * (s1.y - s2.y) + d1.y * (s2.y - s0.y) + d2.y * (s0.y - s1.y)) / den;
  const d = (d0.y * (s2.x - s1.x) + d1.y * (s0.x - s2.x) + d2.y * (s1.x - s0.x)) / den;
  const f = (d0.y * (s1.x * s2.y - s2.x * s1.y) + d1.y * (s2.x * s0.y - s0.x * s2.y) + d2.y * (s0.x * s1.y - s1.x * s0.y)) / den;
  return [a, b, c, d, e, f] as const;
}

/** Grows a triangle slightly so neighbours overlap and no hairline gaps show. */
function inflate(p: Pt[], by = 0.6): Pt[] {
  const cx = (p[0]!.x + p[1]!.x + p[2]!.x) / 3;
  const cy = (p[0]!.y + p[1]!.y + p[2]!.y) / 3;
  return p.map((q) => {
    const vx = q.x - cx;
    const vy = q.y - cy;
    const len = Math.hypot(vx, vy) || 1;
    return { x: q.x + (vx / len) * by, y: q.y + (vy / len) * by };
  });
}

/**
 * Draws the rig region of `rest`, deformed by `pose`, into `ctx` whose
 * coordinate system is the 720x720 rest pose (the caller sets the transform).
 */
export function drawMouth(ctx: CanvasRenderingContext2D, rest: CanvasImageSource, pose: MouthPose) {
  if (pose.open < 0.01 && Math.abs(pose.width - 1) < 0.01) return; // the rest pose already shows it
  // The rest image may be stored at a higher resolution (e.g. 1440): landmarks stay in 720 units.
  const k = "naturalWidth" in rest && rest.naturalWidth ? rest.naturalWidth / 720 : 1;
  const src = grid(null);
  const dst = grid(pose);

  for (let r = 0; r < MESH.rows.length - 1; r++) {
    for (let c = 0; c < MESH.cols.length - 1; c++) {
      const quads: [Pt, Pt, Pt][][] = [
        [[src[r]![c]!, src[r]![c + 1]!, src[r + 1]![c]!], [dst[r]![c]!, dst[r]![c + 1]!, dst[r + 1]![c]!]],
        [[src[r]![c + 1]!, src[r + 1]![c + 1]!, src[r + 1]![c]!], [dst[r]![c + 1]!, dst[r + 1]![c + 1]!, dst[r + 1]![c]!]],
      ];
      for (const [s, d] of quads) {
        const m = affine(s[0], s[1], s[2], d[0], d[1], d[2]);
        if (!m) continue;
        const clip = inflate(d);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(clip[0]!.x, clip[0]!.y);
        ctx.lineTo(clip[1]!.x, clip[1]!.y);
        ctx.lineTo(clip[2]!.x, clip[2]!.y);
        ctx.closePath();
        ctx.clip();
        ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
        // Only the source pixels this triangle needs: far cheaper than the whole image, ~500 times a frame.
        const sx = Math.floor(Math.min(s[0].x, s[1].x, s[2].x)) - 2;
        const sy = Math.floor(Math.min(s[0].y, s[1].y, s[2].y)) - 2;
        const sw = Math.ceil(Math.max(s[0].x, s[1].x, s[2].x)) + 2 - sx;
        const sh = Math.ceil(Math.max(s[0].y, s[1].y, s[2].y)) + 2 - sy;
        ctx.drawImage(rest, sx * k, sy * k, sw * k, sh * k, sx, sy, sw, sh);
        ctx.restore();
      }
    }
  }

  // Deepen the opening: stretched lip-line pixels alone look like a smear.
  if (pose.open > 0.05) {
    const upper = MESH.cols.map((x) => displace(x, seamY(x) - 1.2, pose));
    const lower = MESH.cols.map((x) => displace(x, seamY(x) + 1.2, pose));
    const inside = (p: Pt) => p.x > LANDMARKS.left.x - 2 && p.x < LANDMARKS.right.x + 2;
    const top = upper.filter(inside);
    const bottom = lower.filter(inside).reverse();
    if (top.length > 2) {
      const midTop = top[Math.floor(top.length / 2)]!;
      const midBottom = bottom[Math.floor(bottom.length / 2)]!;
      const gap = midBottom.y - midTop.y;

      ctx.save();
      ctx.filter = "blur(0.5px)"; // soft edges: a real opening has no hard outline
      ctx.beginPath();
      ctx.moveTo(top[0]!.x, top[0]!.y);
      for (const p of top.slice(1)) ctx.lineTo(p.x, p.y);
      for (const p of bottom) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.clip();

      // Mouth interior: deep red, darkest in the middle, lit near the lips.
      const g = ctx.createLinearGradient(0, midTop.y, 0, midBottom.y);
      g.addColorStop(0, "rgba(96, 38, 40, 0.35)");
      g.addColorStop(0.45, "rgba(52, 16, 20, 0.62)");
      g.addColorStop(1, "rgba(110, 48, 50, 0.3)");
      ctx.fillStyle = g;
      ctx.fillRect(LANDMARKS.left.x - 4, midTop.y - 4, HALF_W * 2 + 8, gap + 8);

      // Upper teeth: a faint band following the upper lip, only when open enough to show them.
      if (gap > 5.5) {
        const alpha = Math.min(0.3, (gap - 5.5) * 0.1);
        const band = Math.min(2.6, gap * 0.3);
        const inner = top.filter((p) => Math.abs(p.x - CX) < HALF_W * 0.62 * pose.width);
        if (inner.length > 1) {
          ctx.beginPath();
          ctx.moveTo(inner[0]!.x, inner[0]!.y);
          for (const p of inner.slice(1)) ctx.lineTo(p.x, p.y);
          for (const p of [...inner].reverse()) ctx.lineTo(p.x, p.y + band * (1 - ((p.x - CX) / (HALF_W * 0.62)) ** 2));
          ctx.closePath();
          ctx.fillStyle = `rgba(232, 224, 212, ${alpha})`;
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}

/** Target pose for each mouth shape. */
export const POSES: Record<string, MouthPose> = {
  rest: { open: 0, width: 1 },
  mbp: { open: 0, width: 0.98 },
  a: { open: 1, width: 1 },
  e: { open: 0.62, width: 1.06 },
  i: { open: 0.4, width: 1.09 },
  o: { open: 0.7, width: 0.86 },
  u: { open: 0.45, width: 0.8 },
  c: { open: 0.42, width: 1 },
};
