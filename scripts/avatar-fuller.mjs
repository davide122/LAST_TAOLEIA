// Put the original rest image (as original.webp) and candidate-1.png through
// candidate-3.png in avatar-work/. Run node scripts/avatar-fuller.mjs to review
// the composites, then pass the chosen number to write the rest image and portrait.
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const root = resolve(import.meta.dirname, "..");
const work = (file) => resolve(root, "avatar-work", file);
const size = 720;
const raw = { width: size, height: size, channels: 3 };
const face = { left: 286, right: 434, top: 134, bottom: 338 }; // Inclusive
const nose = [332, 198, 394, 252];
const headAnchors = [
  [292, 170, 338, 209], // Left eye
  [380, 170, 427, 209], // Right eye
  [271, 63, 450, 125], // Hairline
];
const pose = [
  [310, 318], [442, 318], [482, 322], [545, 336], [586, 356],
  [622, 432], [620, 752], [93, 752], [99, 635], [121, 477],
  [126, 412], [166, 353], [213, 327], [262, 323],
];
const neckline = [
  [310, 342], [434, 342], [483, 352], [484, 398], [469, 449],
  [446, 482], [404, 505], [351, 516], [300, 511], [266, 500],
  [246, 483], [235, 454], [238, 407], [251, 354],
];
// Registered against the previous 560×630 link-preview portrait.
const portrait = { left: 80, top: 0, width: 560, height: 630 };
const candidates = [1, 2, 3];
const originalFile = work("original.webp");
const selected = process.argv[2] === undefined ? undefined : Number(process.argv[2]);
if (selected !== undefined && !candidates.includes(selected)) {
  throw new Error("Usage: node scripts/avatar-fuller.mjs [1|2|3]");
}

const offset = (x, y) => (y * size + x) * raw.channels;
const image = (pixels) => sharp(pixels, { raw });
const decode = (input) => sharp(input).toColourspace("srgb").removeAlpha().raw().toBuffer();
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = (fraction) => {
  const t = clamp(fraction, 0, 1);
  return t * t * (3 - 2 * t);
};

function luminance(pixels) {
  const gray = new Float32Array(size * size);
  for (let i = 0; i < gray.length; i++) {
    const color = i * raw.channels;
    gray[i] = 0.2126 * pixels[color] + 0.7152 * pixels[color + 1] + 0.0722 * pixels[color + 2];
  }
  return gray;
}

// Like build-avatar.mjs, search the nose area by integer translation only.
// Normalized correlation makes the shift insensitive to global levels.
function match(reference, candidate, [left, top, right, bottom], centerX, centerY, radius) {
  let best = { dx: 0, dy: 0, score: -Infinity };
  for (let dy = centerY - radius; dy <= centerY + radius; dy++) {
    for (let dx = centerX - radius; dx <= centerX + radius; dx++) {
      let a = 0, b = 0, aa = 0, bb = 0, ab = 0, count = 0;
      for (let y = top; y < bottom; y += 2) {
        for (let x = left; x < right; x += 2) {
          const first = reference[y * size + x];
          const second = candidate[(y + dy) * size + x + dx];
          a += first;
          b += second;
          aa += first * first;
          bb += second * second;
          ab += first * second;
          count++;
        }
      }
      const score = (ab - a * b / count) / Math.sqrt((aa - a * a / count) * (bb - b * b / count));
      if (score > best.score) best = { dx, dy, score };
    }
  }
  return best;
}

function register(original, reference, candidate, label) {
  const edited = luminance(candidate);
  const { dx, dy, score } = match(reference, edited, nose, 0, 0, 34);
  const anchors = headAnchors.map((rect) => match(reference, edited, rect, dx, dy, 3));
  if (score < 0.95 || anchors.some((anchor) =>
    anchor.score < 0.95 || Math.abs(dx - anchor.dx) > 1 || Math.abs(dy - anchor.dy) > 1)) {
    console.warn(`${label}: rejected because nose, eyes and hairline do not share a translation`);
    return;
  }

  console.log(`${label}: shift (${dx}, ${dy}), head correlation ${[score, ...anchors.map((a) => a.score)]
    .map((value) => value.toFixed(3)).join(", ")}`);
  const aligned = Buffer.from(original);
  const left = Math.max(0, -dx);
  const right = Math.min(size, size - dx);
  for (let y = Math.max(0, -dy); y < Math.min(size, size - dy); y++) {
    candidate.copy(aligned, offset(left, y), offset(left + dx, y + dy), offset(right + dx, y + dy));
  }
  return aligned;
}

// Fit one gain and offset per RGB channel using background and upper-head samples.
function matchLevels(original, aligned) {
  return [0, 1, 2].map((channel) => {
    let a = 0, b = 0, aa = 0, ab = 0, count = 0;
    for (let y = 40; y < 680; y += 6) {
      for (let x = 40; x < 680; x += 6) {
        if (y > 295 && x > 115 && x < 630) continue;
        const index = offset(x, y) + channel;
        const source = aligned[index];
        const target = original[index];
        if (Math.abs(source - target) > 28) continue;
        a += source;
        b += target;
        aa += source * source;
        ab += source * target;
        count++;
      }
    }
    const gain = (ab - a * b / count) / (aa - a * a / count);
    return { gain, bias: (b - gain * a) / count };
  });
}

