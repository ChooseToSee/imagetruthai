import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { buildReportPdf } from "./build-pdf.ts";
import { reportShareUrl } from "./share-url.ts";

const line = z.string().max(2000);
const lines = z.array(line).max(60);
const bodySchema = z.object({
  result: z.object({
    verdict: z.enum(["ai", "human"]),
    reasons: lines,
    tips: lines.default([]),
    modelBreakdown: z.array(z.object({
      model: z.string().max(80),
      verdict: z.enum(["ai", "human"]),
      confidence: z.number().finite().default(0),
      reasons: lines.default([]),
    })).max(12).optional(),
    manipulation: z.object({ edited: z.boolean(), reasons: lines.default([]) }).nullish(),
  }),
  image: z.object({
    dataUrl: z.string().max(4_000_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/),
    width: z.number().int().min(1).max(10000),
    height: z.number().int().min(1).max(10000),
  }).nullish(),
  shareToken: z.string().regex(/^[0-9a-f]{32}$/).nullish(),
});

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "sign_in_required", message: "Please sign in to download reports." }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return json({ error: "sign_in_required", message: "Please sign in to download reports." }, 401);

    // The plan is read from the account record, which only the server can change.
    const { data: profile } = await supabase
      .from("profiles")
      .select("subscription_tier")
      .eq("user_id", user.id)
      .maybeSingle();
    if (profile?.subscription_tier !== "pro") {
      return json({ error: "pro_required", message: "PDF reports are available on the Pro plan." }, 403);
    }

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "invalid_request", fields: parsed.error.flatten().fieldErrors }, 400);

    const { result, image, shareToken } = parsed.data;
    const pdf = buildReportPdf(result, image ?? null, reportShareUrl(shareToken));
    return new Response(pdf, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="imagetruth-report.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[export-report-pdf] failed:", err instanceof Error ? err.message : "unknown");
    return json({ error: "export_failed", message: "Could not generate the report." }, 500);
  }
});
