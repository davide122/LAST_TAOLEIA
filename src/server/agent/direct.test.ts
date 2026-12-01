import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
});

describe("directCard", () => {
  it("opens a named place without the model, with a localized acknowledgement", async () => {
    const { directCard } = await import("./direct");
    const r = await directCard("Isola Bella", "it");
    expect(r?.card.name).toBe("Isola Bella");
    expect(r?.text).toBe("Ecco a te: Isola Bella");
    expect(r?.note).toContain("Isola Bella");
  });

  it("leaves broad or conversational requests to the model", async () => {
    const { directCard } = await import("./direct");
    expect(await directCard("spiagge", "it")).toBeNull();
    expect(await directCard("Dove posso mangiare stasera con vista sul mare?", "it")).toBeNull();
    expect(await directCard("ciao", "it")).toBeNull();
  });
});
