import { getTranslations } from "next-intl/server";
import {
  CityPhoto,
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";

export async function HowItWorks({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });
  const steps = [1, 2, 3] as const;

  return (
    <LandingSection id="how" ground="surface">
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
        <div className="lg:col-span-5">
          <SectionTitle id="how">{t("how.title")}</SectionTitle>
          <SectionLead>{t("how.lead")}</SectionLead>
          <ol className="mt-10 flex flex-col gap-7">
            {steps.map((n) => (
              <li key={n}>
                <span
                  aria-hidden="true"
                  className="bg-accent text-on-accent font-heading flex size-9 items-center justify-center rounded-full text-base font-extrabold"
                >
                  {n}
                </span>
                <div className="mt-3">
                  <h3 className="font-heading text-xl font-bold">
                    {t(`how.step${n}Title`)}
                  </h3>
                  <p className="text-muted mt-1 max-w-[44ch]">
                    {t(`how.step${n}Body`)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative h-[280px] overflow-hidden rounded-[24px] sm:h-[420px] lg:col-span-6 lg:col-start-7 lg:h-[600px]">
          <CityPhoto
            id="lisbon"
            alt={t("photos.lisbon")}
            sizes="(min-width: 1024px) 800px, 120vw"
          />
        </div>
      </div>
    </LandingSection>
  );
}
