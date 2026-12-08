import { z } from "zod";
import type { CityCode } from "@/config/cities";
import type { QuotaRefusal } from "@/server/quota/types";

export const CHECK_PHOTO_TYPES = [
  "menu",
  "receipt",
  "taxi_quote",
  "price_tag",
  "tour_ticket",
  "street_offer",
  "unsupported",
  "unreadable",
] as const;

/** Fully supported photo types; every other readable type is "beta" (confidence ≤ low). */
export const FULL_SUPPORT_TYPES = ["menu", "receipt", "taxi_quote"] as const;

export const VERDICTS = ["green", "yellow", "red"] as const;
export const CONFIDENCES = ["high", "medium", "low"] as const;

export type Verdict = (typeof VERDICTS)[number];
export type Confidence = (typeof CONFIDENCES)[number];
export type CheckPhotoType = (typeof CHECK_PHOTO_TYPES)[number];

/**
 * What the model returns (structured output). `aiRangeEur` is `{ min, max }`, not a
 * tuple: tuples become `prefixItems` in JSON Schema, which structured outputs do not
 * support (the SDK's `zodOutputFormat` throws on them); the service maps it to the
 * `[min, max]` of `CheckResult.rangeEur`.
 */
export const CheckAiOutput = z.object({
  photoType: z.enum(CHECK_PHOTO_TYPES),
  currency: z.string(),
  verdict: z.enum(VERDICTS),
  confidence: z.enum(CONFIDENCES),
  items: z
    .array(
      z.object({
        name: z.string(),
        askedAmount: z.number(),
        refKey: z.string().nullable(),
        aiRangeEur: z.object({ min: z.number(), max: z.number() }).nullable(),
      }),
    )
    .max(20),
  hiddenCosts: z.array(z.string()).max(6),
  instead: z.string(),
  scams: z.array(z.string()).max(3),
  suspiciousText: z.boolean(),
});
export type CheckAiOutput = z.infer<typeof CheckAiOutput>;

export type CheckResultItem = {
  name: string;
  askedEur: number;
  rangeEur: [number, number];
  /** True when the range comes from the curated city dataset, false for an AI estimate. */
  fromDataset: boolean;
};

export type CheckResult = {
  requestId: string;
  verdict: Verdict;
  confidence: Confidence;
  /** The photo type is not fully supported (confidence is capped at low). */
  beta: boolean;
  items: CheckResultItem[];
  hiddenCosts: string[];
  instead: string;
  scams: string[];
  /** € potentially saved, computed by server code (0 on green). */
  savedEur: number;
  city: CityCode;
  /**
   * Present when the photo's prices were not in EUR. Machine-readable, the UI words it:
   * - `fx:<CUR>:<YYYY-MM-DD>`: amounts converted at the ECB rate of that date;
   * - `fx_unknown:<CUR>`: no rate for that currency, so no item is listed or counted in
   *   the savings (the verdict, hidden costs and tips are kept).
   */
  fxNote?: string;
};

export type CheckError =
  QuotaRefusal | "unsupported" | "unreadable" | "bad_image" | "ai_failed";
