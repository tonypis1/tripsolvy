import type { ReactNode } from "react";

// The <html> element lives in src/app/[locale]/layout.tsx so that
// its lang attribute can follow the active locale.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
