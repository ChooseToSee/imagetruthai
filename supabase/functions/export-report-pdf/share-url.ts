// Reports always link to the production site.
export function reportShareUrl(shareToken: string | null | undefined): string | undefined {
  return shareToken ? `https://imagetruthai.com/report/${shareToken}` : undefined;
}
