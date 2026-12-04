/**
 * Origin to use for absolute URLs. Previews use their own deployment URL so links
 * stay on the preview; production and local use the canonical NEXT_PUBLIC_SITE_URL.
 */
export function resolveSiteUrl(env: {
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
  NEXT_PUBLIC_SITE_URL: string;
}): string {
  if (env.VERCEL_ENV === "preview" && env.VERCEL_URL) {
    return `https://${env.VERCEL_URL}`;
  }
  return env.NEXT_PUBLIC_SITE_URL;
}
