// Safe for client components: only NEXT_PUBLIC_* variables. Each one is referenced
// literally so Next.js can inline it into the client bundle.
import { parsePublicEnv, type PublicEnv } from "./schema";

export { EnvError, parsePublicEnv, type PublicEnv } from "./schema";

export const publicEnv: PublicEnv = parsePublicEnv({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
  NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
});
