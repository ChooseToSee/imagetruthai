import { supabase } from "@/integrations/supabase/client";
import type { AnalysisResult } from "@/components/ResultsDisplay";

const MAX_IMAGE_SIDE = 1600;

/** Prepares the analysed image as a JPEG the report service can embed. */
async function prepareImage(imageUrl: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!imageUrl) return null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject();
      img.src = imageUrl;
    });
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // The report sizes the image from its original dimensions.
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.8), width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null; // The report is still produced without the image.
  }
}

/**
 * Downloads the Pro analysis report. The report is produced by the backend,
 * which checks the account's plan before generating anything.
 */
export async function exportReportPdf(
  result: AnalysisResult,
  imageUrl: string,
  shareUrl?: string
): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Please sign in to download reports.");

  const shareToken = shareUrl?.match(/\/report\/([0-9a-f]{32})(?:[/?#]|$)/)?.[1] ?? null;
  const image = await prepareImage(imageUrl);

  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/export-report-pdf`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      result: {
        verdict: result.verdict,
        reasons: result.reasons ?? [],
        tips: result.tips ?? [],
        modelBreakdown: result.modelBreakdown?.map((m) => ({
          model: m.model, verdict: m.verdict, confidence: m.confidence, reasons: m.reasons ?? [],
        })),
        manipulation: result.manipulation
          ? { edited: result.manipulation.edited, reasons: result.manipulation.reasons ?? [] }
          : null,
      },
      image,
      shareToken,
    }),
  });

  if (!resp.ok) {
    const info = await resp.json().catch(() => null);
    throw new Error(info?.message || "Could not generate the report.");
  }

  const blobUrl = URL.createObjectURL(await resp.blob());
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = "imagetruth-report.pdf";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
}
