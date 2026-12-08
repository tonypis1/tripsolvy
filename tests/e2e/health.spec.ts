import { expect, test } from "@playwright/test";

test("health endpoint reports ok and is not cached", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(body.status).toBe("ok");
  expect(typeof body.commit).toBe("string");
});

test("API paths are never locale-redirected or rewritten", async ({
  request,
}) => {
  const response = await request.get("/api/health", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  expect((await response.json()).status).toBe("ok");
});
