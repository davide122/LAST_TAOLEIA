import { describe, expect, it } from "vitest";
import { buildCaptionTrack, captionAt } from "./captions";

function align(text: string) {
  const characters = Array.from(text);
  return {
    characters,
    character_start_times_seconds: characters.map((_, index) => index / 4),
    character_end_times_seconds: characters.map((_, index) => index / 4 + 0.125),
  };
}

describe("live captions", () => {
  it("follows the audio clock while keeping the phrase stable inside a word and its trailing pause", () => {
    const text = "Ciao, Taormina!";
    const track = buildCaptionTrack(text, align(text));
    const first = captionAt(track, 0);
    expect(first).toMatchObject({ text, characterIndex: 0, phrase: { chat: { before: "", word: "Ciao," } } });
    expect(captionAt(track, 0.5).characterIndex).toBe(2);
    expect(captionAt(track, 0.5).phrase).toBe(first.phrase);
    expect(captionAt(track, 1.4)).toMatchObject({ characterIndex: null, phrase: first.phrase });
    expect(captionAt(track, 1.5)).toMatchObject({
      characterIndex: 6,
      phrase: { chat: { before: "Ciao,", word: "Taormina!" } },
    });
  });

  it("shows the supplied sentence without highlighting when the timings are missing or incomplete", () => {
    const text = "Il Teatro Antico è a due passi.";
    const fallback = { text, characterIndex: null, phrase: { chat: { before: text, word: "" }, map: { before: text, word: "" } } };
    expect(captionAt(buildCaptionTrack(text, null), 1)).toEqual(fallback);
    const incomplete = { ...align(text), character_end_times_seconds: [0.125] };
    expect(captionAt(buildCaptionTrack(text, incomplete), 4)).toEqual(fallback);
  });

  it("rolls out older words and keeps less context on the map", () => {
    const text = "È un bel dì; va a Taormina per un tè con gli amici.";
    const track = buildCaptionTrack(text, align(text));
    expect(captionAt(track, text.indexOf("amici") / 4).phrase).toEqual({
      chat: { before: "a Taormina per un tè con gli", word: "amici." },
      map: { before: "tè con gli", word: "amici." },
    });
  });

  it("caps the number of characters in the context and keeps the full current word", () => {
    const text = "Ti consiglio Antropomorfizzazionesperimentale";
    const { phrase } = captionAt(buildCaptionTrack(text, align(text)), text.indexOf("Antro") / 4);
    expect(phrase.chat.before).toBe("Ti consiglio");
    expect(phrase.map).toEqual({ before: "", word: "Antropomorfizzazionesperimentale" });
  });

  it("uses normalized speech and counts alignment characters independently of UTF-16 offsets", () => {
    const normalized = "☀️ 🏛️ Ventuno gradini";
    const track = buildCaptionTrack("☀️ 🏛️ 21 gradini", align(normalized));
    const characterIndex = Array.from(normalized).indexOf("V");
    expect(captionAt(track, characterIndex / 4)).toMatchObject({
      characterIndex,
      text: normalized,
      phrase: { map: { before: "☀️ 🏛️", word: "Ventuno" } },
    });
  });
});
