import { describe, expect, it } from "vitest";
import { cleanQuery, compareActivityRank, detectTopic, latLngFromMapsUrl, looksLikeEntity, scoreActivity, sponsorshipBonus, stripCommonPrefix, tokenize } from "./text";

describe("query cleaning", () => {
  it("strips LIKE wildcards so users cannot widen the search", () => {
    expect(cleanQuery("  isola%_bella  ")).toBe("isola bella");
  });
  it("drops stopwords and short tokens, ignoring accents", () => {
    expect(tokenize("Dov'è il Teatro Antico di Taormina?")).toEqual(["teatro", "antico", "taormina"]);
  });
  it("removes business prefixes", () => {
    expect(stripCommonPrefix("Ristorante Le Naumachie")).toBe("Le Naumachie");
  });
  it("tells names from requests", () => {
    expect(looksLikeEntity("Isola Bella", tokenize("Isola Bella"))).toBe(true);
    expect(looksLikeEntity("parlami di isola bella", tokenize("parlami di isola bella"))).toBe(false);
  });
});

describe("topic detection", () => {
  it("recognises broad topics in several languages", () => {
    expect(detectTopic(["musei"])).toBe("museums");
    expect(detectTopic(["beaches"])).toBe("beaches");
    expect(detectTopic(["ristorante"])).toBeNull();
  });
});

describe("scoring", () => {
  const a = { name: "Teatro Antico di Taormina", description: "Il teatro greco", category: "Siti storici" };
  const b = { name: "Bar Teatro", description: null, category: "Bar" };
  it("ranks the exact name highest", () => {
    const q = "Teatro Antico di Taormina";
    expect(scoreActivity(a, q, tokenize(q))).toBeGreaterThan(scoreActivity(b, q, tokenize(q)) + 100);
  });

  it("keeps an exact name ahead of a partial name with full sponsorship", () => {
    const q = "Teatro Antico";
    const exact = { ...a, name: q };
    const ranks = [a, exact].map((venue, i) => {
      const relevance = scoreActivity(venue, q, tokenize(q));
      return { venue, relevance, bonus: sponsorshipBonus(relevance, 70, i === 0 ? 1 : 0) };
    });
    expect(ranks.sort(compareActivityRank)[0]?.venue).toBe(exact);
  });

  it("uses at most ten percent of the threshold to break a tie among eligible places", () => {
    const sponsored = { relevance: 70, bonus: sponsorshipBonus(70, 70, 1) };
    expect(sponsorshipBonus(69, 70, 1)).toBe(0);
    expect(sponsored.bonus).toBe(7);
    expect(compareActivityRank(sponsored, { relevance: 70, bonus: 0 })).toBeLessThan(0);
    expect(compareActivityRank(sponsored, { relevance: 71, bonus: 0 })).toBeGreaterThan(0);
  });
});

describe("Google Maps coordinates", () => {
  it.each([
    ["https://www.google.com/maps/place/X/@37.8516,15.2853,17z", [37.8516, 15.2853]],
    ["https://maps.google.com/?q=37.85,15.28", [37.85, 15.28]],
    ["https://www.google.com/maps/place/X/data=!3d37.8501!4d15.2901", [37.8501, 15.2901]],
  ])("parses %s", (url, expected) => {
    expect(latLngFromMapsUrl(url)).toEqual(expected);
  });
  it("returns null when there are no coordinates", () => {
    expect(latLngFromMapsUrl("https://goo.gl/maps/abc")).toBeNull();
  });
});

describe("pin versus camera", () => {
  it("prefers the place pin (!3d!4d) over the camera position (@)", () => {
    expect(latLngFromMapsUrl("https://www.google.it/maps/place/X/@37.80,15.20,17z/data=!3d37.8521!4d15.2859")).toEqual([37.8521, 15.2859]);
  });
});

describe("Italian singular and plural", () => {
  it("scores a place named in the singular for a plural request", async () => {
    const { scoreActivity } = await import("./text");
    const card = { name: "Il Mito di Taormina", description: "Una leggenda antica", category: null };
    expect(scoreActivity(card, "miti e leggende", ["miti", "leggende"])).toBeGreaterThan(25);
    expect(scoreActivity(card, "limiti", ["limiti"])).toBe(0);
  });
});

describe("category labels", () => {
  it("finds an editorial card filed under the requested label", async () => {
    const { scoreActivity } = await import("./text");
    const card = { name: "Il Mito di Taormina", description: null, category: "Itinerari Storici, Ispirazione, Miti e Leggende" };
    expect(scoreActivity(card, "miti e leggende", ["miti", "leggende"])).toBeGreaterThanOrEqual(70);
    expect(scoreActivity(card, "leggende", ["leggende"])).toBeGreaterThanOrEqual(70);
  });
});
