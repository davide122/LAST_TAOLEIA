import { describe, expect, it } from "vitest";
import { parseEuroCents, planByLabel, planPeriodEnd, PLANS } from "./plans";

describe("plans", () => {
  it("finds a plan by label or id, case-insensitively", () => {
    expect(planByLabel("plus")?.label).toBe("Plus");
    expect(planByLabel(" QR Hotel ")?.id).toBe("qr_hotel");
    expect(planByLabel("premium")).toBeUndefined();
  });
  it("covers the season or the year from the start date", () => {
    expect(planPeriodEnd("2027-04-01", 7)).toBe("2027-10-31");
    expect(planPeriodEnd("2026-12-03", 12)).toBe("2027-12-02");
    expect(planPeriodEnd("2027-01-31", 1)).toBe("2027-02-27");
  });
  it("parses Italian amounts", () => {
    expect(parseEuroCents("332,50")).toBe(33250);
    expect(parseEuroCents("340")).toBe(34000);
    expect(parseEuroCents("abc")).toBeNull();
  });
  it("keeps season plans consistent with their monthly quotes", () => {
    expect(PLANS.find((p) => p.id === "plus")!.listCents).toBe(95_00 * 7);
    expect(PLANS.find((p) => p.id === "partner")!.listCents).toBe(275_00 * 7);
  });
});
