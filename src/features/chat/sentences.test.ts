import { describe, expect, it } from "vitest";
import { takeSentences } from "./sentences";

describe("takeSentences", () => {
  it("waits until a sentence is complete", () => {
    expect(takeSentences("Il Teatro Antico è uno dei luoghi")).toEqual({ ready: "", consumed: 0 });
  });

  it("releases the first complete sentence as soon as the next one starts", () => {
    const text = "Il Teatro Antico domina la baia di Naxos. Al tramonto";
    const r = takeSentences(text);
    expect(r.ready).toBe("Il Teatro Antico domina la baia di Naxos.");
    expect(text.slice(r.consumed).trim()).toBe("Al tramonto");
  });

  it("keeps very short sentences with the next one", () => {
    const r = takeSentences("Certo! Ti consiglio la spiaggia di Isola Bella. Poi");
    expect(r.ready).toBe("Certo! Ti consiglio la spiaggia di Isola Bella.");
  });

  it("does not cut inside numbers or before the following text arrives", () => {
    expect(takeSentences("Il biglietto costa 10.50 euro e il museo").ready).toBe("");
    expect(takeSentences("Il museo apre alle nove del mattino.").ready).toBe("");
  });
});
