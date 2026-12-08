import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { routing } from "@/i18n/routing";

// Placeholder: the real home and the invite gate replace this page in the next task.
export default async function AppHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "App" });

  return (
    <Container className="flex flex-col gap-6 py-12">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <p className="text-muted max-w-prose">{t("lead")}</p>
    </Container>
  );
}
