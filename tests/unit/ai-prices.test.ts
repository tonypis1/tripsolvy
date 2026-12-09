import { describe, expect, it } from "vitest";
import { AI_CONFIG } from "@/config/ai";
import {
  costEur,
  isPricedModel,
  PRICES_USD_PER_MTOK,
} from "@/server/ai/prices";
import { loadPrompt } from "@/server/ai/prompts";

const zero = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

describe("costEur", () => {
  it("converts the table price of one million input tokens with usdToEur", () => {
    const table = PRICES_USD_PER_MTOK["claude-opus-5-5"];
    expect(
      costEur("claude-opus-5-5", { ...zero, inputTokens: 1_000_000 }),
    ).toBeCloseTo(table.input * AI_CONFIG.usdToEur, 10);
  });

  it("prices output, cache reads and cache writes separately", () => {
    const table = PRICES_USD_PER_MTOK["claude-opus-5-5"];
    expect(
      costEur("claude-opus-5-5", { ...zero, outputTokens: 1_000_000 }),
    ).toBeCloseTo(table.output * AI_CONFIG.usdToEur, 10);
    expect(
      costEur("claude-opus-5-5", { ...zero, cacheReadTokens: 1_000_000 }),
    ).toBeCloseTo(table.cacheRead * AI_CONFIG.usdToEur, 10);
    expect(
      costEur("claude-opus-5-5", { ...zero, cacheWriteTokens: 1_000_000 }),
    ).toBeCloseTo(table.cacheWrite * AI_CONFIG.usdToEur, 10);
  });

  it("uses the higher Haiku 5.5 prices for prompts over 100,000 tokens", () => {
    const short = costEur("claude-haiku-5-5", {
      ...zero,
      inputTokens: 100_000,
    });
    const long = costEur("claude-haiku-5-5", { ...zero, inputTokens: 100_001 });
    expect(long / 100_001).toBeCloseTo((short / 100_000) * 5, 10);
  });

  it("is zero for no usage and throws for an unknown model", () => {
    expect(costEur("claude-opus-5-5", zero)).toBe(0);
    expect(() => costEur("gpt-unknown", zero)).toThrow(/price/i);
  });
});

describe("loadPrompt", () => {
  it("loads check v1 with its version label", () => {
    const prompt = loadPrompt("check", 1);
    expect(prompt.version).toBe("check.v1");
    expect(prompt.text.length).toBeGreaterThan(200);
  });

  it("treats photo text as untrusted data in the real Check prompt", () => {
    const { text } = loadPrompt("check", 1);
    expect(text).toContain("untrusted_text");
    expect(text).toContain("suspiciousText");
    expect(text).not.toMatch(/tripsolvy/i);
  });

  it("throws for a prompt that does not exist", () => {
    expect(() => loadPrompt("check", 99)).toThrow();
  });
});

describe("isPricedModel", () => {
  it("is true for the configured models and false for an unknown one", () => {
    expect(isPricedModel(AI_CONFIG.checkModel)).toBe(true);
    expect(isPricedModel(AI_CONFIG.nowModel)).toBe(true);
    expect(isPricedModel("claude-unpriced-9")).toBe(false);
    expect(isPricedModel("toString")).toBe(false);
  });
});
