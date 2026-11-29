import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { requireMfaIfEnrolled } from "../_shared/mfa.ts";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const FAILED_VIDEO_MODELS = new Set(["google/gemini-omni-1.2-flash"]);
// Curated OpenRouter video models; live capability and pricing metadata is still checked.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, range",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store, max-age=0",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function safeError(value: unknown, fallback: string) {
  const seen = new Set<unknown>();
  const extract = (input: unknown, depth = 0): string => {
    if (depth > 4 || input == null || seen.has(input)) return "";
    if (typeof input === "string") {
      const trimmed = input.trim();
      if (!trimmed) return "";
      if ((trimmed.startsWith("{") || trimmed.startsWith("[")) && depth < 4) {
        try { return extract(JSON.parse(trimmed), depth + 1); } catch { /* keep provider text */ }
      }
      return trimmed;
    }
    if (input instanceof Error) return input.message || input.name;
    if (typeof input === "object") {
      seen.add(input);
      const record = input as Record<string, unknown>;
      for (const key of ["message", "detail", "error_description", "description", "error", "reason", "code", "type"]) {
        const result = extract(record[key], depth + 1);
        if (result) return result;
      }
      try { return JSON.stringify(input); } catch { return ""; }
    }
    return String(input);
  };
  const message = extract(value) || fallback;
  return message.replace(/Bearer\s+\S+/gi, "Bearer [redacted]").slice(0, 500);
}

async function getUserClient(req: Request) {
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !authorization.startsWith("Bearer ")) throw new Error("Authentication required.");
  const client = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authorization.slice("Bearer ".length);
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Error("Authentication required.");
  await requireMfaIfEnrolled(data.user.id, token);
  return { user: data.user, authorization };
}

function getServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase server credentials are unavailable.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function getOpenRouterKey() {
  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) throw new Error("Video generation is not configured yet. OpenRouter credentials are missing.");
  return key;
}

async function openRouter(path: string, init: RequestInit = {}) {
  const response = await fetch(OPENROUTER_BASE + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${getOpenRouterKey()}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
    signal: init.signal || AbortSignal.timeout(45_000),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw Object.assign(new Error(body.slice(0, 420) || `OpenRouter returned HTTP ${response.status}`), {
      status: response.status,
      definitive: response.status >= 400 && response.status < 500,
    });
  }
  return response;
}

async function multiplier(db: ReturnType<typeof getServiceClient>) {
  const { data } = await db.from("platform_settingses").select("payment_multiplier").limit(1).maybeSingle();
  const value = Number(data?.payment_multiplier);
  return Number.isFinite(value) && value > 0 ? value : 10;
}

function videoOutputDimensions(model: any, resolution: string, aspectRatio: string) {
  const ratioParts = String(aspectRatio || "16:9").split(":").map(Number);
  const ratioWidth = ratioParts[0] > 0 ? ratioParts[0] : 16;
  const ratioHeight = ratioParts[1] > 0 ? ratioParts[1] : 9;
  const targetHeight = ({
    "480p": 480, "720p": 720, "768p": 768, "1080p": 1080,
    "1k": 1024, "2k": 1440, "4k": 2160,
  } as Record<string, number>)[String(resolution || "").toLowerCase()] || Number(String(resolution || "").match(/\\d+/)?.[0] || 720);
  const sizes = Array.isArray(model?.supported_sizes) ? model.supported_sizes : [];
  const matchingSizes = sizes.map((size: string) => {
    const match = String(size).match(/^(\\d+)x(\\d+)$/i);
    if (!match) return null;
    const width = Number(match[1]), height = Number(match[2]);
    return { width, height, ratioDelta: Math.abs(width / height - ratioWidth / ratioHeight), heightDelta: Math.abs(height - targetHeight) };
  }).filter(Boolean).sort((a: any, b: any) => a.ratioDelta - b.ratioDelta || a.heightDelta - b.heightDelta);
  if (matchingSizes.length && matchingSizes[0].ratioDelta < 0.025) {
    return { width: matchingSizes[0].width, height: matchingSizes[0].height };
  }
  const height = targetHeight;
  const width = Math.max(2, Math.round((height * ratioWidth / ratioHeight) / 2) * 2);
  return { width, height };
}

