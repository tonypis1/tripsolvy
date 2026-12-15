import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ANALYTICS_PROP_KEYS,
  track,
  type AnalyticsEvent,
  type AnalyticsPropsFor,
} from "@/lib/analytics";

// Task 22: every product event has a closed set of property keys, checked by the
// compiler. Values are enums, numbers or booleans: never a name, an email, a place id,
// coordinates or free text.

describe("analytics event allow-list", () => {
  it("rejects a property the event does not allow", () => {
    // @ts-expect-error: `name` is not an allowed property of check_requested.
    track("check_requested", { city: "lisbon", name: "Ada" });
    // @ts-expect-error: an email is never an allowed property.
    track("signup_completed", { email: "ada@example.com" });
    // @ts-expect-error: place ids and coordinates are not allowed on now_go.
    track("now_go", { placeId: "abc", lat: 1 });
    // @ts-expect-error: colour is an enum, not free text.
    track("check_verdict_shown", { colour: "purple" });
    // @ts-expect-error: purchase_completed is always a test purchase in the beta.
    track("purchase_completed", { product: "trip_pass", test: false });
  });

  it("accepts the documented properties", () => {
    expect(() => {
      track("check_requested", { city: "lisbon" });
      track("check_verdict_shown", {
        colour: "red",
        confidence: "high",
        beta: false,
      });
      track("paywall_shown", { reason: "no_credit", service: "check" });
      track("checkout_started", { product: "trip_pass" });
      track("purchase_completed", { product: "annual", test: true });
      track("error_shown", { type: "rate_limited", service: "now" });
      track("now_spin", { index: 2 });
      track("now_go", { option: "plan_b" });
      track("signup_completed");
      track("pass_expired");
    }).not.toThrow();
  });

  it("lists the allowed keys at runtime too, and no personal ones", () => {
    const all = Object.values(ANALYTICS_PROP_KEYS).flat();
    for (const banned of ["name", "email", "placeId", "lat", "lng", "text"]) {
      expect(all).not.toContain(banned);
    }
    expect(ANALYTICS_PROP_KEYS.check_verdict_shown).toEqual([
      "colour",
      "confidence",
      "beta",
    ]);
    expectTypeOf<AnalyticsPropsFor<"pass_expired">>().toEqualTypeOf<
      Record<string, never>
    >();
    expectTypeOf<"check_card_shared">().toExtend<AnalyticsEvent>();
  });
});
