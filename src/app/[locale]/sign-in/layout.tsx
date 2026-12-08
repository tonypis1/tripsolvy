import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/AuthProvider";

// Clerk loads only on app-facing routes (see src/server/auth/paths.ts).
export default function SignInLayout({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
