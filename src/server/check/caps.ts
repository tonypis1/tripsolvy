import { hasPriceRef, type CityCode } from "@/config/cities";
import {
  CONFIDENCES,
  FULL_SUPPORT_TYPES,
  type CheckAiOutput,
  type Confidence,
} from "./schema";

function lower(confidence: Confidence): Confidence {
  const i = CONFIDENCES.indexOf(confidence);
  return CONFIDENCES[Math.min(i + 1, CONFIDENCES.length - 1)] ?? "low";
}

/**
 * Server-side confidence caps (design §9), applied over whatever the model said:
 * - a photo type without full support (anything but menu, receipt, taxi quote) is
 *   "beta" and capped at `low`;
 * - a city without a curated dataset (`other`, and launch cities listed in
 *   `CITIES_WITHOUT_PRICE_REF`, such as Colmar) is capped at `low`;
 * - items without a reference value (`matchedRatio` < 1: not every item matched a key of
 *   the city dataset) lower the confidence by one level.
 */
export function applyCaps(
  out: CheckAiOutput,
  city: CityCode,
  matchedRatio: number,
): { confidence: Confidence; beta: boolean } {
  const beta = !(FULL_SUPPORT_TYPES as readonly string[]).includes(
    out.photoType,
  );
  if (beta || !hasPriceRef(city)) return { confidence: "low", beta };
  const confidence = matchedRatio < 1 ? lower(out.confidence) : out.confidence;
  return { confidence, beta };
}
