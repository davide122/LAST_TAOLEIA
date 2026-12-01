/**
 * Text-driven lip sync. ElevenLabs tells us when each character is spoken;
 * here each character becomes a mouth shape ("viseme") and the result is a
 * timeline the avatar follows against the audio clock.
 *
 * Italian, Spanish and German are spelled close to how they sound, so
 * letters map well to mouth shapes; English and French are approximated.
 * Pure functions, no DOM: unit tested.
 */

export const VISEMES = ["rest", "mbp", "a", "e", "i", "o", "u", "c"] as const;
export type Viseme = (typeof VISEMES)[number];

export type Alignment = {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
};

export type Segment = { start: number; end: number; viseme: Viseme };

/** null means "no sound of its own": spaces keep the mouth moving, punctuation closes it. */
export function charToViseme(ch: string): Viseme | "pause" | null {
  const c = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (!c.trim()) return null;
  if (/[.,;:!?…—–()"«»]/.test(c)) return "pause";
  if (c === "a") return "a";
  if (c === "e") return "e";
  if (c === "i" || c === "y") return "i";
  if (c === "o") return "o";
  if (c === "u" || c === "w") return "u";
  if (c === "m" || c === "b" || c === "p") return "mbp";
  if (c === "f" || c === "v") return "i"; // lower lip on teeth: closest shape we have
  if (c === "h" || c === "'" || c === "’") return null; // silent in Italian
  if (/[a-z0-9ß]/.test(c)) return "c";
  return null;
}

const MIN_SEGMENT = 0.045; // shorter shapes read as flicker, not speech
const PAUSE_GAP = 0.12; // silences longer than this close the mouth

export function buildTimeline(alignment: Alignment): Segment[] {
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment;
  const raw: Segment[] = [];
  for (let i = 0; i < characters.length; i++) {
    const v = charToViseme(characters[i]!);
    const start = starts[i] ?? 0;
    const end = Math.max(ends[i] ?? start, start);
    if (v === null) {
      // A space: stretch the previous shape over it unless it is a real silence.
      const prev = raw[raw.length - 1];
      if (prev && end - start < PAUSE_GAP) prev.end = end;
      else raw.push({ start, end, viseme: "rest" });
      continue;
    }
    raw.push({ start, end, viseme: v === "pause" ? "rest" : v });
  }

  // Merge equal neighbours and absorb segments too short to be seen.
  const out: Segment[] = [];
  for (const seg of raw) {
    const prev = out[out.length - 1];
    if (prev && (prev.viseme === seg.viseme || seg.end - seg.start < MIN_SEGMENT)) {
      prev.end = Math.max(prev.end, seg.end);
      continue;
    }
    if (prev && seg.start > prev.end + PAUSE_GAP) out.push({ start: prev.end, end: seg.start, viseme: "rest" });
    out.push({ ...seg });
  }
  return out;
}

/** The mouth shape at time t (seconds), by binary search. */
export function visemeAt(timeline: Segment[], t: number): Viseme {
  let lo = 0;
  let hi = timeline.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const seg = timeline[mid]!;
    if (t < seg.start) hi = mid - 1;
    else if (t >= seg.end) lo = mid + 1;
    else return seg.viseme;
  }
  return "rest";
}

/** Fallback when no timing is available: pick a shape from loudness alone. */
export function visemeFromLevel(level: number, peak: number): Viseme {
  const r = level / Math.max(peak, 1e-3);
  if (r < 0.18) return "rest";
  if (r < 0.4) return "c";
  if (r < 0.65) return "e";
  return "a";
}
