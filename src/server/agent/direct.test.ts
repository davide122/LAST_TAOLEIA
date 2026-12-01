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

  it("never treats a yes/no reply as a place name", async () => {
    const { directCard } = await import("./direct");
    for (const reply of ["Si", "SI", "sì!", "ok", "Yes", "ja"]) expect(await directCard(reply, "it")).toBeNull();
  });

  it("opens a card only when every word is a whole word of the name", async () => {
    const { namesPlace } = await import("./direct");
    expect(namesPlace("Teatro Antico", "Teatro Antico di Taormina")).toBe(true);
    expect(namesPlace("gustare", "Gustare")).toBe(true);
    expect(namesPlace("Si", "Siracusa e la Necropoli di Pantalica")).toBe(false);
    expect(namesPlace("voglio mangiare", "Gustare")).toBe(false);
  });
});
