import type { ReactNode } from "react";
import { fontVariables } from "@/app/fonts";
import { ThemeScript } from "@/components/theme/ThemeScript";

// The <html>/<body> shell shared by the locale layout and the root 404, so
// fonts, theme script and base classes cannot drift between them.
export function RootDocument({
  locale,
  children,
}: {
  locale: string;
  children: ReactNode;
}) {
  return (
    <html
      lang={locale}
      className={`${fontVariables} h-full antialiased`}
      suppressHydrationWarning
    >
      {/* eslint-disable-next-line @next/next/no-head-element -- inline theme script must run before paint (Next "prevent flash" pattern) */}
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