function estimateProviderCents(model: any, duration: number, resolution: string, generateAudio = false, aspectRatio = "16:9") {
  const skus = model?.pricing_skus && typeof model.pricing_skus === "object" ? model.pricing_skus : {};
  const normalizedResolution = String(resolution || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const entries = Object.entries(skus)
    .map(([key, raw]) => ({ key, value: Number(raw), normalized: key.toLowerCase().replace(/[^a-z0-9]/g, "") }))
    .filter((item) => Number.isFinite(item.value) && item.value > 0);
  const isAudioSpecific = (item: any) => item.normalized.includes("withaudio") || item.normalized.includes("withoutaudio");
  let candidates = entries.filter((item) =>
    item.normalized.includes("pervideosecond") ||
    item.normalized.includes("durationseconds") ||
    item.normalized.includes("videooutputsecond") ||
    item.normalized.includes("videotokens") ||
    item.normalized.includes("pervideotoken")
  ).filter((item) => !item.normalized.includes("videoinput") && !item.normalized.includes("inputvideo"));
  const audioMatches = candidates.filter((item) =>
    item.normalized.includes("withaudio") ? generateAudio :
    item.normalized.includes("withoutaudio") ? !generateAudio : false
  );
  if (audioMatches.length) candidates = audioMatches;
  else if (candidates.some(isAudioSpecific)) candidates = candidates.filter((item) => !isAudioSpecific(item));

  const resolutionMatches = normalizedResolution ? candidates.filter((item) => item.normalized.includes(normalizedResolution)) : [];
  if (resolutionMatches.length) candidates = resolutionMatches;
  else if (normalizedResolution && candidates.some((item) => /(?:480p|720p|768p|1080p|1k|2k|4k)/.test(item.normalized))) {
    candidates = candidates.filter((item) => !/(?:480p|720p|768p|1080p|1k|2k|4k)/.test(item.normalized));
  }
  if (!candidates.length) return null;

  const seedanceModel = /^bytedance\/seedance-/.test(String(model?.id || "").toLowerCase());
  const specificity = (item: any) =>
    (isAudioSpecific(item) ? 2 : 0) +
    (normalizedResolution && item.normalized.includes(normalizedResolution) ? 2 : 0) +
    (item.normalized.includes("pervideosecond") || item.normalized.includes("durationseconds") || item.normalized.includes("videooutputsecond") ? (seedanceModel ? 1 : 2) : 0) +
    (item.normalized.includes("videotokens") || item.normalized.includes("pervideotoken") ? (seedanceModel ? 2 : 1) : 0);
  const bestScore = Math.max(...candidates.map(specificity));
  const best = candidates.filter((item) => specificity(item) === bestScore);
  if (best.length !== 1) return null;

  const sku = best[0];
  if (sku.normalized.includes("videotokens") || sku.normalized.includes("pervideotoken")) {
    const { width, height } = videoOutputDimensions(model, resolution, aspectRatio);
    const videoTokens = (width * height * duration * 24) / 1024;
    // OpenRouter video_tokens SKUs are priced per output token; cookbook rates are in the low micro-dollar range.
    return Math.max(1, Math.ceil((sku.value * videoTokens) * 100));
  }
  const perSecondDollars = sku.normalized.startsWith("cents") ? sku.value / 100 : sku.value;
  return Math.max(1, Math.ceil(perSecondDollars * duration * 100));
}

function getInputImageCostCents(model: any) {
  const entries = Object.entries(model?.pricing_skus || {})
    .map(([key, raw]) => ({ normalized: key.toLowerCase().replace(/[^a-z0-9]/g, ""), value: Number(raw) }))
    .filter((item) => Number.isFinite(item.value) && item.value > 0);
  const imageEntries = entries.filter((item) =>
    (item.normalized.includes("referenceimage") || item.normalized.includes("inputimage") || item.normalized === "perimage") &&
    !item.normalized.includes("videoinput")
  );
  if (!imageEntries.length) return 0;
  if (imageEntries.length !== 1) return null;
  return Math.max(1, Math.ceil(imageEntries[0].normalized.startsWith("cents") ? imageEntries[0].value : imageEntries[0].value * 100));
}

function hasUnpricedImageSku(model: any) {
  const keys = Object.keys(model?.pricing_skus || {}).map((key) => key.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const hasImageSku = keys.some((key) => key.includes("image") || key.includes("referenceasset"));
  return hasImageSku && getInputImageCostCents(model) === null;
}

function getModelPricingAudioModes(model: any) {
  if (model?.generate_audio === true) return [false, true];
  if (model?.generate_audio === false) return [false];
  const keys = Object.keys(model?.pricing_skus || {}).map((key) => key.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const hasWithAudio = keys.some((key) => key.includes("withaudio"));
  const hasWithoutAudio = keys.some((key) => key.includes("withoutaudio"));
  if (hasWithAudio && !hasWithoutAudio) return [true];
  if (hasWithAudio && hasWithoutAudio) return [false, true];
  return [false];
}

function getModelPricingOptions(model: any) {
  const durations = Array.isArray(model?.supported_durations) ? model.supported_durations : [];
  const resolutions = Array.isArray(model?.supported_resolutions) ? model.supported_resolutions : [];
  const aspectRatios = Array.isArray(model?.supported_aspect_ratios) ? model.supported_aspect_ratios : ["16:9"];
  const audioModes = getModelPricingAudioModes(model);
  const options: Array<{ duration: number; resolution: string; aspect_ratio: string; generate_audio: boolean; provider_cost_cents: number }> = [];
  for (const duration of durations) {
    for (const resolution of resolutions) {
      for (const aspectRatio of aspectRatios) {
        for (const generateAudio of audioModes) {
          const providerCostCents = estimateProviderCents(model, Number(duration), String(resolution), generateAudio, String(aspectRatio));
          if (providerCostCents !== null) {
            options.push({ duration: Number(duration), resolution: String(resolution), aspect_ratio: String(aspectRatio), generate_audio: generateAudio, provider_cost_cents: providerCostCents });
          }
        }
      }
    }
  }
  return options;
}

async function loadOwnedGeneration(db: ReturnType<typeof getServiceClient>, userId: string, id: string) {
  const { data, error } = await db.from("video_generations").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Video generation not found.");
  return data;
}

async function updateGeneration(db: ReturnType<typeof getServiceClient>, id: string, values: Record<string, unknown>) {
  const { error } = await db.from("video_generations").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

async function cleanupVideoInputPaths(db: ReturnType<typeof getServiceClient>, paths: unknown): Promise<boolean> {
  const safePaths = Array.isArray(paths) ? paths.filter((path) => typeof path === "string" && path.length > 0) : [];
  if (!safePaths.length) return true;
  const { error } = await db.storage.from("chat-attachments").remove(safePaths as string[]);
  if (error) {
    console.warn("[videoStudio] input image cleanup failed", error.message);
    return false;
  }
  return true;
}

async function cleanupGenerationInputs(db: ReturnType<typeof getServiceClient>, generation: any) {
  const paths = generation?.settings?.input_storage_paths;
  if (!Array.isArray(paths) || !paths.length) return;
  const cleaned = await cleanupVideoInputPaths(db, paths);
  if (!cleaned) return;
  try {
    await updateGeneration(db, generation.id, {
      settings: { ...(generation.settings || {}), input_storage_paths: [] },
    });
  } catch (error) {
    console.warn("[videoStudio] could not clear cleaned input paths", safeError(error, "cleanup metadata update failed"));
  }
}

async function releaseReservation(db: ReturnType<typeof getServiceClient>, userId: string, requestId: string) {
  const { data, error } = await db.rpc("release_openrouter_credits", {
    p_user_id: userId,
    p_request_id: requestId,
  });
  if (error) throw error;
  if (!(data?.released === true || data?.already_released === true || data?.already_settled === true)) {
    throw new Error("The video credit reservation could not be safely released.");
  }
}

async function settleGeneration(db: ReturnType<typeof getServiceClient>, generation: any, usage: any, startedAt: number) {
  const cost = Number(usage?.cost);
  if (!Number.isFinite(cost) || cost < 0) {
    await updateGeneration(db, generation.id, { status: "completed_settlement_pending", error_message: "The provider has not returned final usage yet. Credits remain reserved while billing is reconciled." });
    return;
  }
  const providerCents = Math.ceil(cost * 100);
  const multiplierValue = await multiplier(db);
  const customerCents = Math.max(0, Math.ceil(providerCents * multiplierValue));
  const { data, error } = await db.rpc("settle_openrouter_video_usage", {
    p_user_id: generation.user_id,
    p_request_id: generation.request_id,
    p_reserved_cents: generation.reserved_cents,
    p_customer_charge_cents: customerCents,
    p_provider_cost_cents: providerCents,
    p_model: generation.model,
    p_generation_id: generation.openrouter_generation_id || null,
    p_latency_ms: Math.max(0, Date.now() - startedAt),
  });
  if (error) {
    await updateGeneration(db, generation.id, {
      status: "completed_settlement_pending",
      provider_cost_cents: providerCents,
      error_message: "Video is ready, but credit settlement is pending. Your reserved credits are being reconciled.",
    });
    return;
  }
  await updateGeneration(db, generation.id, {
    status: "completed",
    provider_cost_cents: providerCents,
    customer_charge_cents: Number(data?.customer_charge_cents ?? customerCents),
    openrouter_generation_id: generation.openrouter_generation_id || null,
    output_count: Math.max(1, Number(generation.output_count || 0)),
    error_message: null,
    completed_at: new Date().toISOString(),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { user } = await getUserClient(req);
    const db = getServiceClient();
    const url = new URL(req.url);

    if (req.method === "GET" && url.searchParams.get("action") === "content") {
      const generation = await loadOwnedGeneration(db, user.id, url.searchParams.get("id") || "");
      if (generation.status !== "completed" && generation.status !== "completed_settlement_pending") {
        return json({ error: "This video is not ready yet." }, 409);
      }
      if (!generation.openrouter_job_id) return json({ error: "The provider video reference is unavailable." }, 404);
      const index = Math.max(0, Math.min(5, Number(url.searchParams.get("index") || 0)));
      const upstream = await fetch(`${OPENROUTER_BASE}/videos/${encodeURIComponent(generation.openrouter_job_id)}/content?index=${index}`, {
        headers: {
          Authorization: `Bearer ${getOpenRouterKey()}`,
          ...(req.headers.get("Range") ? { Range: req.headers.get("Range")! } : {}),
        },
        signal: AbortSignal.timeout(120_000),
      });
      if (!upstream.ok) return json({ error: "OpenRouter could not deliver this video. It may have expired." }, upstream.status);
      const headers = new Headers(corsHeaders);
      headers.set("Content-Type", upstream.headers.get("Content-Type") || "video/mp4");
      headers.set("Content-Disposition", `inline; filename="hudby-video-${generation.id}.mp4"`);
      for (const name of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
        const value = upstream.headers.get(name);
        if (value) headers.set(name, value);
      }
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = String(body.action || url.searchParams.get("action") || "");

    if (action === "models") {
      const response = await openRouter("/videos/models", { method: "GET" });
      const payload = await response.json();
      const pricedVideoModels = (Array.isArray(payload?.data) ? payload.data : [])
        .filter((model: any) =>
          typeof model?.id === "string" && model.id.includes("/") &&
          !FAILED_VIDEO_MODELS.has(model.id) &&
          !/(?:^|[-/])(edit|upscale|avatar)(?:[-/]|$)/i.test(model.id) &&
          model.id !== "runway/aleph-2" &&
          Array.isArray(model.supported_durations) && model.supported_durations.length > 0 &&
          Array.isArray(model.supported_resolutions) && model.supported_resolutions.length > 0 &&
          Array.isArray(model.supported_aspect_ratios) && model.supported_aspect_ratios.length > 0 &&
          model.pricing_skus && Object.keys(model.pricing_skus).length > 0
        )
        .map((model: any) => {
          const pricingSkus = Object.keys(model.pricing_skus || {}).join(" ").toLowerCase();
          const description = String(model.description || "").toLowerCase();
          const normalizedPricingSkus = pricingSkus.replace(/[^a-z0-9]/g, "");
          const inputImageCostCents = getInputImageCostCents(model);
          const imagePricingSafe = !hasUnpricedImageSku(model);
          const supportsReferences = imagePricingSafe && (/reference|reference-to-video|reference images|reference assets/.test(description) || /referenceimage|referenceasset/.test(normalizedPricingSkus));
          return {
            ...model,
            supports_references: supportsReferences,
            hudby_frame_images_enabled: imagePricingSafe,
            hudby_input_image_cost_cents: inputImageCostCents,
            hudby_pricing_options: getModelPricingOptions(model),
            hudby_audio_pricing_mode: model.generate_audio === true || model.generate_audio === false
              ? null
              : getModelPricingAudioModes(model).includes(true),
          };
        })
        .filter((model: any) => model.hudby_pricing_options.length > 0);
      console.info("[videoStudio] catalogue evaluated", JSON.stringify({
        received: Array.isArray(payload?.data) ? payload.data.length : 0,
        enabled: pricedVideoModels.length,
        excluded: (Array.isArray(payload?.data) ? payload.data : [])
          .filter((model: any) => !pricedVideoModels.some((enabled: any) => enabled.id === model.id))
          .map((model: any) => model.id),
        models: pricedVideoModels.map((model: any) => ({
          id: model.id,
          price_options: model.hudby_pricing_options.length,
          pricing_skus: Object.keys(model.pricing_skus || {}),
          frame_roles: model.supported_frame_images,
          audio_toggle: model.generate_audio === true,
          references: model.supports_references,
        })),
      }));
      return json({ models: pricedVideoModels, multiplier: await multiplier(db) });
    }

    if (action === "list") {
      const { data, error } = await db.from("video_generations")
        .select("id,model,prompt,mode,settings,status,estimated_provider_cost_cents,provider_cost_cents,customer_charge_cents,output_count,error_message,created_at,completed_at")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(40);
      if (error) throw error;
      return json({ generations: data || [] });
    }

    if (action === "create") {
      const modelId = String(body.model || "").trim();
      const prompt = String(body.prompt || "").trim().slice(0, 5000);
      const duration = Number(body.duration);
      const resolution = String(body.resolution || "");
      const aspectRatio = String(body.aspect_ratio || "");
      if (!modelId || !prompt) return json({ error: "Choose a model and enter a video prompt." }, 400);
      if (!Number.isInteger(duration) || duration < 1 || duration > 30) return json({ error: "Choose a supported video duration." }, 400);

      const catalogueResponse = await openRouter("/videos/models", { method: "GET" });
      const catalogue = await catalogueResponse.json();
      const model = (catalogue?.data || []).find((item: any) => item.id === modelId);
      if (!model) return json({ error: "This video model is no longer available. Refresh the model list." }, 400);
      if (
        FAILED_VIDEO_MODELS.has(modelId) ||
        /(?:^|[-/])(edit|upscale|avatar)(?:[-/]|$)/i.test(modelId) ||
        modelId === "runway/aleph-2" ||
        getModelPricingOptions(model).length === 0
      ) {
        return json({ error: "This model is not enabled for Hudby's standard video-generation workflow because its provider failure, input workflow, or pricing is not verified." }, 400);
      }

      if (Array.isArray(model.supported_durations) && !model.supported_durations.includes(duration)) {
        return json({ error: "This model does not support the selected duration." }, 400);
      }
      if (resolution && Array.isArray(model.supported_resolutions) && !model.supported_resolutions.includes(resolution)) {
        return json({ error: "This model does not support the selected resolution." }, 400);
      }
      if (aspectRatio && Array.isArray(model.supported_aspect_ratios) && !model.supported_aspect_ratios.includes(aspectRatio)) {
        return json({ error: "This model does not support the selected aspect ratio." }, 400);
      }

      const mode = ["text", "frames", "references"].includes(body.mode) ? body.mode : "text";
      const frameImages = Array.isArray(body.frame_images) ? body.frame_images.slice(0, 2) : [];
      const inputReferences = Array.isArray(body.input_references) ? body.input_references.slice(0, 3) : [];
      const supportedFrameRoles = Array.isArray(model.supported_frame_images) ? model.supported_frame_images : [];
      const modelSkuKeys = Object.keys(model.pricing_skus || {}).join(" ").toLowerCase();
      const modelDescription = String(model.description || "").toLowerCase();
      const supportsReferences = /reference|reference-to-video|reference images|reference assets/.test(modelDescription) || /referenceimage|referenceasset/.test(modelSkuKeys.replace(/[^a-z0-9]/g, ""));
      if (mode === "frames" && (!supportedFrameRoles.length || hasUnpricedImageSku(model))) {
        return json({ error: "This model does not support image-to-video frame control." }, 400);
      }
      if (mode === "frames" && frameImages.some((item: any) => !supportedFrameRoles.includes(item?.frame_type))) {
        return json({ error: "The selected model does not support one of the supplied frame roles." }, 400);
      }
      if (mode === "references" && (!supportsReferences || hasUnpricedImageSku(model))) {
        return json({ error: "Reference-to-video inputs are not enabled for this model because its input capability or pricing could not be verified." }, 400);
      }
      const imageValues = mode === "frames" ? frameImages.map((item: any) => item?.image_url?.url) : mode === "references" ? inputReferences.map((item: any) => item?.image_url?.url) : [];
      const inputStoragePaths = Array.isArray(body.input_storage_paths) ? body.input_storage_paths.slice(0, 3) : [];
      if (mode !== "text" && (!imageValues.length || imageValues.some((value: any) =>
        typeof value !== "string" || value.length > 12_000_000 || !/^https:\/\//i.test(value)
      ))) return json({ error: "Upload valid reference images so Hudby can provide secure HTTPS image URLs to the selected provider." }, 400);
      if (
        inputStoragePaths.some((path: any) => typeof path !== "string" || !path.startsWith(`${user.id}/video-studio/`)) ||
        (mode === "text" && inputStoragePaths.length > 0) ||
        (mode !== "text" && inputStoragePaths.length !== imageValues.length)
      ) return json({ error: "The secure image upload could not be verified. Remove the images and upload them again." }, 400);

      const requestedAudio = model.generate_audio === true && body.generate_audio === true;
      const pricingAudioMode = model.generate_audio === true ? requestedAudio : getModelPricingAudioModes(model).includes(true);
      const selectedPricing = getModelPricingOptions(model).find((option) =>
        option.duration === duration &&
        option.resolution === resolution &&
        option.aspect_ratio === aspectRatio &&
        option.generate_audio === pricingAudioMode
      );
      const outputProviderCents = selectedPricing?.provider_cost_cents ?? null;
      const inputImageCostCents = getInputImageCostCents(model);
      const estimatedProviderCents = outputProviderCents === null || inputImageCostCents === null
        ? null
        : outputProviderCents + (mode === "text" ? 0 : inputImageCostCents * imageValues.length);
      if (estimatedProviderCents === null) {
        return json({ error: "Pricing for this model and resolution is not currently available. Generation is disabled until Hudby can calculate a safe credit reservation." }, 409);
      }
      const priceMultiplier = await multiplier(db);
      const reservedCents = Math.max(1, Math.ceil(estimatedProviderCents * priceMultiplier * 1.25));
      const requestId = crypto.randomUUID();
      const generationId = crypto.randomUUID();
      const { data: reservation, error: reserveError } = await db.rpc("reserve_openrouter_credits", {
        p_user_id: user.id,
        p_request_id: requestId,
        p_reserved_cents: reservedCents,
      });
      if (reserveError) throw reserveError;
      if (reservation?.reserved !== true) {
        const availableCents = Math.max(0, Number(reservation?.balance_cents || 0));
        const requiredCredits = (reservedCents / 100).toFixed(2);
        const availableCredits = (availableCents / 100).toFixed(2);
        return json({
          error: `This model needs approximately ${requiredCredits} Hudby Credits available to start, but your available balance is ${availableCredits}. No video was submitted and no credits were charged. Try a lower-cost model or add credits.`,
          code: "insufficient_credits",
          required_credits: reservedCents,
          available_credits: availableCents,
        }, 402);
      }

      const settings = { duration, resolution, aspect_ratio: aspectRatio, generate_audio: requestedAudio, input_storage_paths: inputStoragePaths };
      const { error: insertError } = await db.from("video_generations").insert({
        id: generationId,
        user_id: user.id,
        request_id: requestId,
        model: modelId,
        prompt,
        mode,
        settings,
        status: "submitting",
        estimated_provider_cost_cents: estimatedProviderCents,
        reserved_cents: reservedCents,
      });
      if (insertError) {
        await releaseReservation(db, user.id, requestId);
        await cleanupVideoInputPaths(db, inputStoragePaths);
        throw insertError;
      }

      const payload: Record<string, unknown> = {
        model: modelId,
        prompt,
        duration,
        ...(resolution ? { resolution } : {}),
        ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
        ...(model.generate_audio === true ? { generate_audio: requestedAudio } : {}),
      };
      if (mode === "frames") payload.frame_images = frameImages;
      if (mode === "references") payload.input_references = inputReferences;

      try {
        const response = await openRouter("/videos", { method: "POST", body: JSON.stringify(payload), signal: AbortSignal.timeout(90_000) });
        const result = await response.json();
        if (!result?.id) throw new Error("OpenRouter accepted no job identifier. The request remains reserved for reconciliation.");
        await updateGeneration(db, generationId, {
          openrouter_job_id: result.id,
          status: result.status || "pending",
          error_message: null,
        });
        return json({ generation: { id: generationId, status: result.status || "pending", model: modelId, prompt, created_at: new Date().toISOString() } }, 202);
      } catch (error) {
        const status = Number((error as any)?.status || 0);
        if ((error as any)?.definitive && status >= 400 && status < 500) {
          await releaseReservation(db, user.id, requestId);
          await updateGeneration(db, generationId, { status: "failed", error_message: safeError(error, "OpenRouter rejected the request.") });
          await cleanupVideoInputPaths(db, inputStoragePaths);
        } else {
          await updateGeneration(db, generationId, { status: "submission_unknown", error_message: "The submission outcome is uncertain. Hudby is preserving the reservation and will not automatically submit a duplicate." });
        }
        throw error;
      }
    }

    if (action === "status") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (["completed","failed","cancelled","expired"].includes(generation.status)) {
        await cleanupGenerationInputs(db, generation);
        return json({ generation: await loadOwnedGeneration(db, user.id, generation.id) });
      }
      if (!generation.openrouter_job_id) return json({ generation });
      const startedAt = new Date(generation.created_at).getTime();
      const response = await openRouter(`/videos/${encodeURIComponent(generation.openrouter_job_id)}`, { method: "GET" });
      const status = await response.json();
      const nextStatus = String(status.status || generation.status);
      if (nextStatus === "completed") {
        const usage = status.usage || {};
        await updateGeneration(db, generation.id, {
          status: "in_progress",
          openrouter_generation_id: status.generation_id || generation.openrouter_generation_id,
          output_count: Array.isArray(status.unsigned_urls) ? status.unsigned_urls.length : Array.isArray(status.urls) ? status.urls.length : 1,
        });
        const fresh = await loadOwnedGeneration(db, user.id, generation.id);
        await settleGeneration(db, fresh, usage, startedAt);
        await cleanupGenerationInputs(db, await loadOwnedGeneration(db, user.id, generation.id));
      } else if (["failed","cancelled","expired"].includes(nextStatus)) {
        const providerError = safeError(status.error, `The provider marked this job as ${nextStatus}.`);
        console.error("[videoStudio] provider job ended", JSON.stringify({
          model: generation.model,
          job_id: generation.openrouter_job_id,
          status: nextStatus,
          error: providerError,
        }));
        await releaseReservation(db, user.id, generation.request_id);
        await updateGeneration(db, generation.id, { status: nextStatus, error_message: providerError });
        await cleanupGenerationInputs(db, generation);
      } else {
        await updateGeneration(db, generation.id, { status: nextStatus === "in_progress" ? "in_progress" : "pending" });
      }
      const updated = await loadOwnedGeneration(db, user.id, generation.id);
      return json({ generation: updated });
    }

    if (action === "delete") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (!["completed","failed","cancelled","expired"].includes(generation.status)) {
        return json({ error: "Only completed or failed generations can be removed from history." }, 409);
      }
      await cleanupGenerationInputs(db, generation);
      const { error } = await db.from("video_generations").delete().eq("id", generation.id).eq("user_id", user.id);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: "Unknown video action." }, 400);
  } catch (error) {
    const message = safeError(error, "Video request failed.");
    const status = Number((error as any)?.status || 0);
    console.error("[videoStudio]", message);
    return json({ error: message }, status >= 400 && status < 500 ? status : 500);
  }
});
