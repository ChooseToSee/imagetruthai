const STORAGE_KEY = "browser_id";
const LEGACY_STORAGE_KEY = "imagetruth_anonymous_browser_id";
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let fallbackId: string | undefined;

export function getAnonymousBrowserId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && UUID_V4_RE.test(saved)) return saved;
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    const id = legacy && UUID_V4_RE.test(legacy) ? legacy : crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    fallbackId ??= crypto.randomUUID();
    return fallbackId;
  }
}