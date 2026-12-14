import { ClerkProvider } from "@clerk/nextjs";
import { enUS } from "@clerk/localizations/en-US";
import { itIT } from "@clerk/localizations/it-IT";
import type { ReactNode } from "react";
import { serverEnv } from "@/env/server";
import type { Locale } from "@/i18n/routing";
import { activeAuthMode } from "@/server/auth/mode";

// Clerk's own strings (<SignIn>, <SignUp>, <UserButton>) follow the page locale.
// Imported in this Server Component so the strings stay out of client bundles:
// https://clerk.com/docs/guides/customizing-clerk/localization
const clerkLocalizations = { en: enUS, it: itIT } satisfies Record<
  Locale,
  unknown
>;

// ClerkProvider goes inside <body> (https://clerk.com/docs/nextjs/getting-started/quickstart)
// and only in clerk mode, and only in the layouts of app-facing routes (never the public
// site, which must stay static and free of Clerk scripts and cookies): with the app switch off, or in stub mode, nothing loads Clerk.
export function AuthProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  if (activeAuthMode(serverEnv) !== "clerk") return <>{children}</>;
  return (
    <ClerkProvider localization={clerkLocalizations[locale]}>
      {children}
    </ClerkProvider>
  );
}
