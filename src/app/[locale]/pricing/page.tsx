import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { routing } from "@/i18n/routing";

// Placeholder: the real pricing content arrives in Block B.
export default async function PricingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);

  const t = await getTranslations("Pricing");

  return (
    <Container className="py-12">
      <h1 className="text-3xl font-extrabold">{t("title")}</h1>
    </Container>
  );
}
