import "server-only";
import { serverEnv } from "@/env/server";
import { getAiProvider } from "@/server/ai/provider";
import { activeAuthMode } from "@/server/auth/mode";
import { spendRecorder } from "@/server/budget/runtime";
import { getPlacesProvider } from "@/server/places/provider";
import { getQuotaDeps } from "@/server/quota/runtime";
import { getWeatherProvider } from "@/server/weather/provider";
import { selectNowProvider } from "./ai-scripts";
import type { NowDeps } from "./service";

/** Production wiring of `runNow` for one request. */
export async function getNowDeps(opts: {
  scriptHeader: string | null;
  signal: AbortSignal;
}): Promise<NowDeps> {
  const quota = await getQuotaDeps();
  return {
    quota,
    ai: selectNowProvider({
      authMode: activeAuthMode(serverEnv),
      onVercel: Boolean(serverEnv.VERCEL || serverEnv.VERCEL_ENV),
      scriptHeader: opts.scriptHeader,
      fallback: getAiProvider,
    }),
    places: getPlacesProvider(),
    weather: getWeatherProvider(),
    addSpend: spendRecorder(quota.db),
    signal: opts.signal,
  };
}
