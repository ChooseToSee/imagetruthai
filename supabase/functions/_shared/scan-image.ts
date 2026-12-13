export const SCAN_BUCKET = "scan-images";
const LEGACY_MARKER = `/storage/v1/object/public/${SCAN_BUCKET}/`;

// Saved image references are either a storage path or, on older records, the
// former public address of that path. Anything else is not a stored scan image.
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

export function ownedScanImagePath(value: string | null | undefined, userId: string): string | null {
  const path = scanImagePath(value);
  return path && path.startsWith(`${userId}/`) ? path : null;
}
