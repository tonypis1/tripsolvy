import { AI_CONFIG } from "@/config/ai";
import { hasPriceRef, type CityCode } from "@/config/cities";
import type { Locale } from "@/i18n/routing";
import { AiInvalidOutputError, AiUnavailableError } from "@/server/ai/errors";
import { costEur, isPricedModel } from "@/server/ai/prices";
import { loadPrompt } from "@/server/ai/prompts";
import type { AiContent, AiProvider, AiUsage } from "@/server/ai/provider";
import { runStructured } from "@/server/ai/run";
import type { Actor } from "@/server/auth/types";
import { photos } from "@/server/db/schema";
import { logError } from "@/server/log";
import { photoKey, type PhotoStore } from "@/server/photos/store";
import { toEur } from "@/server/pricing-ref/fx";
import { getCityRef } from "@/server/pricing-ref/load";
import type { CityRef } from "@/server/pricing-ref/schema";
import { reserve, settle } from "@/server/quota/reserve";
import type { QuotaDeps, RequestRecord } from "@/server/quota/types";
import { applyCaps } from "./caps";
import { sniffImage, type ImageMediaType } from "./image";
import { potentialSavings } from "./savings";
import {
  CheckAiOutput,
  type CheckError,
  type CheckResult,
  type CheckResultItem,
} from "./schema";

export type CheckInput = {
  actor: Actor;
  city: CityCode;
  image: Uint8Array;
  /** Optional user note (≤ 140 chars, checked by the route). Untrusted; never stored. */
  context?: string;
  /** The per-photo opt-in. Honoured only when `deps.photos` is set. */
  savePhoto: boolean;
  locale: Locale;
};

export type CheckDeps = {
  quota: QuotaDeps;
  ai: AiProvider;
  /** Null when the photo opt-in is disabled: the photo is then never written anywhere. */
  photos: PhotoStore | null;
  /** Records real AI spend against the monthly budget (`addSpend`). */
  addSpend: (eur: number) => Promise<unknown>;
  /** Defaults to `AI_CONFIG.checkModel`. */
  model?: string;
  /** Aborts the AI call (route deadline / client gone). */
  signal?: AbortSignal;
};

export type CheckOutcome =
  | { ok: true; result: CheckResult }
  | { ok: false; error: CheckError; passCity?: CityCode };

export const PROMPT_VERSION = 1;
// Generous: the output is small, but adaptive thinking at medium effort shares the budget.
export const MAX_TOKENS = 16_000;

const round2 = (n: number) => Math.round(n * 100) / 100;

export function datasetFor(city: CityCode): CityRef | null {
  return hasPriceRef(city) ? getCityRef(city) : null;
}

/** Trusted context for the user turn: app-provided facts, never user or photo text. */
function trustedContext(
  city: CityCode,
  locale: Locale,
  ref: CityRef | null,
): string {
  const lines = [
    "Trusted context from the app (not from the photo or the user):",
    `- UI locale: ${locale}`,
    `- City: ${city}`,
  ];
  if (!ref) {
    lines.push(
      "- Reference dataset: none for this city. Set every refKey to null and estimate aiRangeEur.",
    );
    return lines.join("\n");
  }
  lines.push(
    "- Reference dataset (typical price ranges in EUR). Use only these keys for refKey:",
    ...ref.items.map(
      (item) =>
        `  - ${item.key}: ${item.label[locale]} (per ${item.unit}) ${item.minEur}-${item.maxEur} EUR`,
    ),
  );
  const airports = Object.entries(ref.taxi.airportFlatEur ?? {})
    .map(([key, eur]) => `${key} ${eur} EUR`)
    .join(", ");
  // Unmodelled night/holiday tariffs are said to be missing, never written as 0 EUR:
  // a legitimate night fare must not read as overpriced (prompt rule 5).
  const night =
    ref.taxi.nightSurchargeEur === null
      ? "night and holiday tariffs and supplements are NOT listed (not modelled for this city)"
      : `night surcharge ${ref.taxi.nightSurchargeEur} EUR; other supplements (holiday, luggage, booking) are NOT listed`;
  lines.push(
    `- Licensed taxi tariff (daytime): flag fall ${ref.taxi.flagFallEur} EUR, ${ref.taxi.perKmEur} EUR per km; ${night}` +
      (airports ? `; airport flat fares: ${airports}` : ""),
  );
  return lines.join("\n");
}

