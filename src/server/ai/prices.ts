import { AI_CONFIG } from "@/config/ai";
import type { AiUsage } from "./provider";

// USD per million tokens, from the official Anthropic pricing page
// (https://platform.claude.com/docs/en/about-claude/pricing), checked 2026-12-08.
// cacheWrite is the 5-minute write price (1.25x input), which is what
// `cache_control: { type: "ephemeral" }` uses.
export type ModelPrice = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export const PRICES_USD_PER_MTOK = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": {
    input: 2,
    output: 10,
    cacheRead: 0.1,
    cacheWrite: 2.5,
  },
  // Haiku 5.5: prompts up to 100,000 tokens. Longer prompts use LONG_PROMPT below.
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite: 0.125,
  },
} as const satisfies Record<string, ModelPrice>;

// Haiku 5.5 only: a request whose prompt (input + cache reads + cache writes) is over
// 100,000 tokens is billed at these higher prices.
const LONG_PROMPT_TOKENS = 100_000;
const HAIKU_LONG_PROMPT: ModelPrice = {
  input: 0.5,
  output: 2.5,
  cacheRead: 0.05,
  cacheWrite: 0.625,
};

/** True when `costEur` can price this model. Check it before a paid call, not after. */
export function isPricedModel(model: string): boolean {
  return Object.hasOwn(PRICES_USD_PER_MTOK, model);
}

function priceFor(model: string, usage: AiUsage): ModelPrice {
  const table: Record<string, ModelPrice> = PRICES_USD_PER_MTOK;
  const price = isPricedModel(model) ? table[model] : undefined;
  if (!price) throw new Error(`No price configured for model ${model}`);
  const prompt =
    usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  if (model === "claude-haiku-5-5" && prompt > LONG_PROMPT_TOKENS) {
    return HAIKU_LONG_PROMPT;
  }
  return price;
}

/** Cost of one call (or the sum of several) in EUR. Throws for a model without a price. */
export function costEur(model: string, usage: AiUsage): number {
  const price = priceFor(model, usage);
  const usd =
    (usage.inputTokens * price.input +
      usage.outputTokens * price.output +
      usage.cacheReadTokens * price.cacheRead +
      usage.cacheWriteTokens * price.cacheWrite) /
    1_000_000;
  return usd * AI_CONFIG.usdToEur;
}
