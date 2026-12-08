import { AiInvalidOutputError } from "./errors";
import { costEur } from "./prices";
import type { AiGenerateArgs, AiProvider, AiUsage } from "./provider";

function add(a: AiUsage, b: AiUsage): AiUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  };
}

const ZERO: AiUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

/**
 * One structured call with at most `retries` (default 1) retry, only after an invalid
 * output. Refusals and unavailability are never retried. Usage and cost are summed over
 * every attempt, including the failed ones: a failed attempt still costs money, and the
 * final AiInvalidOutputError carries that sum so the caller can still meter it.
 */
export async function runStructured<T>(
  provider: AiProvider,
  args: AiGenerateArgs<T>,
  opts: { retries?: 0 | 1 } = {},
): Promise<{ output: T; usage: AiUsage; costEur: number }> {
  const retries = opts.retries ?? 1;
  let spent = ZERO;
  for (let attempt = 0; ; attempt += 1) {
    try {
      const result = await provider.generate(args);
      const usage = add(spent, result.usage);
      return {
        output: result.output,
        usage,
        costEur: costEur(args.model, usage),
      };
    } catch (error) {
      if (!(error instanceof AiInvalidOutputError)) throw error;
      spent = add(spent, error.usage);
      if (attempt >= retries) throw new AiInvalidOutputError(spent);
    }
  }
}
