import { TriangleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LEGAL } from "@/config/legal";

// Shown on every legal page until the founder confirms the lawyer's approval
// (LEGAL.reviewedByLawyer). Server-rendered: visible without JavaScript.
export async function DraftBanner({ locale }: { locale: string }) {
  if (LEGAL.reviewedByLawyer) return null;
  const t = await getTranslations({ locale, namespace: "Legal" });

  return (
    <aside
      aria-label={t("draftTitle")}
      data-legal-draft=""
      className="border-warning/40 bg-warning/10 flex items-start gap-3 rounded-[16px] border p-4"
    >
      <TriangleAlert
        aria-hidden="true"
        className="text-warning mt-0.5 size-5 shrink-0"
      />
      <div className="text-sm leading-relaxed">
        <p className="font-heading text-text font-extrabold">
          {t("draftTitle")}
        </p>
        <p className="text-muted mt-1">{t("draftBody")}</p>
      </div>
    </aside>
  );
}
