import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildReportPdf } from "./build-pdf.ts";

Deno.test("report builds as a PDF with the model findings", () => {
  const pdf = new Uint8Array(buildReportPdf({
    verdict: "ai",
    reasons: ["3 of 4 models found AI generation indicators"],
    tips: ["Verify independently."],
    modelBreakdown: [{ model: "Hive", verdict: "ai", confidence: 1, reasons: ["Pattern anomalies"] }],
    manipulation: { edited: false, reasons: [] },
  }, null, "https://imagetruthai.com/report/abc"));
  assertEquals(new TextDecoder().decode(pdf.subarray(0, 5)), "%PDF-");
  assert(pdf.length > 2000);
});
