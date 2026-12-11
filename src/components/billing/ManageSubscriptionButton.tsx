"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** Opens the Stripe Customer Portal (cancel, invoices, card) for the Annual plan. */
export function ManageSubscriptionButton() {
  const locale = useLocale();
  const t = useTranslations("Pass.annual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function open() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        url?: string;
      };
      if (response.ok && body.url) {
        window.location.assign(body.url);
        return;
      }
    } catch {
      // Announced below.
    }
    setError(true);
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="secondary"
        onClick={open}
        disabled={busy}
        aria-busy={busy}
        className="disabled:cursor-wait disabled:opacity-60"
      >
        {t("manage")}
      </Button>
      <p role="status" className="text-muted text-sm">
        {error ? t("manageError") : null}
      </p>
    </div>
  );
}
