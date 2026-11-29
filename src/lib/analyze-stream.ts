import type { AnalysisResult, ModelBreakdown } from "@/components/ResultsDisplay";

export interface StreamConsensus extends AnalysisResult {
  modelsCompleted: number;
  modelsTotal: number;
  modelBreakdown: ModelBreakdown[];
}

export interface StreamCallbacks {
  onModel: (model: ModelBreakdown) => void;
  onConsensus: (consensus: StreamConsensus) => void;
  onDone: (result: AnalysisResult) => void;
  onError: (error: string) => void;
}

export async function analyzeImageStream(
  file: File,
  callbacks: StreamCallbacks,
  recaptchaToken?: string | null,
  sessionToken?: string | null,
  browserId?: string
): Promise<void> {
  const formData = new FormData();
  formData.append("image", file);
  if (recaptchaToken) formData.append("recaptcha_token", recaptchaToken);
  if (browserId) formData.append("browser_id", browserId);

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!sessionToken && !browserId) {
    const err: any = new Error("Session expired. Please sign in again to continue.");
    err.requiresAuth = true;
    throw err;
  }

  let resp: Response;
  try {
    resp = await fetch(`${supabaseUrl}/functions/v1/analyze-image`, {
      method: "POST",
      headers: {
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        apikey: supabaseAnonKey,
        "x-stream": "true",
      },
      body: formData,
    });
  } catch (fetchError: any) {
    console.error("Fetch network error:", fetchError);
    throw new Error(`Network error: ${fetchError.message}. Please check your connection and try again.`);
  }

  if (!resp.ok) {
    const text = await resp.text();
    let parsed: any = null;
    try { parsed = JSON.parse(text); } catch {}

    if (typeof parsed?.error === "string" && parsed.error.startsWith("anonymous_")) {
      const err = new Error(parsed.message || "Trial scan unavailable. Please sign up for a free account to continue.");
      (err as any).code = parsed.error;
      throw err;
    }

    if (resp.status === 401 || parsed?.requiresAuth) {
      const err = new Error(parsed?.error || "Sign in required to analyze images.");
      (err as any).requiresAuth = true;
      throw err;
    }
    if (resp.status === 429 && parsed?.limitReached) {
      const err = new Error(parsed.error || "Daily scan limit reached");
      (err as any).limitReached = true;
      (err as any).tier = parsed.tier;
      (err as any).limit = parsed.limit;
      (err as any).current = parsed.current;
      throw err;
    }
    if (resp.status === 402) {
      throw new Error("Service temporarily unavailable — please try again later.");
    }
    if (resp.status === 429) {
      throw new Error("Too many requests — please wait a moment and try again.");
    }
    throw new Error(parsed?.error || "Analysis failed");
  }

  if (!resp.body) throw new Error("No response stream");

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let lastConsensus: StreamConsensus | null = null;
  let deliveredDone = false;

  const processChunk = (chunk: string) => {
    let event = "";
    const dataLines: string[] = [];

    for (const rawLine of chunk.split(/\r?\n/)) {
      const line = rawLine.trimEnd();
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }

    const data = dataLines.join("\n");

    if (!event || !data) return;

    try {
      const parsed = JSON.parse(data);

      switch (event) {
        case "model":
          callbacks.onModel(parsed as ModelBreakdown);
          break;
        case "consensus":
          lastConsensus = parsed as StreamConsensus;
          callbacks.onConsensus(parsed as StreamConsensus);
          break;
        case "done":
          deliveredDone = true;
          callbacks.onDone(parsed as AnalysisResult);
          break;
        case "error":
          callbacks.onError(parsed.message || parsed.error || "Analysis failed");
          break;
        case "model_error":
          // Individual model failure, consensus will still work
          break;
      }
    } catch {
      // Ignore parse errors
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      const finalChunk = buffer.trim();
      if (finalChunk) processChunk(finalChunk);
      if (!deliveredDone && lastConsensus) {
        callbacks.onDone(lastConsensus);
      }
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    let newlineIdx: number;
    while ((newlineIdx = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, newlineIdx);
      buffer = buffer.slice(newlineIdx + 2);
      processChunk(chunk);
    }
  }
}
