/**
 * Public API prices, used to estimate what each call costs.
 * OpenAI: US dollars per million tokens (standard tier). Check
 * https://openai.com/api/pricing when changing model and update here.
 * ElevenLabs: credits per character by model; euros come from the plan
 * set in the backoffice ("Costi AI").
 */

type TokenPrice = { input: number; cached: number; output: number };

export const OPENAI_PRICES: Record<string, TokenPrice> = {
  "gpt-4.1": { input: 2, cached: 0.5, output: 8 },
  "gpt-4.1-mini": { input: 0.4, cached: 0.1, output: 1.6 },
  "gpt-4.1-nano": { input: 0.1, cached: 0.025, output: 0.4 },
  "gpt-4o": { input: 2.5, cached: 1.25, output: 10 },
  "gpt-4o-mini": { input: 0.15, cached: 0.075, output: 0.6 },
  // Third-party price lists (Dec 2026); cached rate assumed at a quarter of input.
  "gpt-6-luna": { input: 0.1, cached: 0.025, output: 0.5 },
};

/** Price of a model, matching dated snapshots ("gpt-4.1-mini-2025-04-14") to their family. */
export function openAiPrice(model: string): TokenPrice | undefined {
  const name = model.toLowerCase();
  const family = Object.keys(OPENAI_PRICES).sort((a, b) => b.length - a.length).find((key) => name === key || name.startsWith(`${key}-`));
  return family ? OPENAI_PRICES[family] : undefined;
}

export type TokenUsage = { input: number; cached: number; output: number };

/** Dollars for one call. `input` includes the cached tokens, as OpenAI reports it. Unknown models are priced like gpt-4.1-mini. */
export function openAiCostUsd(model: string, usage: TokenUsage): number {
  const price = openAiPrice(model) ?? OPENAI_PRICES["gpt-4.1-mini"]!;
  const fresh = Math.max(0, usage.input - usage.cached);
  return (fresh * price.input + usage.cached * price.cached + usage.output * price.output) / 1_000_000;
}

/** Flash and Turbo models cost half a credit per character; the others one. */
export function elevenLabsCredits(model: string, characters: number): number {
  return /flash|turbo/i.test(model) ? characters * 0.5 : characters;
}

export type AiCostSettings = {
  usdToEur: number;
  elevenMonthlyEur: number;
  elevenIncludedCredits: number;
  elevenExtraEurPer1k: number;
  /** Day of the month the ElevenLabs plan renews (its credits reset). */
  elevenRenewalDay: number;
};

export const DEFAULT_AI_COST_SETTINGS: AiCostSettings = {
  usdToEur: 0.86,
  elevenMonthlyEur: 0,
  elevenIncludedCredits: 0,
  elevenExtraEurPer1k: 0,
  elevenRenewalDay: 1,
};

/** Euros for the ElevenLabs credits used in one billing period: the plan fee plus any credits beyond it. */
export function elevenLabsPeriodEur(credits: number, s: AiCostSettings): { fee: number; extra: number; total: number } {
  const over = Math.max(0, credits - s.elevenIncludedCredits);
  const extra = (over / 1000) * s.elevenExtraEurPer1k;
  return { fee: s.elevenMonthlyEur, extra, total: s.elevenMonthlyEur + extra };
}
