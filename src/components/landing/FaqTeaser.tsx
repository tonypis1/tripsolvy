import { getTranslations } from "next-intl/server";
import { LandingSection, SectionTitle } from "@/components/landing/Section";
import { Button } from "@/components/ui/Button";

export async function FaqTeaser({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });
  const items = [1, 2, 3, 4] as const;

  return (
    <LandingSection id="faq" ground="surface">
      <SectionTitle id="faq">{t("faq.title")}</SectionTitle>
      <dl className="mt-12 grid gap-x-6 gap-y-12 md:grid-cols-2 lg:mt-16 lg:gap-y-16">
        {items.map((n) => (
          <div key={n} className="border-surface-2 border-t pt-6">
            <dt className="font-heading text-xl font-bold lg:text-2xl">
              {t(`faq.q${n}`)}
            </dt>
            <dd className="text-muted mt-3 max-w-[48ch] lg:text-lg">
              {t(`faq.a${n}`)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-12 lg:mt-16">
        <Button href={`/${locale}/faq`} variant="secondary">
          {t("faq.link")}
        </Button>
      </div>
    </LandingSection>
  );
}
