import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfirmOutcomeView } from "@/components/waitlist/ConfirmOutcomeView";
import en from "../../messages/en.json";
import it_ from "../../messages/it.json";

const messagesByLocale = { en, it: it_ };

function render(
  outcome: Parameters<typeof ConfirmOutcomeView>[0]["outcome"],
  locale: "en" | "it",
) {
  const messages = messagesByLocale[locale];
  const t = createTranslator({
    locale,
    messages,
    namespace: "Waitlist.confirm",
  });
  const providerProps = { locale, messages } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      providerProps,
      createElement(ConfirmOutcomeView, {
        outcome,
        locale,
        t: (key: string) => t(key as never),
      }),
    ),
  );
}

describe("ConfirmOutcomeView", () => {
  it("shows the sign-up form again when the link has expired (Italian)", () => {
    const html = render("expired", "it");
    expect(html).toContain("Questo link è scaduto");
    expect(html).toContain("<form");
    expect(html).toContain("La tua email");
    expect(html).toContain("Entra in lista");
    // No resend button that could be scripted: only the normal sign-up form.
    expect(html).not.toMatch(/reinvia|resend/i);
  });

  it("renders field borders with a 3:1 token and keeps the privacy link out of the label", () => {
    const html = render("expired", "en");
    // WCAG 1.4.11: --muted reaches >= 3:1 on --bg and --surface (contrast.test.ts).
    expect(html).toContain("border-muted");
    expect(html).not.toContain("border-current/25");
    // No link nested inside any <label>; the privacy link describes the checkbox.
    expect(html).not.toMatch(/<label[^>]*>(?:(?!<\/label>)[\s\S])*<a /);
    const describedBy = /type="checkbox"[^>]*aria-describedby="([^"]+)"/.exec(
      html,
    )?.[1];
    expect(describedBy).toBeTruthy();
    expect(html).toMatch(
      new RegExp(`id="${describedBy}"[^>]*>(?:(?!</p>)[\\s\\S])*<a `),
    );
  });

  it("shows 'you're in' with next steps and no form when confirmed", () => {
    const html = render("confirmed", "en");
    expect(html).toContain("You&#x27;re in!");
    expect(html).not.toContain("<form");
  });

  it("links back to the form for invalid links, without a form", () => {
    const html = render("invalid", "en");
    expect(html).toContain("This link doesn&#x27;t work");
    expect(html).toContain('href="/en#waitlist"');
    expect(html).not.toContain("<form");
  });
});
