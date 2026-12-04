import { getLocale, getTranslations } from "next-intl/server";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Unmatched URLs (including unknown paths inside a locale) render this root
// 404 on the server, so the status code and the localized text are in the
// first HTML response. `notFound()` thrown from a page cannot do that: Next
// answers it with an empty error shell and renders the text on the client.
export const instant = false;

export default async function NotFound() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "NotFound" });

  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <main className="flex flex-1 items-center justify-center p-8">
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
        </main>
      </body>
    </html>
  );
}
