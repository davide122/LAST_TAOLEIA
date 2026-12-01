import { describe, expect, it } from "vitest";
import { sponsorshipWeight } from "./score";

const today = "2024-02-29";

function payment(amount_cents: number, period_start = "2024-02-01", period_end = "2024-02-29") {
  return { amount_cents, period_start, period_end };
}

describe("sponsorshipWeight", () => {
  it("is zero without payments", () => {
    expect(sponsorshipWeight([], today)).toBe(0);
  });

  it("ignores expired payments", () => {
    expect(sponsorshipWeight([payment(30_000, "2024-01-01", "2024-02-28")], today)).toBe(0);
  });

  it("ignores future coverage", () => {
    expect(sponsorshipWeight([payment(30_000, "2024-03-01", "2024-03-31")], today)).toBe(0);
  });

  it("is capped at one for €300 per month or more", () => {
    expect(sponsorshipWeight([payment(30_000)], today)).toBe(1);
    expect(sponsorshipWeight([payment(300_000)], today)).toBe(1);
  });

  it("grows monotonically with monthly spend, with diminishing returns", () => {
    const [low, medium, high] = [3_000, 6_000, 9_000].map((cents) => sponsorshipWeight([payment(cents)], today));
    expect(low!).toBeLessThan(medium!);
    expect(medium!).toBeLessThan(high!);
    expect(high! - medium!).toBeLessThan(medium! - low!);
  });

  it("prorates coverage and sums monthly amounts before taking the square root", () => {
    const twoMonths = payment(12_000, "2024-02-01", "2024-03-31");
    const oneDay = payment(100, today, today);
    // 120 EUR over two months = 60 EUR/month; the one-day 1 EUR counts over a full month (1 EUR/month).
    expect(sponsorshipWeight([twoMonths, oneDay], today)).toBeCloseTo(Math.sqrt(6_100 / 30_000));
  });

  it("never inflates a short period into a large monthly rate", () => {
    const oneDay = [{ amount_cents: 1_000, period_start: "2026-06-10", period_end: "2026-06-10" }];
    expect(sponsorshipWeight(oneDay, "2026-06-10")).toBeLessThan(0.2);
  });
});
