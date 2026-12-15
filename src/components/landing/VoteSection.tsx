import { getTranslations } from "next-intl/server";
import {
  CityPhoto,
  LandingSection,
  SectionLead,
  SectionTitle,
} from "@/components/landing/Section";
import { PhoneFrame } from "@/components/mocks/PhoneFrame";
import { VoteSwipeMock } from "@/components/mocks/VoteSwipeMock";

export async function VoteSection({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });

  return (
    <LandingSection id="vote">
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
        <div className="lg:col-span-5">
          <SectionTitle id="vote">{t("vote.title")}</SectionTitle>
          <SectionLead>{t("vote.lead")}</SectionLead>
          <p className="text-accent-2 mt-8 text-sm font-semibold">
            {t("vote.badge")}
          </p>
        </div>
        <div className="relative h-[460px] overflow-hidden rounded-[24px] lg:col-span-6 lg:col-start-7 lg:h-[600px]">
          <CityPhoto
            id="barcelona"
            alt={t("photos.barcelona")}
            sizes="(min-width: 1024px) 1100px, (min-width: 780px) 100vw, 780px"
          />
          <PhoneFrame className="absolute top-10 left-1/2 -translate-x-1/2 lg:top-14">
            <VoteSwipeMock
              text={{
                example: t("mock.example"),
                exampleTag: t("mock.exampleTag"),
                progress: t("mock.voteProgress"),
                title: t("mock.voteCardTitle"),
                meta: t("mock.voteCardMeta"),
                match: t("mock.voteMatch"),
                no: t("mock.voteNo"),
                yes: t("mock.voteYes"),
              }}
            />
          </PhoneFrame>
        </div>
      </div>
    </LandingSection>
  );
}
