"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import {
  parseConsent,
  readConsentSnapshot,
  saveConsent,
  subscribeConsent,
} from "@/lib/consent";
import { ConsentSettings } from "./ConsentSettings";

// null on the server and during hydration: nothing renders without
// JavaScript, and the server HTML never depends on the visitor's cookie.
const serverSnapshot = () => null;

// Reject and Accept share exactly the same classes: refusing is never harder
// or less visible than accepting.
const choiceClass = "min-w-28 flex-1 sm:flex-none";

/**
 * Bottom consent banner (non-modal: no focus trap, the page stays usable) plus
 * the settings dialog. Any element with `data-consent-open` (the footer's
 * "Cookie settings" button) reopens the settings.
 */
export function ConsentBanner() {
  const t = useTranslations("Consent");
  const id = useId();
  const raw = useSyncExternalStore(
    subscribeConsent,
    readConsentSnapshot,
    serverSnapshot,
  );
  const consent = useMemo(
    () => (raw === null ? null : parseConsent(raw)),
    [raw],
  );
  const [settings, setSettings] = useState<{
    open: boolean;
    opener: HTMLElement | null;
    // Remounts the dialog on every opening so it reads the current choice.
    key: number;
  }>({ open: false, opener: null, key: 0 });
  const bannerRef = useRef<HTMLElement>(null);

  const showBanner = raw !== null && consent === null;

  function openSettings(opener: HTMLElement | null) {
    setSettings((s) => ({ open: true, opener, key: s.key + 1 }));
  }

  // Footer button (server-rendered) → delegated listener.
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const opener = target.closest<HTMLElement>("[data-consent-open]");
      if (opener) openSettings(opener);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // While the banner is shown, the page gets matching bottom padding so the
  // footer can scroll above it and focused elements are never hidden under it
  // (WCAG 2.4.11).
  useEffect(() => {
    const el = bannerRef.current;
    if (!showBanner || !el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--consent-h", `${el.offsetHeight}px`);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--consent-h");
    };
  }, [showBanner]);

  return (
    <>
      {showBanner ? (
        <section
          ref={bannerRef}
          data-consent-banner=""
          aria-label={t("bannerLabel")}
          aria-describedby={`${id}-body`}
          className="bg-surface border-surface-2 fixed inset-x-0 bottom-0 z-40 border-t shadow-[0_-8px_24px_rgb(0_0_0/0.25)]"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-6 sm:px-6 sm:py-4">
            <div className="flex-1 text-sm leading-snug">
              <p className="font-heading font-extrabold">{t("title")}</p>
              <p id={`${id}-body`} className="text-muted mt-0.5">
                {t.rich("body", {
                  link: (chunks) => (
                    // TODO(Task 13): point to /cookies once the page exists.
                    <Link
                      href="/faq#faq-privacy"
                      className="text-text font-semibold underline underline-offset-2"
                    >
                      {chunks}
                    </Link>
                  ),
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                className={choiceClass}
                onClick={() => saveConsent(false)}
              >
                {t("reject")}
              </Button>
              <Button className={choiceClass} onClick={() => saveConsent(true)}>
                {t("accept")}
              </Button>
              <button
                type="button"
                onClick={(event) => openSettings(event.currentTarget)}
                className="text-muted hover:text-text focus-visible:outline-accent inline-flex min-h-11 cursor-pointer items-center rounded-full px-3 text-sm font-semibold underline underline-offset-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {t("settings")}
              </button>
            </div>
          </div>
        </section>
      ) : null}
      {settings.key > 0 ? (
        <ConsentSettings
          key={settings.key}
          open={settings.open}
          analytics={consent?.analytics ?? false}
          opener={settings.opener}
          onSave={(analytics) => saveConsent(analytics)}
          onClose={() => setSettings((s) => ({ ...s, open: false }))}
        />
      ) : null}
    </>
  );
}
