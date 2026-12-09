import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import type { NowTooFew } from "@/server/now/schema";

/**
 * Fewer than 2 places open nearby: no proposal is invented and no credit is used. Says
 * so plainly and suggests what to change (a longer walk, or another intent).
 */
export function TooFew({
  suggestion,
  headingRef,
  onAgain,
}: {
  suggestion: NowTooFew["suggestion"];
  /** Lets the flow move focus here when the answer replaces the form. */
  headingRef?: Ref<HTMLHeadingElement>;
  onAgain?: () => void;
}) {
  const t = useTranslations("Now.tooFew");
  return (
    <section
      aria-labelledby="now-too-few"
      className="bg-surface flex flex-col gap-3 rounded-2xl p-5 sm:p-6"
    >
      <h2
        id="now-too-few"
        ref={headingRef}
        tabIndex={-1}
        className="font-heading text-2xl font-extrabold focus-visible:outline-none"
      >
        {t("title")}
      </h2>
      <p>{t(suggestion)}</p>
      <p className="text-muted text-sm font-semibold">{t("free")}</p>
      {onAgain ? (
        <div>
          <Button onClick={onAgain}>{t("again")}</Button>
        </div>
      ) : null}
    </section>
  );
}
