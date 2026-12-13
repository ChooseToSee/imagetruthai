import { supabase } from "@/integrations/supabase/client";

const SCAN_BUCKET = "scan-images";
const LEGACY_MARKER = `/storage/v1/object/public/${SCAN_BUCKET}/`;

/**
 * Saved image references are either a storage path or, on older records,
 * the former public address of that path. Returns null for anything else.
 */
export function scanImagePath(value: string | null | undefined): string | null {
  if (!value) return null;
  let path: string;
  const at = value.indexOf(LEGACY_MARKER);
  if (at >= 0) {
    try {
      path = decodeURIComponent(value.slice(at + LEGACY_MARKER.length).split("?")[0]);
    } catch {
      return null;
    }
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("/")) {
    return null;
  } else {
    path = value;
  }
  if (!path || path.split("/").some((part) => part === "" || part === "." || part === "..")) return null;
  return path;
}

/** Temporary links to the signed-in user's own stored images, keyed by the saved reference. */
export async function signScanImages(values: (string | null | undefined)[]): Promise<Record<string, string>> {
  const byPath = new Map<string, string[]>();
  for (const value of values) {
    const path = scanImagePath(value);
    if (!value || !path) continue;
    byPath.set(path, [...(byPath.get(path) ?? []), value]);
  }
  if (byPath.size === 0) return {};
  const { data, error } = await supabase.storage.from(SCAN_BUCKET).createSignedUrls([...byPath.keys()], 3600);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const item of data) {
    if (!item.signedUrl || !item.path) continue;
    for (const value of byPath.get(item.path) ?? []) out[value] = item.signedUrl;
  }
  return out;
}

/** Address of a shared report's image; it loads only while the report is public. */
export function sharedReportImageUrl(shareToken: string, imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (!scanImagePath(imageUrl)) return imageUrl;
  return `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/report-image?token=${encodeURIComponent(shareToken)}`;
}
