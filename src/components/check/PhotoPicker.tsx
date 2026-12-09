"use client";

import { Camera } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type Ref } from "react";
import { brand } from "@/config/brand";

/**
 * The photo input (rear camera on a phone, the gallery elsewhere) and, when the
 * deployment allows it, the per-photo opt-in. The real input is visually hidden but
 * stays focusable: its label is the visible button, which shows a focus ring when the
 * input has the keyboard focus.
 */
export function PhotoPicker({
  file,
  onFile,
  showOptIn,
  optIn,
  onOptIn,
  invalid,
  describedBy,
  inputRef,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  showOptIn: boolean;
  optIn: boolean;
  onOptIn: (checked: boolean) => void;
  invalid: boolean;
  describedBy?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const t = useTranslations("Check");
  const id = useId();
  const hint = `${id}-hint`;

  return (
    <div className="flex flex-col gap-3">
      <label
        className={`bg-surface has-[:focus-visible]:outline-accent flex min-h-24 cursor-pointer items-center gap-4 rounded-2xl border border-dashed px-5 py-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${invalid ? "border-danger" : "border-muted"}`}
      >
        <Camera aria-hidden="true" className="size-7 shrink-0" />
        <span className="font-heading text-lg font-extrabold">
          {t("photo.label")}
        </span>
        <input
          ref={inputRef}
          type="file"
          name="photo"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy ? `${hint} ${describedBy}` : hint}
          onChange={(event) => onFile(event.target.files?.[0] ?? null)}
        />
      </label>
      <p id={hint} className="text-muted text-sm">
        {file ? t("photo.chosen", { name: file.name }) : t("photo.hint")}
      </p>
      {showOptIn ? (
        <label className="flex items-start gap-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            name="savePhoto"
            checked={optIn}
            onChange={(event) => onOptIn(event.target.checked)}
            className="accent-accent focus-visible:outline-accent mt-0.5 size-6 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
          />
          <span>{t("optIn", { brand: brand.name })}</span>
        </label>
      ) : null}
    </div>
  );
}
