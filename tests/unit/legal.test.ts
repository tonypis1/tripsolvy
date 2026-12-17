import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BETA } from "@/config/beta";
import { brand } from "@/config/brand";
import { LEGAL } from "@/config/legal";
import { routing } from "@/i18n/routing";
import { LEGAL_SLUGS, getLegalDoc, renderLegalMarkdown } from "@/lib/legal";

const root = fileURLToPath(new URL("../../", import.meta.url));

describe("LEGAL config", () => {
  it("holds the founder-provided controller and is a draft until the lawyer reviews the beta texts", () => {
    expect(LEGAL).toEqual({
      reviewedByLawyer: false,
      controllerName: "Tony Pis",
      contactEmail: brand.supportEmail,
      lastUpdated: "2026-12-17",
    });
  });
});

describe("NEXT_LOCALE cookie", () => {
  it("lasts 1 year, as the cookie policy states", () => {
    expect(routing.localeCookie).toMatchObject({ maxAge: 31_536_000 });
  });
});

describe("legal documents", () => {
  it("covers privacy, terms and cookies", () => {
    expect([...LEGAL_SLUGS]).toEqual(["privacy", "terms", "cookies"]);
  });

  for (const locale of routing.locales) {
    for (const slug of LEGAL_SLUGS) {
      describe(`${locale}/${slug}`, () => {
        it("exists as markdown without a brand literal (placeholders only)", () => {
          const raw = readFileSync(
            `${root}content/legal/${locale}/${slug}.md`,
            "utf8",
          );
          expect(raw).not.toMatch(/tripsolvy/i);
          expect(raw.startsWith("# ")).toBe(true);
        });

        it("renders a title and HTML with the contact email and no placeholder left", async () => {
          const doc = await getLegalDoc(locale, slug);
          expect(doc.title.length).toBeGreaterThan(0);
          expect(doc.title).not.toMatch(/[{}]/);
          expect(doc.html).toContain(LEGAL.contactEmail);
          expect(doc.html).not.toMatch(/\{[A-Za-z]+\}/);
          // The page renders the title as its only h1.
          expect(doc.html).not.toContain("<h1");
          expect(doc.html).toContain("<h2");
        });
      });
    }

    it(`${locale}: the privacy notice names the controller, the vendors and the Garante`, async () => {
      const { html } = await getLegalDoc(locale, "privacy");
      expect(html).toContain(LEGAL.controllerName);
      expect(html).toContain(brand.name);
      expect(html).toContain("garanteprivacy.it");
      for (const vendor of [
        "Vercel",
        "Neon",
        "Resend",
        "Upstash",
        "PostHog",
        "Anthropic",
        "Clerk",
        "Stripe",
        "Sentry",
        "Google",
        "MET Norway",
        "OpenStreetMap",
      ]) {
        expect(html).toContain(vendor);
      }
    });

    it(`${locale}: the cookie policy lists every cookie and storage key`, async () => {
      const { html } = await getLegalDoc(locale, "cookies");
      for (const key of [
        "NEXT_LOCALE",
        "ts_consent",
        "ts_theme",
        "ts_now_defaults",
        "ph_",
        "ts_anon",
        "ts_invite",
        "__client",
        "__client_uat",
        "__session",
        "__cf_bm",
        "_cfuvid",
        "__clerk_environment",
        "ts-offline-v1",
        "ts-static-v1",
      ]) {
        expect(html).toContain(key);
      }
    });

    it(`${locale}: the terms state the configured end of the beta`, async () => {
      const { html } = await getLegalDoc(locale, "terms");
      expect(BETA.endsAt).not.toBeNull();
      const end = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "it-IT", {
        dateStyle: "long",
        timeZone: "Europe/Rome",
      }).format(new Date(BETA.endsAt ?? 0));
      expect(html).toContain(end);
    });
  }
});

describe("renderLegalMarkdown", () => {
  it("substitutes the placeholders from config", () => {
    const html = renderLegalMarkdown(
      "## {brand}\n\n{controllerName} · {contactEmail} · {lastUpdated}",
    );
    expect(html).toContain(`<h2>${brand.name}</h2>`);
    expect(html).toContain(LEGAL.controllerName);
    expect(html).toContain(LEGAL.contactEmail);
    expect(html).toContain(LEGAL.lastUpdated);
  });

  it("strips scripts, event handlers and javascript: links", () => {
    const html = renderLegalMarkdown(
      '<script>alert(1)</script>\n\n<img src="x" onerror="alert(1)">\n\n[x](javascript:alert(1))',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
  });

  it("keeps tables (the cookie list) and links", () => {
    const html = renderLegalMarkdown(
      "| a | b |\n|---|---|\n| 1 | 2 |\n\n[site](https://example.com)",
    );
    expect(html).toContain("<table>");
    expect(html).toContain('href="https://example.com"');
  });
});
