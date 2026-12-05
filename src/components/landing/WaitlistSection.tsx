import { getTranslations } from "next-intl/server";
import {
  CityPhoto,
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";
import { WaitlistForm } from "@/components/waitlist/WaitlistForm";

// <section id="waitlist">: the sign-up form on the left; the photograph and
// "what happens next" on the right (stacked under the form on phones).
export async function WaitlistSection({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });

  const next = [t("waitlist.next1"), t("waitlist.next2"), t("waitlist.next3")];

  return (
    <LandingSection id="waitlist" phoneScreens={2}>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
        <div className="lg:col-span-6">
          <SectionTitle id="waitlist">{t("waitlist.title")}</SectionTitle>
          <SectionLead>{t("waitlist.lead")}</SectionLead>
          <div className="mt-8">
            <WaitlistForm locale={locale} />
          </div>
        </div>
        <div className="flex flex-col gap-8 lg:col-span-5 lg:col-start-8">
          <div className="relative h-[240px] overflow-hidden rounded-[24px] sm:h-[320px] lg:h-[360px]">
            <CityPhoto
              id="amsterdam"
              alt={t("photos.amsterdam")}
              sizes="(min-width: 1024px) 620px, 120vw"
            />
          </div>
          <div>
            <h3 className="font-heading text-xl font-bold">
              {t("waitlist.nextTitle")}
            </h3>
            <ol className="mt-4 flex flex-col gap-3">
              {next.map((text, i) => (
                <li key={text}>
                  <span className="text-accent font-heading font-extrabold">
                    {i + 1}.
                  </span>{" "}
                  {text}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </LandingSection>
  );
}
