import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { sentryOptions, scrubEvent } from "@/server/monitoring/sentry";

// Task 23: Sentry gets server and edge errors only, without personal data. The
// beforeSend hook removes the request body, cookies, headers, query strings and the
// user context, and masks emails and query strings left in messages and breadcrumbs.

function event(): ErrorEvent {
  return {
    type: undefined,
    message: "Failed for ada@example.com at https://x.test/a?token=abc",
    user: { id: "user_1", email: "ada@example.com", ip_address: "1.2.3.4" },
    request: {
      url: "https://x.test/api/check?token=abc&city=rome",
      method: "POST",
      query_string: "token=abc&city=rome",
      cookies: { ts_test_user: "x", __session: "y" },
      data: '{"context":"my hotel is next to the station"}',
      headers: { cookie: "a=b", authorization: "Bearer t", "user-agent": "UA" },
    },
    exception: {
      values: [
        { type: "TypeError", value: "Cannot read ada@example.com?code=1" },
      ],
    },
    breadcrumbs: [
      {
        category: "fetch",
        message: "GET https://api.test/x?key=secret",
        data: { url: "https://api.test/x?key=secret" },
      },
    ],
    extra: { body: "anything" },
  };
}

describe("scrubEvent", () => {
  it("removes request.cookies and request.data", () => {
    const out = scrubEvent(event())!;
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.data).toBeUndefined();
  });

  it("keeps only the method and the path of the request", () => {
    const out = scrubEvent(event())!;
    expect(out.request).toEqual({
      method: "POST",
      url: "https://x.test/api/check",
    });
  });

  it("drops the user context and extra data", () => {
    const out = scrubEvent(event())!;
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
  });

  it("masks emails and query strings in messages and breadcrumbs", () => {
    const text = JSON.stringify(scrubEvent(event()));
    expect(text).not.toContain("ada@example.com");
    expect(text).not.toContain("token=abc");
    expect(text).not.toContain("key=secret");
    expect(text).toContain("TypeError");
    expect(text).toContain("https://api.test/x");
  });
});

describe("scrubEvent: paths and code locations", () => {
  const uuid = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const code = "ABCDEFGHJKMNPQRSTVWXYZ2345";

  it("never sends an invite code, wherever the path appears", () => {
    const out = scrubEvent({
      ...event(),
      request: { method: "GET", url: `https://x.test/it/invite/${code}` },
      transaction: `GET /it/invite/${code}`,
      contexts: {
        nextjs: {
          request_path: `/it/invite/${code}?a=b`,
          router_path: "/[locale]/invite/[code]",
        },
      },
    })!;
    expect(JSON.stringify(out)).not.toContain(code);
    expect(out.request?.url).toBe("https://x.test/it/invite/[code]");
    expect(out.transaction).toBe("GET /it/invite/[code]");
    expect(out.contexts?.nextjs).toEqual({
      request_path: "/it/invite/[code]",
      router_path: "/[locale]/invite/[code]",
    });
  });

  it("keeps the invite pages that carry no code", () => {
    const url = "https://x.test/it/invite/start";
    const out = scrubEvent({ ...event(), request: { url } })!;
    expect(out.request?.url).toBe(url);
  });

  it("replaces record ids with [id]", () => {
    const out = scrubEvent({
      ...event(),
      message: `row ${uuid.toUpperCase()} missing`,
      request: { url: `https://x.test/en/s/${uuid}` },
    })!;
    expect(out.request?.url).toBe("https://x.test/en/s/[id]");
    expect(out.message).toBe("row [id] missing");
  });

  it("drops the parameters of a failed database query", () => {
    const out = scrubEvent({
      ...event(),
      exception: {
        values: [
          {
            type: "Error",
            value: "Failed query: select $1\nparams: Ada,Via Roma 1\n2",
          },
        ],
      },
    })!;
    expect(out.exception?.values?.[0]?.value).toBe(
      "Failed query: select $1\nparams: [removed]",
    );
  });

  it("keeps file names with an @ readable, without local variables", () => {
    const filename =
      "/var/task/node_modules/.pnpm/next@16.4.6_react@19.3.1/node_modules/next/x.js";
    const out = scrubEvent({
      ...event(),
      exception: {
        values: [
          {
            type: "TypeError",
            value: "for ada@example.com",
            stacktrace: {
              frames: [{ filename, lineno: 3, vars: { email: "a@b.it" } }],
            },
          },
        ],
      },
    })!;
    expect(out.exception?.values?.[0]).toEqual({
      type: "TypeError",
      value: "for [email]",
      stacktrace: { frames: [{ filename, lineno: 3 }] },
    });
  });
});

describe("sentryOptions", () => {
  it("is null without a DSN, so nothing is initialised", () => {
    expect(sentryOptions({})).toBeNull();
  });

  it("collects no personal data and no traces", () => {
    const options = sentryOptions({
      SENTRY_DSN: "https://k@o1.ingest.de.sentry.io/1",
      VERCEL_ENV: "preview",
    })!;
    expect(options.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
    expect(options.tracesSampleRate).toBe(0);
    expect(options.environment).toBe("preview");
    expect(options.beforeSend).toBe(scrubEvent);
  });
});
