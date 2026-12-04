import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";

export const alt = brand.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Prerender one image per locale at build time.
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

// Notturno tokens (src/styles/tokens.css); `next/og` cannot read CSS variables.
const BG = "#0F1420";
const TEXT = "#F2F4F8";
const MUTED = "#B6C2D6";
const ACCENT = "#FF7A3D";

export default async function Image({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: requested } = await params;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Landing" });

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: BG,
        color: TEXT,
        padding: 72,
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 56,
          fontWeight: 700,
          letterSpacing: -1,
        }}
      >
        <span>{brand.wordmark.lead}</span>
        <span style={{ color: ACCENT }}>{brand.wordmark.accent}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            fontSize: 96,
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: -2,
          }}
        >
          {t("hero.title")}
        </div>
        <div style={{ fontSize: 34, color: MUTED, marginTop: 28 }}>
          {t("hero.eyebrow")}
        </div>
      </div>
      <div
        style={{ display: "flex", width: 160, height: 10, background: ACCENT }}
      />
    </div>,
    { ...size },
  );
}
