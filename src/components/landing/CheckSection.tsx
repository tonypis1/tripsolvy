import { getTranslations } from "next-intl/server";
import {
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";
import { CheckVerdictMock } from "@/components/mocks/CheckVerdictMock";

export async function CheckSection({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });
  const items = [1, 2, 3, 4, 5] as const;
  const lights = [
    { key: "green", tone: "decoration-accent-2" },
    { key: "yellow", tone: "decoration-warning" },
    { key: "red", tone: "decoration-danger" },
  ] as const;

  return (
    <LandingSection id="check" ground="surface">
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
        <div className="lg:col-span-5">
          <SectionTitle id="check">{t("check.title")}</SectionTitle>
          <SectionLead>{t("check.lead")}</SectionLead>
          <ul className="mt-8 flex flex-col gap-3 lg:text-lg">
            {lights.map(({ key, tone }) => (
              <li key={key}>
                <span
                  className={`font-heading font-extrabold underline decoration-[3px] underline-offset-4 ${tone}`}
                >
                  {t(`check.${key}Label`)}:
                </span>{" "}
                {t(`check.${key}`)}
              </li>
            ))}
          </ul>
          <p className="text-text mt-8 max-w-[46ch] text-sm font-semibold">
            {t("check.disclaimer")}
          </p>
        </div>
        <div className="bg-bg flex items-center rounded-[24px] p-5 sm:p-8 lg:col-span-6 lg:col-start-7 lg:h-[600px]">
          <CheckVerdictMock
            text={{
              example: t("mock.example"),
              exampleTag: t("mock.exampleTag"),
              menuTitle: t("mock.menuTitle"),
              items: items.map((n) => ({
                name: t(`mock.menuItem${n}`),
                price: t(`mock.menuPrice${n}`),
              })),
              verdictLabel: t("mock.verdictLabel"),
              verdictTitle: t("mock.verdictTitle"),
              verdictRange: t("mock.verdictRange"),
              verdictHidden: t("mock.verdictHidden"),
              confidence: t("mock.confidence"),
              disclaimer: t("check.disclaimer"),
            }}
          />
        </div>
      </div>
    </LandingSection>
  );
}
