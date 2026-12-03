import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: () => { throw new Error("outside a request"); } }));

beforeAll(() => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
});

describe("AI costs", () => {
  it("starts the ElevenLabs period on the renewal day", async () => {
    const { billingPeriodStart } = await import("./costs");
    expect(billingPeriodStart("2026-12-03", 1)).toBe("2026-12-01");
    expect(billingPeriodStart("2026-12-03", 15)).toBe("2026-11-15");
    expect(billingPeriodStart("2027-01-10", 20)).toBe("2026-12-20");
  });

  it("records calls and turns them into a monthly report in euros", async () => {
    const { query } = await import("../db");
    const { recordOpenAi, recordElevenLabs } = await import("../usage");
    const { getCostReport, setAiCostSettings } = await import("./costs");
    const { dateInRome } = await import("../sponsorship/dates");
    await query("DELETE FROM ai_usage");
    await setAiCostSettings({ usdToEur: 0.9, elevenMonthlyEur: 22, elevenIncludedCredits: 100_000, elevenExtraEurPer1k: 0.3, elevenRenewalDay: 1 });

    recordOpenAi("chat", "gpt-4.1-mini", { input_tokens: 1_000_000, output_tokens: 0, input_tokens_details: { cached_tokens: 0 } });
    recordOpenAi("chat", "gpt-4.1-mini", null); // nothing to record
    recordElevenLabs("voce", "eleven_flash_v2_5", 2000);
    await vi.waitFor(async () => expect(await query("SELECT 1 FROM ai_usage")).toHaveLength(2));

    const report = await getCostReport(dateInRome());
    expect(report.openAi.eur).toBeCloseTo(0.36, 6); // 0.40 $ × 0.9
    expect(report.elevenLabs).toMatchObject({ credits: 1000, characters: 2000, included: 100_000, fee: 22, extra: 0 });
    expect(report.monthTotalEur).toBeCloseTo(22.36, 6);
    expect(report.features.map((f) => f.feature).sort()).toEqual(["chat", "voce"]);
    expect(report.days).toHaveLength(30);
    expect(report.days.at(-1)!.openAiEur).toBeCloseTo(0.36, 6);
  });
});