export function buildContent(
  input: Pick<CheckInput, "city" | "locale" | "image" | "context">,
  mediaType: ImageMediaType,
  ref: CityRef | null,
): AiContent[] {
  const content: AiContent[] = [
    { type: "text", text: trustedContext(input.city, input.locale, ref) },
    {
      type: "image",
      mediaType,
      base64: Buffer.from(input.image).toString("base64"),
    },
  ];
  const note = input.context?.trim();
  if (note) content.push({ type: "text", text: note, untrusted: true });
  return content;
}

/**
 * Share of the model's items whose `refKey` is a key of the city dataset (1 when there
 * are no items). Feeds `applyCaps`; the eval grader uses it too, to score what users see.
 */
export function matchedRatioFor(
  out: CheckAiOutput,
  ref: CityRef | null,
): number {
  const keys = new Set((ref?.items ?? []).map((item) => item.key));
  const matched = out.items.filter(
    (item) => item.refKey !== null && keys.has(item.refKey),
  ).length;
  return out.items.length === 0 ? 1 : matched / out.items.length;
}

/** Items with a usable typical range, the fx note and the matched ratio for the caps. */
function mapItems(
  out: CheckAiOutput,
  ref: CityRef | null,
): { items: CheckResultItem[]; matchedRatio: number; fxNote?: string } {
  const byKey = new Map((ref?.items ?? []).map((item) => [item.key, item]));
  const matchedRatio = matchedRatioFor(out, ref);

  const currency = out.currency.trim().toUpperCase();
  const probe = toEur(1, currency);
  if (!probe) {
    return { items: [], matchedRatio, fxNote: `fx_unknown:${currency}` };
  }
  const fxNote =
    currency === "EUR" ? undefined : `fx:${currency}:${probe.rateDate}`;

  const items: CheckResultItem[] = [];
  for (const item of out.items) {
    const asked = toEur(item.askedAmount, currency);
    if (!asked || !Number.isFinite(asked.eur) || asked.eur < 0) continue;
    const refItem = item.refKey !== null ? byKey.get(item.refKey) : undefined;
    let rangeEur: [number, number];
    let fromDataset: boolean;
    if (refItem) {
      rangeEur = [refItem.minEur, refItem.maxEur];
      fromDataset = true;
    } else if (item.aiRangeEur) {
      const { min, max } = item.aiRangeEur;
      if (!Number.isFinite(min) || !Number.isFinite(max)) continue;
      rangeEur = [round2(Math.min(min, max)), round2(Math.max(min, max))];
      fromDataset = false;
    } else {
      continue; // No typical range: not shown, not counted in the savings.
    }
    items.push({
      name: item.name,
      askedEur: round2(asked.eur),
      rangeEur,
      fromDataset,
    });
  }
  return { items, matchedRatio, fxNote };
}

function usageRecord(model: string, usage: AiUsage, cost: number) {
  return {
    model,
    tokensIn:
      usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
    tokensOut: usage.outputTokens,
    aiCostEur: cost,
  } satisfies RequestRecord;
}

async function recordSpend(deps: CheckDeps, eur: number): Promise<void> {
  if (eur <= 0) return;
  try {
    await deps.addSpend(eur);
  } catch (error) {
    // The verdict stands; a lost spend row is logged, never shown to the user.
    logError("check", "addSpend failed", error);
  }
}

function logAiFailure(error: unknown): void {
  const reason =
    error instanceof AiUnavailableError ? ` (${error.reason})` : "";
  logError("check", `ai call failed${reason}`, error);
}

/**
 * One Check: validate the image, reserve a credit, ask the model, apply the server caps,
 * compute the savings, settle. Order and money rules:
 * - a bad image or an unpriced model fails before anything is reserved or paid;
 * - quota refusals (budget levels included, via `quota.budgetLevel`) consume nothing;
 * - unsupported / unreadable photos and every AI failure are refunded, but what the AI
 *   actually billed still goes to the budget (an unavailable provider bills nothing);
 * - the photo is stored only with the opt-in AND a configured store, after the verdict.
 */
