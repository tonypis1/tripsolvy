import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { brand } from "@/config/brand";
import { routing } from "@/i18n/routing";
import { getDb } from "@/server/db/client";
import { loadShare } from "@/server/share/service";

export const alt = brand.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Notturno tokens (src/styles/tokens.css); `next/og` cannot read CSS variables.
const BG = "#0F1420";
const TEXT = "#F2F4F8";
const MUTED = "#B6C2D6";
const ACCENT = "#FF7A3D";
const LAMP = { green: "#3DDC97", yellow: "#FFC24B", red: "#FF5A5F" } as const;

// The link preview of a shared verdict: the traffic light in words and the city. Only
// the public payload is used; a deleted share shows the plain brand card.
export default async function Image({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  await connection();
  const { locale: requested, id } = await params;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;
  const shared = await loadShare(id, { db: await getDb() });
  const r = await getTranslations({ locale, namespace: "Check.result" });
  const cities = await getTranslations({ locale, namespace: "Check.cities" });
  const t = await getTranslations({ locale, namespace: "Share" });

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
      <div style={{ display: "flex", fontSize: 48, fontWeight: 700 }}>
        <span>{brand.wordmark.lead}</span>
        <span style={{ color: ACCENT }}>{brand.wordmark.accent}</span>
      </div>
      {shared ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", gap: 18, marginBottom: 32 }}>
            {(["green", "yellow", "red"] as const).map((light) => (
              <div
                key={light}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  border: `6px solid ${LAMP[light]}`,
                  background:
                    light === shared.verdict ? LAMP[light] : "transparent",
                  opacity: light === shared.verdict ? 1 : 0.4,
                }}
              />
            ))}
          </div>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.1 }}>
            {r(`verdict.${shared.verdict}`)}
          </div>
          <div style={{ fontSize: 34, color: MUTED, marginTop: 24 }}>
            {shared.city === "other"
              ? t("title", { brand: brand.name })
              : `${t("title", { brand: brand.name })} · ${cities(shared.city)}`}
          </div>
        </div>
      ) : (
        <div style={{ fontSize: 76, fontWeight: 700 }}>{brand.name}</div>
      )}
      <div
        style={{ display: "flex", width: 160, height: 10, background: ACCENT }}
      />
    </div>,
    { ...size },
  );
}
