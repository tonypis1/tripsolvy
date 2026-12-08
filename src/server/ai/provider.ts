import type { z } from "zod";
import { AnthropicProvider } from "./anthropic";
import { FakeAiProvider } from "./fake";
import { serverEnv } from "@/env/server";

export type AiContent =
  | { type: "text"; text: string; untrusted?: boolean }
  | {
      type: "image";
      mediaType: "image/jpeg" | "image/png" | "image/webp";
      base64: string;
    };

export type AiUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

export type AiGenerateArgs<T> = {
  model: string;
  effort: "low" | "medium";
  /** Trusted instructions only. Text read from photos goes in `content` as untrusted. */
  system: string;
  content: AiContent[];
  schema: z.ZodType<T>;
  maxTokens: number;
  signal?: AbortSignal;
};

export interface AiProvider {
  generate<T>(
    args: AiGenerateArgs<T>,
  ): Promise<{ output: T; usage: AiUsage; model: string }>;
}

/**
 * The provider selected by AI_PROVIDER. Nothing is read at import time and no key is
 * needed to build: the Anthropic adapter throws AiUnavailableError when called without one.
 * The fake provider here has an empty script, so it fails loudly if used unscripted;
 * tests construct their own FakeAiProvider and pass it in.
 */
export function getAiProvider(): AiProvider {
  return serverEnv.AI_PROVIDER === "anthropic"
    ? new AnthropicProvider({ apiKey: serverEnv.ANTHROPIC_API_KEY })
    : new FakeAiProvider([]);
}
