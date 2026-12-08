import { ClerkProvider } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { serverEnv } from "@/env/server";
import { activeAuthMode } from "@/server/auth/mode";

// ClerkProvider goes inside <body> (https://clerk.com/docs/nextjs/getting-started/quickstart)
// and only in clerk mode, and only in the layouts of app-facing routes (never the public
// site, which must stay static and free of Clerk scripts and cookies): with the app switch off, or in stub mode, nothing loads Clerk.
export function AuthProvider({ children }: { children: ReactNode }) {
  if (activeAuthMode(serverEnv) !== "clerk") return <>{children}</>;
  return <ClerkProvider>{children}</ClerkProvider>;
}
