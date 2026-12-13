// Return destinations for payment pages are chosen from a fixed list, never
// taken from the request as sent.
export const SITE_ORIGIN = "https://imagetruthai.com";

const PROJECT_ID = "7d21c6fe-2c2c-4dd5-a1c3-f7bb4a95ff55";
const FIXED_ORIGINS = new Set([
  SITE_ORIGIN,
  "https://www.imagetruthai.com",
  "https://imagetruthai.lovable.app",
]);
const PROJECT_PREVIEW = new RegExp(
  `^https://([a-z0-9-]+--)?${PROJECT_ID}\\.(lovable\\.app|lovableproject\\.com)$`,
);

export function resolveReturnOrigin(origin: string | null | undefined): string {
  if (!origin) return SITE_ORIGIN;
  if (FIXED_ORIGINS.has(origin) || PROJECT_PREVIEW.test(origin)) return origin;
  return SITE_ORIGIN;
}
