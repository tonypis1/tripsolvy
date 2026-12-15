import { expect, test, type Page } from "@playwright/test";

// The installable app (Task 19): the manifest, the service worker and the offline state.
// The service worker only exists in a production build, which is what the e2e server runs.

let users = 0;

async function signInInvited(page: Page, baseURL: string) {
  users += 1;
  const octet = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
  await page.context().addCookies([
    {
      name: "ts_test_user",
      value: `e2e_pwa_${process.pid}_${Date.now()}_${users}`,
      url: baseURL,
    },
  ]);
  const created = await page.request.post("/api/test/invites");
  const { code } = (await created.json()) as { code: string };
  await page.goto(`/it/invite/${code}`);
  await expect(page).toHaveURL(/\/it\/app$/);
}

/** Waits until the service worker is active and controls the page. */
async function waitForController(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first load is not controlled yet: reload once under the active worker.
  if (
    !(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
  ) {
    await page.reload();
  }
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
}

test.describe("PWA", () => {
  test("serves the manifest with its icons", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as {
      start_url: string;
      display: string;
      icons: { src: string; sizes: string; purpose?: string }[];
    };
    expect(manifest.start_url).toBe("/en/app");
    expect(manifest.display).toBe("standalone");
    const sizes = manifest.icons.map((icon) => icon.sizes);
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(
      true,
    );
    for (const icon of manifest.icons) {
      const file = await request.get(icon.src);
      expect(file.status(), icon.src).toBe(200);
      expect(file.headers()["content-type"]).toContain("image/png");
    }
    const touch = await request.get("/icons/apple-touch-icon.png");
    expect(touch.status()).toBe(200);
  });

  test("links the manifest from the app only, not from the marketing pages", async ({
    page,
    baseURL,
  }) => {
    // The marketing pages stay as light as before (Lighthouse): no manifest request.
    await page.goto("/en");
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
    await signInInvited(page, baseURL!);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      "/manifest.webmanifest",
    );
  });

  test("serves the service worker uncached at the root", async ({
    request,
  }) => {
    const res = await request.get("/sw.js");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("javascript");
    expect(res.headers()["cache-control"]).toContain("no-cache");
  });

  test("registers the service worker in the app and shows the offline page in the right locale", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await waitForController(page);
    const scope = await page.evaluate(
      async () => (await navigator.serviceWorker.ready).scope,
    );
    expect(scope).toBe(`${baseURL}/`);

    await context.setOffline(true);
    await page.goto("/it/app/history");
    await expect(
      page.getByRole("heading", { level: 1, name: "Sei offline" }),
    ).toBeVisible();

    await page.goto("/en/app/check");
    await expect(
      page.getByRole("heading", { level: 1, name: "You're offline" }),
    ).toBeVisible();
    await context.setOffline(false);
  });

  test("never serves API responses from the cache", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await waitForController(page);
    // Online, the API answers (and passes through the worker).
    const online = await page.evaluate(async () => {
      const res = await fetch("/api/health");
      return res.status;
    });
    expect(online).toBe(200);

    await context.setOffline(true);
    const offline = await page.evaluate(async () => {
      try {
        const res = await fetch("/api/health");
        return `status ${res.status}`;
      } catch {
        return "network error";
      }
    });
    expect(offline).toBe("network error");
    const cached = await page.evaluate(async () => {
      const keys = await caches.keys();
      const urls: string[] = [];
      for (const key of keys) {
        const cache = await caches.open(key);
        for (const req of await cache.keys()) urls.push(req.url);
      }
      return urls;
    });
    expect(cached.some((url) => url.includes("/api/"))).toBe(false);
    expect(cached.some((url) => /\/(en|it)\/app/.test(url))).toBe(false);
    await context.setOffline(false);
  });

  test("disables the AI buttons with an explanation while offline", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInInvited(page, baseURL!);
    await page.goto("/en/app/check");
    await expect(page.locator("a[data-ready]").first()).toBeAttached();
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(
      page.getByText("You're offline. Checks need a connection."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Check this photo" }),
    ).toHaveAttribute("aria-disabled", "true");
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(
      page.getByText("You're offline. Checks need a connection."),
    ).toBeHidden();
  });
});
