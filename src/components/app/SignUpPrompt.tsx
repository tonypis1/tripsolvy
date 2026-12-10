import { useLocale, useTranslations } from "next-intl";
import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import { FREE_TIER } from "@/config/pricing";

/**
 * Free uses left once an anonymous visitor signs up (D9b): the whole free tier, Now and
 * Check together, minus the anonymous first use. That use may have been a Now or a Check
 * (the redemption merge debits the matching free credit), so the total is what is
 * certain whichever it was.
 */
export const FREE_USES_AFTER_SIGN_UP =
  FREE_TIER.now + FREE_TIER.check - FREE_TIER.anonymousFirst;

/**
 * An anonymous visitor out of credit is not shown the products: the rest of the free
 * tier needs an account (D9b), so the way on is signing up.
 */
export function SignUpPrompt({
  headingRef,
}: {
  /** Lets the parent move focus here when the prompt replaces the form. */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const locale = useLocale();
  const t = useTranslations("Paywall.signUp");
  return (
    <section aria-labelledby="sign-up-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2
          id="sign-up-title"
          ref={headingRef}
          tabIndex={-1}
          className="font-heading text-2xl font-extrabold focus-visible:outline-none"
        >
          {t("title")}
        </h2>
        <p className="text-muted">
          {t("lead", { count: FREE_USES_AFTER_SIGN_UP })}
        </p>
      </div>
      <div>
        <Button href={`/${locale}/sign-up`}>{t("cta")}</Button>
      </div>
    </section>
  );
}
