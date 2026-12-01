import { describe, expect, it } from "vitest";
import { buildTimeline, charToViseme, visemeAt, type Alignment } from "./visemes";

function align(text: string, charSeconds = 0.08): Alignment {
  const characters = [...text];
  return {
    characters,
    character_start_times_seconds: characters.map((_, i) => i * charSeconds),
    character_end_times_seconds: characters.map((_, i) => (i + 1) * charSeconds),
  };
}

describe("charToViseme", () => {
  it("maps Italian letters, accents included", () => {
    expect(charToViseme("à")).toBe("a");
    expect(charToViseme("È")).toBe("e");
    expect(charToViseme("m")).toBe("mbp");
    expect(charToViseme("u")).toBe("u");
    expect(charToViseme("t")).toBe("c");
  });
  it("treats punctuation as a pause and spaces or silent h as nothing", () => {
    expect(charToViseme(",")).toBe("pause");
    expect(charToViseme(" ")).toBeNull();
    expect(charToViseme("h")).toBeNull();
  });
});

describe("buildTimeline", () => {
  it("follows the word: 'ciao' moves through i, a, o", () => {
    const tl = buildTimeline(align("ciao"));
    expect(tl.map((s) => s.viseme)).toEqual(["c", "i", "a", "o"]);
  });

  it("closes the lips on m/b/p and on commas", () => {
    const tl = buildTimeline(align("mamma, bene"));
    expect(tl.map((s) => s.viseme)).toEqual(["mbp", "a", "mbp", "a", "rest", "mbp", "e", "c", "e"]);
  });

  it("keeps the mouth moving across the short space between words", () => {
    const tl = buildTimeline(align("la casa"));
    expect(tl.map((s) => s.viseme)).not.toContain("rest");
  });

  it("merges shapes too short to be seen", () => {
    const tl = buildTimeline(align("aaaa", 0.02));
    expect(tl).toHaveLength(1);
    expect(tl[0]).toMatchObject({ viseme: "a", start: 0, end: 0.08 });
  });

  it("is ordered and gap-free enough to look up any instant", () => {
    const tl = buildTimeline(align("Ciao, sono Taoleia."));
    for (let i = 1; i < tl.length; i++) expect(tl[i]!.start).toBeGreaterThanOrEqual(tl[i - 1]!.start);
    expect(visemeAt(tl, 0.1)).toBe("i");
    expect(visemeAt(tl, 99)).toBe("rest");
  });
});
