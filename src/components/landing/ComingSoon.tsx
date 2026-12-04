import {
  CalendarClock,
  CloudRain,
  House,
  MapPin,
  TrainFront,
} from "lucide-react";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import {
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";

// A small, decorative fragment of each future screen (aria-hidden: the card
// title and text say what the feature does).
function Fragment({ children }: { children: ReactNode }) {
  return (
    <div
      data-ui=""
      aria-hidden="true"
      className="bg-surface flex flex-col justify-center gap-2 rounded-2xl p-4 text-sm md:min-h-[132px]"
    >
      {children}
    </div>
  );
}

export async function ComingSoon({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });

  const tools = [
    {
      key: "plan",
      icon: CalendarClock,
      fragment: (
        <Fragment>
          {[t("coming.planUi1"), t("coming.planUi2"), t("coming.planUi3")].map(
            (row) => (
              <p key={row} className="font-medium">
                {row}
              </p>
            ),
          )}
          <p className="text-accent-2 flex items-center gap-1.5 text-xs font-semibold">
            <CloudRain className="size-3.5" />
            {t("coming.planUiNote")}
          </p>
        </Fragment>
      ),
    },
    {
      key: "escape",
      icon: TrainFront,
      fragment: (
        <Fragment>
          <p className="font-heading text-xl font-extrabold">
            {t("coming.escapeUi")}
          </p>
          <p className="text-muted">{t("coming.escapeUiMeta")}</p>
        </Fragment>
      ),
    },
    {
      key: "local",
      icon: House,
      fragment: (
        <Fragment>
          <p className="font-heading flex items-center gap-2 text-xl font-extrabold">
            <MapPin className="text-accent size-5" />
            {t("coming.localUi")}
          </p>
          <p className="text-muted">{t("coming.localUiMeta")}</p>
        </Fragment>
      ),
    },
  ] as const;

  return (
    <LandingSection id="coming" ground="surface">
      <SectionTitle id="coming">{t("coming.title")}</SectionTitle>
      <SectionLead>{t("coming.lead")}</SectionLead>
      <ul className="mt-8 grid gap-4 md:mt-12 md:grid-cols-3 md:gap-6">
        {tools.map(({ key, icon: Icon, fragment }) => (
          <li
            key={key}
            className="bg-bg flex flex-col rounded-[24px] p-5 md:p-6"
          >
            {fragment}
            <div className="mt-4 flex items-center justify-between gap-3 md:mt-6">
              <Icon aria-hidden="true" className="text-accent size-6" />
              <span className="text-muted bg-surface rounded-full px-3 py-1 text-xs font-semibold">
                {t("coming.badge")}
              </span>
            </div>
            <h3 className="font-heading mt-4 text-2xl font-bold">
              {t(`coming.${key}Title`)}
            </h3>
            <p className="text-muted mt-2">{t(`coming.${key}Body`)}</p>
          </li>
        ))}
      </ul>
    </LandingSection>
  );
}
