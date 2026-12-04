"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";

// Renders its (server-rendered) children only on the home page, e.g. the
// footer's photo credits for the landing's city photographs.
// Licence note: non-CC0 photos (CC BY / CC BY-SA, see PHOTO_CREDITS) need an
// on-page credit wherever they are used. Pricing and FAQ use only the CC0
// Rome photo; if another page shows a non-CC0 photo, show the credits there
// too (widen this gate or render PhotoCredits on that page).
export function HomeOnly({ children }: { children: ReactNode }) {
  return usePathname() === "/" ? children : null;
}
