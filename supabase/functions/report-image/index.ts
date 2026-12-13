import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { detectImageType } from "../_shared/image-type.ts";
import { ownedScanImagePath, SCAN_BUCKET } from "../_shared/scan-image.ts";

// Serves a shared report's image only while that report is public. The image
// itself lives in private storage, so switching a report to private (or
// deleting it) stops the image from loading straight away.
const notFound = () => new Response("Not found", { status: 404, headers: corsHeaders });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!/^[0-9a-f]{32}$/.test(token)) return notFound();

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    const { data: report } = await supabase
      .from("shared_reports")
      .select("user_id, image_url")
      .eq("share_token", token)
      .eq("is_public", true)
      .maybeSingle();
    if (!report) return notFound();

    // A report may only expose an image from its own owner's folder.
    const path = ownedScanImagePath(report.image_url, report.user_id);
    if (!path) return notFound();

    const { data: file, error } = await supabase.storage.from(SCAN_BUCKET).download(path);
    if (error || !file) return notFound();

    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectImageType(bytes);
    if (!type) return notFound();

    return new Response(req.method === "HEAD" ? null : bytes, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": type.mime,
        "Content-Length": String(bytes.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[report-image] failed:", err instanceof Error ? err.message : "unknown");
    return notFound();
  }
});
