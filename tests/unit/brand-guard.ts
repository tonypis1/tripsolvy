export const BRAND_PATTERN = /tripsolvy/i;
export const BRAND_CONFIG_PATH = "src/config/brand.ts";

export function findBrandLiterals(
  files: Array<{ path: string; content: string }>,
): string[] {
  return files
    .filter(
      (file) =>
        file.path !== BRAND_CONFIG_PATH && BRAND_PATTERN.test(file.content),
    )
    .map((file) => file.path);
}
