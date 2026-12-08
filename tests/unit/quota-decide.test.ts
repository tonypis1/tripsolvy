import { describe, expect, it } from "vitest";
import { decide } from "@/server/quota/decide";
import type { EntitlementSnapshot, QuotaState } from "@/server/quota/types";

const NOW = new Date("2026-12-10T12:00:00Z");
const HOUR = 3_600_000;

let seq = 0;
function ent(
  kind: EntitlementSnapshot["kind"],
  over: Partial<EntitlementSnapshot> = {},
): EntitlementSnapshot {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    kind,
    creditsNow: null,
    creditsCheck: null,
    requestsUsed: 0,
    periodStart: null,
    cityCode: null,
    startsAt: new Date(NOW.getTime() - 48 * HOUR),
    activatedAt: null,
    expiresAt: null,
    revokedAt: null,
    ...over,
  };
}

const free = (now: number, check: number) =>
  ent("free", { creditsNow: now, creditsCheck: check });

const activePass = (over: Partial<EntitlementSnapshot> = {}) =>
  ent("trip_pass", {
    activatedAt: new Date(NOW.getTime() - HOUR),
    expiresAt: new Date(NOW.getTime() + 71 * HOUR),
    cityCode: "lisbon",
    requestsUsed: 3,
    ...over,
  });

const state = (
  entitlements: EntitlementSnapshot[],
  anonCredit = false,
): QuotaState => ({ anonCredit, entitlements });

describe("decide (pure entitlement order)", () => {
  it("an available anonymous credit comes first", () => {
    expect(decide(state([], true), "check", "rome", NOW, "ok")).toEqual({
      ok: true,
      source: "anon",
      entitlementId: null,
    });
  });

  it("anonymous credit used → free credits", () => {
    const f = free(3, 3);
    expect(decide(state([f], false), "now", "rome", NOW, "ok")).toEqual({
      ok: true,
      source: "free",
      entitlementId: f.id,
    });
  });

  it("an anonymous actor with the credit used has no credit", () => {
    expect(decide(state([], false), "now", "rome", NOW, "ok")).toEqual({
      ok: false,
      reason: "no_credit",
    });
  });

  it("free exhausted for that kind → active Trip Pass", () => {
    const pass = activePass();
    const result = decide(
      state([free(3, 0), pass]),
      "check",
      "lisbon",
      NOW,
      "ok",
    );
    expect(result).toEqual({
      ok: true,
      source: "trip_pass",
      entitlementId: pass.id,
    });
  });

  it("a not yet activated Trip Pass is usable (first use activates it)", () => {
    const pass = ent("trip_pass");
    expect(
      decide(state([free(0, 0), pass]), "now", "paris", NOW, "ok"),
    ).toEqual({ ok: true, source: "trip_pass", entitlementId: pass.id });
  });

  it("Trip Pass in Lisbon with a request in Paris → pass_other_city", () => {
    expect(
      decide(state([free(0, 0), activePass()]), "now", "paris", NOW, "ok"),
    ).toEqual({ ok: false, reason: "pass_other_city", passCity: "lisbon" });
  });

  it("Trip Pass with 40 requests used → fair_use", () => {
    expect(
      decide(
        state([free(0, 0), activePass({ requestsUsed: 40 })]),
        "now",
        "lisbon",
        NOW,
        "ok",
      ),
    ).toEqual({ ok: false, reason: "fair_use" });
  });

  it("expired pass → Check Pack for Check, no_credit for Now", () => {
    const expired = activePass({
      activatedAt: new Date(NOW.getTime() - 80 * HOUR),
      expiresAt: new Date(NOW.getTime() - 8 * HOUR),
    });
    const pack = ent("check_pack", { creditsCheck: 5 });
    const s = state([free(0, 0), expired, pack]);
    expect(decide(s, "check", "lisbon", NOW, "ok")).toEqual({
      ok: true,
      source: "check_pack",
      entitlementId: pack.id,
    });
    expect(decide(s, "now", "lisbon", NOW, "ok")).toEqual({
      ok: false,
      reason: "no_credit",
    });
  });

  it("a revoked entitlement is ignored", () => {
    const revoked = free(3, 3);
    revoked.revokedAt = new Date(NOW.getTime() - HOUR);
    expect(decide(state([revoked]), "now", "rome", NOW, "ok")).toEqual({
      ok: false,
      reason: "no_credit",
    });
  });

  it("Annual with 60 requests this month → fair_use; next month → ok", () => {
    const annual = ent("annual", {
      periodStart: new Date("2026-12-01T00:00:00Z"),
      requestsUsed: 60,
    });
    const s = state([free(0, 0), annual]);
    expect(decide(s, "now", "rome", NOW, "ok")).toEqual({
      ok: false,
      reason: "fair_use",
    });
    expect(
      decide(s, "now", "rome", new Date("2027-01-01T00:00:01Z"), "ok"),
    ).toEqual({ ok: true, source: "annual", entitlementId: annual.id });
  });

  it("free_paused refuses a free source; with a Trip Pass it is ok", () => {
    expect(
      decide(state([free(3, 3)]), "now", "rome", NOW, "free_paused"),
    ).toEqual({ ok: false, reason: "budget_free_paused" });
    expect(decide(state([], true), "now", "rome", NOW, "free_paused")).toEqual({
      ok: false,
      reason: "budget_free_paused",
    });
    const pass = activePass({ cityCode: "rome" });
    expect(
      decide(state([free(3, 3), pass]), "now", "rome", NOW, "free_paused"),
    ).toEqual({ ok: true, source: "trip_pass", entitlementId: pass.id });
  });

  it("all_paused refuses whatever the source", () => {
    const pass = activePass({ cityCode: "rome" });
    expect(
      decide(state([free(3, 3), pass]), "now", "rome", NOW, "all_paused"),
    ).toEqual({ ok: false, reason: "budget_all_paused" });
  });

  it("warning levels do not refuse", () => {
    expect(
      decide(state([free(1, 1)]), "now", "rome", NOW, "warn80"),
    ).toMatchObject({ ok: true, source: "free" });
  });
});
