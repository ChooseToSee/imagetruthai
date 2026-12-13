import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { resolveReturnOrigin, SITE_ORIGIN } from "./site-origin.ts";
import { detectImageType } from "./image-type.ts";
import { ownedScanImagePath, scanImagePath } from "./scan-image.ts";

Deno.test("payment return address ignores unknown origins", () => {
  assertEquals(resolveReturnOrigin("https://evil.example"), SITE_ORIGIN);
  assertEquals(resolveReturnOrigin("https://imagetruthai.com.evil.example"), SITE_ORIGIN);
  assertEquals(resolveReturnOrigin(null), SITE_ORIGIN);
  assertEquals(resolveReturnOrigin("https://imagetruthai.lovable.app"), "https://imagetruthai.lovable.app");
  assertEquals(
    resolveReturnOrigin("https://id-preview--7d21c6fe-2c2c-4dd5-a1c3-f7bb4a95ff55.lovable.app"),
    "https://id-preview--7d21c6fe-2c2c-4dd5-a1c3-f7bb4a95ff55.lovable.app",
  );
});

Deno.test("only real JPG, PNG and WEBP bytes count as images", () => {
  const pad = (head: number[]) => new Uint8Array([...head, ...new Array(16).fill(0)]);
  assertEquals(detectImageType(pad([0xff, 0xd8, 0xff, 0xe0]))?.mime, "image/jpeg");
  assertEquals(detectImageType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext, "png");
  const webp = new TextEncoder().encode("RIFF0000WEBPVP8 0000");
  assertEquals(detectImageType(webp)?.mime, "image/webp");
  assertEquals(detectImageType(new TextEncoder().encode("<html><script>alert(1)</script></html>")), null);
  assertEquals(detectImageType(new TextEncoder().encode("%PDF-1.7 0000000000")), null);
});

Deno.test("shared images resolve only inside the owner's folder", () => {
  const legacy = "https://x.supabase.co/storage/v1/object/public/scan-images/user-a/abc-my%20photo.jpg";
  assertEquals(scanImagePath(legacy), "user-a/abc-my photo.jpg");
  assertEquals(scanImagePath("user-a/abc.jpg"), "user-a/abc.jpg");
  assertEquals(scanImagePath("https://other.example/pic.jpg"), null);
  assertEquals(scanImagePath("user-a/../user-b/abc.jpg"), null);
  assertEquals(ownedScanImagePath("user-b/abc.jpg", "user-a"), null);
  assertEquals(ownedScanImagePath(legacy, "user-a"), "user-a/abc-my photo.jpg");
});
