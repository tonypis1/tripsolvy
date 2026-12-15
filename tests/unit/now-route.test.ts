import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppAccess } from "@/server/invites/gate";

// The routes' collaborators are replaced so the tests see only the gate, the input
// checks and the mapping of outcomes to HTTP answers.
vi.mock("@/server/app-enabled", () => ({ assertAppEnabled: () => {} }));

let access: AppAccess = { kind: "signed-out" };
vi.mock("@/server/invites/gate", () => ({
  getAppAccess: async () => access,
}));

const allowAiRequest = vi.fn<
  (actor: unknown, ip: string | null) => Promise<boolean>
>(async () => true);
vi.mock("@/server/check/runtime", () => ({ allowAiRequest }));
const getNowDeps = vi.fn(async () => ({}));
vi.mock("@/server/now/runtime", () => ({ getNowDeps }));

type Outcome =
  | { ok: true; result: Record<string, unknown> }
  | { ok: false; error: string; passCity?: string };
const runNow = vi.fn<(...args: unknown[]) => Promise<Outcome>>(async () => ({
  ok: true,
  result: { requestId: "r1" },
}));
vi.mock("@/server/now/service", () => ({ runNow }));

const markGo = vi.fn(async () => true);
vi.mock("@/server/now/go", () => ({ markGo }));
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));

const saveNowDefaults = vi.fn(async () => true);
vi.mock("@/server/trips/now-defaults", () => ({ saveNowDefaults }));

const recordRefusal = vi.fn(async () => {});
vi.mock("@/server/quota/reserve", () => ({ recordRefusal }));
vi.mock("@/server/quota/runtime", () => ({ getQuotaDeps: async () => ({}) }));
// Emails run after the response (`after()`), outside a request here: recorded only.
const afterEmail = vi.fn();
vi.mock("@/server/email/runtime", () => ({ afterEmail }));

const USER = {
  kind: "user" as const,
  userId: "00000000-0000-4000-8000-000000000001",
  locale: "it" as const,
  inviteRedeemed: true,
};

const BODY = {
  lat: 38.7223,
  lng: -9.1393,
  budget: "2",
  energy: "normal",
  group: "solo",
  stroller: false,
  intent: "eat",
};

