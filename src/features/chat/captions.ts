import type { Alignment } from "./visemes";

export type CaptionLine = { before: string; word: string };
export type CaptionPhrase = { chat: CaptionLine; map: CaptionLine };

type CaptionTrack = {
  text: string;
  starts: number[];
  ends: number[];
  phrases: CaptionPhrase[];
  first: CaptionPhrase;
};

function rollingLine(words: string[], current: number, maxWords: number, maxChars: number): CaptionLine {
  const word = words[current]!;
  let start = current;
  let length = word.length;
  while (start > 0 && current - start + 1 < maxWords) {
    length += words[start - 1]!.length + 1;
    if (length > maxChars) break;
    start--;
  }
  return { before: words.slice(start, current).join(" "), word };
}

function plainPhrase(text: string): CaptionPhrase {
  const line = { before: text, word: "" };
  return { chat: line, map: line };
}

export function buildCaptionTrack(text: string, alignment: Alignment | null): CaptionTrack {
  const fallback = { text, starts: [], ends: [], phrases: [], first: plainPhrase(text.replace(/\s+/g, " ")) };
  if (!alignment) return fallback;

  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment;
  if (starts.length !== characters.length || ends.length !== characters.length || starts.some((start, index) =>
    !Number.isFinite(start) || !Number.isFinite(ends[index]) || ends[index]! < start || start < (starts[index - 1] ?? 0)
  )) return fallback;

  // Use the provider's text when it has normalized what was sent (e.g. spoken numbers).
  const aligned = characters.join("");
  const tokens = [...aligned.matchAll(/\S+/gu)];
  if (tokens.length === 0) return fallback;

  const words = tokens.map(([word]) => word);
  const windows = words.map((_, index) => ({
    chat: rollingLine(words, index, 8, 54),
    map: rollingLine(words, index, 4, 30),
  }));
  const first = plainPhrase(words[0]!);
  let offset = 0;
  let wordIndex = -1;
  const phrases = characters.map((character) => {
    while (wordIndex + 1 < tokens.length && tokens[wordIndex + 1]!.index <= offset) wordIndex++;
    offset += character.length;
    return windows[wordIndex] ?? first;
  });
  return { text: aligned, starts, ends, phrases, first };
}

/** Index into the alignment, plus a stable phrase reference for rendering only on word changes. */
export function captionAt(track: CaptionTrack, time: number) {
  let low = 0;
  let high = track.starts.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (track.starts[mid]! <= time) low = mid + 1;
    else high = mid;
  }
  const index = low - 1;
  return {
    text: track.text,
    characterIndex: index >= 0 && time < track.ends[index]! ? index : null,
    phrase: track.phrases[index] ?? track.first,
  };
}
