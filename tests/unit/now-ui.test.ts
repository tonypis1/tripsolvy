import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PaywallPrompt } from "@/components/app/PaywallPrompt";
import { NowCardLive } from "@/components/now/NowCardLive";
import { NowForm } from "@/components/now/NowForm";
import { SpinDeck } from "@/components/now/SpinDeck";
import { TooFew } from "@/components/now/TooFew";
import { FALLBACK_NOW_DEFAULTS } from "@/lib/now-defaults";
import type { NowOption, NowProposal } from "@/server/now/schema";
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

const option = (over: Partial<NowOption> = {}): NowOption => ({
  placeId: "osm:node:1",
  name: "Trattoria Esempio",
  reason: "Home cooking two minutes away.",
  tip: "Ask for the dish of the day.",
  walkMinutes: 4,
  openUntil: "15:00",
  mapsUrl:
    "https://www.google.com/maps/dir/?api=1&destination=38.7,-9.1&travelmode=walking",
  ...over,
});

const proposal = (over: Partial<NowProposal> = {}): NowProposal => ({
  requestId: "00000000-0000-4000-8000-000000000001",
  primary: option(),
  planB: option({ placeId: "osm:node:2", name: "Bar Ensaio", tip: "" }),
  spins: [option({ placeId: "osm:node:3", name: "Miradouro" })],
  weather: { tempC: 18, condition: "clear" },
  city: "lisbon",
  ...over,
});

const noop = () => {};

describe("NowCardLive", () => {
  it("shows the place, why, walk, closing time, tip and a maps link, and no Example tag", () => {
    const html = render(createElement(NowCardLive, { option: option() }));
    expect(html).toContain("Trattoria Esempio");
    expect(html).toContain("Home cooking two minutes away.");
    expect(html).toContain("4 min walk");
    expect(html).toContain("Open until 15:00");
    expect(html).toContain("Ask for the dish of the day.");
    expect(html).toMatch(
      /<a[^>]*href="https:\/\/www.google.com\/maps\/dir\/\?api=1&amp;destination=38.7,-9.1&amp;travelmode=walking"[^>]*target="_blank"/,
    );
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("data-example-tag");
    expect(html).not.toContain("Example");
  });

  it("reads in Italian and handles a place with no closing time", () => {
    const html = render(
      createElement(NowCardLive, { option: option({ openUntil: null }) }),
      "it",
    );
    expect(html).toContain("4 min a piedi");
    expect(html).toContain("Nessun orario di chiusura indicato");
    expect(
      render(createElement(NowCardLive, { option: option() }), "it"),
    ).toContain("Aperto fino alle 15:00");
  });

  it("leaves out an empty tip", () => {
    const html = render(
      createElement(NowCardLive, { option: option({ tip: "" }) }),
    );
    expect(html).not.toContain("Tip");
  });
});

describe("SpinDeck", () => {
  it("shows plan B smaller, the spins left, the weather and the credits", () => {
    const html = render(
      createElement(SpinDeck, { result: proposal(), onGo: noop }),
    );
    expect(html).toContain("Plan B");
    expect(html).toContain("Bar Ensaio");
    expect(html).toContain("1 spin left");
    expect(html).toContain("18°");
    expect(html).toContain("clear");
    expect(html).toContain('href="https://www.openstreetmap.org/copyright"');
    expect(html).toContain("© OpenStreetMap contributors");
    expect(html).toContain('href="https://www.met.no/en"');
    expect(html).toContain("MET Norway (CC BY 4.0)");
    expect(html).toContain("Opening hours from OpenStreetMap: check on site.");
    expect(html).not.toContain("Beta outside launch cities");
  });

  it("labels a city outside the launch cities as beta, and skips missing weather", () => {
    const html = render(
      createElement(SpinDeck, {
        result: proposal({ city: "other", weather: null, spins: [] }),
        onGo: noop,
      }),
      "it",
    );
    expect(html).toContain("Beta fuori dalle città di lancio");
    expect(html).not.toContain("°");
    expect(html).toMatch(/aria-disabled="true"[^>]*>[^<]*Gira la carta/);
  });
});

describe("TooFew", () => {
  it("is honest: nothing to propose, no credit used, and what to change", () => {
    const widen = render(createElement(TooFew, { suggestion: "widen" }));
    expect(widen).toContain("No credit used");
    expect(widen).toContain("more energy");
    const change = render(
      createElement(TooFew, { suggestion: "change_intent" }),
      "it",
    );
    expect(change).toContain("Nessun credito usato");
    expect(change).toContain("cambiare cosa ti va");
  });
});

describe("NowForm defaults", () => {
  it("starts from the remembered choices", () => {
    const html = render(
      createElement(NowForm, {
        initial: {
          ...FALLBACK_NOW_DEFAULTS,
          intent: "drink",
          energy: "high",
          stroller: true,
        },
        tripCity: null,
        pending: false,
        onSubmit: noop,
      }),
    );
    const checked = (html.match(/<input[^>]*>/g) ?? [])
      .filter((tag) => tag.includes('checked=""'))
      .map(
        (tag) =>
          /value="([^"]*)"/.exec(tag)?.[1] ?? /name="([^"]*)"/.exec(tag)?.[1],
      );
    expect(checked).toEqual(["drink", "2", "high", "solo", "stroller"]);
  });

  it("offers the trip city's centre as the area, never 'other'", () => {
    const html = render(
      createElement(NowForm, {
        initial: { ...FALLBACK_NOW_DEFAULTS, place: "paris" },
        tripCity: "paris",
        pending: false,
        onSubmit: noop,
      }),
    );
    expect(html).toMatch(/<option value="paris" selected="">/);
    expect(html).not.toContain('value="other"');
  });
});

describe("PaywallPrompt for Now", () => {
  it("speaks about Now and leaves out the Check Pack", () => {
    const html = render(
      createElement(PaywallPrompt, { reason: "no_credit", service: "now" }),
    );
    expect(html).toContain("free Now picks");
    expect(html).toContain("Trip Pass");
    expect(html).not.toContain("Check Pack");
  });

  it.each([
    ["en", "Never a real card"],
    ["it", "mai una carta vera"],
  ] as const)("names the Stripe test card in %s", (locale, warning) => {
    const html = render(
      createElement(PaywallPrompt, { reason: "no_credit" }),
      locale,
    );
    expect(html).toContain("4242 4242 4242 4242");
    expect(html).toContain(warning);
  });

  it("offers a pass for this city when the pass is for another one", () => {
    const html = render(
      createElement(PaywallPrompt, {
        reason: "pass_other_city",
        passCity: "lisbon",
        service: "now",
      }),
      "it",
    );
    expect(html).toContain("Lisbona");
    expect(html).toContain("Trip Pass");
    expect(html).not.toContain("Check Pack");
  });
});