async function post(body: unknown = BODY) {
  const { POST } = await import("@/app/api/now/route");
  return POST(
    new Request("http://localhost/api/now", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const REQUEST_ID = "00000000-0000-4000-8000-0000000000aa";

async function go(body: unknown = { placeId: "osm:node:1" }, id = REQUEST_ID) {
  const { POST } = await import("@/app/api/now/[id]/go/route");
  return POST(
    new Request(`http://localhost/api/now/${id}/go`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe("POST /api/now", () => {
  beforeEach(() => {
    allowAiRequest.mockClear();
    allowAiRequest.mockResolvedValue(true);
    getNowDeps.mockClear();
    runNow.mockClear();
    recordRefusal.mockClear();
    saveNowDefaults.mockClear();
    saveNowDefaults.mockResolvedValue(true);
  });

  it("answers 401 to a signed-out caller and runs nothing", async () => {
    access = { kind: "signed-out" };
    const response = await post();
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthenticated" });
    expect(runNow).not.toHaveBeenCalled();
    expect(allowAiRequest).not.toHaveBeenCalled();
  });

  it("answers 403 closed to a user without a live invite", async () => {
    access = { kind: "closed" };
    const response = await post();
    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(runNow).not.toHaveBeenCalled();
  });

  it("answers 400 to a malformed body", async () => {
    access = { kind: "open", actor: USER };
    expect((await post("not json")).status).toBe(400);
    expect((await post({ ...BODY, intent: "dance" })).status).toBe(400);
    expect((await post({ ...BODY, lat: 200 })).status).toBe(400);
    expect(runNow).not.toHaveBeenCalled();
  });

  it("runs Now for an admitted actor with the actor's locale by default", async () => {
    access = { kind: "open", actor: USER };
    const response = await post();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: { requestId: "r1" } });
    expect(runNow.mock.calls[0]?.[0]).toMatchObject({
      ...BODY,
      actor: USER,
      locale: "it",
    });
    // Task 20: the Trip Pass reminder is kept in step after the response.
    expect(afterEmail).toHaveBeenCalledWith(
      "pass reminder",
      expect.any(Function),
    );
  });

  it("an explicit valid locale wins", async () => {
    access = { kind: "open", actor: USER };
    await post({ ...BODY, locale: "en" });
    expect(runNow.mock.calls[0]?.[0]).toMatchObject({ locale: "en" });
  });

  it("leaves the AI rate limit to runNow, so free outcomes do not consume it", async () => {
    access = { kind: "open", actor: USER };
    runNow.mockResolvedValueOnce({
      ok: true,
      result: { requestId: null, tooFew: true, suggestion: "widen" },
    });
    const response = await post();
    expect(response.status).toBe(200);
    expect(allowAiRequest).not.toHaveBeenCalled();
    // runNow gets the limiter and calls it only right before reserving a credit.
    const deps = runNow.mock.calls[0]?.[1] as {
      allowAi?: () => Promise<boolean>;
    };
    expect(await deps.allowAi?.()).toBe(true);
    expect(allowAiRequest).toHaveBeenCalledTimes(1);
    expect(allowAiRequest.mock.calls[0]?.[0]).toEqual(USER);
  });

  it("rate limited → 429", async () => {
    access = { kind: "open", actor: USER };
    runNow.mockResolvedValueOnce({ ok: false, error: "rate_limited" });
    const response = await post();
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "rate_limited" });
  });

  it.each([
    ["no_credit", 402],
    ["pass_other_city", 402],
    ["budget_free_paused", 503],
    ["places_failed", 502],
    ["ai_failed", 502],
  ])("maps %s to %i", async (error, status) => {
    access = { kind: "open", actor: USER };
    runNow.mockResolvedValueOnce(
      error === "pass_other_city"
        ? { ok: false, error, passCity: "rome" }
        : { ok: false, error },
    );
    const response = await post();
    expect(response.status).toBe(status);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.error).toBe(error);
    if (error === "pass_other_city") expect(body.passCity).toBe("rome");
  });

  it("remembers a user's choices and place on the request's trip (no coordinates)", async () => {
    access = { kind: "open", actor: USER };
    await post({
      ...BODY,
      hoursFree: 2,
      place: "gps",
      timeZone: "Europe/Lisbon",
    });
    expect(saveNowDefaults).toHaveBeenCalledWith(
      USER.userId,
      "r1",
      {
        budget: "2",
        energy: "normal",
        group: "solo",
        stroller: false,
        intent: "eat",
        hoursFree: 2,
        place: "gps",
      },
      {},
    );
  });

  it("does not remember for an anonymous visitor, a too-few answer or a failure", async () => {
    access = {
      kind: "open",
      actor: { kind: "anon", anonId: "00000000-0000-4000-8000-0000000000bb" },
    } as AppAccess;
    await post();
    access = { kind: "open", actor: USER };
    runNow.mockResolvedValueOnce({
      ok: true,
      result: { requestId: null, tooFew: true, suggestion: "widen" },
    });
    await post();
    runNow.mockResolvedValueOnce({ ok: false, error: "ai_failed" });
    await post();
    expect(saveNowDefaults).not.toHaveBeenCalled();
  });

  it("still answers the proposal when remembering fails", async () => {
    access = { kind: "open", actor: USER };
    saveNowDefaults.mockRejectedValueOnce(new Error("db down"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post({ ...BODY, place: "lisbon" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: { requestId: "r1" } });
    logged.mockRestore();
  });

  it("rejects coordinates or 'other' as the remembered place", async () => {
    access = { kind: "open", actor: USER };
    expect((await post({ ...BODY, place: "other" })).status).toBe(400);
    expect((await post({ ...BODY, place: { lat: 1, lng: 2 } })).status).toBe(
      400,
    );
  });

  it("an unexpected throw → 500 server_error as JSON", async () => {
    access = { kind: "open", actor: USER };
    runNow.mockRejectedValueOnce(new Error("boom"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await post();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "server_error" });
    logged.mockRestore();
  });
});

describe("POST /api/now/:id/go", () => {
  beforeEach(() => {
    markGo.mockClear();
    markGo.mockResolvedValue(true);
  });

  it("answers 401 to a signed-out caller", async () => {
    access = { kind: "signed-out" };
    expect((await go()).status).toBe(401);
    expect(markGo).not.toHaveBeenCalled();
  });

  it("answers 400 to a bad id or body", async () => {
    access = { kind: "open", actor: USER };
    expect((await go({ placeId: "osm:node:1" }, "nope")).status).toBe(400);
    expect((await go({})).status).toBe(400);
    expect(markGo).not.toHaveBeenCalled();
  });

  it("answers 404 when the request is not the actor's", async () => {
    access = { kind: "open", actor: USER };
    markGo.mockResolvedValue(false);
    const response = await go();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it("marks the request for its owner", async () => {
    access = { kind: "open", actor: USER };
    const response = await go();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(markGo).toHaveBeenCalledWith(
      USER,
      REQUEST_ID,
      "osm:node:1",
      expect.any(Date),
      {},
    );
  });
});
