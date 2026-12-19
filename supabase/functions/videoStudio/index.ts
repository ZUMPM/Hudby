import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { requireMfaIfEnrolled } from "../_shared/mfa.ts";
import {
  VIDEO_BUCKET,
  VIDEO_BUCKET_MAX_BYTES,
  archiveVideoOutput,
  createVideoUpload,
  deleteVideoUpload,
  extractResponseText,
  getStoredVideoMetadata,
  getVideoOutputExpiry,
  getVideoOutputAvailabilityTimestamp,
  getVideoStudioCatalog,
  sanitizeVideoProviderOptions,
  buildVideoProviderOptions,
  getStoredAudioMetadata,
  getStoredVideoImageMetadata,
  buildAvatarVideoPayload,
  VIDEO_REFERENCE_IMAGES_MAX_TOTAL_BYTES,
} from "./helpers.ts";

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

function normalizeProviderSubmissionStatus(value: unknown) {
  const status = String(value || "").toLowerCase();
  return ["processing", "in_progress"].includes(status) ? "in_progress" : "pending";
}

function normalizeProviderStatus(value: unknown, fallback = "pending") {
  const status = String(value || "").toLowerCase();
  if (["queued", "pending", "validating"].includes(status)) return "pending";
  if (["processing", "in_progress"].includes(status)) return "in_progress";
  if (["completed", "failed", "cancelled", "expired"].includes(status)) return status;
  if (status === "canceled") return "cancelled";
  return fallback;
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

function estimateProviderCents(model: any, duration: number, resolution: string, generateAudio = false, aspectRatio = "16:9", quality = "", hasReferences = false) {
  const skus = model?.pricing_skus && typeof model.pricing_skus === "object" ? model.pricing_skus : {};
  const normalizedResolution = String(resolution || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const normalizedQuality = String(quality || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const entries = Object.entries(skus)
    .map(([key, raw]) => ({ key, value: Number(raw), normalized: key.toLowerCase().replace(/[^a-z0-9]/g, "") }))
    .filter((item) => Number.isFinite(item.value) && item.value > 0);
  const isAudioSpecific = (item: any) => item.normalized.includes("withaudio") || item.normalized.includes("withoutaudio");
  const isReferenceSpecific = (item: any) => item.normalized.includes("reference") || item.normalized.includes("referenceasset");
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
  const referenceMatches = candidates.filter(isReferenceSpecific);
  if (hasReferences && referenceMatches.length) candidates = referenceMatches;
  else if (!hasReferences && referenceMatches.length) candidates = candidates.filter((item) => !isReferenceSpecific(item));

  const resolutionMatches = normalizedResolution ? candidates.filter((item) => item.normalized.includes(normalizedResolution)) : [];
  if (resolutionMatches.length) candidates = resolutionMatches;
  else if (normalizedResolution && candidates.some((item) => /(?:480p|720p|768p|1080p|1k|2k|4k)/.test(item.normalized))) {
    candidates = candidates.filter((item) => !/(?:480p|720p|768p|1080p|1k|2k|4k)/.test(item.normalized));
  }
  const qualityMatches = normalizedQuality ? candidates.filter((item) => item.normalized.includes(normalizedQuality)) : [];
  if (qualityMatches.length) candidates = qualityMatches;
  else if (candidates.some((item) => /(?:low|medium|high|quality)/.test(item.normalized))) {
    candidates = candidates.filter((item) => !/(?:low|medium|high|quality)/.test(item.normalized));
  }
  if (!candidates.length) return null;

  const seedanceModel = /^bytedance\/seedance-/.test(String(model?.id || "").toLowerCase());
  const specificity = (item: any) =>
    (isAudioSpecific(item) ? 2 : 0) +
    (normalizedResolution && item.normalized.includes(normalizedResolution) ? 2 : 0) +
    (item.normalized.includes("pervideosecond") || item.normalized.includes("durationseconds") || item.normalized.includes("videooutputsecond") ? (seedanceModel ? 1 : 2) : 0) +
    (item.normalized.includes("videotokens") || item.normalized.includes("pervideotoken") ? (seedanceModel ? 2 : 1) : 0) +
    (normalizedQuality && item.normalized.includes(normalizedQuality) ? 2 : 0);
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
    (item.normalized.includes("referenceimage") || item.normalized.includes("inputimage") || item.normalized === "perimage" || item.normalized === "centsperimage") &&
    !item.normalized.includes("videoinput")
  );
  if (String(model?.id || "").startsWith("heygen/")) {
    const avatarImageEntries = imageEntries.filter((item) => item.normalized === "perimage" || item.normalized === "centsperimage");
    if (avatarImageEntries.length === 1) {
      return Math.max(1, Math.ceil(avatarImageEntries[0].normalized.startsWith("cents") ? avatarImageEntries[0].value : avatarImageEntries[0].value * 100));
    }
  }
  if (!imageEntries.length) return 0;
  if (imageEntries.length !== 1) return null;
  return Math.max(1, Math.ceil(imageEntries[0].normalized.startsWith("cents") ? imageEntries[0].value : imageEntries[0].value * 100));
}

// Staged feature: enable only after isolated provider and settlement tests.
function supportsNativeVoiceReference(model: any) {
  if(Deno.env.get("HUDBY_NATIVE_VIDEO_VOICE_REFERENCE")!=="true")return false;
  if(!/^bytedance\/seedance-2\.0(?:-fast)?(?:-20260414)?$/.test(String(model?.id||"")))return false;
  if(!model?.input_modalities?.includes("audio")||model.generate_audio!==true||model.supports_references!==true)return false;
  const keys=Object.keys(model.pricing_skus||{}).map(k=>k.toLowerCase().replace(/[^a-z0-9]/g,""));
  // Do not assume a price for newly introduced audio input or generic reference fees.
  if(keys.some(k=>k.includes("audio")&&(k.includes("input")||k.includes("reference"))||k.includes("referenceasset")))return false;
  return keys.length>0;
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
  const qualities: Array<string | null> = Array.isArray(model?.supported_qualities) && model.supported_qualities.length
    ? model.supported_qualities.map((value: unknown) => String(value))
    : [null];
  const options: Array<{ duration: number; resolution: string; aspect_ratio: string; generate_audio: boolean; quality: string | null; provider_cost_cents: number | null; reference_provider_cost_cents: number | null }> = [];
  for (const duration of durations) {
    for (const resolution of resolutions) {
      for (const aspectRatio of aspectRatios) {
        for (const generateAudio of audioModes) {
          for (const quality of qualities) {
            const providerCostCents = estimateProviderCents(model, Number(duration), String(resolution), generateAudio, String(aspectRatio), quality || "", false);
            const referenceProviderCostCents = estimateProviderCents(model, Number(duration), String(resolution), generateAudio, String(aspectRatio), quality || "", true);
            if (providerCostCents !== null || referenceProviderCostCents !== null) {
              options.push({
                duration: Number(duration),
                resolution: String(resolution),
                aspect_ratio: String(aspectRatio),
                generate_audio: generateAudio,
                quality,
                provider_cost_cents: providerCostCents,
                reference_provider_cost_cents: referenceProviderCostCents,
              });
            }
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
  const settings = { ...(generation?.settings || {}) };
  let imagePaths = Array.isArray(settings.input_storage_paths)
    ? settings.input_storage_paths.filter((path: unknown) => typeof path === "string" && path.startsWith(`${generation.user_id}/video-studio/`))
    : [];
  let videoPath = typeof settings.video_input_path === "string" &&
    settings.video_input_path.startsWith(`${generation.user_id}/uploads/`)
    ? settings.video_input_path
    : null;
  let audioPath = typeof settings.audio_input_storage_path === "string" &&
    settings.audio_input_storage_path.startsWith(`${generation.user_id}/video-studio/audio/`)
    ? settings.audio_input_storage_path
    : null;
  if (!imagePaths.length && !videoPath && !audioPath) return;
  if (audioPath && !imagePaths.includes(audioPath)) imagePaths.push(audioPath);
  if (imagePaths.length) {
    const cleaned = await cleanupVideoInputPaths(db, imagePaths);
    if (cleaned) { imagePaths = []; audioPath = null; }
  }
  if (videoPath) {
    const { error } = await db.storage.from(VIDEO_BUCKET).remove([videoPath]);
    if (error) console.warn("[videoStudio] source video cleanup failed", error.message);
    else videoPath = null;
  }
  try {
    await updateGeneration(db, generation.id, {
      settings: {
        ...settings,
        input_storage_paths: imagePaths,
        ...(audioPath ? { audio_input_storage_path: audioPath } : { audio_input_storage_path: null }),
        ...(videoPath ? { video_input_path: videoPath } : { video_input_path: null }),
      },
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
  const rawCost = usage?.cost ?? usage?.total_cost ?? usage?.usage?.cost ?? usage?.usage?.total_cost;
  const cost = rawCost === null || rawCost === undefined ? Number.NaN : Number(rawCost);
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


async function createSpecializedVideoGeneration(body: any, user: any, db: any) {
  const tool = String(body.tool || "");
  const modelId = String(body.model || "").trim();
  const promptInput = String(body.prompt || "").trim().slice(0, 5000);
  const catalog = await getVideoStudioCatalog(openRouter, getModelPricingOptions, FAILED_VIDEO_MODELS);
  const isContinuation = tool === "video-extension";
  const isUpscale = tool === "video-upscaling";
  const isAvatar = ["talking-photo", "lip-sync", "video-presenter"].includes(tool);
  const pool = isContinuation ? catalog.tool_models.continuation : isUpscale ? catalog.tool_models.upscale : isAvatar ? catalog.tool_models.avatar : catalog.tool_models.editing;
  const model = pool.find((item: any) => item.id === modelId);
  if (!model) return json({ error: "No verified model is currently available for this workflow. Refresh the model list." }, 400);
  const supportedCreativity = isUpscale && Array.isArray(model.creativity) ? model.creativity.map(Number) : [];
  const requestedCreativity = isUpscale && body.creativity !== undefined && body.creativity !== null && body.creativity !== ""
    ? Number(body.creativity)
    : null;
  const effectiveCreativity = isUpscale
    ? requestedCreativity ?? (supportedCreativity.includes(0) ? 0 : supportedCreativity.includes(1) ? 1 : null)
    : null;
  const idempotentDuration = isAvatar ? null : Number(body.duration || 0);
  const requiredCapabilityByTool: Record<string, string> = {
    "video-to-video": "video_to_video",
    "ai-video-editor": "ai_video_editor",
    "video-effects": "video_effects",
    "style-transfer": "style_transfer",
    "video-translation": "video_translation",
    "video-dubbing": "video_dubbing",
    "video-upscaling": "video_upscaling",
    "video-extension": "video_extension",
    "talking-photo": "talking_photo",
    "lip-sync": "lip_sync",
    "video-presenter": "video_presenter",
  };
  const requiredCapability = requiredCapabilityByTool[tool];
  if (requiredCapability && !model.hudby_capabilities?.includes(requiredCapability)) {
    return json({ error: "The selected provider model has not verified support for this video tool." }, 400);
  }
  if (!isAvatar) {
    const requiredModalities = Array.isArray(model.hudby_required_input_modalities) ? model.hudby_required_input_modalities : [];
    const suppliedModalities = new Set(["video", ...(promptInput && !isUpscale ? ["text"] : [])]);
    if (requiredModalities.some((modality: string) => !suppliedModalities.has(modality))) {
      return json({ error: "This model requires input types that are not supplied by the selected workflow." }, 400);
    }
  }

  let normalizedProviderOptions: Record<string, unknown> = {};
  try {
    normalizedProviderOptions = sanitizeVideoProviderOptions(model, body.provider_options);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "The provider options are invalid." }, 400);
  }
  if (Object.keys(normalizedProviderOptions).length && !buildVideoProviderOptions(model, normalizedProviderOptions)) {
    return json({ error: "The selected model's provider-specific options cannot be routed safely." }, 400);
  }
  const suppliedRequestId = String(body.request_id || "");
  const requestId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedRequestId) ? suppliedRequestId : crypto.randomUUID();
  const { data: existing, error: existingError } = await db.from("video_generations").select("*")
    .eq("user_id", user.id).eq("request_id", requestId).maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    const sameRequest = existing.model === modelId && existing.settings?.tool === tool &&
      existing.settings?.request_prompt === promptInput &&
      (existing.settings?.request_video_path || null) === (body.video_input_path || null) &&
      JSON.stringify(existing.settings?.request_input_storage_paths || []) === JSON.stringify(Array.isArray(body.input_storage_paths) ? body.input_storage_paths.slice(0, 3) : []) &&
      (existing.settings?.parent_generation_id || null) === (body.parent_generation_id || null) &&
      String(existing.settings?.target_language || "") === String(body.target_language || "").trim() &&
      Number(existing.settings?.upscale_factor || 0) === Number(body.upscale_factor || 0) &&
      Number(existing.settings?.creativity ?? null) === Number(effectiveCreativity ?? null) &&
      (isAvatar || Number(existing.settings?.duration || 0) === Number(idempotentDuration || 0)) &&
      String(existing.settings?.resolution || "") === String(body.resolution || "") &&
      String(existing.settings?.aspect_ratio || "") === String(body.aspect_ratio || "") &&
      Boolean(existing.settings?.generate_audio) === (body.generate_audio === true) &&
      Number(existing.settings?.seed ?? null) === Number(body.seed ?? null) &&
      String(existing.settings?.quality || "") === String(body.quality || "") &&
      (existing.settings?.audio_input_storage_path || null) === (body.audio_input_storage_path || null) &&
      String(existing.settings?.speech_script || "") === String(body.speech_script || "").trim().slice(0, 5000) &&
      JSON.stringify(existing.settings?.provider_options || {}) === JSON.stringify(normalizedProviderOptions);
    return sameRequest
      ? json({ generation: existing }, 200)
      : json({ error: "This request ID was already used for a different video operation. Start a new request." }, 409);
  }

  let providerCents = 0;
  let durationSeconds = 0;
  let videoMetadata: any = null;
  let parent: any = null;
  let finalPrompt = promptInput;
  let mode = isAvatar ? "avatar" : "video_edit";
  const settings: Record<string, unknown> = {
    tool,
    request_prompt: promptInput,
    request_video_path: typeof body.video_input_path === "string" ? body.video_input_path : null,
    request_input_storage_paths: Array.isArray(body.input_storage_paths) ? body.input_storage_paths.slice(0, 3) : [],
    provider_options: normalizedProviderOptions,
  };
  let avatarImageReference: any = null;
  let avatarAudioReference: any = null;

  if (isAvatar) {
    if (body.consent_confirmed !== true) return json({ error: "Confirm that you have permission to use this person's likeness and voice." }, 400);
    const paths = Array.isArray(body.input_storage_paths) ? body.input_storage_paths : [];
    if (paths.length !== 2) {
      return json({ error: "Avatar generation requires one portrait image and one audio track." }, 400);
    }
    const portraitPath = paths[0];
    const audioPath = paths[1];
    if (!model.input_modalities?.includes("image") || model.hudby_supports_audio_reference !== true ||
        typeof portraitPath !== "string" || !portraitPath.startsWith(`${user.id}/video-studio/`) || portraitPath.includes("..")) {
      return json({ error: "The selected avatar model requires a supported portrait image and audio track." }, 400);
    }
    try {
      const portraitMetadata = await getStoredVideoImageMetadata(db, user.id, portraitPath);
      avatarImageReference = { type: "image_url", image_url: { url: portraitMetadata.signed_url } };
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "The portrait image could not be securely accessed." }, 400);
    }
    if (body.audio_input_storage_path !== audioPath) {
      return json({ error: "Choose a valid audio track for this avatar generation." }, 400);
    }
    try {
      const audioMetadata = await getStoredAudioMetadata(db, user.id, audioPath);
      durationSeconds = Number(audioMetadata.duration_seconds);
      avatarAudioReference = { type: "audio_url", audio_url: { url: audioMetadata.signed_url } };
      settings.audio_input_storage_path = audioMetadata.path;
      settings.audio_metadata = {
        duration_seconds: audioMetadata.duration_seconds,
        size_bytes: audioMetadata.size_bytes,
        mime_type: audioMetadata.mime_type,
      };
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "The uploaded audio could not be validated." }, 400);
    }
    if (!Number.isInteger(durationSeconds) || !Number.isFinite(durationSeconds) || durationSeconds < 3 || durationSeconds > 180) {
      return json({ error: "The audio must be between 3 and 180 seconds." }, 400);
    }
    const rate = Number(model.hudby_per_second_price_cents);
    const imageCost = getInputImageCostCents(model);
    if (!Number.isFinite(rate) || rate <= 0 || imageCost === null) return json({ error: "Verified avatar pricing is unavailable for this model." }, 400);
    providerCents = Math.ceil(rate * durationSeconds + imageCost);
    settings.duration = durationSeconds;
    settings.input_storage_paths = paths;
    settings.speech_script = String(body.speech_script || "").trim().slice(0, 5000);
  } else if (isContinuation) {
    const parentId = String(body.parent_generation_id || "");
    if (!parentId) return json({ error: "Choose a completed video to continue." }, 400);
    parent = await loadOwnedGeneration(db, user.id, parentId);
    if (parent.status !== "completed" || !parent.openrouter_job_id || parent.model !== modelId) {
      return json({ error: "The selected source video must be completed and generated by the same continuation-capable model." }, 400);
    }
    if (model.hudby_supports_previous_job_id !== true) return json({ error: "This model does not advertise continuation support." }, 400);
    durationSeconds = Number(body.duration);
    const resolution = String(body.resolution || "");
    const aspectRatio = String(body.aspect_ratio || "");
    const quality = String(body.quality || "");
    const requestedSeed = body.seed === undefined || body.seed === null || body.seed === "" ? null : Number(body.seed);
    if (requestedSeed !== null && (!model.hudby_seed_enabled || !Number.isSafeInteger(requestedSeed) || requestedSeed < 0)) {
      return json({ error: "This continuation model does not support the supplied seed." }, 400);
    }
    if (quality && !(Array.isArray(model.supported_qualities) && model.supported_qualities.includes(quality))) {
      return json({ error: "This model does not support the selected continuation quality tier." }, 400);
    }
    const supported = getModelPricingOptions(model).find((option) =>
      option.duration === durationSeconds && option.resolution === resolution &&
      option.aspect_ratio === aspectRatio && option.generate_audio === (body.generate_audio === true) &&
      String(option.quality || "") === quality
    );
    if (!Number.isInteger(durationSeconds) || !supported) return json({ error: "Choose a supported continuation duration, resolution and aspect ratio." }, 400);
    providerCents = Number(supported.provider_cost_cents);
    mode = "continuation";
    settings.parent_generation_id = parent.id;
    settings.duration = durationSeconds;
    settings.resolution = resolution;
    settings.aspect_ratio = aspectRatio;
    if (quality) settings.quality = quality;
    if (requestedSeed !== null) settings.seed = requestedSeed;
    settings.generate_audio = body.generate_audio === true && model.generate_audio === true;
  } else {
    const videoPath = body.video_input_path;
    videoMetadata = await getStoredVideoMetadata(db, user.id, videoPath, Number(model.hudby_max_input_bytes || VIDEO_BUCKET_MAX_BYTES));
    durationSeconds = Number(videoMetadata.duration_seconds);
    if (model.hudby_max_duration_seconds && durationSeconds > Number(model.hudby_max_duration_seconds)) {
      return json({ error: `This model supports source videos up to ${model.hudby_max_duration_seconds} seconds.` }, 400);
    }
    if (isUpscale) {
      const factor = Number(body.upscale_factor);
      const factorRange = model.upscale_factor && typeof model.upscale_factor === "object" ? model.upscale_factor : {};
      const minFactor = Number(factorRange.min ?? 1);
      const maxFactor = Number(factorRange.max ?? 4);
      if (!Number.isFinite(factor) || factor < minFactor || factor > maxFactor) {
        return json({ error: "Choose an upscale factor supported by the selected model." }, 400);
      }
      if (requestedCreativity !== null && (!Number.isInteger(requestedCreativity) || !supportedCreativity.includes(requestedCreativity))) {
        return json({ error: "Choose a creativity mode supported by the selected upscaling model." }, 400);
      }
      const selectedCreativity = effectiveCreativity;
      const rate = Number(model.hudby_upscale_rates?.[selectedCreativity === 1 ? "creative" : "precise"]);
      if (!Number.isFinite(rate) || rate <= 0) return json({ error: "Verified pricing is unavailable for the selected upscaling mode." }, 400);
      const outputMegapixels = (Number(videoMetadata.width) * Number(videoMetadata.height) * factor * factor) / 1_000_000;
      providerCents = Math.ceil(rate * outputMegapixels * durationSeconds);
      mode = "video_upscale";
      settings.upscale_factor = factor;
      if (selectedCreativity !== null) settings.creativity = selectedCreativity;
      settings.source_width = videoMetadata.width;
      settings.source_height = videoMetadata.height;
    } else {
      const rate = Number(model.hudby_per_second_price_cents);
      if (!Number.isFinite(rate) || rate <= 0) return json({ error: "Verified per-second editing pricing is unavailable for this model." }, 400);
      providerCents = Math.ceil(rate * durationSeconds);
      const targetLanguage = String(body.target_language || "").trim().slice(0, 80);
      if (tool === "video-translation" || tool === "video-dubbing") {
        if (!targetLanguage) return json({ error: "Choose a target language for translation or dubbing." }, 400);
        finalPrompt = tool === "video-translation"
          ? `Translate all spoken dialogue into ${targetLanguage}. Preserve meaning, speaker identity, timing and natural lip synchronization. Keep the original visuals unchanged. ${promptInput}`
          : `Dub the spoken dialogue into ${targetLanguage}, preserving speaker identity, natural timing and synchronized lip movement. Keep the original visuals unchanged. ${promptInput}`;
        settings.target_language = targetLanguage;
      }
    }
    settings.video_input_path = videoPath;
    settings.video_metadata = {
      duration_seconds: videoMetadata.duration_seconds,
      width: videoMetadata.width,
      height: videoMetadata.height,
      size_bytes: videoMetadata.size_bytes,
      mime_type: videoMetadata.mime_type,
    };
  }

  if (!Number.isFinite(providerCents) || providerCents <= 0) {
    return json({ error: "The provider did not return a verifiable price for this operation." }, 400);
  }
  const priceMultiplier = await multiplier(db);
  const reservedCents = Math.ceil(providerCents * priceMultiplier * 1.25);
  const { data: reservation, error: reservationError } = await db.rpc("reserve_openrouter_credits", {
    p_user_id: user.id,
    p_request_id: requestId,
    p_reserved_cents: reservedCents,
  });
  if (reservationError) throw reservationError;
  if (reservation?.reserved !== true) return json({
    error: reservation?.reason === "insufficient_balance" ? "You do not have enough Hudby Credits for this operation." : "The credit reservation could not be confirmed.",
    code: reservation?.reason || "reservation_failed",
  }, 402);

  const generationId = crypto.randomUUID();
  const { data: generation, error: insertError } = await db.from("video_generations").insert({
    id: generationId,
    user_id: user.id,
    request_id: requestId,
    model: modelId,
    mode,
    prompt: finalPrompt || (isUpscale ? "Upscale source video while preserving detail." : ""),
    status: "submitting",
    settings,
    estimated_provider_cost_cents: providerCents,
    reserved_cents: reservedCents,
    output_count: 0,
  }).select("*").single();
  if (insertError) {
    const { data: racedGeneration } = await db.from("video_generations").select("*")
      .eq("user_id", user.id).eq("request_id", requestId).maybeSingle();
    if (racedGeneration) {
      const sameRequest = racedGeneration.model === modelId && racedGeneration.settings?.tool === tool &&
        racedGeneration.settings?.request_prompt === promptInput;
      return sameRequest
        ? json({ generation: racedGeneration }, 200)
        : json({ error: "This request ID was already used for a different video operation. Start a new request." }, 409);
    }
    await releaseReservation(db, user.id, requestId);
    throw insertError;
  }

  const payload: Record<string, unknown> = {
    model: modelId,
    ...(!isUpscale && finalPrompt ? { prompt: finalPrompt } : {}),
  };
  if (isAvatar) {
    // Avatar IV derives speech duration from the script (or supplied audio).
    // Its documented request example omits the generic video duration/audio flags.
    if (!avatarAudioReference) throw new Error("Avatar generation requires a validated audio reference.");
    Object.assign(payload, buildAvatarVideoPayload(modelId, finalPrompt, avatarImageReference, avatarAudioReference));
  } else if (isContinuation && parent) {
    payload.previous_job_id = parent.openrouter_job_id;
    if (model.hudby_supported_tasks?.includes("extend")) payload.task = "extend";
    payload.duration = durationSeconds;
    if (settings.resolution) payload.resolution = settings.resolution;
    if (settings.aspect_ratio) payload.aspect_ratio = settings.aspect_ratio;
    if (settings.quality) payload.quality = settings.quality;
    if (settings.seed !== undefined) payload.seed = settings.seed;
    if (settings.generate_audio === true && model.generate_audio === true) payload.generate_audio = true;
  } else {
    payload.input_references = [{ type: "video_url", video_url: { url: videoMetadata.signed_url } }];
    if (isUpscale && model.hudby_supported_tasks?.includes("upscale")) payload.task = "upscale";
    else if (!isUpscale && model.hudby_supported_tasks?.includes("edit")) payload.task = "edit";
    if (isUpscale) {
      payload.upscale_factor = settings.upscale_factor;
      if (settings.creativity !== undefined) payload.creativity = settings.creativity;
    }
  }
  if (Object.keys(normalizedProviderOptions).length) {
    const providerOptions = buildVideoProviderOptions(model, normalizedProviderOptions);
    if (!providerOptions) throw new Error("The selected model's provider-specific options cannot be routed safely.");
    payload.provider = providerOptions;
  }

  try {
    const response = await openRouter("/videos", { method: "POST", body: JSON.stringify(payload) });
    const result = await response.json();
    if (!response.ok || !result?.id) {
      await releaseReservation(db, user.id, requestId);
      await updateGeneration(db, generation.id, {
        status: "failed",
        error_message: String(result?.error?.message || result?.message || "The provider rejected this video operation.").slice(0, 500),
      });
      return json({ error: result?.error?.message || result?.message || "The provider rejected this video operation." }, response.status || 502);
    }
    await updateGeneration(db, generation.id, {
      status: normalizeProviderSubmissionStatus(result.status),
      openrouter_job_id: result.id,
      openrouter_generation_id: result.generation_id || null,
      error_message: null,
    });
    return json({ generation: { ...generation, openrouter_job_id: result.id, openrouter_generation_id: result.generation_id || null, status: normalizeProviderSubmissionStatus(result.status), error_message: null } }, 202);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if ((error as any)?.definitive === true) {
      await releaseReservation(db, user.id, requestId);
      await updateGeneration(db, generation.id, { status: "failed", error_message: message.slice(0, 500), completed_at: new Date().toISOString() });
      return json({ error: message }, Number((error as any)?.status || 400));
    }
    await updateGeneration(db, generation.id, { status: "submission_unknown", error_message: message.slice(0, 500) });
    return json({ error: "The provider submission could not be confirmed. Hudby is keeping the credit reservation while the job is reconciled.", generation_id: generation.id }, 202);
  }
}

async function handleVideoAnalysis(body: any, user: any, db: any) {
  const tool = String(body.tool || "");
  const validTools = new Set(["video-understanding", "video-summarizer", "video-description", "scene-analyzer"]);
  if (!validTools.has(tool)) return json({ error: "This video analysis tool is not available." }, 400);
  const modelId = String(body.model || "").trim();
  const catalog = await getVideoStudioCatalog(openRouter, getModelPricingOptions, FAILED_VIDEO_MODELS);
  const model = catalog.analysis_models.find((item: any) => item.id === modelId);
  if (!model) return json({ error: "Choose a model with verified video input and text output support." }, 400);
  const requiredModalities = Array.isArray(model.hudby_required_input_modalities) ? model.hudby_required_input_modalities : [];
  if (requiredModalities.some((modality: string) => !["text", "video"].includes(modality))) {
    return json({ error: "This analysis model requires input types that are not supplied by Video Studio." }, 400);
  }
  const question = String(body.prompt || "").trim().slice(0, 3000);
  const suppliedRequestId = String(body.request_id || "");
  const requestId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedRequestId) ? suppliedRequestId : crypto.randomUUID();
  const { data: existing, error: existingError } = await db.from("video_generations").select("*")
    .eq("user_id", user.id).eq("request_id", requestId).maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    const sameRequest = existing.model === modelId && existing.settings?.tool === tool &&
      existing.settings?.request_prompt === question && existing.settings?.request_video_path === body.video_input_path;
    return sameRequest
      ? json({ generation: existing }, 200)
      : json({ error: "This request ID was already used for a different analysis. Start a new request." }, 409);
  }
  const videoMetadata = await getStoredVideoMetadata(db, user.id, body.video_input_path, 25 * 1024 * 1024);
  if (videoMetadata.duration_seconds > 60) return json({ error: "Video analysis is currently limited to 60-second MP4 files." }, 400);
  const instruction = tool === "video-summarizer"
    ? `Summarize the video's key events in clear, concise bullet points. Include timestamps where possible. ${question}`
    : tool === "video-description"
      ? `Write a detailed, factual description of the visible content, people, objects, actions, setting and camera work. ${question}`
      : tool === "scene-analyzer"
        ? `Analyze the video's scenes, transitions, shot composition, camera movement, lighting and key moments. Include timestamps where possible. ${question}`
        : `Analyze the video and answer this question using only evidence visible or audible in the clip: ${question || "What happens in this video?"}`;
  const providerReservationCents = Number(model.hudby_analysis_reservation_cents);
  if (!Number.isFinite(providerReservationCents) || providerReservationCents <= 0) return json({ error: "Verified analysis pricing is unavailable for this model." }, 400);
  const reservedCents = Math.ceil(providerReservationCents * await multiplier(db) * 1.25);
  const { data: reservation, error: reservationError } = await db.rpc("reserve_openrouter_credits", {
    p_user_id: user.id, p_request_id: requestId, p_reserved_cents: reservedCents,
  });
  if (reservationError) throw reservationError;
  if (reservation?.reserved !== true) return json({
    error: reservation?.reason === "insufficient_balance" ? "You do not have enough Hudby Credits for this analysis." : "The credit reservation could not be confirmed.",
    code: reservation?.reason || "reservation_failed",
  }, 402);
  const generationId = crypto.randomUUID();
  const settings = {
    tool, request_prompt: question, request_video_path: body.video_input_path, provider_type: "responses", video_input_path: body.video_input_path,
    video_metadata: { duration_seconds: videoMetadata.duration_seconds, width: videoMetadata.width, height: videoMetadata.height, size_bytes: videoMetadata.size_bytes },
    analysis_result: null,
  };
  const { data: generation, error: insertError } = await db.from("video_generations").insert({
    id: generationId, user_id: user.id, request_id: requestId, model: modelId, mode: "analysis",
    prompt: instruction, status: "submitting", settings, estimated_provider_cost_cents: providerReservationCents,
    reserved_cents: reservedCents, output_count: 0,
  }).select("*").single();
  if (insertError) {
    const { data: racedGeneration } = await db.from("video_generations").select("*")
      .eq("user_id", user.id).eq("request_id", requestId).maybeSingle();
    if (racedGeneration) {
      const sameRequest = racedGeneration.model === modelId && racedGeneration.settings?.tool === tool &&
        racedGeneration.settings?.request_prompt === question && racedGeneration.settings?.request_video_path === body.video_input_path;
      return sameRequest
        ? json({ generation: racedGeneration }, 200)
        : json({ error: "This request ID was already used for a different analysis. Start a new request." }, 409);
    }
    await releaseReservation(db, user.id, requestId);
    throw insertError;
  }
  try {
    const response = await openRouter("/responses", {
      method: "POST",
      body: JSON.stringify({
        model: modelId,
        input: [{ role: "user", content: [
          { type: "input_text", text: instruction },
          { type: "input_video", video_url: videoMetadata.signed_url },
        ] }],
        max_output_tokens: 2048,
        store: true,
      }),
      signal: AbortSignal.timeout(120000),
    });
    const result = await response.json();
    if (!response.ok) {
      await releaseReservation(db, user.id, requestId);
      await updateGeneration(db, generation.id, { status: "failed", error_message: String(result?.error?.message || "The analysis provider rejected the request.").slice(0, 500) });
      return json({ error: result?.error?.message || "The analysis provider rejected the request." }, response.status || 502);
    }
    if (result?.id) await updateGeneration(db, generation.id, { status: "in_progress", openrouter_generation_id: result.id });
    const resultText = extractResponseText(result).slice(0, 20000);
    if (!resultText) throw new Error("The analysis model returned no readable result.");
    const usageCost = Number(result?.usage?.cost ?? result?.usage?.total_cost);
    const providerCents = Number.isFinite(usageCost) && usageCost >= 0 ? Math.ceil(usageCost * 100) : null;
    const updated = await updateGeneration(db, generation.id, {
      status: providerCents === null ? "completed_settlement_pending" : "completed",
      openrouter_generation_id: result.id || null,
      provider_cost_cents: providerCents,
      customer_charge_cents: providerCents === null ? null : Math.ceil(providerCents * await multiplier(db)),
      settings: { ...settings, analysis_result: resultText, analysis_completed_at: new Date().toISOString() },
      error_message: providerCents === null ? "Analysis is ready; credit settlement is being reconciled." : null,
      completed_at: new Date().toISOString(),
    });
    if (providerCents !== null) {
      await settleGeneration(db, { ...generation, openrouter_generation_id: result.id }, { cost: usageCost }, Date.now());
    }
    await cleanupGenerationInputs(db, { ...generation, settings: { ...settings, analysis_result: resultText } });
    const { data: finalGeneration } = await db.from("video_generations").select("*").eq("id", generation.id).maybeSingle();
    return json({ generation: finalGeneration || updated || { ...generation, settings: { ...settings, analysis_result: resultText }, status: providerCents === null ? "completed_settlement_pending" : "completed" } }, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if ((error as any)?.definitive === true) {
      await releaseReservation(db, user.id, requestId);
      await updateGeneration(db, generation.id, { status: "failed", error_message: message.slice(0, 500), completed_at: new Date().toISOString() });
      return json({ error: message }, Number((error as any)?.status || 400));
    }
    await updateGeneration(db, generation.id, { status: "submission_unknown", error_message: message.slice(0, 500) });
    return json({ error: "The analysis request could not be confirmed. Hudby is keeping the reservation while the request is reconciled.", generation_id: generation.id }, 202);
  }
}

async function reconcileVideoGeneration(db: any, generation: any) {
  if (!generation?.openrouter_job_id) return { retry: false, generation };
  if (["completed", "failed", "cancelled", "expired"].includes(String(generation.status))) return { retry: false, generation };
  const response = await openRouter(`/videos/${encodeURIComponent(generation.openrouter_job_id)}`, { method: "GET" });
  const provider = await response.json();
  const status = String(provider?.status || "").toLowerCase();
  if (["queued", "in_progress", "processing", "pending", "validating"].includes(status)) return { retry: true, generation };
  if (status === "completed") {
    const generationForArchive = {
      ...generation,
      settings: {
        ...(generation.settings || {}),
        output_available_at: getVideoOutputAvailabilityTimestamp(generation),
      },
    };
    if (!generation.settings?.output_storage_path) await archiveVideoOutput(db, generationForArchive, openRouter);
    await updateGeneration(db, generation.id, {
      status: "in_progress",
      openrouter_generation_id: provider.generation_id || generation.openrouter_generation_id || null,
      output_count: Array.isArray(provider.unsigned_urls) ? provider.unsigned_urls.length : Array.isArray(provider.urls) ? provider.urls.length : 1,
    });
    const { data: fresh } = await db.from("video_generations").select("*").eq("id", generation.id).maybeSingle();
    await settleGeneration(db, fresh || generation, provider?.usage || provider, Date.parse(generation.created_at || "") || Date.now());
    await cleanupGenerationInputs(db, fresh || generation);
    const { data: updated } = await db.from("video_generations").select("*").eq("id", generation.id).maybeSingle();
    return { retry: false, generation: updated || generation };
  }
  if (["failed", "cancelled", "canceled", "expired"].includes(status)) {
    await releaseReservation(db, generation.user_id, generation.request_id);
    const { data: updated } = await db.from("video_generations").update({
      status: status === "canceled" ? "cancelled" : status,
      error_message: String(provider?.error?.message || provider?.error || `The provider job ${status}.`).slice(0, 500),
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", generation.id).select("*").single();
    await cleanupGenerationInputs(db, generation);
    return { retry: false, generation: updated || generation };
  }
  return { retry: true, generation };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = String(body.action || url.searchParams.get("action") || "");
    const { user } = await getUserClient(req);
    const db = getServiceClient();

    if (req.method === "GET" && url.searchParams.get("action") === "content") {
      const generation = await loadOwnedGeneration(db, user.id, url.searchParams.get("id") || "");
      if (generation.status !== "completed" && generation.status !== "completed_settlement_pending") {
        return json({ error: "This video is not ready yet." }, 409);
      }
      // Analysis text is not a retained video output and has no 24-hour media expiry.
      if (generation.mode === "analysis" && generation.settings?.analysis_result) return json({ result: generation.settings.analysis_result });

      const expiresAt = getVideoOutputExpiry(generation);
      const expiresAtMs = expiresAt ? Date.parse(expiresAt) : Number.NaN;
      if (
        generation.settings?.output_expired === true ||
        (Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now())
      ) {
        const expiredAt = generation.settings?.output_expired_at || new Date().toISOString();
        try {
          await updateGeneration(db, generation.id, {
            settings: {
              ...(generation.settings || {}),
              expires_at: expiresAt || generation.settings?.expires_at || null,
              output_status: "expired",
              output_expired: true,
              output_expired_at: expiredAt,
            },
          });
        } catch (error) {
          console.error("[videoStudio] Could not persist output expiry metadata:", error instanceof Error ? error.message : "update failed");
        }
        return json({ error: "This temporary video has expired. HUDBY cannot recover it after 24 hours." }, 410);
      }

      if (generation.settings?.output_storage_path) {
        const expectedPath = `${generation.user_id}/outputs/${generation.id}/output.mp4`;
        if (generation.settings.output_storage_path !== expectedPath) {
          return json({ error: "The private video output path could not be verified." }, 403);
        }
        const remainingSeconds = Number.isFinite(expiresAtMs) ? Math.floor((expiresAtMs - Date.now()) / 1000) : 90;
        const signedUrlTtl = Math.max(1, Math.min(90, remainingSeconds));
        const { data: signed, error: signedError } = await db.storage.from(VIDEO_BUCKET)
          .createSignedUrl(generation.settings.output_storage_path, signedUrlTtl);
        if (signedError || !signed?.signedUrl) return json({ error: "The private video output could not be opened." }, 500);
        const headers = new Headers(corsHeaders);
        headers.set("Location", signed.signedUrl);
        headers.set("Cache-Control", "private, no-store");
        return new Response(null, { status: 302, headers });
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

    if (action === "models") {
      const catalog = await getVideoStudioCatalog(openRouter, getModelPricingOptions, FAILED_VIDEO_MODELS);
      console.info("[videoStudio] capability catalogue evaluated", JSON.stringify({
        generation: catalog.models.length, editing: catalog.tool_models.editing.length,
        upscale: catalog.tool_models.upscale.length, avatar: catalog.tool_models.avatar.length,
        continuation: catalog.tool_models.continuation.length, analysis: catalog.analysis_models.length,
      }));
      return json({ ...catalog, models: catalog.models.map((m:any)=>({...m,hudby_native_voice_reference_enabled:supportsNativeVoiceReference(m)})), multiplier: await multiplier(db) });
    }
    if (action === "prepare_upload") {
      const upload = await createVideoUpload(db, user.id, body);
      return json({ upload });
    }
    if (action === "delete_upload") {
      await deleteVideoUpload(db, user.id, body.path);
      return json({ ok: true });
    }
    if (action === "analyze") return await handleVideoAnalysis(body, user, db);

    if (action === "list") {
      const { data, error } = await db.from("video_generations")
        .select("id,model,prompt,mode,settings,status,estimated_provider_cost_cents,provider_cost_cents,customer_charge_cents,output_count,error_message,created_at,completed_at")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(40);
      if (error) throw error;
      return json({
        generations: (data || []).map((generation: any) => ({
          ...generation,
          expires_at: getVideoOutputExpiry(generation),
        })),
      });
    }

    if (action === "create") {
      const tool = String(body.tool || "text-to-video");
      if (["video-to-video", "ai-video-editor", "video-effects", "style-transfer", "video-upscaling", "video-translation", "video-dubbing", "video-extension", "talking-photo", "lip-sync", "video-presenter"].includes(tool)) {
        return await createSpecializedVideoGeneration(body, user, db);
      }
      const modelId = String(body.model || "").trim();
      const prompt = String(body.prompt || "").trim().slice(0, 5000);
      const duration = Number(body.duration);
      const resolution = String(body.resolution || "");
      const aspectRatio = String(body.aspect_ratio || "");
      const quality = String(body.quality || "");
      const requestedSeed = body.seed === undefined || body.seed === null || body.seed === "" ? null : Number(body.seed);
      if (!modelId || !prompt) return json({ error: "Choose a model and enter a video prompt." }, 400);
      if (!Number.isInteger(duration) || duration < 1 || duration > 30) return json({ error: "Choose a supported video duration." }, 400);

      const catalog = await getVideoStudioCatalog(openRouter, getModelPricingOptions, FAILED_VIDEO_MODELS);
      const model = catalog.models.find((item: any) => item.id === modelId);
      if (!model) return json({ error: "This video model is not enabled for standard generation because its live input capability or pricing could not be verified." }, 400);
      if (requestedSeed !== null && (!model.hudby_seed_enabled || !Number.isSafeInteger(requestedSeed) || requestedSeed < 0)) {
        return json({ error: "This model does not support the supplied seed. Choose a supported model or remove the seed." }, 400);
      }
      if (quality && !(Array.isArray(model.supported_qualities) && model.supported_qualities.includes(quality))) {
        return json({ error: "This model does not support the selected quality tier." }, 400);
      }
      let normalizedProviderOptions: Record<string, unknown> = {};
      try {
        normalizedProviderOptions = sanitizeVideoProviderOptions(model, body.provider_options);
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : "The provider options are invalid." }, 400);
      }
      if (Object.keys(normalizedProviderOptions).length && !buildVideoProviderOptions(model, normalizedProviderOptions)) {
        return json({ error: "This model's provider-specific options cannot be routed safely." }, 400);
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
      const nativeVoicePath = body.native_voice_storage_path || null;
      if(nativeVoicePath && (typeof nativeVoicePath!=="string" || !supportsNativeVoiceReference(model) || mode==="frames" || body.generate_audio!==true || body.consent_confirmed!==true))return json({error:"Voice reference is unavailable for this model or workflow, or permission has not been confirmed."},400);
      const frameImages = Array.isArray(body.frame_images) ? body.frame_images : [];
      const inputReferences = Array.isArray(body.input_references) ? body.input_references : [];
      const supportedFrameRoles = Array.isArray(model.supported_frame_images) ? model.supported_frame_images : [];
      const maxInputImages = mode === "frames"
        ? Math.min(2, supportedFrameRoles.length)
        : Math.max(1, Math.min(50, Number(model.hudby_max_reference_images || 3)));
      const supportsReferences = model.supports_references === true;
      if (mode === "frames" && (!supportedFrameRoles.length || model.hudby_frame_images_enabled !== true || hasUnpricedImageSku(model))) {
        return json({ error: "This model does not support image-to-video frame control." }, 400);
      }
      if (mode === "frames" && frameImages.some((item: any) => !supportedFrameRoles.includes(item?.frame_type))) {
        return json({ error: "The selected model does not support one of the supplied frame roles." }, 400);
      }
      if (mode === "frames") {
        const frameRoles = frameImages.map((item: any) => item?.frame_type);
        if (new Set(frameRoles).size !== frameRoles.length) {
          return json({ error: "A first or last frame can only be supplied once." }, 400);
        }
      }
      if (mode === "references" && (!supportsReferences || hasUnpricedImageSku(model))) {
        return json({ error: "Reference-to-video inputs are not enabled for this model because its input capability or pricing could not be verified." }, 400);
      }
      const imageValues = mode === "frames" ? frameImages.map((item: any) => item?.image_url?.url) : mode === "references" ? inputReferences.map((item: any) => item?.image_url?.url) : [];
      const inputStoragePaths = Array.isArray(body.input_storage_paths) ? body.input_storage_paths : [];
      if (mode === "text" && (frameImages.length || inputReferences.length || inputStoragePaths.length)) {
        return json({ error: "The text-to-video workflow does not accept reference images." }, 400);
      }
      if (mode === "frames" && (frameImages.length > maxInputImages || inputReferences.length > 0)) {
        return json({ error: "The selected model supports up to " + maxInputImages + " frame images and does not accept additional reference images in this workflow." }, 400);
      }
      if (mode === "references" && (inputReferences.length > maxInputImages || frameImages.length > 0)) {
        return json({ error: "The selected model supports up to " + maxInputImages + " reference images in this workflow." }, 400);
      }
      if (inputStoragePaths.length > maxInputImages) {
        return json({ error: "The selected model supports up to " + maxInputImages + " uploaded images in this workflow." }, 400);
      }
      const requiredModalities = Array.isArray(model.hudby_required_input_modalities) ? model.hudby_required_input_modalities : [];
      const suppliedModalities = new Set(["text", ...(mode === "text" ? [] : ["image"]), ...(nativeVoicePath?["audio"]:[])]);
      if (requiredModalities.some((modality: string) => !suppliedModalities.has(modality))) {
        return json({ error: "This model requires input types that are not supplied by the selected workflow. Choose a compatible tool or model." }, 400);
      }
      if (mode !== "text" && (!imageValues.length || imageValues.some((value: any) =>
        typeof value !== "string" || value.length > 12_000_000 || !/^https:\/\//i.test(value)
      ))) return json({ error: "Upload valid reference images so Hudby can provide secure HTTPS image URLs to the selected provider." }, 400);
      if (
        inputStoragePaths.some((path: any) => typeof path !== "string" || !path.startsWith(`${user.id}/video-studio/`) || path.includes("..")) ||
        (mode === "text" && inputStoragePaths.length > 0) ||
        (mode !== "text" && inputStoragePaths.length !== imageValues.length)
      ) return json({ error: "The secure image upload could not be verified. Remove the images and upload them again." }, 400);

      const suppliedRequestId = String(body.request_id || "");
      const requestId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedRequestId) ? suppliedRequestId : crypto.randomUUID();
      // Scene numbers are descriptive user-owned metadata only. They never
      // change provider parameters, price calculation, reservations, or RLS.
      const hasStoryboard = body.storyboard_id !== undefined || body.storyboard_index !== undefined || body.storyboard_total !== undefined;
      const storyboardId = String(body.storyboard_id || "");
      const storyboardIndex = Number(body.storyboard_index);
      const storyboardTotal = Number(body.storyboard_total);
      if (hasStoryboard && (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storyboardId) ||
          !Number.isInteger(storyboardIndex) || !Number.isInteger(storyboardTotal) ||
          storyboardTotal < 1 || storyboardTotal > 12 || storyboardIndex < 1 || storyboardIndex > storyboardTotal)) {
        return json({ error: "Storyboard scene identification is invalid." }, 400);
      }
      const storyboard = hasStoryboard ? { id: storyboardId, index: storyboardIndex, total: storyboardTotal } : null;
      const { data: existingGeneration, error: existingGenerationError } = await db.from("video_generations").select("*")
        .eq("user_id", user.id).eq("request_id", requestId).maybeSingle();
      if (existingGenerationError) throw existingGenerationError;
      if (existingGeneration) {
        const sameRequest = existingGeneration.model === modelId && existingGeneration.prompt === prompt &&
          existingGeneration.mode === mode && Number(existingGeneration.settings?.duration) === duration &&
          String(existingGeneration.settings?.resolution || "") === resolution &&
          String(existingGeneration.settings?.aspect_ratio || "") === aspectRatio &&
          String(existingGeneration.settings?.quality || "") === quality &&
          JSON.stringify(existingGeneration.settings?.provider_options || {}) === JSON.stringify(normalizedProviderOptions) &&
          JSON.stringify(existingGeneration.settings?.storyboard || null) === JSON.stringify(storyboard) &&
          String(existingGeneration.settings?.tool || "text-to-video") === String(body.tool || "text-to-video") &&
          Boolean(existingGeneration.settings?.generate_audio) === Boolean(model.generate_audio === true && body.generate_audio === true) &&
          Number(existingGeneration.settings?.seed ?? null) === Number(requestedSeed ?? null) &&
          JSON.stringify(existingGeneration.settings?.request_input_storage_paths || []) === JSON.stringify(inputStoragePaths) && (existingGeneration.settings?.request_native_voice_path||null)===nativeVoicePath;
        return sameRequest
          ? json({ generation: existingGeneration }, 200)
          : json({ error: "This request ID was already used for a different video operation. Start a new request." }, 409);
      }
      const verifiedImageUrls: string[] = [];
      let totalReferenceImageBytes = 0;
      for (const path of inputStoragePaths) {
        try {
          const imageMetadata = await getStoredVideoImageMetadata(db, user.id, path);
          totalReferenceImageBytes += imageMetadata.size_bytes;
          if (totalReferenceImageBytes > VIDEO_REFERENCE_IMAGES_MAX_TOTAL_BYTES) {
            return json({ error: "Reference images may use up to 40 MB in total per generation." }, 400);
          }
          verifiedImageUrls.push(imageMetadata.signed_url);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "A reference image could not be securely accessed. Upload it again." }, 400);
        }
      }
      const verifiedFrameImages = frameImages.map((item: any, index: number) => ({ ...item, image_url: { url: verifiedImageUrls[index] } }));
      const verifiedInputReferences = inputReferences.map((item: any, index: number) => ({ ...item, image_url: { url: verifiedImageUrls[index] } }));

      let voiceReference:any=null;
      if(nativeVoicePath){try{const audio=await getStoredAudioMetadata(db,user.id,nativeVoicePath);if(audio.duration_seconds>Math.min(15,duration))return json({error:"The voice reference must be no longer than the selected clip, up to 15 seconds."},400);voiceReference={type:"audio_url",audio_url:{url:audio.signed_url}};}catch(e){return json({error:e instanceof Error?e.message:"Voice reference could not be verified."},400);}}
      const requestedAudio = model.generate_audio === true && body.generate_audio === true;
      const pricingAudioMode = model.generate_audio === true ? requestedAudio : getModelPricingAudioModes(model).includes(true);
      const selectedPricing = getModelPricingOptions(model).find((option) =>
        option.duration === duration &&
        option.resolution === resolution &&
        option.aspect_ratio === aspectRatio &&
        option.generate_audio === pricingAudioMode &&
        String(option.quality || "") === quality
      );
      const voicePrice = selectedPricing?.provider_cost_cents!=null&&selectedPricing?.reference_provider_cost_cents!=null?Math.max(selectedPricing.provider_cost_cents,selectedPricing.reference_provider_cost_cents):null;
      const outputProviderCents = nativeVoicePath ? voicePrice : mode === "text"
        ? selectedPricing?.provider_cost_cents ?? null
        : selectedPricing?.reference_provider_cost_cents ?? null;
      const inputImageCostCents = getInputImageCostCents(model);
      const estimatedProviderCents = outputProviderCents === null || inputImageCostCents === null
        ? null
        : outputProviderCents + (mode === "text" ? 0 : inputImageCostCents * imageValues.length);
      if (estimatedProviderCents === null) {
        return json({ error: "Pricing for this model and resolution is not currently available. Generation is disabled until Hudby can calculate a safe credit reservation." }, 409);
      }
      const priceMultiplier = await multiplier(db);
      const reservedCents = Math.max(1, Math.ceil(estimatedProviderCents * priceMultiplier * 1.25));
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

      const settings = {
        tool, duration, resolution, aspect_ratio: aspectRatio, generate_audio: requestedAudio,
        ...(storyboard ? { storyboard } : {}),
        ...(quality ? { quality } : {}),
        ...(requestedSeed !== null ? { seed: requestedSeed } : {}),
        provider_options: normalizedProviderOptions,
        input_storage_paths: nativeVoicePath?[...inputStoragePaths,nativeVoicePath]:inputStoragePaths, request_input_storage_paths: inputStoragePaths,
        ...(nativeVoicePath?{audio_input_storage_path:nativeVoicePath,request_native_voice_path:nativeVoicePath}:{}),
      };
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
        const { data: racedGeneration } = await db.from("video_generations").select("*")
          .eq("user_id", user.id).eq("request_id", requestId).maybeSingle();
        if (racedGeneration) {
          const sameRequest = racedGeneration.model === modelId && racedGeneration.prompt === prompt &&
            racedGeneration.mode === mode &&
            JSON.stringify(racedGeneration.settings?.storyboard || null) === JSON.stringify(storyboard) &&
            JSON.stringify(racedGeneration.settings?.request_input_storage_paths || []) === JSON.stringify(inputStoragePaths) && (racedGeneration.settings?.request_native_voice_path||null)===nativeVoicePath;
          return sameRequest
            ? json({ generation: racedGeneration }, 200)
            : json({ error: "This request ID was already used for a different video operation. Start a new request." }, 409);
        }
        await releaseReservation(db, user.id, requestId);
        await cleanupVideoInputPaths(db, nativeVoicePath?[...inputStoragePaths,nativeVoicePath]:inputStoragePaths);
        throw insertError;
      }

      const payload: Record<string, unknown> = {
        model: modelId,
        prompt,
        duration,
        ...(resolution ? { resolution } : {}),
        ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
        ...(quality ? { quality } : {}),
        ...(model.generate_audio === true ? { generate_audio: requestedAudio } : {}),
        ...(requestedSeed !== null ? { seed: requestedSeed } : {}),
      };
      if (Object.keys(normalizedProviderOptions).length) {
        const providerOptions = buildVideoProviderOptions(model, normalizedProviderOptions);
        if (!providerOptions) throw new Error("This model's provider-specific options cannot be routed safely.");
        payload.provider = providerOptions;
      }
      if (mode === "frames") payload.frame_images = verifiedFrameImages;
      if (mode === "references" || voiceReference) payload.input_references = [...verifiedInputReferences,...(voiceReference?[voiceReference]:[])];

      try {
        const response = await openRouter("/videos", { method: "POST", body: JSON.stringify(payload), signal: AbortSignal.timeout(90_000) });
        const result = await response.json();
        if (!result?.id) throw new Error("OpenRouter accepted no job identifier. The request remains reserved for reconciliation.");
        await updateGeneration(db, generationId, {
          openrouter_job_id: result.id,
          status: normalizeProviderSubmissionStatus(result.status),
          error_message: null,
        });
        return json({ generation: { id: generationId, status: normalizeProviderSubmissionStatus(result.status), model: modelId, prompt, created_at: new Date().toISOString() } }, 202);
      } catch (error) {
        const status = Number((error as any)?.status || 0);
        if ((error as any)?.definitive && status >= 400 && status < 500) {
          await releaseReservation(db, user.id, requestId);
          await updateGeneration(db, generationId, { status: "failed", error_message: safeError(error, "OpenRouter rejected the request.") });
          await cleanupVideoInputPaths(db, nativeVoicePath?[...inputStoragePaths,nativeVoicePath]:inputStoragePaths);
        } else {
          await updateGeneration(db, generationId, { status: "submission_unknown", error_message: "The submission outcome is uncertain. Hudby is preserving the reservation and will not automatically submit a duplicate." });
        }
        throw error;
      }
    }

    if (action === "status") {
      const generationId = String(body.generation_id || "");
      const generation = await loadOwnedGeneration(db, user.id, generationId);
      if (generation.mode === "analysis") {
        if (["completed_settlement_pending", "submission_unknown", "in_progress"].includes(generation.status) && generation.openrouter_generation_id) {
          try {
            const usageResponse = await openRouter(`/generation?id=${encodeURIComponent(generation.openrouter_generation_id)}`, { method: "GET" });
            const usagePayload = await usageResponse.json();
            const usage = usagePayload?.data || usagePayload;
            const cost = Number(usage?.total_cost ?? usage?.cost ?? usage?.usage?.cost);
            if (Number.isFinite(cost) && cost >= 0) await settleGeneration(db, generation, { cost }, Date.parse(generation.created_at || "") || Date.now());
          } catch (error) {
            console.warn("[videoStudio] analysis settlement reconciliation pending", error instanceof Error ? error.message : String(error));
          }
        }
        const { data: refreshed } = await db.from("video_generations").select("*").eq("id", generation.id).maybeSingle();
        const current = refreshed || generation;
        return json({ generation: { ...current, expires_at: getVideoOutputExpiry(current) } });
      }
      const result = await reconcileVideoGeneration(db, generation);
      const { data: refreshed } = await db.from("video_generations").select("*").eq("id", generation.id).maybeSingle();
      const current = refreshed || result.generation;
      return json({ generation: { ...current, expires_at: getVideoOutputExpiry(current) } });
    }

    if (action === "delete") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (!["completed","failed","cancelled","expired"].includes(generation.status)) {
        return json({ error: "Only completed or failed generations can be removed from history." }, 409);
      }
      await cleanupGenerationInputs(db, generation);
      const storedPaths = [generation.settings?.output_storage_path, generation.settings?.video_input_path, generation.settings?.audio_input_path]
        .filter((path: unknown) => typeof path === "string" && path.startsWith(`${user.id}/`));
      if (storedPaths.length) {
        const { error: storageError } = await db.storage.from(VIDEO_BUCKET).remove(storedPaths);
        if (storageError) throw storageError;
      }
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
