import { Camera, Compass, Users } from "lucide-react";
import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
import { CityPhoto } from "@/components/landing/Section";
import { NowCard } from "@/components/mocks/NowCard";
import { PhoneFrame } from "@/components/mocks/PhoneFrame";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";

const order = (i: number) => ({ "--i": i }) as CSSProperties;

export async function Hero({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing" });

  const homeButtons = [
    {
      icon: Compass,
      label: t("mock.homeNow"),
      hint: t("mock.homeNowHint"),
      accent: true,
    },
    {
      icon: Camera,
      label: t("mock.homeCheck"),
      hint: t("mock.homeCheckHint"),
      accent: false,
    },
    {
      icon: Users,
      label: t("mock.homeVote"),
      hint: t("mock.homeVoteHint"),
      accent: false,
    },
  ];

  return (
    <section
      data-enter=""
      aria-labelledby="hero-title"
      className="landing-hero bg-bg flex flex-col pb-10 lg:pb-16"
    >
      <Container className="flex flex-1 flex-col">
        {/* `hero-text` has no styles: it is a hook for the
            design-taste-frontend checker, which finds the hero copy by it. */}
        <div className="hero-text grid flex-1 gap-8 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-8">
          <div className="flex flex-col lg:col-span-5">
            <p
              data-enter-item=""
              style={order(0)}
              className="text-accent-2 text-sm font-semibold"
            >
              {t("hero.eyebrow")}
            </p>
            <h1
              id="hero-title"
              data-enter-line=""
              className="font-heading mt-4 text-[44px] leading-[1.02] font-extrabold tracking-tight text-balance lg:text-[64px]"
            >
              {t("hero.title")}
            </h1>
            <p
              data-enter-item=""
              style={order(1)}
              className="text-muted mt-6 max-w-[44ch] text-base leading-relaxed lg:text-lg"
            >
              {t("hero.lead")}
            </p>
            <div
              data-enter-item=""
              style={order(2)}
              className="mt-8 flex flex-col gap-3 sm:flex-row"
            >
              <Button href="#waitlist" data-track-cta="hero">
                {t("hero.cta")}
              </Button>
              <Button href="#how" variant="secondary" data-track-cta="hero_how">
                {t("hero.secondary")}
              </Button>
            </div>
            <p
              data-enter-item=""
              style={order(3)}
              className="text-muted mt-5 text-sm"
            >
              {t("hero.free")}
            </p>
          </div>

          <div className="relative h-[300px] overflow-hidden rounded-[24px] sm:h-[420px] lg:col-span-6 lg:col-start-7 lg:h-auto">
            <div data-enter-media="" className="absolute inset-0">
              <CityPhoto
                id="rome"
                alt={t("photos.rome")}
                sizes="(min-width: 1024px) 1440px, (min-width: 840px) 100vw, (min-width: 640px) 840px, 610px"
                preload
              />
            </div>
            <PhoneFrame className="absolute top-8 left-1/2 -translate-x-1/2 lg:top-14">
              <p className="text-muted text-center text-xs font-medium">
                {t("mock.homeCity")}
              </p>
              <ul className="flex flex-col gap-2">
                {homeButtons.map(({ icon: Icon, label, hint, accent }) => (
                  <li
                    key={label}
                    className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${accent ? "bg-accent text-on-accent" : "bg-surface"}`}
                  >
                    <Icon aria-hidden="true" className="size-5" />
                    <span className="font-heading text-base font-extrabold">
                      {label}
                    </span>
                    <span
                      className={`ml-auto text-xs ${accent ? "" : "text-muted"}`}
                    >
                      {hint}
                    </span>
                  </li>
                ))}
              </ul>
              <NowCard
                size="sm"
                // The Roman example card (aperitivo at 18:40), matching the
                // Rome photo and the "Rome · 18:40" status line.
                content={{
                  name: t("mock.card2Name"),
                  why: t("mock.card2Why"),
                  walk: t("mock.walk", { minutes: 6 }),
                  openUntil: t("mock.openUntil", { time: "23:00" }),
                  price: t("mock.card2Price"),
                  planB: t("mock.card2PlanB"),
                }}
                labels={{
                  example: t("mock.example"),
                  exampleTag: t("mock.exampleTag"),
                  nowLabel: t("mock.nowLabel"),
                  planB: t("mock.planB"),
                  go: t("mock.go"),
                  spin: t("mock.spin"),
                }}
              />
            </PhoneFrame>
          </div>
        </div>
      </Container>
    </section>
  );
}
