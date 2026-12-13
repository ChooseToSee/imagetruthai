import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { scanImagePath, sharedReportImageUrl } from "./scan-image";

describe("stored scan images", () => {
  it("reads the storage path from old public addresses and new references", () => {
    expect(scanImagePath("https://x.supabase.co/storage/v1/object/public/scan-images/u1/a%20b.jpg")).toBe("u1/a b.jpg");
    expect(scanImagePath("u1/a.jpg")).toBe("u1/a.jpg");
    expect(scanImagePath("u1/../u2/a.jpg")).toBeNull();
    expect(scanImagePath("https://elsewhere.example/a.jpg")).toBeNull();
  });

  it("never hands a shared report a direct storage address", () => {
    const url = sharedReportImageUrl("a".repeat(32), "https://x.supabase.co/storage/v1/object/public/scan-images/u1/a.jpg");
    expect(url).toContain("/functions/v1/report-image?token=");
    expect(url).not.toContain("/storage/");
    expect(sharedReportImageUrl("a".repeat(32), null)).toBeNull();
  });
});
