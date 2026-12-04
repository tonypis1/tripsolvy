import { getTranslations } from "next-intl/server";
import { PHOTO_CREDITS } from "@/config/photo-credits";

const linkClass =
  "hover:text-text focus-visible:outline-accent rounded underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2";

// One credit line that opens the full list (author, licence, source) of the
// landing's city photographs. Rendered in the footer's photo-credits slot.
export async function PhotoCredits({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Landing.photos" });

  return (
    <details>
      <summary className="hover:text-text focus-visible:outline-accent inline-flex min-h-11 cursor-pointer items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2">
        {t("via")}
      </summary>
      <p className="mt-1">{t("changes")}</p>
      <ul aria-label={t("list")} className="mt-2 flex flex-col gap-1">
        {Object.values(PHOTO_CREDITS).map((photo) => (
          <li key={photo.id}>
            <a href={photo.sourceUrl} className={linkClass}>
              {t(photo.id)}
            </a>
            {" — "}
            {photo.author},{" "}
            <a href={photo.licenceUrl} className={linkClass}>
              {photo.licence}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
