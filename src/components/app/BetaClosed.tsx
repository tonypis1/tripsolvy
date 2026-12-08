import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";

/**
 * "The beta is closed — join the waitlist". Shown to accounts without a redeemed
 * invite and for any invite link that does not open (unknown, revoked, redeemed or
 * rate limited: the reason is never revealed).
 */
export async function BetaClosed({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Invite.closed" });

  return (
    <Container className="flex flex-col items-start gap-6 py-16">
      <h1 className="font-heading text-3xl font-extrabold tracking-tight text-balance lg:text-4xl">
        {t("title")}
      </h1>
      <p className="text-muted max-w-prose text-lg">
        {t("lead", { brand: brand.name })}
      </p>
      <Button href={`/${locale}#waitlist`}>{t("cta")}</Button>
      {/* For invitees who signed up on another device (no ts_invite here). */}
      <p className="text-muted max-w-prose text-sm">{t("hasInvite")}</p>
    </Container>
  );
}
