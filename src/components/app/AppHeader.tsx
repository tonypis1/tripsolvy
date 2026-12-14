import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { BetaBadge } from "@/components/app/BetaBadge";
import { FeedbackLink } from "@/components/app/FeedbackLink";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";

/**
 * The app bar under the site header: the beta badge, the app sections and, during the invite-only
 * anonymous first use, a prompt to create an account (the code is redeemed after it).
 */
export async function AppHeader({
  locale,
  anonymous,
}: {
  locale: string;
  anonymous: boolean;
}) {
  const t = await getTranslations({ locale, namespace: "App.header" });

  return (
    <div className="border-surface-2 border-b">
      <Container className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          {t("label")}
          <BetaBadge label={t("beta")} />
        </p>
        <nav aria-label={t("nav")}>
          <ul className="flex flex-wrap items-center gap-x-1 text-sm">
            {(
              [
                ["home", `/${locale}/app`],
                ["history", `/${locale}/app/history`],
                ["pass", `/${locale}/app/pass`],
                ["account", `/${locale}/app/account`],
              ] as const
            ).map(([key, href]) => (
              <li key={key}>
                <Link
                  href={href}
                  className="hover:bg-surface-2 focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-3 font-semibold focus-visible:outline-2"
                >
                  {t(key)}
                </Link>
              </li>
            ))}
            <li>
              <FeedbackLink
                label={t("feedback")}
                subject={t("feedbackSubject", { brand: brand.name })}
                className="hover:bg-surface-2 focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-3 font-semibold focus-visible:outline-2"
              />
            </li>
          </ul>
        </nav>
        {anonymous ? (
          <div className="flex flex-1 flex-wrap items-center justify-end gap-x-4 gap-y-2">
            <p className="text-muted max-w-prose text-sm">
              {t("anonNotice", { brand: brand.name })}
            </p>
            <Button href={`/${locale}/sign-up`} variant="secondary">
              {t("createAccount")}
            </Button>
          </div>
        ) : null}
      </Container>
    </div>
  );
}
