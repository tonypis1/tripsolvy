"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { track } from "@/lib/analytics";

export type BuyProduct = "trip_pass" | "check_pack" | "annual";

type Refusal = "limit_reached" | "pass_active" | "account_required";
const REFUSALS: readonly string[] = [
  "limit_reached",
  "pass_active",
  "account_required",
] satisfies Refusal[];

/**
 * Opens a Stripe Checkout (test mode) for one product: asks the server for a Checkout
 * Session and goes there. A refusal (3 test purchases done, a Trip Pass already
 * waiting, no account) or a failure is announced next to the button.
 */
export function BuyButton({
  product,
  name,
  describedBy,
}: {
  product: BuyProduct;
  /** The product name, read after "Buy" by screen readers. */
  name: string;
  /** Id of the test card notice, read with the button. */
  describedBy: string;
}) {
  const locale = useLocale();
  const t = useTranslations("Paywall");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function buy() {
    track("checkout_started", { product });
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, locale }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (response.ok && body.url) {
        setMessage(t("checkout.redirecting"));
        window.location.assign(body.url);
        return;
      }
      setMessage(
        body.error && REFUSALS.includes(body.error)
          ? t(`checkout.errors.${body.error as Refusal}`)
          : t("checkout.errors.generic"),
      );
    } catch {
      setMessage(t("checkout.errors.generic"));
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        onClick={buy}
        disabled={busy}
        aria-busy={busy}
        aria-describedby={describedBy}
        className="disabled:cursor-wait disabled:opacity-60"
      >
        {t("buy")}
        <span className="sr-only"> {name}</span>
      </Button>
      <p role="status" className="text-muted text-sm">
        {message}
      </p>
    </div>
  );
}
