import { useRef, useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { compressImage } from "@/lib/compress-image";
import { analyzeImageStream, type StreamConsensus } from "@/lib/analyze-stream";
import { getRecaptchaToken } from "@/lib/recaptcha";
import { getAnonymousBrowserId } from "@/lib/anonymous-browser";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import UploadSection from "@/components/UploadSection";
import ResultsDisplay, { type AnalysisResult } from "@/components/ResultsDisplay";
import BatchResultsDisplay, { type BatchItem } from "@/components/BatchResultsDisplay";
import AnonymousSignInCard from "@/components/AnonymousSignInCard";
import HowItWorks from "@/components/HowItWorks";
import WhyFiveModels from "@/components/WhyFiveModels";
import WhoItsFor from "@/components/WhoItsFor";
import FeaturesSection from "@/components/FeaturesSection";
import PricingSection from "@/components/PricingSection";
import DemoSection from "@/components/DemoSection";
import TrustSection from "@/components/TrustSection";
import FinalCTA from "@/components/FinalCTA";
import Footer from "@/components/Footer";
import { useToast } from "@/hooks/use-toast";

const HOMEPAGE_JSONLD = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "ImageTruth AI",
    url: "https://imagetruthai.com",
    logo: "https://imagetruthai.com/icons/icon-512x512.png",
    sameAs: ["https://twitter.com/ImageTruthAI"],
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "ImageTruth AI",
    url: "https://imagetruthai.com",
    potentialAction: {
      "@type": "SearchAction",
      target: "https://imagetruthai.com/?q={search_term_string}",
      "query-input": "required name=search_term_string",
    },
  },
];


// Sample demo results
const DEMO_AI_RESULT: AnalysisResult = {
  verdict: "ai",
  confidence: 94,
  reasons: [
    "Uniform noise pattern consistent with diffusion-based generation (DALL·E / Stable Diffusion)",
    "Skin texture lacks natural micro-details typically found in real photographs",
    "Lighting reflections in the eyes show synthetic uniformity",
    "Metadata contains no camera EXIF data — common in AI-generated outputs",
  ],
  tips: [
    "Check for unnatural symmetry in facial features",
    "Zoom into hands and fingers — AI often struggles with these",
    "Look for repeating patterns in background textures",
    "Reverse-image-search to check for known AI-generated content",
  ],
  modelBreakdown: [
    { model: "Winston", verdict: "ai", confidence: 96, reasons: ["Winston AI detected pixel patterns associated with AI image generation"] },
    { model: "SightEngine", verdict: "ai", confidence: 93, reasons: ["SightEngine's AI generation classifier found indicators in this image"] },
    { model: "AI or Not", verdict: "ai", confidence: 91, reasons: ["AI or Not identified AI generation indicators in this image"] },
  ],
};

const DEMO_REAL_RESULT: AnalysisResult = {
  verdict: "human",
  confidence: 91,
  reasons: [
    "Natural sensor noise pattern consistent with a CMOS camera sensor",
    "EXIF metadata includes camera model, lens info, and GPS coordinates",
    "Micro-texture details in skin and fabric are consistent with optical capture",
    "Depth-of-field bokeh shows authentic lens characteristics",
  ],
  tips: [
    "Real photos typically contain rich EXIF metadata from the camera",
    "Look for natural imperfections — slight motion blur, lens flare, dust spots",
    "Authentic photos have varied noise grain that differs from AI smoothness",
    "Check for consistent perspective and lighting across the scene",
  ],
  modelBreakdown: [
    { model: "Winston", verdict: "human", confidence: 93, reasons: ["Winston AI found no pixel patterns associated with AI generation tools"] },
    { model: "SightEngine", verdict: "human", confidence: 89, reasons: ["SightEngine's AI generation classifier found no indicators in this image"] },
    { model: "AI or Not", verdict: "human", confidence: 88, reasons: ["AI or Not found no AI generation signatures in this image"] },
  ],
};

const DEMO_AI_PREVIEW = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&q=80";
const DEMO_REAL_PREVIEW = "https://images.unsplash.com/photo-1506748686214-e9df14d4d9d0?w=400&q=80";
const DEMOS = [
  { result: DEMO_AI_RESULT, preview: DEMO_AI_PREVIEW },
  { result: DEMO_REAL_RESULT, preview: DEMO_REAL_PREVIEW },
];

