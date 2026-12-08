import { Camera, Compass, Users } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

const tile =
  "flex min-h-24 items-center gap-4 rounded-2xl px-5 py-4 text-left focus-visible:outline-accent focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * The home: three big buttons, Now, Check and Vote (PRODUCT_SPEC §6). Vote is a
 * "soon" state in the MVP, so it is not interactive.
 */
export async function HomeButtons({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "App.home" });

  return (
    <ul aria-label={t("services")} className="flex flex-col gap-3">
      <li>
        <Link
          href={`/${locale}/app/now`}
          className={`${tile} bg-accent text-on-accent transition-[filter] hover:brightness-110`}
        >
          <Compass aria-hidden="true" className="size-7 shrink-0" />
          <span className="font-heading text-2xl font-extrabold">
            {t("now")}
          </span>
          <span className="ml-auto text-sm font-medium">{t("nowHint")}</span>
        </Link>
      </li>
      <li>
        <Link
          href={`/${locale}/app/check`}
          className={`${tile} bg-surface hover:bg-surface-2 transition-colors`}
        >
          <Camera aria-hidden="true" className="size-7 shrink-0" />
          <span className="font-heading text-2xl font-extrabold">
            {t("check")}
          </span>
          <span className="text-muted ml-auto text-sm font-medium">
            {t("checkHint")}
          </span>
        </Link>
      </li>
      <li>
        <div
          className={`${tile} bg-surface border border-dashed border-current/20`}
        >
          <Users aria-hidden="true" className="text-muted size-7 shrink-0" />
          <span className="font-heading text-2xl font-extrabold">
            {t("vote")}
          </span>
          <span className="ml-auto flex flex-col items-end gap-1 text-right">
            <span className="bg-surface-2 rounded-full px-2.5 py-0.5 text-xs font-semibold">
              {t("soon")}
            </span>
            <span className="text-muted text-sm">{t("voteHint")}</span>
          </span>
        </div>
      </li>
    </ul>
  );
}
