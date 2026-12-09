import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  FREE_USES_AFTER_SIGN_UP,
  SignUpPrompt,
} from "@/components/app/SignUpPrompt";
import { CheckFlow } from "@/components/check/CheckFlow";
import { VerdictCard } from "@/components/check/VerdictCard";
import { FREE_TIER } from "@/config/pricing";
import type { CheckResult } from "@/server/check/schema";
import en from "../../messages/en.json";
import it_ from "../../messages/it.json";

const messagesByLocale = { en, it: it_ };

function render(element: ReactElement, locale: "en" | "it" = "en") {
  const providerProps = {
    locale,
    messages: messagesByLocale[locale],
  } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, providerProps, element),
  );
}

describe("SignUpPrompt (anonymous visitor out of credit)", () => {
  it("counts the free uses left after signing up, Now and Check together", () => {
    // The anonymous first use may have been a Now or a Check (the redemption merge
    // debits the matching free credit), so the prompt counts both products.
    expect(FREE_USES_AFTER_SIGN_UP).toBe(
      FREE_TIER.now + FREE_TIER.check - FREE_TIER.anonymousFirst,
    );
    expect(FREE_USES_AFTER_SIGN_UP).toBe(5);
  });

  it("links to sign-up and shows no products (en)", () => {
    const html = render(createElement(SignUpPrompt));
    expect(html).toContain("Create an account to keep going");
    expect(html).toContain(
      `You still have ${FREE_USES_AFTER_SIGN_UP} free uses (Now and Check)`,
    );
    expect(html).toContain('href="/en/sign-up"');
    expect(html).not.toContain("Trip Pass");
  });

  it("reads in Italian", () => {
    const html = render(createElement(SignUpPrompt), "it");
    expect(html).toContain("Crea un account per continuare");
    expect(html).toContain(
      `Hai ancora ${FREE_USES_AFTER_SIGN_UP} usi gratuiti (Now e Check)`,
    );
    expect(html).toContain('href="/it/sign-up"');
  });
});

describe("CheckFlow city", () => {
  it("starts on an empty, required 'Choose the city' option without a trip", () => {
    const html = render(
      createElement(CheckFlow, {
        defaultCity: null,
        actorKind: "user",
        photoOptInEnabled: false,
      }),
    );
    expect(html).toMatch(/<select[^>]*required/);
    expect(html).toMatch(
      /<option value="" disabled="" selected="">Choose the city<\/option>/,
    );
    expect(html).not.toMatch(/<option value="rome" selected/);
  });

  it("pre-selects the active trip's city", () => {
    const html = render(
      createElement(CheckFlow, {
        defaultCity: "paris",
        actorKind: "anon",
        photoOptInEnabled: false,
      }),
    );
    expect(html).toMatch(/<option value="paris" selected="">/);
    expect(html).not.toContain("Choose the city");
  });
});

describe("VerdictCard typical range", () => {
  const result = (city: CheckResult["city"]): CheckResult =>
    ({
      requestId: "00000000-0000-4000-8000-000000000001",
      verdict: "green",
      confidence: "high",
      beta: false,
      items: [
        {
          name: "Espresso",
          askedEur: 1.2,
          rangeEur: [1, 1.5],
          fromDataset: true,
        },
      ],
      hiddenCosts: [],
      instead: "",
      scams: [],
      savedEur: 0,
      city,
    }) as unknown as CheckResult;

  it("names the city for a launch city", () => {
    expect(
      render(createElement(VerdictCard, { result: result("rome") })),
    ).toContain("Typical in Rome:");
  });

  it("drops the city for 'other' (en and it)", () => {
    const enHtml = render(
      createElement(VerdictCard, { result: result("other") }),
    );
    expect(enHtml).toContain("Typical: ");
    expect(enHtml).not.toContain("Somewhere else");
    const itHtml = render(
      createElement(VerdictCard, { result: result("other") }),
      "it",
    );
    expect(itHtml).toContain("Tipico: da ");
    expect(itHtml).not.toContain("Altrove");
  });

  it("labels a result outside the launch cities as beta (en and it)", () => {
    expect(
      render(createElement(VerdictCard, { result: result("other") })),
    ).toContain("Beta outside launch cities");
    expect(
      render(createElement(VerdictCard, { result: result("other") }), "it"),
    ).toContain("Beta fuori dalle città di lancio");
    expect(
      render(createElement(VerdictCard, { result: result("rome") })),
    ).not.toContain("outside launch cities");
  });
});
