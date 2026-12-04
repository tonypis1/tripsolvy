"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";

// Renders its (server-rendered) children only on the home page, e.g. the
// footer's photo credits for the landing's city photographs.
export function HomeOnly({ children }: { children: ReactNode }) {
  return usePathname() === "/" ? children : null;
}
