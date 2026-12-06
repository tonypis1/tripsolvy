import { defineRouting } from "next-intl/routing";

// NEXT_LOCALE lasts 1 year (a necessary cookie, listed on /cookies). Seconds,
// like Next's cookies.set; next-intl's default is a session cookie.
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const routing = defineRouting({
  locales: ["en", "it"],
  defaultLocale: "en",
  localeCookie: { maxAge: LOCALE_COOKIE_MAX_AGE },
});

export type Locale = (typeof routing.locales)[number];
