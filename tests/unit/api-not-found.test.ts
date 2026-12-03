import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));

describe("unknown /api routes", () => {
  it("answer 404 JSON with no-store for every method", async () => {
    const route = await import("@/app/api/[...path]/route");
    for (const handler of [
      route.GET,
      route.POST,
      route.PUT,
      route.PATCH,
      route.DELETE,
      route.HEAD,
      route.OPTIONS,
    ]) {
      const response = await handler();
      expect(response.status).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual({ error: "not_found" });
    }
  });
});
