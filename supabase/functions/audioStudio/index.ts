import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { requireMfaIfEnrolled } from "../_shared/mfa.ts";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const AUDIO_BUCKET = "audio-studio";
const GENERATED_AUDIO_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TEXT_CHARACTERS = 200_000;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store, max-age=0",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

type HttpError = Error & { status?: number; definitive?: boolean; code?: string };

function httpError(message: string, status = 400, definitive = true, code?: string): HttpError {
  const error = new Error(message) as HttpError;
  error.status = status;
  error.definitive = definitive;
  if (code) error.code = code;
  return error;
}

function safeError(value: unknown, fallback: string) {
  const seen = new Set<unknown>();
  const extract = (input: unknown, depth = 0): string => {
    if (depth > 4 || input == null || seen.has(input)) return "";
    if (typeof input === "string") {
      const trimmed = input.trim();
      if (!trimmed) return "";
      if ((trimmed.startsWith("{") || trimmed.startsWith("[") ) && depth < 4) {
        try { return extract(JSON.parse(trimmed), depth + 1); } catch { /* keep provider message */ }
      }
      return trimmed;
    }
    if (input instanceof Error) return input.message || input.name;
    if (typeof input === "object") {
      seen.add(input);
      const record = input as Record<string, unknown>;
      for (const key of ["message", "detail", "error_description", "description", "error", "reason", "code", "type"]) {
        const found = extract(record[key], depth + 1);
        if (found) return found;
      }
    }
    return "";
  };
  return (extract(value) || fallback)
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/https?:\/\/[^\s]+/gi, "[URL redacted]")
    .slice(0, 400);
}

function getServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw httpError("Supabase server credentials are unavailable.", 503, false);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function getOpenRouterKey() {
  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) throw httpError("Voice & Audio is not configured yet. OpenRouter credentials are missing.", 503, false);
  return key;
}

async function getUser(req: Request) {
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !/^Bearer\s+\S+$/i.test(authorization)) {
    throw httpError("Authentication required.", 401, true, "unauthorized");
  }
  const token = authorization.replace(/^Bearer\s+/i, "");
  const client = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw httpError("Authentication required.", 401, true, "unauthorized");
  await requireMfaIfEnrolled(data.user.id, token);
  if (data.user.app_metadata?.deleted === true) throw httpError("This account has been deleted.", 403, true, "account_deleted");
  if (data.user.app_metadata?.role === "banned") throw httpError("This account has been disabled.", 403, true, "account_banned");
  return data.user;
}

