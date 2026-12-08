import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { assertAppEnabled } from "@/server/app-enabled";
import { startInviteAction } from "./actions";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "Invite.start" });
  return {
    title: t("metaTitle", { brand: brand.name }),
    robots: { index: false, follow: false },
  };
}

// Where a valid invite link lands (it has set ts_invite). Static: the page reads no
// cookie; the Start button's server action does, and claims the first use only then,
// so a scanner that merely follows the link claims nothing.
export default async function InviteStartPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  assertAppEnabled();
  const t = await getTranslations({ locale, namespace: "Invite.start" });

  return (
    <Container className="flex flex-col items-start gap-6 py-16">
      <h1 className="font-heading text-3xl font-extrabold tracking-tight text-balance lg:text-4xl">
        {t("title", { brand: brand.name })}
      </h1>
      <p className="text-muted max-w-prose text-lg">
        {t("lead", { brand: brand.name })}
      </p>
      <form action={startInviteAction}>
        <input type="hidden" name="locale" value={locale} />
        <Button type="submit">{t("cta")}</Button>
      </form>
      <p className="text-muted max-w-prose text-sm">{t("note")}</p>
    </Container>
  );
}
