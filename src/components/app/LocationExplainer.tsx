"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/Button";

/**
 * Shown before any browser location prompt: why we ask, that it is not stored, and the
 * alternative. Moves focus to its heading so a keyboard or screen-reader user lands on
 * it. Reused by Now.
 */
export function LocationExplainer({
  onAllow,
  onDecline,
}: {
  onAllow: () => void;
  onDecline: () => void;
}) {
  const t = useTranslations("Location");
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section
      aria-labelledby={titleId}
      className="bg-surface-2 flex flex-col gap-3 rounded-2xl p-4"
    >
      <h3
        id={titleId}
        ref={heading}
        tabIndex={-1}
        className="font-heading text-lg font-extrabold focus-visible:outline-none"
      >
        {t("title")}
      </h3>
      <p>{t("why")}</p>
      <p>{t("notStored")}</p>
      <p className="text-muted text-sm">{t("alternative")}</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={onAllow}>{t("allow")}</Button>
        <Button variant="secondary" onClick={onDecline}>
          {t("decline")}
        </Button>
      </div>
    </section>
  );
}
