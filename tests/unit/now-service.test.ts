import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { eq, sql } from "drizzle-orm";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AI_CONFIG } from "@/config/ai";
import { AiUnavailableError } from "@/server/ai/errors";
import { FakeAiProvider, type FakeStep } from "@/server/ai/fake";
import { costEur } from "@/server/ai/prices";
import { loadPrompt } from "@/server/ai/prompts";
import type { AiProvider, AiUsage } from "@/server/ai/provider";
import { ensureUser } from "@/server/auth/ensure-user";
import type { Actor } from "@/server/auth/types";
import type { BudgetLevel } from "@/server/budget/levels";
import { addSpend, getBudget } from "@/server/budget/service";
import { entitlements, invites, requests, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { NOW_AI_SCRIPTS, selectNowProvider } from "@/server/now/ai-scripts";
import { markGo } from "@/server/now/go";
import {
  NOW_MINUTES_SAVED_PER_GO,
  NowAiOutput,
  NowInput,
  nowOutputFor,
} from "@/server/now/schema";
import {
  openUntilLabel,
  runNow,
  timeZoneFor,
  type NowDeps,
} from "@/server/now/service";
import { walkingMinutes } from "@/server/now/walking";
import { FAKE_PLACES, FakePlacesProvider } from "@/server/places/fake";
import { minutesUntilClose, parseOsmHours } from "@/server/places/osm-hours";
import type { PlacesProvider } from "@/server/places/types";
import { FakeWeatherProvider } from "@/server/weather/fake";
import type { WeatherProvider } from "@/server/weather/types";
import type { QuotaDeps } from "@/server/quota/types";
import {
  closeTestDb,
  createTestDb,
  grantFreeTier,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

// Lisbon is on UTC in December, so 12:00Z is 12:00 local.
const T0 = new Date("2026-12-10T12:00:00Z");
const MODEL = AI_CONFIG.nowModel;
const LISBON = { lat: 38.7223, lng: -9.1393 };
// More than 50 km from every launch city.
const ELSEWHERE = { lat: 45.07, lng: 7.69 };

const TRATTORIA = "osm:node:9100001";
const CAFE = "osm:node:9100002"; // closes in 35 min: always filtered out
const BURGER = "osm:node:9100003";
const TASCA = "osm:way:9100004";

function usage(inputTokens: number, outputTokens: number): AiUsage {
  return { inputTokens, outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0 };
}

function output(over: Partial<NowAiOutput> = {}): NowAiOutput {
  return {
    primaryId: TRATTORIA,
    planBId: BURGER,
    spinIds: [TASCA],
    reasons: [
      { id: TRATTORIA, text: "Cucina di casa a due passi." },
      { id: BURGER, text: "Veloce ed economico." },
      { id: TASCA, text: "Piatti portoghesi." },
    ],
    tips: [{ id: TRATTORIA, text: "Chiedi il piatto del giorno." }],
    ...over,
  };
}

describe("NowAiOutput", () => {
  it("compiles to a structured-output JSON schema with the SDK helper", () => {
    expect(() => zodOutputFormat(NowAiOutput)).not.toThrow();
    expect(() => zodOutputFormat(nowOutputFor([TRATTORIA]))).not.toThrow();
  });

  it("the per-request schema refuses a primary or plan B outside the candidates", () => {
    const schema = nowOutputFor([TRATTORIA, BURGER]);
    expect(schema.safeParse(output({ spinIds: [] })).success).toBe(true);
    expect(schema.safeParse(output({ primaryId: "osm:node:1" })).success).toBe(
      false,
    );
    expect(schema.safeParse(output({ planBId: "osm:node:1" })).success).toBe(
      false,
    );
    expect(schema.safeParse(output({ planBId: TRATTORIA })).success).toBe(
      false,
    );
    // Unknown spins are not a schema error: the service drops them.
    expect(schema.safeParse(output({ spinIds: ["osm:node:1"] })).success).toBe(
      true,
    );
  });

  it("caps reasons at 160 and tips at 120 characters", () => {
    const schema = nowOutputFor([TRATTORIA, BURGER]);
    const long = (n: number) => "x".repeat(n);
    expect(
      schema.safeParse(
        output({ spinIds: [], reasons: [{ id: TRATTORIA, text: long(161) }] }),
      ).success,
    ).toBe(false);
    expect(
      schema.safeParse(
        output({ spinIds: [], tips: [{ id: TRATTORIA, text: long(121) }] }),
      ).success,
    ).toBe(false);
  });
});

describe("NowInput", () => {
  it("accepts the categorical inputs and refuses out-of-range hours", () => {
    const base = {
      ...LISBON,
      budget: "2",
      energy: "normal",
      group: "solo",
      stroller: false,
      intent: "eat",
    };
    expect(NowInput.safeParse(base).success).toBe(true);
    expect(NowInput.safeParse({ ...base, hoursFree: 3 }).success).toBe(true);
    expect(NowInput.safeParse({ ...base, hoursFree: 13 }).success).toBe(false);
    expect(NowInput.safeParse({ ...base, budget: "4" }).success).toBe(false);
    expect(NowInput.safeParse({ ...base, lat: 91 }).success).toBe(false);
  });
});

describe("openUntilLabel", () => {
  const schedule = parseOsmHours("Mo-Su 08:00-23:00");
  if (schedule === null) throw new Error("schedule");
  const label = (iso: string, zone = "Europe/Rome") => {
    const now = new Date(iso);
    const minutes = minutesUntilClose(schedule, now, zone);
    if (minutes === "closed") throw new Error("closed");
    return openUntilLabel(minutes, now, zone);
  };

  it("shows the real closing minute when the clock has seconds", () => {
    // 22:00:30 in Rome (UTC+1 in December).
    expect(label("2026-12-10T21:00:30.000Z")).toBe("23:00");
    expect(label("2026-12-10T21:00:00.000Z")).toBe("23:00");
    expect(label("2026-12-10T21:59:59.500Z")).toBe("23:00");
    expect(label("2026-12-10T12:34:56.789Z", "Europe/Lisbon")).toBe("23:00");
  });
});

describe("timeZoneFor", () => {
  it("canonicalises the caller's zone name (one spelling per zone)", () => {
    expect(timeZoneFor("other", "europe/rome")).toBe("Europe/Rome");
    expect(timeZoneFor("other", "EUROPE/ROME")).toBe("Europe/Rome");
    expect(timeZoneFor("other", "Not/AZone")).toBe("UTC");
    expect(timeZoneFor("rome", "America/New_York")).toBe("Europe/Rome");
  });
});

describe("runNow (fake AI, fake places and weather, PGlite)", () => {
  let db: Db;
  let level: BudgetLevel;
  let quota: QuotaDeps;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users}, ${invites} cascade`);
    await db.execute(sql`truncate budget_state`);
    level = "ok";
    quota = {
      db,
      now: () => T0,
      budgetLevel: async () => level,
      betaEndsAt: null,
    };
  });

  async function newUser(name = "user_now", credits = true): Promise<Actor> {
    const { userId } = await ensureUser(name, "it", db);
    if (credits) await grantFreeTier(db, userId);
    return { kind: "user", userId, locale: "it", inviteRedeemed: true };
  }

  type TestDeps = NowDeps & {
    ai: FakeAiProvider;
    places: FakePlacesProvider;
    weather: FakeWeatherProvider;
  };

  function deps(steps: FakeStep[], over: Partial<NowDeps> = {}): TestDeps {
    return {
      quota,
      ai: new FakeAiProvider(steps),
      places: new FakePlacesProvider(),
      weather: new FakeWeatherProvider(),
      addSpend: (eur) =>
        addSpend(eur, T0, {
          db,
          mailer: { sendBudgetAlert: async () => {} },
          alertTo: "founder@example.com",
        }),
      ...over,
    } as TestDeps;
  }

  const input = (actor: Actor, over: Record<string, unknown> = {}) => ({
    ...LISBON,
    budget: "2" as const,
    energy: "normal" as const,
    group: "couple" as const,
    stroller: false,
    intent: "eat" as const,
    actor,
    locale: "it" as const,
    ...over,
  });

  const userId = (actor: Actor) => (actor.kind === "user" ? actor.userId : "");

  async function nowCredits(actor: Actor): Promise<number | null> {
    const [row] = await db
      .select({ credits: entitlements.creditsNow })
      .from(entitlements)
      .where(eq(entitlements.userId, userId(actor)));
    return row?.credits ?? null;
  }

  async function spent(): Promise<number> {
    return (await getBudget(T0, db)).spentEur;
  }

  function promptText(ai: FakeAiProvider): string {
    return (ai.calls[0]?.content ?? [])
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("\n");
  }

  it("green path: primary, plan B and spins from the candidates, cost recorded", async () => {
    const actor = await newUser();
    const d = deps([{ output: output(), usage: usage(3000, 400) }]);
    const res = await runNow(input(actor), d);

    expect(res.ok).toBe(true);
    if (!res.ok || res.result.requestId === null) {
      throw new Error("expected a proposal");
    }
    const { result } = res;
    expect(result.city).toBe("lisbon");
    expect(result.weather).toEqual({ tempC: 18, condition: "clear" });
    expect(result.primary.placeId).toBe(TRATTORIA);
    expect(result.primary.name).toBe("Trattoria Esempio");
    expect(result.primary.reason).toBe("Cucina di casa a due passi.");
    expect(result.primary.tip).toBe("Chiedi il piatto del giorno.");
    expect(result.planB.placeId).toBe(BURGER);
    expect(result.planB.tip).toBe("");
    // Open around the clock: no closing time.
    expect(result.planB.openUntil).toBeNull();
    // 180 minutes after 12:00 Lisbon time.
    expect(result.primary.openUntil).toBe("15:00");
    expect(result.spins.map((s) => s.placeId)).toEqual([TASCA]);

    const trattoria = (
      await d.places.searchNearby({
        ...LISBON,
        radiusM: 1200,
        intent: "eat",
        now: T0,
        timeZone: "Europe/Lisbon",
      })
    ).candidates.find((c) => c.id === TRATTORIA);
    if (!trattoria) throw new Error("fixture missing");
    expect(result.primary.walkMinutes).toBe(
      walkingMinutes(LISBON, trattoria, "normal"),
    );
    expect(result.primary.mapsUrl).toBe(
      `https://www.google.com/maps/dir/?api=1&destination=${trattoria.lat},${trattoria.lng}&travelmode=walking`,
    );

    const cost = costEur(MODEL, usage(3000, 400));
    const [row] = await db.select().from(requests);
    expect(row?.id).toBe(result.requestId);
    expect(row?.kind).toBe("now");
    expect(row?.cityCode).toBe("lisbon");
    expect(row?.status).toBe("completed");
    expect(row?.model).toBe(MODEL);
    expect(row?.promptVersion).toBe("now.v1");
    expect(row?.tokensIn).toBe(3000);
    expect(row?.tokensOut).toBe(400);
    expect(Number(row?.aiCostEur)).toBeCloseTo(cost, 5);
    expect(await spent()).toBeCloseTo(cost, 5);
    expect(await nowCredits(actor)).toBe(2);
  });

  it("the stored closing time is the real one when the clock has seconds", async () => {
    const actor = await newUser();
    const T30 = new Date(T0.getTime() + 30_500);
    const schedule = parseOsmHours("Mo-Su 08:00-23:00");
    if (schedule === null) throw new Error("schedule");
    const closes = minutesUntilClose(schedule, T30, "Europe/Lisbon");
    if (closes === "closed") throw new Error("closed");
    const places = new FakePlacesProvider(
      FAKE_PLACES.map((place) =>
        place.id === TRATTORIA
          ? { ...place, minutesUntilClose: closes }
          : place,
      ),
    );
    const d = deps([{ output: output(), usage: usage(1, 1) }], {
      places,
      quota: { ...quota, now: () => T30 },
    });
    const res = await runNow(input(actor), d);
    if (!res.ok || res.result.requestId === null) {
      throw new Error("expected a proposal");
    }
    expect(res.result.primary.openUntil).toBe("23:00");
    const [row] = await db.select().from(requests);
    expect(JSON.stringify(row?.result)).toContain('"openUntil":"23:00"');
  });

  it("asks the places provider with the radius, intent and city time zone", async () => {
    const actor = await newUser();
    const d = deps([{ output: output(), usage: usage(1, 1) }]);
    await runNow(input(actor, { energy: "low", group: "slow" }), d);
    expect(d.places.calls).toHaveLength(1);
    expect(d.places.calls[0]).toMatchObject({
      ...LISBON,
      radiusM: 420,
      intent: "eat",
      timeZone: "Europe/Lisbon",
    });
    expect(d.places.calls[0]?.now.getTime()).toBe(T0.getTime());
  });

  it("request log: the stored input summary and result hold no coordinates", async () => {
    const actor = await newUser();
    const res = await runNow(
      input(actor),
      deps([{ output: output(), usage: usage(1, 1) }]),
    );
    expect(res.ok).toBe(true);
    const [row] = await db.select().from(requests);
    const summary = JSON.stringify(row?.inputSummary);
    expect(summary).not.toMatch(/"lat"|"lng"/);
    expect(summary).not.toContain("38.72");
    expect(summary).not.toContain("-9.13");
    expect(row?.inputSummary).toMatchObject({
      city: "lisbon",
      budget: "2",
      energy: "normal",
      group: "couple",
      stroller: false,
      intent: "eat",
      locale: "it",
    });
    const stored = JSON.stringify(row?.result);
    expect(stored).not.toContain("38.72");
    expect(stored).not.toContain("-9.13");
    expect(stored).not.toMatch(/"lat"|"lng"|mapsUrl|walkMinutes/);
  });

  it("language: the prompt gets the locale and candidate facts only, never coordinates", async () => {
    const actor = await newUser();
    const d = deps([{ output: output(), usage: usage(1, 1) }]);
    await runNow(input(actor, { hoursFree: 3 }), d);

    const call = d.ai.calls[0];
    expect(call?.model).toBe(MODEL);
    expect(call?.effort).toBe("low");
    expect(call?.system).toBe(loadPrompt("now", 1).text);
    const text = promptText(d.ai);
    expect(text).toContain("UI locale: it");
    expect(text).toContain(TRATTORIA);
    expect(text).toContain("Trattoria Esempio");
    expect(text).toContain(BURGER);
    expect(text).toContain(TASCA);
    expect(text).not.toContain(CAFE);
    expect(text).toMatch(/walkMinutes/);
    expect(text).toMatch(/minutesUntilClose/);
    expect(text).toContain("clear");
    expect(text).toContain("12:00");
    expect(text).toMatch(/hours free: 3/i);
    // No coordinates of the user or the places.
    expect(text).not.toMatch(/38\.7|-9\.1|"lat"|"lng"/);
  });

  it("candidate filtering: 30 open places → 12 go to the AI", async () => {
    const actor = await newUser();
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `osm:node:${8000 + i}`,
      name: `Place ${i}`,
      northM: 20 * (i + 1),
      eastM: 0,
      types: ["restaurant"],
      cuisine: null,
      minutesUntilClose: 120,
      intents: ["eat"] as const,
    }));
    const d = deps(
      [
        {
          output: output({
            primaryId: "osm:node:8000",
            planBId: "osm:node:8001",
            spinIds: [],
            reasons: [],
            tips: [],
          }),
          usage: usage(1, 1),
        },
      ],
      { places: new FakePlacesProvider(many) },
    );
    const res = await runNow(input(actor), d);
    expect(res.ok).toBe(true);
    const text = promptText(d.ai);
    const ids = text.match(/osm:node:80\d\d/g) ?? [];
    expect(new Set(ids).size).toBe(12);
    expect(text).toContain("osm:node:8011");
    expect(text).not.toContain("osm:node:8012");
  });

  it("unknown spin IDs are dropped silently, and so are repeats of primary or plan B", async () => {
    const actor = await newUser();
    const res = await runNow(
      input(actor),
      deps([
        {
          output: output({
            spinIds: ["osm:node:424242", TRATTORIA, TASCA],
          }),
          usage: usage(1, 1),
        },
      ]),
    );
    expect(res.ok).toBe(true);
    if (!res.ok || res.result.requestId === null) return;
    expect(res.result.spins.map((s) => s.placeId)).toEqual([TASCA]);
  });

  it("an unknown primary ID is retried once and accepted if the retry is valid", async () => {
    const actor = await newUser();
    const d = deps([
      { output: output({ primaryId: "osm:node:424242" }), usage: usage(5, 5) },
      { output: output(), usage: usage(7, 7) },
    ]);
    const res = await runNow(input(actor), d);
    expect(res.ok).toBe(true);
    expect(d.ai.calls).toHaveLength(2);
    const [row] = await db.select().from(requests);
    expect(row?.tokensIn).toBe(12);
  });

  it("an unknown primary ID twice → refund and ai_failed, the paid tokens still counted", async () => {
    const actor = await newUser();
    const bad = output({ primaryId: "osm:node:424242" });
    const d = deps([
      { output: bad, usage: usage(100, 20) },
      { output: bad, usage: usage(100, 20) },
    ]);
    const res = await runNow(input(actor), d);
    expect(res).toEqual({ ok: false, error: "ai_failed" });
    expect(d.ai.calls).toHaveLength(2);
    const [row] = await db.select().from(requests);
    expect(row?.status).toBe("refunded");
    expect(await nowCredits(actor)).toBe(3);
    expect(await spent()).toBeCloseTo(costEur(MODEL, usage(200, 40)), 5);
  });

  it("an unknown plan B ID is treated like an unknown primary", async () => {
    const actor = await newUser();
    const bad = output({ planBId: "osm:node:424242" });
    const res = await runNow(
      input(actor),
      deps([
        { output: bad, usage: usage(1, 1) },
        { output: bad, usage: usage(1, 1) },
      ]),
    );
    expect(res).toEqual({ ok: false, error: "ai_failed" });
  });

  it("AiUnavailableError → refunded, ai_failed, budget unchanged", async () => {
    const actor = await newUser();
    const res = await runNow(
      input(actor),
      deps([{ error: new AiUnavailableError("timeout") }]),
    );
    expect(res).toEqual({ ok: false, error: "ai_failed" });
    const [row] = await db.select().from(requests);
    expect(row?.status).toBe("refunded");
    expect(await nowCredits(actor)).toBe(3);
    expect(await spent()).toBe(0);
  });

  it("too few candidates: 1 place → tooFew, no request row, no AI call, budget unchanged", async () => {
    const actor = await newUser();
    const first = FAKE_PLACES[0];
    if (!first) throw new Error("fixture missing");
    const d = deps([], { places: new FakePlacesProvider([first]) });
    const res = await runNow(input(actor), d);
    expect(res).toEqual({
      ok: true,
      result: { requestId: null, tooFew: true, suggestion: "widen" },
    });
    expect(d.ai.calls).toHaveLength(0);
    expect(await db.select().from(requests)).toHaveLength(0);
    expect(await nowCredits(actor)).toBe(3);
    expect(await spent()).toBe(0);
  });

  it("too few at the widest radius suggests another intent", async () => {
    const actor = await newUser();
    const d = deps([], { places: new FakePlacesProvider([]) });
    const res = await runNow(input(actor, { energy: "high" }), d);
    expect(res).toEqual({
      ok: true,
      result: { requestId: null, tooFew: true, suggestion: "change_intent" },
    });
  });

  it("places errors: the provider throws → places_failed, nothing reserved, no AI call", async () => {
    const actor = await newUser();
    const failing: PlacesProvider = {
      searchNearby: () => Promise.reject(new Error("overpass down")),
    };
    const d = deps([{ output: output(), usage: usage(1, 1) }], {
      places: failing,
    });
    const res = await runNow(input(actor), d);
    expect(res).toEqual({ ok: false, error: "places_failed" });
    expect(d.ai.calls).toHaveLength(0);
    expect(await db.select().from(requests)).toHaveLength(0);
    expect(await nowCredits(actor)).toBe(3);
  });

  describe("AI rate limit: taken only right before the credit", () => {
    it("too few and places errors do not consume it", async () => {
      const actor = await newUser();
      const allowAi = vi.fn(async () => true);
      const first = FAKE_PLACES[0];
      if (!first) throw new Error("fixture missing");
      const few = await runNow(
        input(actor),
        deps([], { places: new FakePlacesProvider([first]), allowAi }),
      );
      expect(few.ok && few.result.requestId === null).toBe(true);
      const failing: PlacesProvider = {
        searchNearby: () => Promise.reject(new Error("overpass down")),
      };
      const failed = await runNow(
        input(actor),
        deps([], { places: failing, allowAi }),
      );
      expect(failed).toEqual({ ok: false, error: "places_failed" });
      expect(allowAi).not.toHaveBeenCalled();
    });

    it("is taken once for a proposal", async () => {
      const actor = await newUser();
      const allowAi = vi.fn(async () => true);
      const res = await runNow(
        input(actor),
        deps([{ output: output(), usage: usage(1, 1) }], { allowAi }),
      );
      expect(res.ok).toBe(true);
      expect(allowAi).toHaveBeenCalledTimes(1);
    });

    it("over the limit → rate_limited, a refusal row, no credit used, no AI call", async () => {
      const actor = await newUser();
      const d = deps([{ output: output(), usage: usage(1, 1) }], {
        allowAi: async () => false,
      });
      const res = await runNow(input(actor), d);
      expect(res).toEqual({ ok: false, error: "rate_limited" });
      expect(d.ai.calls).toHaveLength(0);
      expect(await nowCredits(actor)).toBe(3);
      const rows = await db.select().from(requests);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        kind: "now",
        cityCode: "lisbon",
        status: "refused",
        result: { refusal: "rate_limited" },
      });
    });
  });

  it("a weather failure is not fatal: the proposal comes without weather", async () => {
    const actor = await newUser();
    const failing: WeatherProvider = {
      current: () => Promise.reject(new Error("met down")),
    };
    const d = deps([{ output: output(), usage: usage(1, 1) }], {
      weather: failing,
    });
    const res = await runNow(input(actor), d);
    expect(res.ok).toBe(true);
    if (!res.ok || res.result.requestId === null) return;
    expect(res.result.weather).toBeNull();
    expect(promptText(d.ai)).toMatch(/weather: unknown/i);
  });

  it("no credit → the quota refusal, no AI call", async () => {
    const actor = await newUser("user_broke", false);
    const d = deps([{ output: output(), usage: usage(1, 1) }]);
    const res = await runNow(input(actor), d);
    expect(res).toEqual({ ok: false, error: "no_credit" });
    expect(d.ai.calls).toHaveLength(0);
  });

  it("budget all paused → budget_all_paused, no credit used", async () => {
    const actor = await newUser();
    level = "all_paused";
    const d = deps([{ output: output(), usage: usage(1, 1) }]);
    const res = await runNow(input(actor), d);
    expect(res).toEqual({ ok: false, error: "budget_all_paused" });
    expect(d.ai.calls).toHaveLength(0);
    expect(await nowCredits(actor)).toBe(3);
  });

  it("outside the launch cities: city other, the caller's time zone (UTC without one)", async () => {
    const actor = await newUser();
    const d = deps([{ output: output(), usage: usage(1, 1) }]);
    const res = await runNow(
      input(actor, { ...ELSEWHERE, timeZone: "Europe/Rome" }),
      d,
    );
    expect(res.ok).toBe(true);
    if (!res.ok || res.result.requestId === null) return;
    expect(res.result.city).toBe("other");
    expect(d.places.calls[0]?.timeZone).toBe("Europe/Rome");
    // 180 minutes after 13:00 Rome time.
    expect(res.result.primary.openUntil).toBe("16:00");

    const d2 = deps([{ output: output(), usage: usage(1, 1) }]);
    await runNow(input(actor, { ...ELSEWHERE, timeZone: "Not/AZone" }), d2);
    expect(d2.places.calls[0]?.timeZone).toBe("UTC");
  });

  describe("go", () => {
    async function proposal(actor: Actor): Promise<string> {
      const res = await runNow(
        input(actor),
        deps([{ output: output(), usage: usage(1, 1) }]),
      );
      if (!res.ok || res.result.requestId === null) {
        throw new Error("expected a proposal");
      }
      return res.result.requestId;
    }

    async function goAt(requestId: string): Promise<Date | null> {
      const [row] = await db
        .select({ goAt: requests.goAt })
        .from(requests)
        .where(eq(requests.id, requestId));
      return row?.goAt ?? null;
    }

    it("10 minutes saved per accepted proposal", () => {
      expect(NOW_MINUTES_SAVED_PER_GO).toBe(10);
    });

    it("go twice → one goAt, both calls succeed", async () => {
      const actor = await newUser();
      const id = await proposal(actor);
      const first = new Date("2026-12-10T12:05:00Z");
      const later = new Date("2026-12-10T12:09:00Z");
      expect(await markGo(actor, id, TRATTORIA, first, db)).toBe(true);
      expect(await markGo(actor, id, BURGER, later, db)).toBe(true);
      expect((await goAt(id))?.getTime()).toBe(first.getTime());
      const [row] = await db
        .select({ result: requests.result })
        .from(requests)
        .where(eq(requests.id, id));
      expect(row?.result).toMatchObject({ goPlaceId: TRATTORIA });
    });

    it("go on another user's request → not found, nothing written", async () => {
      const owner = await newUser("owner");
      const other = await newUser("other");
      const id = await proposal(owner);
      expect(await markGo(other, id, TRATTORIA, T0, db)).toBe(false);
      expect(await goAt(id)).toBeNull();
    });

    it("a place that was not proposed → not found", async () => {
      const actor = await newUser();
      const id = await proposal(actor);
      expect(await markGo(actor, id, CAFE, T0, db)).toBe(false);
      expect(await goAt(id)).toBeNull();
    });

    it("a refunded request cannot be marked", async () => {
      const actor = await newUser();
      await runNow(
        input(actor),
        deps([{ error: new AiUnavailableError("timeout") }]),
      );
      const [row] = await db.select().from(requests);
      if (!row) throw new Error("row missing");
      expect(await markGo(actor, row.id, TRATTORIA, T0, db)).toBe(false);
    });
  });

  describe("scripted fake (x-test-ai-script)", () => {
    const real: AiProvider = {
      generate: () => Promise.reject(new Error("real provider")),
    };

    it("every Now script is valid and names only fixture places", () => {
      const fixtureIds = new Set(FAKE_PLACES.map((p) => p.id));
      expect(Object.keys(NOW_AI_SCRIPTS)).toEqual(
        expect.arrayContaining(["now_ok", "now_spins", "now_unknown_ids"]),
      );
      for (const [name, script] of Object.entries(NOW_AI_SCRIPTS)) {
        expect(NowAiOutput.safeParse(script).success).toBe(true);
        if (name === "now_unknown_ids") continue;
        for (const id of [
          script.primaryId,
          script.planBId,
          ...script.spinIds,
        ]) {
          expect(fixtureIds.has(id)).toBe(true);
        }
      }
    });

    it("selects a scripted fake only in stub mode off Vercel", () => {
      const base = { scriptHeader: "now_ok", fallback: () => real };
      expect(
        selectNowProvider({ ...base, authMode: "stub", onVercel: false }),
      ).toBeInstanceOf(FakeAiProvider);
      expect(
        selectNowProvider({ ...base, authMode: "clerk", onVercel: false }),
      ).toBe(real);
      expect(
        selectNowProvider({ ...base, authMode: "stub", onVercel: true }),
      ).toBe(real);
      expect(
        selectNowProvider({
          ...base,
          scriptHeader: "menu_ok",
          authMode: "stub",
          onVercel: false,
        }),
      ).toBe(real);
    });

    it("now_spins gives three spins on the fake places with intent surprise", async () => {
      const actor = await newUser();
      const ai = selectNowProvider({
        authMode: "stub",
        onVercel: false,
        scriptHeader: "now_spins",
        fallback: () => real,
      });
      const res = await runNow(
        input(actor, { intent: "surprise" }),
        deps([], { ai: ai as FakeAiProvider }),
      );
      expect(res.ok).toBe(true);
      if (!res.ok || res.result.requestId === null) return;
      expect(res.result.spins).toHaveLength(3);
    });

    it("now_ok works on the fake places with intent eat", async () => {
      const actor = await newUser();
      const ai = selectNowProvider({
        authMode: "stub",
        onVercel: false,
        scriptHeader: "now_ok",
        fallback: () => real,
      });
      const res = await runNow(
        input(actor),
        deps([], { ai: ai as FakeAiProvider }),
      );
      expect(res.ok).toBe(true);
    });

    it("now_unknown_ids ends in ai_failed after the retry", async () => {
      const actor = await newUser();
      const ai = selectNowProvider({
        authMode: "stub",
        onVercel: false,
        scriptHeader: "now_unknown_ids",
        fallback: () => real,
      });
      const res = await runNow(
        input(actor),
        deps([], { ai: ai as FakeAiProvider }),
      );
      expect(res).toEqual({ ok: false, error: "ai_failed" });
    });
  });
});
