import { Baby, Briefcase, Footprints, Wine } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";
import { NowCardCarousel } from "@/components/mocks/NowCardCarousel";

const CARDS = [
  { n: 1, minutes: 6, time: "23:00" },
  { n: 2, minutes: 4, time: "21:30" },
  { n: 3, minutes: 9, time: "22:30" },
] as const;

export async function NowSection({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });

  const modes = [
    { icon: Briefcase, label: t("now.modeBleisure") },
    { icon: Baby, label: t("now.modeStroller") },
    { icon: Footprints, label: t("now.modeSlow") },
    { icon: Wine, label: t("now.modeEvening") },
  ];

  return (
    <LandingSection id="now">
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
        <div className="lg:col-span-5">
          <SectionTitle id="now">{t("now.title")}</SectionTitle>
          <SectionLead>{t("now.lead")}</SectionLead>
          <h3 className="font-heading mt-10 text-xl font-bold">
            {t("now.modesTitle")}
          </h3>
          <ul
            data-ui=""
            className="bg-surface mt-4 flex flex-wrap gap-2 rounded-[20px] p-4"
          >
            {modes.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="bg-surface-2 flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium"
              >
                <Icon aria-hidden="true" className="text-accent-2 size-4" />
                {label}
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-surface flex items-center justify-center rounded-[24px] px-6 py-10 sm:px-10 lg:col-span-6 lg:col-start-7 lg:h-[600px]">
          <NowCardCarousel
            label={t("now.carouselLabel")}
            pauseLabel={t("now.pause")}
            playLabel={t("now.play")}
            cardOf={CARDS.map((_, i) =>
              t("now.cardOf", { current: i + 1, total: CARDS.length }),
            )}
            labels={{
              example: t("mock.example"),
              exampleTag: t("mock.exampleTag"),
              nowLabel: t("mock.nowLabel"),
              planB: t("mock.planB"),
              go: t("mock.go"),
              spin: t("mock.spin"),
            }}
            cards={CARDS.map(({ n, minutes, time }) => ({
              name: t(`mock.card${n}Name`),
              why: t(`mock.card${n}Why`),
              walk: t("mock.walk", { minutes }),
              openUntil: t("mock.openUntil", { time }),
              price: t(`mock.card${n}Price`),
              planB: t(`mock.card${n}PlanB`),
            }))}
          />
        </div>
      </div>
    </LandingSection>
  );
}
