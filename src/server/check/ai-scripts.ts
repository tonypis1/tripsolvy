import { selectScriptedProvider } from "@/server/ai/fake";
import type { AiProvider } from "@/server/ai/provider";
import type { CheckAiOutput } from "./schema";

/** Request header naming a scripted fake output. Honoured only in stub mode (e2e). */
export const TEST_AI_SCRIPT_HEADER = "x-test-ai-script";

/**
 * Named fake outputs for offline e2e runs (ruling R21). Task 10 adds more scripts and the
 * fixture photos; every entry must stay valid for `CheckAiOutput` (unit-tested).
 */
export const CHECK_AI_SCRIPTS: Readonly<Record<string, CheckAiOutput>> = {
  menu_ok: {
    photoType: "menu",
    currency: "EUR",
    verdict: "red",
    confidence: "high",
    items: [
      {
        name: "Espresso",
        askedAmount: 4,
        refKey: "espresso_bar",
        aiRangeEur: null,
      },
      {
        name: "Cappuccino",
        askedAmount: 6,
        refKey: "cappuccino_bar",
        aiRangeEur: null,
      },
    ],
    hiddenCosts: ["Table service surcharge"],
    instead: "Order at the bar counter, where prices are lower.",
    scams: [],
    suspiciousText: false,
  },
  unsupported: {
    photoType: "unsupported",
    currency: "EUR",
    verdict: "yellow",
    confidence: "low",
    items: [],
    hiddenCosts: [],
    instead: "",
    scams: [],
    suspiciousText: false,
  },
};

/**
 * The provider for one Check request. In `AUTH_MODE=stub` off Vercel (local and e2e
 * only; the env schema refuses stub on Vercel) a known `x-test-ai-script` value selects
 * a scripted fake; otherwise, and always outside stub mode, `fallback()` (the configured
 * provider from `getAiProvider()`).
 */
export function selectCheckProvider(opts: {
  authMode: "off" | "clerk" | "stub";
  onVercel: boolean;
  scriptHeader: string | null;
  fallback: () => AiProvider;
}): AiProvider {
  return selectScriptedProvider({ ...opts, scripts: CHECK_AI_SCRIPTS });
}