const Index = () => {
  const uploadRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [singleResult, setSingleResult] = useState<{ result: AnalysisResult; preview: string } | null>(null);
  const [batchResults, setBatchResults] = useState<BatchItem[] | null>(null);
  const [demoIndex, setDemoIndex] = useState(0);
  const [streamProgress, setStreamProgress] = useState<{ completed: number; total: number } | null>(null);
  const [partialReady, setPartialReady] = useState(false);
  const [isFinalResult, setIsFinalResult] = useState(false);
  const [anonymousLimitReached, setAnonymousLimitReached] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { user, refreshSubscription, subscription } = useAuth();
  const { toast } = useToast();

  const saveResultToSession = useCallback((result: AnalysisResult, preview: string, file?: File) => {
    const persist = (storedPreview: string) => {
      try {
        sessionStorage.setItem("lastAnalysisResult", JSON.stringify({ result, preview: storedPreview, timestamp: Date.now() }));
      } catch {
        try {
          sessionStorage.setItem("lastAnalysisResult", JSON.stringify({ result, preview: "", timestamp: Date.now() }));
        } catch (e) {
          console.error("Could not save to session:", e);
        }
      }
    };
    if (file && preview.startsWith("blob:")) {
      const reader = new FileReader();
      reader.onload = () => persist(typeof reader.result === "string" ? reader.result : preview);
      reader.onerror = () => persist(preview);
      reader.readAsDataURL(file);
      return;
    }
    persist(preview);
  }, []);

  useEffect(() => {
    if (user) setAnonymousLimitReached(false);
  }, [user]);

  useEffect(() => {
    if (!anonymousLimitReached) return;
    const timer = setTimeout(() => {
      document.getElementById("anonymous-limit-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
    return () => clearTimeout(timer);
  }, [anonymousLimitReached]);

  const clearAnonymousLimit = useCallback(() => {
    setAnonymousLimitReached(false);
  }, []);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("lastAnalysisResult");
      if (saved) {
        const { result, preview, timestamp } = JSON.parse(saved);
        const twoHours = 2 * 60 * 60 * 1000;
        if (Date.now() - timestamp < twoHours) {
          setSingleResult({ result, preview });
          setIsFinalResult(true);
        } else {
          sessionStorage.removeItem("lastAnalysisResult");
        }
      }
    } catch (e) {
      console.error("Could not restore result:", e);
    }
  }, []);

  // Scroll to an in-page anchor when arriving with a hash (e.g. /#pricing)
  useEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      setTimeout(() => {
        document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
      }, 300);
    }
  }, []);

  useEffect(() => {
    const shouldScroll = sessionStorage.getItem("scrollToUpload");
    if (shouldScroll) {
      sessionStorage.removeItem("scrollToUpload");
      // Clear any restored results so the upload cards are rendered
      sessionStorage.removeItem("lastAnalysisResult");
      setSingleResult(null);
      setBatchResults(null);
      setIsFinalResult(false);
      setTimeout(() => {
        document.getElementById("upload")?.scrollIntoView({ behavior: "smooth" });
      }, 300);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      toast({ title: "Subscription activated!", description: "Your plan has been upgraded." });
      refreshSubscription();
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!singleResult && !batchResults) return;
    const timer = setTimeout(() => {
      const el = document.getElementById("results");
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - 80;
        window.scrollTo({ top, behavior: "smooth" });
      }
    }, 100);
    return () => {
      clearTimeout(timer);
    };
  }, [singleResult, batchResults]);

  useEffect(() => {
    if (isAnalyzing && streamProgress && streamProgress.completed > 0 && streamProgress.completed < streamProgress.total) {
      timeoutRef.current = setTimeout(() => setPartialReady(true), 15000);
      return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
    }
  }, [isAnalyzing, streamProgress?.completed]);

  const scrollToUpload = useCallback(() => {
    setSingleResult(null);
    setBatchResults(null);
    setIsFinalResult(false);
    setTimeout(() => uploadRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, []);

  const handleStartFree = useCallback(() => {
    if (!user) {
      navigate("/auth");
    } else {
      scrollToUpload();
    }
  }, [user, navigate, scrollToUpload]);

  const handleDemo = useCallback(() => {
    const demo = DEMOS[demoIndex];
    setSingleResult({ result: demo.result, preview: demo.preview });
    setIsFinalResult(true);
    setDemoIndex((prev) => (prev + 1) % DEMOS.length);
    setTimeout(() => window.scrollTo({ top: 600, behavior: "smooth" }), 100);
  }, [demoIndex]);

  const saveToHistory = async (file: File, result: AnalysisResult) => {
    if (!user) return;
    // Ensure session token is fresh before authenticated operations
    const { data: { session: freshSession } } = await supabase.auth.getSession();
    if (!freshSession) return;
    let image_url: string | null = null;
    const filePath = `${user.id}/${crypto.randomUUID()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from("scan-images").upload(filePath, file, { contentType: file.type, upsert: false });
    if (!uploadError) {
      const { data: urlData } = supabase.storage.from("scan-images").getPublicUrl(filePath);
      image_url = urlData.publicUrl;
    }
    await supabase.from("scan_history").insert({
      user_id: user.id, file_name: file.name, file_size: file.size,
      verdict: result.verdict, confidence: result.confidence, reasons: result.reasons, tips: result.tips, image_url,
      model_breakdown: result.modelBreakdown ? JSON.parse(JSON.stringify(result.modelBreakdown)) : null,
      manipulation: result.manipulation ? JSON.parse(JSON.stringify(result.manipulation)) : null,
    });
  };

  const analyzeOneStreaming = async (
    file: File,
    preview: string,
    recaptchaToken?: string | null,
    sessionToken?: string | null
  ) => {
    const compressed = await compressImage(file);
    if (compressed.size > 2 * 1024 * 1024) throw new Error("Image is too large even after compression.");
    setStreamProgress({ completed: 0, total: 3 });
    await analyzeImageStream(compressed, {
      onModel: () => {},
      onConsensus: (consensus) => {
        setStreamProgress({ completed: consensus.modelsCompleted, total: consensus.modelsTotal });
        setSingleResult({ result: consensus, preview });
      },
      onDone: (finalResult) => {
        setSingleResult({ result: finalResult, preview });
        setIsFinalResult(true);
        requestAnimationFrame(() => {
          if (document.getElementById("results")) {
            window.__lovableEvents?.track?.("project.analysis_results_shown", { image_count: 1, mode: "single" });
          }
        });
        setStreamProgress(null);
        saveToHistory(file, finalResult);
        saveResultToSession(finalResult, preview, compressed);
      },
      onError: (error) => {
        toast({ title: "Analysis failed", description: error, variant: "destructive" });
        setStreamProgress(null);
      },
    }, recaptchaToken, sessionToken, !user && !sessionToken ? getAnonymousBrowserId() : undefined);
  };

  const analyzeOneFallback = async (
    file: File,
    recaptchaToken?: string | null,
    sessionToken?: string | null
  ): Promise<{ result: AnalysisResult; preview: string }> => {
    const preview = URL.createObjectURL(file);
    const compressed = await compressImage(file);
    const formData = new FormData();
    formData.append("image", compressed);
    if (recaptchaToken) formData.append("recaptcha_token", recaptchaToken);

    let data: any;
    if (sessionToken) {
      // Use direct fetch with the explicit session token to avoid relying on
      // supabase.functions.invoke auto-auth (which can race with session restore).
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      const resp = await fetch(`${supabaseUrl}/functions/v1/analyze-image`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          apikey: supabaseAnonKey,
        },
        body: formData,
      });
      const text = await resp.text();
      try { data = JSON.parse(text); } catch { data = null; }
      if (!resp.ok) {
        if (resp.status === 401 || data?.requiresAuth) {
          const err = new Error(data?.error || "Sign in required");
          (err as any).requiresAuth = true;
          throw err;
        }
        if (resp.status === 429 && data?.limitReached) {
          const err = new Error(data.error || "Daily scan limit reached");
          (err as any).limitReached = true;
          (err as any).tier = data.tier;
          (err as any).limit = data.limit;
          throw err;
        }
        throw new Error(data?.error || `Analysis failed (${resp.status})`);
      }
    } else {
      const { data: invokeData, error } = await supabase.functions.invoke("analyze-image", { body: formData });
      if (error) throw error;
      data = invokeData;
    }

    if (data && data.requiresAuth) {
      const err = new Error(data.error || "Sign in required");
      (err as any).requiresAuth = true;
      throw err;
    }
    if (data && data.limitReached) {
      const err = new Error(data.error || "Daily scan limit reached");
      (err as any).limitReached = true;
      (err as any).tier = data.tier;
      (err as any).limit = data.limit;
      throw err;
    }
    const result = data as AnalysisResult;
    await saveToHistory(file, result);
    saveResultToSession(result, preview);
    return { result, preview };
  };

  const handleAnalyze = useCallback(async (files: File[]) => {
    setIsAnalyzing(true);
    setSingleResult(null);
    setBatchResults(null);
    setPartialReady(false);
    setIsFinalResult(false);
    clearAnonymousLimit();

    // Get the session token ONCE upfront, while we know the user's session
    // is active (they're interacting with the upload UI). Passing it down
    // explicitly avoids races where getSession() inside helpers returns null
    // due to in-flight session restoration (common right after email
    // verification when the session was just written to localStorage by
    // another tab/event).
    let sessionToken: string | null = null;
    try {
      // Try up to ~3 seconds for the session to become available. This
      // covers the case where the user just signed in / verified their
      // email and the auth state hasn't fully propagated yet.
      for (let attempt = 0; attempt < (user ? 6 : 1); attempt++) {
        const { data: { session } } = await supabase.auth.getSession();
        sessionToken = session?.access_token ?? null;
        if (sessionToken) break;
        if (!user) break;
        if (attempt === 2) {
          // Halfway through, try a refresh in case the stored session is stale
          try {
            const { data: { session: s2 } } = await supabase.auth.refreshSession();
            sessionToken = s2?.access_token ?? null;
            if (sessionToken) break;
          } catch {}
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      console.log("[Auth] Session token retrieved:", !!sessionToken);
    } catch (err) {
      console.error("[Auth] Failed to get session:", err);
    }

    // If we still have no session token but React state says we have a user,
    // surface a clearer "session expired" message instead of pretending the
    // user isn't signed in.
    const hasUser = !!user || !!sessionToken;

    try {
      if (!hasUser && files.length !== 1) {
        throw new Error("Trial scans support one image at a time. Please sign up for a free account for batch access.");
      }
      // Get a reCAPTCHA v3 token for free-tier users to deter automated abuse.
      // Invisible to the user; null is acceptable (server fails open if absent).
      const isFreeTier = subscription.tier === "free";
      const recaptchaToken = isFreeTier ? await getRecaptchaToken("analyze") : null;

      if (files.length === 1) {
        const preview = URL.createObjectURL(files[0]);
        await analyzeOneStreaming(files[0], preview, recaptchaToken, sessionToken);
      } else {
        const settled: PromiseSettledResult<{ result: AnalysisResult; preview: string }>[] = [];
        const concurrency = 2;
        for (let i = 0; i < files.length; i += concurrency) {
          const batch = files.slice(i, i + concurrency);
          const batchResults = await Promise.allSettled(batch.map((f) => analyzeOneFallback(f, recaptchaToken, sessionToken)));
          settled.push(...batchResults);
          if (i + concurrency < files.length) await new Promise((r) => setTimeout(r, 1000));
        }
        const successes: BatchItem[] = [];
        let failures = 0;
        settled.forEach((s, i) => {
          if (s.status === "fulfilled") {
            successes.push({ fileName: files[i].name, preview: s.value.preview, result: s.value.result });
          } else { failures++; }
        });
        if (failures > 0) toast({ title: `${failures} image${failures > 1 ? "s" : ""} failed`, description: "Some images could not be analyzed.", variant: "destructive" });
        if (successes.length === 0) {
          toast({ title: "Analysis failed", description: "None of the images could be analyzed.", variant: "destructive" });
        } else if (successes.length === 1) {
          setSingleResult({ result: successes[0].result, preview: successes[0].preview });
          setIsFinalResult(true);
        } else { setBatchResults(successes); }
        if (successes.length > 0) {
          requestAnimationFrame(() => {
            if (document.getElementById("results")) {
              window.__lovableEvents?.track?.("project.analysis_results_shown", { image_count: successes.length, mode: "batch" });
            }
          });
        }
      }
    } catch (err: any) {
      if (!hasUser && err?.code === "anonymous_limit_reached") {
        setAnonymousLimitReached(true);
      } else if (err?.requiresAuth) {
        toast({
          title: hasUser ? "Session expired" : "Sign in required",
          description: hasUser
            ? "Please sign in again to continue analyzing images."
            : "Create a free account to analyze images — it only takes a minute.",
          variant: "destructive",
        });
        // Don't auto-redirect — let the user choose to sign in.
      } else if (err?.limitReached) {
        toast({
          title: "Daily scan limit reached",
          description: err.message,
          variant: "destructive",
        });
        setTimeout(() => {
          document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" });
        }, 1500);
      } else {
        const msg = err.message || "Please try again later";
        toast({
          title: msg.includes("temporarily unavailable") ? "Service unavailable" : msg.includes("Too many requests") ? "Slow down" : "Analysis failed",
          description: msg,
          variant: "destructive",
        });
      }
    } finally {
      setIsAnalyzing(false);
      setStreamProgress(null);
      setPartialReady(false);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    }
  }, [user, toast]);

  const handleReset = useCallback(() => {
    sessionStorage.removeItem("lastAnalysisResult");
    setSingleResult(null);
    setBatchResults(null);
    setPartialReady(false);
    setIsFinalResult(false);
    setAnonymousLimitReached(false);
    scrollToUpload();
  }, [scrollToUpload]);

  const handleKeepWaiting = useCallback(() => setPartialReady(false), []);

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>ImageTruth AI — 5 Independent AI Models. You Decide.</title>
        <meta name="description" content="5 independent AI models analyze your image for AI generation, deepfakes, and manipulation signals. Free to start." />
        <link rel="canonical" href="https://imagetruthai.com/" />
        <meta property="og:url" content="https://imagetruthai.com/" />
        <script type="application/ld+json">{JSON.stringify(HOMEPAGE_JSONLD)}</script>
      </Helmet>
      <Navbar />
      <HeroSection onScrollToUpload={scrollToUpload} onStartFree={handleStartFree} />

      {singleResult ? (
        <div id="results">
          <ResultsDisplay
            result={singleResult.result}
            imagePreview={singleResult.preview}
            isFinalResult={isFinalResult}
            onReset={handleReset}
            streamProgress={streamProgress ?? undefined}
            partialReady={partialReady}
            onKeepWaiting={handleKeepWaiting}
          />
          {!user && isFinalResult && (
            <div className="container mx-auto px-4 pb-12">
              <div className="mx-auto max-w-2xl">
                <AnonymousSignInCard message="Want to save this result and keep scanning? Create a free account for 3 scans a day." />
              </div>
            </div>
          )}
        </div>
      ) : batchResults ? (
        <div id="results">
          <BatchResultsDisplay items={batchResults} onReset={handleReset} />
        </div>
      ) : (
        <>
          <UploadSection ref={uploadRef} onAnalyze={handleAnalyze} isAnalyzing={isAnalyzing} />
          {!user && anonymousLimitReached && (
            <div id="anonymous-limit-card" className="container mx-auto -mt-14 px-4 pb-16">
              <div className="mx-auto max-w-3xl">
                <AnonymousSignInCard message="You've used today's free trial scan. Create a free account to get 3 scans a day and save your history." />
              </div>
            </div>
          )}
        </>
      )}

      <HowItWorks />
      <WhyFiveModels />
      <WhoItsFor />
      <FeaturesSection />
      <TrustSection />
      <PricingSection />
      {subscription.tier === "free" && <FinalCTA onStartFree={handleStartFree} />}
      <Footer />
    </div>
  );
};

export default Index;
