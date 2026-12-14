"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { brand } from "@/config/brand";
import type { CityCode } from "@/config/cities";
import { track } from "@/lib/analytics";

type State =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "ready"; id: string; url: string; message: string }
  | { kind: "stopped" }
  | { kind: "error" };

/**
 * Shares a Check verdict by link: creates the share (once per request), then opens the
 * system share sheet (Web Share API) or copies the link. The link stays visible, with
 * a way to stop sharing it.
 */
export function ShareButton({
  requestId,
  city,
}: {
  requestId: string;
  city: CityCode;
}) {
  const locale = useLocale();
  const t = useTranslations("Check.share");
  const cities = useTranslations("Check.cities");
  const linkId = useId();
  const [state, setState] = useState<State>({ kind: "idle" });

  async function share() {
    setState({ kind: "busy" });
    try {
      const response = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      });
      const body = (await response.json().catch(() => ({}))) as { id?: string };
      if (!response.ok || !body.id) throw new Error("share failed");
      const url = `${window.location.origin}/${locale}/s/${body.id}`;
      track("check_card_shared");
      let message = "";
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: brand.name,
            text: t("text", { brand: brand.name, city: cities(city) }),
            url,
          });
          message = t("shared");
        } catch {
          // Closed by the user, or refused: the link below still works.
        }
      } else {
        try {
          await navigator.clipboard.writeText(url);
          message = t("copied");
        } catch {
          // No clipboard access: the link below can be copied by hand.
        }
      }
      setState({ kind: "ready", id: body.id, url, message });
    } catch {
      setState({ kind: "error" });
    }
  }

  async function stop(id: string) {
    setState({ kind: "busy" });
    const response = await fetch(`/api/share/${id}`, {
      method: "DELETE",
    }).catch(() => null);
    setState(response?.ok ? { kind: "stopped" } : { kind: "error" });
  }

  return (
    <div className="border-surface-2 flex flex-col gap-3 border-t pt-4">
      {state.kind === "ready" ? (
        <>
          <label htmlFor={linkId} className="text-sm font-semibold">
            {t("linkLabel")}
          </label>
          <input
            id={linkId}
            readOnly
            value={state.url}
            onFocus={(event) => event.currentTarget.select()}
            className="bg-surface-2 min-h-11 w-full rounded-xl px-3 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={() => stop(state.id)}>
              {t("stop")}
            </Button>
          </div>
        </>
      ) : (
        <div>
          <Button
            variant="secondary"
            onClick={share}
            disabled={state.kind === "busy"}
            aria-busy={state.kind === "busy"}
            className="disabled:cursor-wait disabled:opacity-60"
          >
            {state.kind === "busy" ? t("sharing") : t("button")}
          </Button>
        </div>
      )}
      <p role="status" className="text-muted text-sm">
        {state.kind === "ready"
          ? state.message
          : state.kind === "stopped"
            ? t("stopped")
            : state.kind === "error"
              ? t("error")
              : null}
      </p>
    </div>
  );
}
