import { describe, expect, it } from "vitest";
import { buildInstructions, detectLanguageSwitch } from "./prompt";
import { speakable } from "@/features/chat/useVoice";

describe("detectLanguageSwitch", () => {
  it("detects explicit requests", () => {
    expect(detectLanguageSwitch("Can you continue in English please?")).toBe("en");
    expect(detectLanguageSwitch("parla in inglese")).toBe("en");
    expect(detectLanguageSwitch("auf Deutsch bitte")).toBe("de");
  });
  it("does not switch on ordinary sentences", () => {
    expect(detectLanguageSwitch("Parlami del Teatro Antico")).toBeNull();
    expect(detectLanguageSwitch("Ich suche ein deutsches Restaurant")).toBeNull();
  });
});

describe("buildInstructions", () => {
  it("pins the reply language and asks for a lively card introduction", () => {
    const p = buildInstructions("fr");
    expect(p).toContain("Reply only in French");
    expect(p).not.toContain("{NAME}");
    expect(p).toContain("one concrete detail");
  });

  it("offers booking for a reservable place when the visitor shows intent", () => {
    const prompt = buildInstructions("it");
    expect(prompt).toContain("offer to help book a suitable reservable place in one natural sentence");
    expect(prompt).toContain("If the place is not reservable, never promise a booking. Suggest calling from its card.");
  });
});

describe("speakable", () => {
  it("reads keywords without underscores or markdown symbols", () => {
    expect(speakable("Vuoi vedere le _spiagge_ o i *musei*?")).toBe("Vuoi vedere le spiagge o i  musei ?");
  });
});

describe("truthfulness rules", () => {
  it("forbids places from memory and invented legends, and grounds locations", async () => {
    const { buildInstructions } = await import("./prompt");
    const text = buildInstructions("it", "now");
    expect(text).not.toMatch(/yours to tell/);
    expect(text).toMatch(/Never name a place from your own memory/);
    expect(text).toMatch(/Never invent legends/);
    expect(text).toMatch(/use only its "where"/);
    expect(text).toMatch(/sabbia, ciottoli o scogli/);
  });
});