function signedDistance(x, y, polygon) {
  let inside = false;
  let distance = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const [ax, ay] = polygon[i];
    const [bx, by] = polygon[(i + 1) % polygon.length];
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    distance = Math.min(distance, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) * dx) / dy) inside = !inside;
  }
  return (inside ? 1 : -1) * Math.sqrt(distance);
}

function bodyMask() {
  const mask = new Float32Array(size * size);
  for (let y = 318; y < size; y++) {
    for (let x = 93; x <= 622; x++) {
      const outsideFace = Math.hypot(
        Math.max(face.left - x, 0, x - face.right),
        Math.max(face.top - y, 0, y - face.bottom),
      );
      if (outsideFace === 0) continue;
      const body = smooth(signedDistance(x, y, pose) / 30);
      const awayFromNeckline = smooth(-signedDistance(x, y, neckline) / 22);
      mask[y * size + x] = body * awayFromNeckline * smooth(outsideFace / 14);
    }
  }
  return mask;
}

function blend(original, aligned, mask, levels) {
  const result = Buffer.from(original);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    for (let channel = 0; channel < raw.channels; channel++) {
      const index = i * raw.channels + channel;
      const { gain, bias } = levels[channel];
      const matched = clamp(gain * aligned[index] + bias, 0, 255);
      result[index] = Math.round(original[index] + mask[i] * (matched - original[index]));
    }
  }
  return result;
}

function faceDifference(original, other) {
  let max = 0;
  let sum = 0;
  let count = 0;
  for (let y = face.top; y <= face.bottom; y++) {
    for (let i = offset(face.left, y); i < offset(face.right + 1, y); i++) {
      const error = Math.abs(original[i] - other[i]);
      max = Math.max(max, error);
      sum += error;
      count++;
    }
  }
  return { max, mean: sum / count };
}

const originalBytes = await readFile(originalFile);
const originalMetadata = await sharp(originalBytes).metadata();
if (originalMetadata.width !== size || originalMetadata.height !== size) {
  throw new Error("The original rest image must be 720×720");
}
const original = await decode(originalBytes);
const reference = luminance(original);
const mask = bodyMask();
let accepted = 0;
let final;
for (const number of candidates) {
  const label = `candidate-${number}`;
  const source = sharp(work(`${label}.png`));
  const { width, height } = await source.metadata();
  if (width !== height) {
    console.warn(`${label}: rejected because the framing is not square`);
    continue;
  }
  const resized = await source.resize(size, size).toColourspace("srgb").removeAlpha().raw().toBuffer();
  const aligned = register(original, reference, resized, label);
  if (!aligned) continue;
  const composite = blend(original, aligned, mask, matchLevels(original, aligned));
  const { max } = faceDifference(original, composite);
  if (max !== 0) throw new Error(`${label}: protected RGB changed by ${max} before encoding`);
  await image(composite).png().toFile(work(`composite-${number}.png`));
  accepted++;
  if (number === selected) final = composite;
}
if (!accepted) throw new Error("No candidates matched the original framing and head position");
if (selected !== undefined && !final) throw new Error(`Candidate ${selected} was rejected`);

if (final) {
  const webp = await image(final).webp({
    quality: 91, preset: "drawing", smartSubsample: true, effort: 6,
  }).toBuffer();
  const decoded = await decode(webp);
  const { max, mean } = faceDifference(original, decoded);
  console.log(`Protected RGB: max 0 before WebP, max ${max} and mean ${mean.toFixed(3)} after WebP`);
  console.log(`WebP: ${originalBytes.length} → ${webp.length} bytes`);

  // DIFF measures the composite before compression, so the protected box is black.
  const diff = final.map((value, i) => Math.min(255, 6 * Math.abs(value - original[i])));
  const overlay = decoded.map((value, i) => Math.round((value + original[i]) / 2));
  await Promise.all([
    writeFile(resolve(root, "public/taoleia-rest-hd.webp"), webp),
    sharp(webp).extract(portrait).jpeg({ quality: 90, mozjpeg: true })
      .toFile(resolve(root, "src/assets/taoleia-portrait.jpg")),
    image(diff).png().toFile(resolve(root, "DIFF.png")),
    image(overlay).png().toFile(work("overlay.png")),
    sharp({ create: { width: 2 * size, height: size, channels: 3, background: "black" } })
      .composite([
        { input: original, raw, left: 0, top: 0 },
        { input: decoded, raw, left: size, top: 0 },
      ])
      .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
      .toFile(resolve(root, "BEFORE_AFTER.jpg")),
  ]);
}
