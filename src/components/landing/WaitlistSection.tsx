import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  CityPhoto,
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";

// <section id="waitlist">. `form` is the slot for <WaitlistForm /> (Task 11);
// until then the section shows a "coming soon" note in its place.
export async function WaitlistSection({
  locale,
  form,
}: {
  locale: string;
  form?: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "Landing" });

  const next = [t("waitlist.next1"), t("waitlist.next2"), t("waitlist.next3")];

  return (
    <LandingSection id="waitlist">
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
        <div className="lg:col-span-5">
          <SectionTitle id="waitlist">{t("waitlist.title")}</SectionTitle>
          <SectionLead>{t("waitlist.lead")}</SectionLead>
          <div className="mt-8" data-waitlist-slot="">
            {form ?? (
              <p className="text-accent-2 text-sm font-semibold">
                {t("waitlist.soon")}
              </p>
            )}
          </div>
          <h3 className="font-heading mt-10 text-xl font-bold">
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
        <div className="relative h-[280px] overflow-hidden rounded-[24px] sm:h-[420px] lg:col-span-6 lg:col-start-7 lg:h-[600px]">
          <CityPhoto
            id="amsterdam"
            alt={t("photos.amsterdam")}
            sizes="(min-width: 1024px) 750px, 120vw"
          />
        </div>
      </div>
    </LandingSection>
  );
}
