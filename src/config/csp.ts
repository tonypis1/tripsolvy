// Security headers and the Content-Security-Policy (Task 23), sent on every response
// by next.config.ts. The CSP is an allow-list: the app itself, Clerk (sign-in, its
// bot checks and avatars; its dev-instance telemetry stays blocked) and PostHog EU (after consent). Stripe Checkout is reached by
// a full-page redirect, which the CSP does not govern, so it is not listed.
//
// Scripts and styles keep 'unsafe-inline': Next.js inlines its bootstrap scripts, and
// per-request nonces would turn the prerendered pages dynamic. The rest of the policy
// (no framing, no plugins, no foreign hosts) still applies. HTTPS is enforced by HSTS,
// so there is no upgrade-insecure-requests (it would break the local http server).

export type CspOptions = {
  /** next dev: React needs eval for its debugging features. */
  dev: boolean;
  clerkPublishableKey?: string;
  posthogHost: string;
};

const HOST = /^[a-z0-9.-]+\.[a-z]{2,}$/;

/** The Clerk Frontend API origin encoded in a publishable key, or null. */
export function clerkFrontendApi(publishableKey?: string): string | null {
  const match = /^pk_(?:test|live)_([A-Za-z0-9+/=]+)$/.exec(
    publishableKey ?? "",
  );
  if (!match) return null;
  const decoded = Buffer.from(match[1]!, "base64").toString("utf8");
  const host = decoded.endsWith("$") ? decoded.slice(0, -1) : decoded;
  return HOST.test(host) ? `https://${host}` : null;
}

/** PostHog serves its extra scripts from the matching "-assets" host. */
function posthogAssets(host: string): string | null {
  try {
    const url = new URL(host);
    const [region, ...rest] = url.hostname.split(".");
    if (rest.join(".") !== "i.posthog.com") return null;
    return `https://${region}-assets.i.posthog.com`;
  } catch {
    return null;
  }
}

export function buildCsp({
  dev,
  clerkPublishableKey,
  posthogHost,
}: CspOptions): string {
  const clerk = clerkFrontendApi(clerkPublishableKey);
  // Clerk's bot and fraud protection on sign-up; without it Clerk refuses the sign-up.
  const clerkProtect = clerk ? "https://*.protect.clerk.com" : null;
  // Its probes connect on several ports (992, 2082, 18443...), hence ":*" there.
  const clerkProbes = clerk ? "https://*.protect.clerk.com:*" : null;
  const posthog = [new URL(posthogHost).origin, posthogAssets(posthogHost)];
  const list = (...values: (string | null)[]) =>
    values.filter((value): value is string => Boolean(value));

  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    [
      "script-src",
      list(
        "'self'",
        "'unsafe-inline'",
        dev ? "'unsafe-eval'" : null,
        clerk,
        clerkProtect,
        "https://challenges.cloudflare.com",
        ...posthog,
      ),
    ],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", "https://img.clerk.com"]],
    ["font-src", ["'self'"]],
    ["connect-src", list("'self'", clerk, clerkProbes, ...posthog)],
    ["frame-src", list("https://challenges.cloudflare.com", clerkProtect)],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["form-action", list("'self'", clerk)],
    ["frame-ancestors", ["'none'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
  ];
  return directives
    .map(([name, values]) => [name, ...values].join(" "))
    .join("; ");
}

export function securityHeaders(options: CspOptions) {
  return [
    { key: "Content-Security-Policy", value: buildCsp(options) },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "geolocation=(self), camera=(self), microphone=()",
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
  ];
}
