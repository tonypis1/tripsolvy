"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import {
  isThemeChoice,
  THEME_STORAGE_KEY,
  themeChoices,
  type ThemeChoice,
} from "@/lib/theme";

const CHANGE_EVENT = "ts-theme-change";

function readChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(value) ? value : "system";
  } catch {
    return "system";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function applyChoice(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Storage unavailable (private mode): the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function ThemeToggle() {
  const t = useTranslations("Theme");
  const choice = useSyncExternalStore(subscribe, readChoice, () => "system");

  return (
    <div role="group" aria-label={t("label")} className="flex gap-1">
      {themeChoices.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={choice === option}
          onClick={() => applyChoice(option)}
          className="text-muted hover:text-text aria-pressed:bg-surface-2 aria-pressed:text-text focus-visible:outline-accent inline-flex min-h-11 items-center rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {t(option)}
        </button>
      ))}
    </div>
  );
}
