import { selectScriptedProvider } from "@/server/ai/fake";
import type { AiProvider } from "@/server/ai/provider";
import type { NowAiOutput } from "./schema";

const TRATTORIA = "osm:node:9100001";
const BURGER = "osm:node:9100003";
const TASCA = "osm:way:9100004";
const BAR = "osm:node:9100005";
const PUB = "osm:node:9100006";
const VIEWPOINT = "osm:node:9100009";

/**
 * Named fake outputs for offline e2e runs, selected by the `x-test-ai-script` header
 * (`TEST_AI_SCRIPT_HEADER`) with the fake places (`FAKE_PLACES`) around any point at
 * normal energy:
 * - `now_ok` (intent eat): primary, plan B and one spin;
 * - `now_spins` (intent surprise): primary, plan B and three spins;
 * - `now_unknown_ids`: a primary that is not a candidate, so the request fails
 *   (`ai_failed`) after the retry.
 * Every entry must stay valid for `NowAiOutput` (unit-tested). Texts are in Italian, the
 * locale of the e2e card test.
 */
export const NOW_AI_SCRIPTS: Readonly<Record<string, NowAiOutput>> = {
  now_ok: {
    primaryId: TRATTORIA,
    planBId: BURGER,
    spinIds: [TASCA],
    reasons: [
      { id: TRATTORIA, text: "Cucina di casa a pochi passi, aperta a lungo." },
      { id: BURGER, text: "Veloce ed economico, aperto sempre." },
      { id: TASCA, text: "Piatti portoghesi, vale la camminata." },
    ],
    tips: [{ id: TRATTORIA, text: "Chiedi il piatto del giorno." }],
  },
  now_spins: {
    primaryId: TRATTORIA,
    planBId: BAR,
    spinIds: [VIEWPOINT, BURGER, PUB],
    reasons: [
      { id: TRATTORIA, text: "Cucina di casa a pochi passi." },
      { id: BAR, text: "Un drink tranquillo vicino." },
      { id: VIEWPOINT, text: "Vista sulla città, gratis." },
      { id: BURGER, text: "Veloce ed economico." },
      { id: PUB, text: "Atmosfera vivace." },
    ],
    tips: [{ id: VIEWPOINT, text: "Al tramonto è più bello." }],
  },
  now_unknown_ids: {
    primaryId: "osm:node:1",
    planBId: BURGER,
    spinIds: [],
    reasons: [],
    tips: [],
  },
};

/**
 * The provider for one Now request: a scripted fake for a known `x-test-ai-script`
 * value in stub mode off Vercel (answering twice, so the unknown-ID retry sees the same
 * output), otherwise `fallback()`. Same rules as `selectCheckProvider`.
 */
export function selectNowProvider(opts: {
  authMode: "off" | "clerk" | "stub";
  onVercel: boolean;
  scriptHeader: string | null;
  fallback: () => AiProvider;
}): AiProvider {
  return selectScriptedProvider({
    ...opts,
    scripts: NOW_AI_SCRIPTS,
    attempts: 2,
  });
}