async function openRouter(path: string, init: RequestInit = {}) {
  const response = await fetch(OPENROUTER_BASE + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${getOpenRouterKey()}`,
      "HTTP-Referer": "https://hudby.io",
      "X-OpenRouter-Title": "Hudby",
      ...(init.headers || {}),
    },
    signal: init.signal || AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw httpError(`OpenRouter returned HTTP ${response.status}.`, response.status, response.status >= 400 && response.status < 500 && response.status !== 408, "openrouter_error");
  }
  return response;
}

async function getMultiplier(db: ReturnType<typeof getServiceClient>) {
  const { data, error } = await db.from("platform_settingses").select("payment_multiplier").limit(1).maybeSingle();
  if (error) throw error;
  const value = Number(data?.payment_multiplier);
  return Number.isFinite(value) && value > 0 ? value : 10;
}

type ModelRecord = Record<string, any>;
let modelCache: { expiresAt: number; data: { speech: ModelRecord[]; transcription: ModelRecord[]; understanding: ModelRecord[] } } | null = null;

function safeModel(model: ModelRecord, speechModel?: ModelRecord) {
  const params = speechModel?.output_modalities?.find((item: any) => item?.type === "speech")?.supported_parameters
    || speechModel?.supported_parameters
    || model.supported_parameters
    || {};
  return {
    id: String(model.id),
    name: String(model.name || model.id),
    description: String(model.description || ""),
    architecture: model.architecture || {},
    pricing: model.pricing || {},
    context_length: Number(model.context_length || 0),
    supported_parameters: params,
    supported_voices: Array.isArray(model.supported_voices) ? model.supported_voices : [],
    supports_streaming: model.supports_streaming === true,
  };
}

async function fetchModelCatalog() {
  if (modelCache && modelCache.expiresAt > Date.now()) return modelCache.data;
  const [speechResponse, speechPricingResponse, transcriptionResponse, understandingResponse] = await Promise.all([
    openRouter("/audio/speech/models"),
    openRouter("/models?output_modalities=speech"),
    openRouter("/models?output_modalities=transcription"),
    openRouter("/models?input_modalities=audio&output_modalities=text"),
  ]);
  const [speechPayload, speechPricingPayload, transcriptionPayload, understandingPayload] = await Promise.all([
    speechResponse.json(),
    speechPricingResponse.json(),
    transcriptionResponse.json(),
    understandingResponse.json(),
  ]);
  const speechModels = Array.isArray(speechPayload?.data) ? speechPayload.data : [];
  const speechPricing = new Map((Array.isArray(speechPricingPayload?.data) ? speechPricingPayload.data : []).map((item: ModelRecord) => [item.id, item]));
  const speech = speechModels
    .filter((item: ModelRecord) => typeof item?.id === "string" && item.input_modalities?.includes("text") && item.output_modalities?.some((output: any) => output?.type === "speech" || output === "speech"))
    .map((item: ModelRecord) => safeModel(speechPricing.get(item.id) || item, item));
  const transcription = (Array.isArray(transcriptionPayload?.data) ? transcriptionPayload.data : [])
    .filter((item: ModelRecord) => typeof item?.id === "string" && item.architecture?.input_modalities?.includes("audio") && item.architecture?.output_modalities?.includes("transcription"))
    .map((item: ModelRecord) => safeModel(item));
  const understanding = (Array.isArray(understandingPayload?.data) ? understandingPayload.data : [])
    .filter((item: ModelRecord) => typeof item?.id === "string" && item.architecture?.input_modalities?.includes("audio") && item.architecture?.output_modalities?.includes("text"))
    .map((item: ModelRecord) => safeModel(item));
  const data = { speech, transcription, understanding };
  modelCache = { data, expiresAt: Date.now() + MODEL_CACHE_TTL_MS };
  return data;
}

function validModelId(value: unknown) {
  const model = String(value || "").trim();
  return /^[a-z0-9._-]+\/[a-z0-9._:/-]+$/i.test(model) ? model : "";
}

function modelFor(catalog: Awaited<ReturnType<typeof fetchModelCatalog>>, kind: string, modelId: string) {
  const list = kind === "speech" ? catalog.speech : kind === "transcription" ? catalog.transcription : catalog.understanding;
  return list.find((item) => item.id === modelId) || null;
}

function estimateSpeech(model: ModelRecord, text: string, multiplier: number) {
  const rate = Number(model?.pricing?.prompt);
  if (!Number.isFinite(rate) || rate <= 0 || !text.length) return null;
  // OpenRouter speech catalog prompt pricing is character-based for the TTS endpoint.
  const providerCostUsd = text.length * rate;
  const providerCostCents = Math.ceil(providerCostUsd * 100);
  const customerChargeCents = Math.ceil(providerCostCents * multiplier);
  const reservedCents = Math.max(1, Math.ceil(customerChargeCents * 1.25));
  return { providerCostUsd, providerCostCents, customerChargeCents, reservedCents };
}

function voiceCapabilities(model: ModelRecord) {
  const params = model.supported_parameters || {};
  const voiceValues = params.voice?.type === "enum" && Array.isArray(params.voice.values)
    ? params.voice.values
    : model.supported_voices;
  const ref = params.input_references;
  return {
    voices: Array.isArray(voiceValues) ? voiceValues : [],
    supported_parameters: params,
    supports_speed: params.speed?.type === "range",
    speed_range: params.speed?.type === "range" ? { min: params.speed.min, max: params.speed.max } : null,
    supports_instructions: Boolean(params.instructions || params.prompt || params.voice_instructions),
    supported_formats: params.response_format?.type === "enum" ? params.response_format.values : [],
    supports_voice_cloning: Boolean(ref && (ref.type === "range" || ref.type === "boolean" || ref.type === "array")),
  };
}

async function getFinalProviderCost(apiKey: string, payload: any) {
  const rawCost = payload?.usage?.cost ?? payload?.usage?.total_cost;
  let cost = rawCost == null ? Number.NaN : Number(rawCost);
  const generationId = String(payload?.id || payload?.generation_id || payload?.headers?.["x-generation-id"] || "");
  if ((!Number.isFinite(cost) || cost < 0) && generationId) {
    try {
      const response = await fetch(`${OPENROUTER_BASE}/generation?id=${encodeURIComponent(generationId)}`, {
        headers: { Authorization: `Bearer ${apiKey}`, "HTTP-Referer": "https://hudby.io", "X-OpenRouter-Title": "Hudby" },
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        const generation = await response.json();
        const rawGenerationCost = generation?.data?.total_cost ?? generation?.total_cost ?? generation?.usage?.cost;
        cost = rawGenerationCost == null ? Number.NaN : Number(rawGenerationCost);
      }
    } catch { /* keep reservation held until usage is reconciled */ }
  }
  return { cost, generationId };
}

async function releaseReservation(db: ReturnType<typeof getServiceClient>, userId: string, requestId: string) {
  const { data, error } = await db.rpc("release_openrouter_credits", { p_user_id: userId, p_request_id: requestId });
  if (error) throw error;
  if (!(data?.released === true || data?.already_released === true)) {
    throw new Error("The audio credit reservation could not be safely released.");
  }
}

async function settleAudio(db: ReturnType<typeof getServiceClient>, generation: ModelRecord, providerCost: number, usage: ModelRecord, generationId: string, startedAt: number) {
  const providerCents = Math.ceil(providerCost * 100);
  const multiplier = await getMultiplier(db);
  const customerCents = Math.max(0, Math.ceil(providerCents * multiplier));
  const inputTokens = Math.max(0, Number(usage?.prompt_tokens || usage?.input_tokens || 0));
  const outputTokens = Math.max(0, Number(usage?.completion_tokens || usage?.output_tokens || 0));
  const totalTokens = Math.max(0, Number(usage?.total_tokens || inputTokens + outputTokens));
  const { data, error } = await db.rpc("settle_openrouter_audio_usage", {
    p_user_id: generation.user_id,
    p_request_id: generation.request_id,
    p_reserved_cents: generation.reserved_cents,
    p_customer_charge_cents: customerCents,
    p_provider_cost_cents: providerCents,
    p_model: generation.model,
    p_actual_model: generation.actual_model || generation.model,
    p_input_tokens: inputTokens,
    p_output_tokens: outputTokens,
    p_total_tokens: totalTokens,
    p_latency_ms: Math.max(0, Date.now() - startedAt),
    p_generation_id: generationId || null,
    p_provider_cost_estimated: false,
    p_description: "Voice & Audio — " + generation.tool + " — " + generation.model,
    p_cache_miss_tokens: 0,
    p_cache_hit_tokens: 0,
    p_completion_tokens: outputTokens,
  });
  if (error) throw error;
  return { providerCents, customerCents, usage: data };
}

async function loadOwnedGeneration(db: ReturnType<typeof getServiceClient>, userId: string, id: string) {
  const { data, error } = await db.from("audio_generations").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw httpError("Audio generation not found.", 404);
  return data;
}

async function updateGeneration(db: ReturnType<typeof getServiceClient>, id: string, values: Record<string, unknown>) {
  const { error } = await db.from("audio_generations").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

async function signedAudioUrl(db: ReturnType<typeof getServiceClient>, generation: ModelRecord) {
  if (!generation.output_storage_path || !generation.expires_at || Date.parse(generation.expires_at) <= Date.now()) return null;
  const remaining = Math.max(1, Math.floor((Date.parse(generation.expires_at) - Date.now()) / 1000));
  const { data, error } = await db.storage.from(AUDIO_BUCKET).createSignedUrl(generation.output_storage_path, Math.min(3600, remaining));
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await getUser(req);
    const db = getServiceClient();
    const url = new URL(req.url);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = String(body.action || url.searchParams.get("action") || "");

    if (action === "models") {
      const catalog = await fetchModelCatalog();
      return json({
        models: catalog,
        multiplier: await getMultiplier(db),
        capabilities_verified_at: new Date().toISOString(),
      });
    }

    if (action === "capabilities") {
      const modelId = validModelId(body.model);
      const kind = String(body.kind || "speech");
      if (!modelId || !["speech", "transcription", "understanding"].includes(kind)) {
        return json({ error: "Choose a valid audio model and workflow." }, 400);
      }
      const catalog = await fetchModelCatalog();
      const model = modelFor(catalog, kind, modelId);
      if (!model) return json({ error: "This model does not support the selected audio workflow." }, 404);
      return json({
        model: { id: model.id, name: model.name, pricing: model.pricing },
        ...(kind === "speech" ? voiceCapabilities(model) : {
          supported_parameters: model.supported_parameters || {},
          supports_timestamps: Array.isArray(model.supported_parameters) && model.supported_parameters.includes("timestamp_granularities"),
          supports_diarization: Array.isArray(model.supported_parameters) && model.supported_parameters.includes("diarize"),
        }),
      });
    }

    if (action === "estimate") {
      const modelId = validModelId(body.model);
      const textValue = typeof body.text === "string" ? body.text : "";
      if (!modelId || !textValue.trim() || textValue.length > MAX_TEXT_CHARACTERS) {
        return json({ error: "Enter text and choose a supported speech model." }, 400);
      }
      const catalog = await fetchModelCatalog();
      const model = modelFor(catalog, "speech", modelId);
      if (!model) return json({ error: "This model is not available for speech generation." }, 404);
      const estimate = estimateSpeech(model, textValue, await getMultiplier(db));
      if (!estimate) return json({ estimate_available: false, reason: "Verified pricing is not available for this model." });
      return json({ estimate_available: true, characters: textValue.length, ...estimate });
    }

    if (action === "list") {
      const { data, error } = await db.from("audio_generations")
        .select("id,request_id,tool,model,actual_model,status,settings,estimated_provider_cost_cents,provider_cost_cents,customer_charge_cents,audio_seconds,output_mime_type,output_bytes,expires_at,openrouter_generation_id,error_message,created_at,completed_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return json({ generations: (data || []).filter((item: ModelRecord) => item.settings?.hidden_from_history !== true) });
    }

    if (action === "content") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || url.searchParams.get("id") || ""));
      if (!generation.output_storage_path || !generation.expires_at || Date.parse(generation.expires_at) <= Date.now()) {
        return json({ error: "This audio output has expired or was removed." }, 410);
      }
      const expectedPrefix = `${user.id}/generated-audio/audio-studio/${generation.id}.`;
      if (!generation.output_storage_path.startsWith(expectedPrefix) || generation.output_storage_path.includes("..")) {
        throw httpError("The audio output path could not be verified.", 403);
      }
      const { data, error } = await db.storage.from(AUDIO_BUCKET).download(generation.output_storage_path);
      if (error || !data) return json({ error: "The audio output is no longer available." }, 410);
      return new Response(data, {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": generation.output_mime_type || "application/octet-stream",
          "Content-Length": String(generation.output_bytes || data.size),
          "Content-Disposition": `inline; filename="hudby-audio-${generation.id}.${String(generation.output_mime_type || "audio/mpeg").split("/")[1] || "mp3"}"`,
        },
      });
    }

    if (action === "delete") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (generation.output_storage_path) {
        const expectedPrefix = `${user.id}/generated-audio/audio-studio/${generation.id}.`;
        if (!generation.output_storage_path.startsWith(expectedPrefix)) throw httpError("The audio output path could not be verified.", 403);
        const { error } = await db.storage.from(AUDIO_BUCKET).remove([generation.output_storage_path]);
        if (error) throw error;
      }
      const settings = generation.settings && typeof generation.settings === "object" && !Array.isArray(generation.settings)
        ? generation.settings : {};
      await updateGeneration(db, generation.id, {
        output_storage_path: null,
        output_bytes: null,
        settings: { ...settings, hidden_from_history: true },
        ...(generation.status === "completed" ? { status: "expired" } : {}),
      });
      return json({ ok: true, billing_record_preserved: true });
    }

    if (action === "reconcile") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (generation.status !== "completed_settlement_pending" || !generation.openrouter_generation_id) {
        return json({ error: "This generation does not have a pending provider usage reference." }, 409);
      }
      const { cost, generationId } = await getFinalProviderCost(getOpenRouterKey(), { id: generation.openrouter_generation_id });
      if (!Number.isFinite(cost) || cost < 0) {
        return json({ error: "OpenRouter has not returned final usage yet. Reserved credits remain held." }, 409);
      }
      try {
        const settled = await settleAudio(db, generation, cost, {}, generationId, new Date(generation.created_at).getTime());
        await updateGeneration(db, generation.id, {
          status: "completed",
          provider_cost_cents: settled.providerCents,
          customer_charge_cents: settled.customerCents,
          completed_at: new Date().toISOString(),
          error_message: null,
        });
      } catch {
        return json({ error: "Provider usage is available, but credit settlement remains pending. Reserved credits are protected." }, 202);
      }
      return json({ ok: true, generation: await loadOwnedGeneration(db, user.id, generation.id) });
    }

    return json({ error: "This Voice & Audio action is not available yet." }, 400);
  } catch (error) {
    const message = safeError(error, "Voice & Audio request failed.");
    const status = Number((error as any)?.status || 0);
    console.error("[audioStudio]", message);
    return json({ error: message, ...((error as any)?.code ? { code: (error as any).code } : {}) }, status >= 400 && status < 500 ? status : 500);
  }
});
