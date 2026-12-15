import { describe, expect, it } from "vitest";
import { buildCsp, clerkFrontendApi, securityHeaders } from "@/config/csp";

// Task 23: the security headers on every response, and a Content-Security-Policy
// built from an allow-list (self, Clerk, PostHog EU). Stripe is reached by a
// redirect only, so it is not in the list.

// "clerk.example.accounts.dev$" in base64, as Clerk encodes its publishable keys.
const PK = `pk_test_${Buffer.from("clerk.example.accounts.dev$").toString("base64")}`;

function directives(csp: string) {
  return Object.fromEntries(
    csp
      .split(";")
      .map((part) => part.trim().split(/\s+/))
      .filter((part) => part[0])
      .map(([name, ...values]) => [name!, values]),
  );
}

describe("clerkFrontendApi", () => {
  it("reads the Frontend API host out of the publishable key", () => {
    expect(clerkFrontendApi(PK)).toBe("https://clerk.example.accounts.dev");
  });

  it("is null without a key or with a malformed one", () => {
    expect(clerkFrontendApi(undefined)).toBeNull();
    expect(clerkFrontendApi("nonsense")).toBeNull();
    expect(
      clerkFrontendApi(
        `pk_test_${Buffer.from("evil.com; script-src *").toString("base64")}`,
      ),
    ).toBeNull();
  });
});

describe("buildCsp", () => {
  const csp = directives(
    buildCsp({
      dev: false,
      clerkPublishableKey: PK,
      posthogHost: "https://eu.i.posthog.com",
    }),
  );

  it("allows nothing by default and never framing", () => {
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["base-uri"]).toEqual(["'self'"]);
  });

  it("lets the app talk to Clerk and PostHog EU, and nothing else", () => {
    expect(csp["connect-src"]).toEqual([
      "'self'",
      "https://clerk.example.accounts.dev",
      "https://*.protect.clerk.com:*",
      "https://eu.i.posthog.com",
      "https://eu-assets.i.posthog.com",
    ]);
    expect(csp["script-src"]).toContain("https://clerk.example.accounts.dev");
    expect(csp["img-src"]).toContain("https://img.clerk.com");
    expect(csp["frame-src"]).toContain("https://challenges.cloudflare.com");
    // Clerk's bot protection on sign-up: without it Clerk answers "We couldn't
    // complete this request" (seen on the Preview).
    // Its probes reach *.protect.clerk.com on several ports (992, 2082, 18443...).
    for (const name of ["script-src", "frame-src"])
      expect(csp[name], name).toContain("https://*.protect.clerk.com");
    expect(JSON.stringify(csp)).not.toContain("stripe");
  });

  it("allows eval only in development", () => {
    expect(csp["script-src"]).not.toContain("'unsafe-eval'");
    const dev = directives(
      buildCsp({ dev: true, posthogHost: "https://eu.i.posthog.com" }),
    );
    expect(dev["script-src"]).toContain("'unsafe-eval'");
    expect(dev["upgrade-insecure-requests"]).toBeUndefined();
  });
});

describe("securityHeaders", () => {
  it("sends HSTS, referrer, permissions and the CSP", () => {
    const headers = Object.fromEntries(
      securityHeaders({
        dev: false,
        posthogHost: "https://eu.i.posthog.com",
      }).map(({ key, value }) => [key, value]),
    );
    expect(headers["Strict-Transport-Security"]).toBe(
      "max-age=63072000; includeSubDomains",
    );
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toBe(
      "geolocation=(self), camera=(self), microphone=()",
    );
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Content-Security-Policy"]).toContain(
      "frame-ancestors 'none'",
    );
  });
});
