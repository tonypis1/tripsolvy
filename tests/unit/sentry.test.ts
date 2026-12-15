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
