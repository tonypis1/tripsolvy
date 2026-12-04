import { expect, test } from "@playwright/test";

// These run against a fresh `next start`; the first request must already be
// correct (no warm-up) and the 404 text must be in the server HTML.
test("/en/de is a 404 with server-rendered English text", async ({
  request,
}) => {
  const response = await request.get("/en/de");
  expect(response.status()).toBe(404);
  expect(await response.text()).toContain("Page not found");
});

test("/it/xyz is a 404 with server-rendered Italian text", async ({
  request,
}) => {
  const response = await request.get("/it/xyz");
  expect(response.status()).toBe(404);
  expect(await response.text()).toContain("Pagina non trovata");
});

test("unknown dotted path is a 404", async ({ request }) => {
  const response = await request.get("/nope.txt");
  expect(response.status()).toBe(404);
});
