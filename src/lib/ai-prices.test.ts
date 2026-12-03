import { describe, expect, it } from "vitest";
import { elevenLabsCredits, elevenLabsPeriodEur, openAiCostUsd, openAiPrice, DEFAULT_AI_COST_SETTINGS } from "./ai-prices";

describe("AI prices", () => {
  it("prices dated snapshots like their family and discounts cached input", () => {
    expect(openAiPrice("gpt-4.1-mini-2025-04-14")).toEqual(openAiPrice("gpt-4.1-mini"));
    expect(openAiPrice("gpt-4.1-2025-04-14")?.input).toBe(2);
    // 1M input of which 400k cached + 100k output on gpt-4.1-mini: 0.6×0.40 + 0.4×0.10 + 0.1×1.60
    expect(openAiCostUsd("gpt-4.1-mini", { input: 1_000_000, cached: 400_000, output: 100_000 })).toBeCloseTo(0.44, 6);
  });
  it("counts half a credit per character on flash voices", () => {
    expect(elevenLabsCredits("eleven_flash_v2_5", 200)).toBe(100);
    expect(elevenLabsCredits("eleven_multilingual_v2", 200)).toBe(200);
  });
  it("adds extra credits beyond the plan to the monthly fee", () => {
    const plan = { ...DEFAULT_AI_COST_SETTINGS, elevenMonthlyEur: 20, elevenIncludedCredits: 100_000, elevenExtraEurPer1k: 0.3 };
    expect(elevenLabsPeriodEur(80_000, plan)).toEqual({ fee: 20, extra: 0, total: 20 });
    expect(elevenLabsPeriodEur(110_000, plan).total).toBeCloseTo(23, 6);
  });
});