export async function runCheck(
  input: CheckInput,
  deps: CheckDeps,
): Promise<CheckOutcome> {
  const mediaType = sniffImage(input.image);
  if (!mediaType) return { ok: false, error: "bad_image" };

  const model = deps.model ?? AI_CONFIG.checkModel;
  if (!isPricedModel(model)) {
    logError("check", "model has no price", new Error("UnpricedModel"));
    return { ok: false, error: "ai_failed" };
  }

  // Anything that can fail without the AI runs before a credit is reserved.
  const prompt = loadPrompt("check", PROMPT_VERSION);
  const ref = datasetFor(input.city);

  const reservation = await reserve(
    input.actor,
    "check",
    input.city,
    deps.quota,
  );
  if (!reservation.ok) {
    return reservation.passCity
      ? { ok: false, error: reservation.reason, passCity: reservation.passCity }
      : { ok: false, error: reservation.reason };
  }
  const { requestId } = reservation;

  const started = Date.now();
  const inputSummary = {
    mediaType,
    imageBytes: input.image.length,
    hasNote: Boolean(input.context?.trim()),
    savePhoto: input.savePhoto,
    locale: input.locale,
  };
  // What the AI billed and whether it already reached the budget: the fallback below
  // records a known cost exactly once.
  const spend = { billed: {} as Partial<RequestRecord>, recorded: false };
  const recordOnce = async () => {
    if (spend.recorded) return;
    spend.recorded = true;
    await recordSpend(deps, spend.billed.aiCostEur ?? 0);
  };

  try {
    return await afterReserve(mediaType);
  } catch (error) {
    // An unexpected failure after the reservation (a database error in settle, a bug):
    // give the credit back and keep the paid call in the budget. settle only touches a
    // row still 'reserved', so a request that was already settled stays as it is.
    logError("check", "check failed after reserve", error);
    try {
      await settle(
        requestId,
        "failed",
        {
          inputSummary,
          result: { error: "ai_failed" },
          promptVersion: prompt.version,
          latencyMs: Date.now() - started,
          ...spend.billed,
        },
        deps.quota,
      );
    } catch (settleError) {
      logError("check", "fallback settle failed", settleError);
    }
    await recordOnce();
    return { ok: false, error: "ai_failed" };
  }

  async function afterReserve(
    mediaType: ImageMediaType,
  ): Promise<CheckOutcome> {
    let out: CheckAiOutput;
    let usage: AiUsage;
    let cost: number;
    try {
      const result = await runStructured(deps.ai, {
        model,
        effort: AI_CONFIG.checkEffort,
        system: prompt.text,
        content: buildContent(input, mediaType, ref),
        schema: CheckAiOutput,
        maxTokens: MAX_TOKENS,
        signal: deps.signal,
      });
      out = result.output;
      usage = result.usage;
      cost = result.costEur;
      spend.billed = usageRecord(model, usage, cost);
    } catch (error) {
      logAiFailure(error);
      const billed: Partial<RequestRecord> =
        error instanceof AiInvalidOutputError
          ? usageRecord(model, error.usage, costEur(model, error.usage))
          : {};
      spend.billed = billed;
      await settle(
        requestId,
        "refunded",
        {
          inputSummary,
          result: { error: "ai_failed" },
          promptVersion: prompt.version,
          latencyMs: Date.now() - started,
          ...billed,
        },
        deps.quota,
      );
      await recordOnce();
      return { ok: false, error: "ai_failed" };
    }

    const record = {
      inputSummary: { ...inputSummary, photoType: out.photoType },
      promptVersion: prompt.version,
      latencyMs: Date.now() - started,
      ...spend.billed,
    } satisfies RequestRecord;

    if (out.photoType === "unsupported" || out.photoType === "unreadable") {
      await settle(
        requestId,
        "refunded",
        { ...record, result: { error: out.photoType } },
        deps.quota,
      );
      await recordOnce();
      return { ok: false, error: out.photoType };
    }

    const { items, matchedRatio, fxNote } = mapItems(out, ref);
    const { confidence, beta } = applyCaps(out, input.city, matchedRatio);
    const result: CheckResult = {
      requestId,
      verdict: out.verdict,
      confidence,
      beta,
      items,
      hiddenCosts: out.hiddenCosts,
      instead: out.instead,
      scams: out.scams,
      savedEur: potentialSavings(
        out.verdict,
        items.map((item) => ({ asked: item.askedEur, range: item.rangeEur })),
      ),
      city: input.city,
      ...(fxNote ? { fxNote } : {}),
    };

    await settle(
      requestId,
      "completed",
      {
        ...record,
        result: {
          ...result,
          photoType: out.photoType,
          suspiciousText: out.suspiciousText,
        },
      },
      deps.quota,
    );
    await recordOnce();

    if (input.savePhoto && deps.photos) {
      await savePhoto(deps, requestId, input.image, mediaType);
    }
    return { ok: true, result };
  }
}

/** Stores an opted-in photo. A failure is logged and never fails the verdict. */
async function savePhoto(
  deps: CheckDeps,
  requestId: string,
  bytes: Uint8Array,
  mediaType: ImageMediaType,
): Promise<void> {
  if (!deps.photos) return;
  try {
    const { storageKey } = await deps.photos.save({
      key: photoKey(requestId, mediaType),
      bytes,
      mediaType,
    });
    await deps.quota.db.insert(photos).values({ requestId, storageKey });
  } catch (error) {
    logError("check", "photo opt-in save failed", error);
  }
}
