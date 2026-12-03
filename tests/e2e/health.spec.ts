import { expect, test } from "@playwright/test";

test("health endpoint reports ok and is not cached", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(body.status).toBe("ok");
  expect(typeof body.commit).toBe("string");
});
