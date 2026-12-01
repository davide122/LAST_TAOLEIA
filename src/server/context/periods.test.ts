import { describe, expect, it } from "vitest";
import { formatEventTime, periodWindow, romeTime } from "./periods";

const iso = (d: Date) => d.toISOString();

describe("Rome time windows", () => {
  it("resolves local midnight in winter (UTC+1) and summer (UTC+2)", () => {
    expect(iso(romeTime(new Date("2026-01-15T12:00:00Z"), 0, 0))).toBe("2026-01-14T23:00:00.000Z");
    expect(iso(romeTime(new Date("2026-07-15T12:00:00Z"), 0, 0))).toBe("2026-07-14T22:00:00.000Z");
  });

  it("handles the night clocks go forward (29 March 2026)", () => {
    // 18:00 on 29 March is already summer time in Rome: 16:00 UTC.
    expect(iso(romeTime(new Date("2026-03-29T08:00:00Z"), 0, 18))).toBe("2026-03-29T16:00:00.000Z");
  });

  it("'tonight' before 18:00 starts at 18:00 and ends at 03:00 next day", () => {
    const w = periodWindow("tonight", new Date("2026-07-15T10:00:00Z")); // 12:00 in Rome
    expect(iso(w.from)).toBe("2026-07-15T16:00:00.000Z");
    expect(iso(w.to)).toBe("2026-07-16T01:00:00.000Z");
  });

  it("'tomorrow' is the whole next local day", () => {
    const w = periodWindow("tomorrow", new Date("2026-07-15T21:30:00Z")); // 23:30 Wednesday in Rome
    expect(iso(w.from)).toBe("2026-07-15T22:00:00.000Z");
    expect(iso(w.to)).toBe("2026-07-16T22:00:00.000Z");
  });

  it("'weekend' on a Wednesday runs from Friday 18:00 to Monday 00:00", () => {
    const w = periodWindow("weekend", new Date("2026-07-15T10:00:00Z")); // Wednesday
    expect(iso(w.from)).toBe("2026-07-17T16:00:00.000Z");
    expect(iso(w.to)).toBe("2026-07-19T22:00:00.000Z");
  });

  it("formats times in the visitor's language, Rome time", () => {
    expect(formatEventTime("2026-07-18T19:30:00Z", "it")).toMatch(/sabato 18 luglio.*21:30/);
  });
});
