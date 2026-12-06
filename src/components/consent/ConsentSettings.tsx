"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

const switchClass =
  "bg-surface-2 checked:bg-accent focus-visible:outline-accent relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border border-current/20 transition-colors duration-150 before:absolute before:top-0.5 before:left-0.5 before:size-5.5 before:rounded-full before:bg-current before:transition-[translate] before:duration-150 checked:before:translate-x-5 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-70 motion-reduce:transition-none motion-reduce:before:transition-none";

/**
 * Cookie settings: an accessible native <dialog> (focus moves in, Escape
 * closes, focus goes back to whatever opened it). Necessary cookies are always
 * on; analytics is an opt-in switch.
 */
export function ConsentSettings({
  open,
  analytics,
  opener,
  onSave,
  onClose,
}: {
  open: boolean;
  // Current analytics choice: the switch's starting position. The parent
  // remounts this component (key) on every opening, so it is read fresh.
  analytics: boolean;
  // Gets focus back when the dialog closes.
  opener: HTMLElement | null;
  onSave: (analytics: boolean) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Consent");
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [checked, setChecked] = useState(analytics);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  // Native close (Escape, close button, save) all end up here.
  function handleClose() {
    onClose();
    // After React has re-rendered: saving from the banner removes the banner
    // (and its Settings button), and focus then goes to <main> (tabIndex -1)
    // rather than being lost.
    requestAnimationFrame(() => {
      const target = opener?.isConnected
        ? opener
        : document.querySelector<HTMLElement>("main");
      target?.focus();
    });
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-lead`}
      onClose={handleClose}
      className="bg-bg text-text rounded-round m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none border border-current/15 p-0 backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-start justify-between gap-4">
          <h2
            id={`${id}-title`}
            className="font-heading text-2xl font-extrabold"
          >
            {t("settingsTitle")}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label={t("close")}
            className="text-muted hover:text-text hover:bg-surface-2 focus-visible:outline-accent -mt-1 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <p id={`${id}-lead`} className="text-muted -mt-3 text-sm">
          {t("settingsLead")}
        </p>

        <div className="border-surface-2 flex items-start justify-between gap-4 border-t pt-5">
          <div>
            <p id={`${id}-necessary`} className="font-semibold">
              {t("necessaryTitle")}
            </p>
            <p id={`${id}-necessary-body`} className="text-muted mt-1 text-sm">
              {t("necessaryBody")}
            </p>
            <p className="text-accent-2 mt-1 text-xs font-semibold">
              {t("alwaysOn")}
            </p>
          </div>
          <input
            type="checkbox"
            role="switch"
            checked
            disabled
            readOnly
            aria-labelledby={`${id}-necessary`}
            aria-describedby={`${id}-necessary-body`}
            className={switchClass}
          />
        </div>

        <div className="border-surface-2 flex items-start justify-between gap-4 border-t pt-5">
          <div>
            <label
              htmlFor={`${id}-analytics`}
              id={`${id}-analytics-label`}
              className="cursor-pointer font-semibold"
            >
              {t("analyticsTitle")}
            </label>
            <p id={`${id}-analytics-body`} className="text-muted mt-1 text-sm">
              {t("analyticsBody")}
            </p>
          </div>
          <input
            id={`${id}-analytics`}
            type="checkbox"
            role="switch"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            aria-describedby={`${id}-analytics-body`}
            className={switchClass}
          />
        </div>

        <Button
          onClick={() => {
            onSave(checked);
            ref.current?.close();
          }}
          className="self-start"
        >
          {t("save")}
        </Button>
      </div>
    </dialog>
  );
}
