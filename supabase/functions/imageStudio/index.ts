import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { requireMfaIfEnrolled } from "../_shared/mfa.ts";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const BUCKET = "chat-attachments";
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

function safeError(value: unknown, fallback: string) {
  const seen = new Set<unknown>();
  const extract = (input: unknown, depth = 0): string => {
    if (depth > 4 || input == null || seen.has(input)) return "";
    if (typeof input === "string") {
      const trimmed = input.trim();
      if (!trimmed) return "";
      if ((trimmed.startsWith("{") || trimmed.startsWith("[")) && depth < 4) {
        try { return extract(JSON.parse(trimmed), depth + 1); } catch { /* retain provider text */ }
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
  return (extract(value) || fallback).replace(/Bearer\s+\S+/gi, "Bearer [redacted]").slice(0, 500);
}

async function getUser(req: Request) {
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !authorization.startsWith("Bearer ")) throw new Error("Authentication required.");
  const client = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authorization.slice(7);
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Error("Authentication required.");
  await requireMfaIfEnrolled(data.user.id, token);
  return data.user;
}

function getServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase server credentials are unavailable.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function getOpenRouterKey() {
  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) throw new Error("Image generation is not configured yet. OpenRouter credentials are missing.");
  return key;
}

async function openRouter(path: string, init: RequestInit = {}) {
  const response = await fetch(OPENROUTER_BASE + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${getOpenRouterKey()}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      "HTTP-Referer": "https://hudby.io",
      "X-OpenRouter-Title": "Hudby",
      ...(init.headers || {}),
    },
    signal: init.signal || AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw Object.assign(new Error(body.slice(0, 420) || `OpenRouter returned HTTP ${response.status}`), {
      status: response.status,
      definitive: response.status >= 400 && response.status < 500 && response.status !== 408,
    });
  }
  return response;
}

async function getMultiplier(db: ReturnType<typeof getServiceClient>) {
  const { data } = await db.from("platform_settingses").select("payment_multiplier").limit(1).maybeSingle();
  const value = Number(data?.payment_multiplier);
  return Number.isFinite(value) && value > 0 ? value : 10;
}

async function getModel(modelId: string) {
  if (!/^[a-z0-9._-]+\/[a-z0-9._/-]+$/i.test(modelId)) throw new Error("Choose a valid image model.");
  const response = await openRouter("/images/models", { method: "GET" });
  const payload = await response.json();
  const model = (Array.isArray(payload?.data) ? payload.data : []).find((item: any) => item.id === modelId);
  if (!model || !Array.isArray(model.architecture?.output_modalities) || !model.architecture.output_modalities.includes("image")) {
    throw new Error("This image model is no longer available. Refresh the model list.");
  }
  return model;
}

async function getEndpoints(modelId: string) {
  const [author, ...slugParts] = modelId.split("/");
  if (!author || !slugParts.length) throw new Error("Invalid image model.");
  const path = `/images/models/${encodeURIComponent(author)}/${slugParts.map(encodeURIComponent).join("/")}/endpoints`;
  const response = await openRouter(path, { method: "GET" });
  const payload = await response.json();
  return Array.isArray(payload?.endpoints) ? payload.endpoints : [];
}

async function releaseReservation(db: ReturnType<typeof getServiceClient>, userId: string, requestId: string) {
  const { data, error } = await db.rpc("release_openrouter_credits", {
    p_user_id: userId,
    p_request_id: requestId,
  });
  if (error) throw error;
  if (!(data?.released === true || data?.already_released === true || data?.already_settled === true)) {
    throw new Error("The image credit reservation could not be safely released.");
  }
}

async function updateGeneration(db: ReturnType<typeof getServiceClient>, id: string, values: Record<string, unknown>) {
  const { error } = await db.from("image_generations")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

async function loadOwnedGeneration(db: ReturnType<typeof getServiceClient>, userId: string, id: string) {
  const { data, error } = await db.from("image_generations").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Image generation not found.");
  return data;
}

async function signedImagePaths(db: ReturnType<typeof getServiceClient>, paths: unknown) {
  const safePaths = Array.isArray(paths) ? paths.filter((path) => typeof path === "string") : [];
  const images = [];
  for (const path of safePaths) {
    const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
    if (!error && data?.signedUrl) images.push({ path, url: data.signedUrl });
  }
  return images;
}

function mediaExtension(mediaType: string) {
  const type = mediaType.toLowerCase().split(";")[0].trim();
  return ({
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/svg+xml": "svg",
    "image/gif": "gif",
  } as Record<string, string>)[type] || "png";
}

function decodeBase64(value: string) {
  const clean = value.replace(/^data:[^,]+,/, "").replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function persistImages(db: ReturnType<typeof getServiceClient>, userId: string, generationId: string, outputs: any[]) {
  const paths: string[] = [];
  const failures: string[] = [];
  for (const [index, output] of outputs.entries()) {
    const base64 = output?.b64_json || output?.b64Json;
    if (typeof base64 !== "string" || !base64.length) continue;
    const mediaType = String(output?.media_type || "image/png").split(";")[0];
    if (!mediaType.startsWith("image/")) continue;
    const path = `${userId}/image-studio/${generationId}-${index + 1}.${mediaExtension(mediaType)}`;
    try {
      const bytes = decodeBase64(base64);
      const { error } = await db.storage.from(BUCKET).upload(path, bytes, {
        contentType: mediaType,
        upsert: false,
      });
      if (error) throw error;
      paths.push(path);
    } catch (error) {
      failures.push(safeError(error, "Could not save a generated image."));
    }
  }
  return { paths, failures };
}

async function getFinalProviderCost(apiKey: string, payload: any) {
  const rawCost = payload?.usage?.cost ?? payload?.usage?.total_cost;
  let cost = rawCost == null ? Number.NaN : Number(rawCost);
  const generationId = String(payload?.id || payload?.generation_id || "");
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
    } catch { /* keep the request reserved until usage can be reconciled */ }
  }
  return { cost, generationId };
}

async function settleImage(db: ReturnType<typeof getServiceClient>, generation: any, providerCost: number, multiplier: number, startedAt: number, generationId: string) {
  const providerCents = Math.ceil(providerCost * 100);
  const customerCents = Math.max(0, Math.ceil(providerCents * multiplier));
  const { data, error } = await db.rpc("settle_openrouter_image_usage", {
    p_user_id: generation.user_id,
    p_request_id: generation.request_id,
    p_reserved_cents: generation.reserved_cents,
    p_customer_charge_cents: customerCents,
    p_provider_cost_cents: providerCents,
    p_model: generation.actual_model || generation.model,
    p_generation_id: generationId || null,
    p_latency_ms: Math.max(0, Date.now() - startedAt),
  });
  if (error) throw error;
  return data;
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
      const response = await openRouter("/images/models", { method: "GET" });
      const payload = await response.json();
      const models = (Array.isArray(payload?.data) ? payload.data : [])
        .filter((model: any) => model?.id && model?.architecture?.output_modalities?.includes("image"))
        .map((model: any) => ({
          id: model.id,
          name: model.name || model.id,
          description: model.description || "",
          architecture: model.architecture || {},
          supported_parameters: model.supported_parameters || {},
          supports_streaming: model.supports_streaming === true,
          endpoints: model.endpoints || "",
        }));
      return json({ models, multiplier: await getMultiplier(db) });
    }

    if (action === "endpoints") {
      const modelId = String(body.model || "").trim();
      const model = await getModel(modelId);
      const endpoints = await getEndpoints(modelId);
      return json({
        model: {
          id: model.id,
          name: model.name || model.id,
          architecture: model.architecture || {},
          supported_parameters: model.supported_parameters || {},
          supports_streaming: model.supports_streaming === true,
        },
        endpoints,
      });
    }

    if (action === "list") {
      const { data, error } = await db.from("image_generations")
        .select("id,model,actual_model,provider_slug,prompt,settings,storage_paths,status,estimated_provider_cost_cents,provider_cost_cents,customer_charge_cents,output_count,error_message,created_at,completed_at")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(60);
      if (error) throw error;
      const generations = await Promise.all((data || []).map(async (item: any) => ({
        ...item,
        images: await signedImagePaths(db, item.storage_paths),
      })));
      return json({ generations });
    }

    if (action === "reconcile") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (generation.status !== "completed_settlement_pending") {
        return json({ error: "This image does not need billing reconciliation." }, 409);
      }
      if (!generation.openrouter_generation_id) {
        return json({ error: "OpenRouter has not supplied a generation reference yet. The reservation remains protected; try again later." }, 409);
      }
      const { cost, generationId } = await getFinalProviderCost(getOpenRouterKey(), { id: generation.openrouter_generation_id });
      if (!Number.isFinite(cost) || cost < 0) {
        return json({ error: "OpenRouter has not returned final usage yet. Reserved credits remain held safely." }, 409);
      }
      const multiplierValue = await getMultiplier(db);
      try {
        if (cost > 0) {
          await settleImage(db, generation, cost, multiplierValue, new Date(generation.created_at).getTime(), generationId);
        } else {
          await releaseReservation(db, user.id, generation.request_id);
        }
      } catch {
        return json({ error: "Final usage is available, but settlement is still pending. Reserved credits remain held safely." }, 202);
      }
      const providerCents = Math.ceil(cost * 100);
      const customerCents = cost > 0 ? Math.ceil(providerCents * multiplierValue) : 0;
      await updateGeneration(db, generation.id, {
        provider_cost_cents: providerCents,
        customer_charge_cents: customerCents,
        status: generation.storage_paths?.length ? "completed" : "failed",
        error_message: generation.storage_paths?.length ? null : "OpenRouter billed the completed request but no image output was saved.",
        completed_at: new Date().toISOString(),
      });
      const fresh = await loadOwnedGeneration(db, user.id, generation.id);
      return json({
        generation: {
          ...fresh,
          images: await signedImagePaths(db, fresh.storage_paths),
        },
      });
    }

    if (action === "delete") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (!["completed", "failed"].includes(generation.status)) {
        return json({ error: "Only finished generations can be removed from history." }, 409);
      }
      const inputPaths = Array.isArray(generation.settings?.input_storage_paths) ? generation.settings.input_storage_paths : [];
      const markupPath = typeof generation.settings?.markup_storage_path === "string" ? [generation.settings.markup_storage_path] : [];
      const paths = [...new Set([...(generation.storage_paths || []), ...inputPaths, ...markupPath].filter((path: any) =>
        typeof path === "string" && path.startsWith(`${user.id}/image-studio/`)
      ))];
      if (paths.length) await db.storage.from(BUCKET).remove(paths);
      const { error } = await db.from("image_generations").delete().eq("id", generation.id).eq("user_id", user.id);
      if (error) throw error;
      return json({ ok: true });
    }

    if (action === "create") {
      const modelId = String(body.model || "").trim();
      const prompt = String(body.prompt || "").trim().slice(0, 4000);
      if (!modelId || !prompt) return json({ error: "Choose a model and describe the image you want to create." }, 400);

      const model = await getModel(modelId);
      const endpoints = await getEndpoints(modelId);
      const requestedProvider = String(body.provider_slug || "").trim();
      const endpoint = requestedProvider
        ? endpoints.find((item: any) => item.provider_slug === requestedProvider)
        : endpoints[0];
      if (!endpoint) return json({ error: "The selected provider is no longer available for this model. Refresh its provider list." }, 409);

      const supported = requestedProvider
        ? endpoint.supported_parameters || {}
        : model.supported_parameters || endpoint.supported_parameters || {};
      const settings = body.settings && typeof body.settings === "object" ? body.settings : {};
      const requestPayload: Record<string, unknown> = { model: modelId, prompt, user: user.id };
      const addEnum = (key: string) => {
        const descriptor = supported[key];
        const value = settings[key];
        if (descriptor?.type === "enum" && descriptor.values?.includes(value)) requestPayload[key] = value;
      };
      addEnum("quality");
      addEnum("output_format");
      addEnum("background");

      if (supported.n?.type === "range") {
        const n = Math.floor(Number(settings.n ?? supported.n.min ?? 1));
        requestPayload.n = Math.max(Number(supported.n.min || 1), Math.min(10, Number(supported.n.max || 1), n));
      }
      if (supported.output_compression?.type === "range" && settings.output_compression !== "" && settings.output_compression != null) {
        const value = Number(settings.output_compression);
        if (Number.isFinite(value)) requestPayload.output_compression = Math.max(Number(supported.output_compression.min || 0), Math.min(Number(supported.output_compression.max || 100), value));
      }
      if (supported.seed?.type === "boolean" && settings.seed !== "" && settings.seed != null) {
        const value = Number(settings.seed);
        if (Number.isInteger(value) && value >= 0) requestPayload.seed = value;
      }
      if (requestPayload.output_format === "gif") {
        const frameMin = Number(supported.frame_count?.min || 2);
        const frameMax = Math.min(64, Number(supported.frame_count?.max || 64));
        const durationMin = Number(supported.frame_duration_ms?.min || 20);
        const durationMax = Math.min(2000, Number(supported.frame_duration_ms?.max || 2000));
        requestPayload.frame_count = Math.max(frameMin, Math.min(frameMax, Math.floor(Number(settings.frame_count || 8))));
        requestPayload.frame_duration_ms = Math.max(durationMin, Math.min(durationMax, Math.floor(Number(settings.frame_duration_ms || 500))));
      }

      const inputPaths = Array.isArray(body.input_storage_paths) ? body.input_storage_paths.slice(0, 20) : [];
      const markupSourcePath = typeof body.markup_storage_path === "string" ? body.markup_storage_path : "";
      const inputDescriptor = supported.input_references;
      const maxReferences = inputDescriptor?.type === "range" ? Number(inputDescriptor.max) : 0;
      const minReferences = inputDescriptor?.type === "range" ? Number(inputDescriptor.min || 0) : 0;
      if (inputPaths.length < minReferences || inputPaths.length > maxReferences) {
        return json({ error: inputPaths.length ? "This model does not support that number of reference images." : "This model requires reference images. Upload the required image(s) first." }, 400);
      }
      if (inputPaths.some((path: any) => typeof path !== "string" || !path.startsWith(`${user.id}/image-studio/`))) {
        return json({ error: "One of the uploaded reference images could not be verified. Remove it and upload it again." }, 400);
      }
      const supportsMarkup = supported.markup?.type === "boolean" || modelId.startsWith("openai/gpt-image-2.6");
      if (markupSourcePath && (!supportsMarkup || inputPaths.length === 0 || !markupSourcePath.startsWith(`${user.id}/image-studio/`))) {
        return json({ error: "Markup overlays require a supported image-editing model and at least one reference image." }, 400);
      }

      const validSize = supported.size?.type === "boolean" && typeof settings.size === "string"
        && /^([0-9]{2,5}x[0-9]{2,5}|512|768|1K|1[.]5K|2K|4K)$/i.test(settings.size);
      const hasExplicitPixelSize = validSize && /^[0-9]{2,5}x[0-9]{2,5}$/i.test(settings.size);
      if (!validSize) addEnum("resolution");
      if (!hasExplicitPixelSize) addEnum("aspect_ratio");
      if (validSize) requestPayload.size = settings.size;

      const allowedPassthrough = Array.isArray(endpoint.allowed_passthrough_parameters) ? endpoint.allowed_passthrough_parameters : [];
      if (settings.provider_options && typeof settings.provider_options === "object" && !Array.isArray(settings.provider_options)) {
        const safeOptions: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(settings.provider_options)) {
          if (allowedPassthrough.includes(key)) safeOptions[key] = value;
        }
        if (Object.keys(safeOptions).length) {
          requestPayload.provider = { options: { [endpoint.provider_slug]: safeOptions } };
        }
      }
      if (requestedProvider && !endpoint.provider_tag) {
        return json({ error: "OpenRouter does not expose a direct provider route for this endpoint. Use automatic routing instead." }, 400);
      }
      const routing = settings.routing && typeof settings.routing === "object" ? settings.routing : {};
      const providerConfig = (requestPayload.provider as Record<string, unknown>) || {};
      if (["price", "throughput", "latency"].includes(String(routing.sort || ""))) {
        providerConfig.sort = routing.sort;
      }
      if (routing.data_collection === "allow" || routing.data_collection === "deny") {
        providerConfig.data_collection = routing.data_collection;
      }
      if (routing.zdr === true) providerConfig.zdr = true;
      if (requestedProvider && endpoint.provider_tag) {
        providerConfig.only = [endpoint.provider_tag];
        providerConfig.allow_fallbacks = false;
      }
      if (Object.keys(providerConfig).length) requestPayload.provider = providerConfig;

      const { data: wallet, error: walletError } = await db.from("wallets").select("balance").eq("user_id", user.id).maybeSingle();
      if (walletError) throw walletError;
      const reservedCents = Math.max(0, Math.floor(Number(wallet?.balance || 0)));
      if (reservedCents <= 0) {
        return json({ error: "You need available Hudby Credits to generate an image.", code: "insufficient_credits" }, 402);
      }

      const requestId = crypto.randomUUID();
      const generationId = crypto.randomUUID();
      const { data: reservation, error: reserveError } = await db.rpc("reserve_openrouter_credits", {
        p_user_id: user.id,
        p_request_id: requestId,
        p_reserved_cents: reservedCents,
      });
      if (reserveError) throw reserveError;
      if (reservation?.reserved !== true) {
        return json({
          error: "Your available Hudby Credits changed before generation could start. Refresh your balance and try again.",
          code: "insufficient_credits",
        }, 402);
      }

      // Copy inputs into generation-scoped paths. This preserves each generation's
      // references even if the user later removes an upload or deletes its source image.
      const generationInputPaths: string[] = [];
      let generationMarkupPath = "";
      try {
        for (const [index, sourcePath] of inputPaths.entries()) {
          const extension = String(sourcePath).split(".").pop()?.replace(/[^a-z0-9]/gi, "") || "png";
          const destinationPath = `${user.id}/image-studio/${generationId}-input-${index + 1}.${extension}`;
          const { error } = await db.storage.from(BUCKET).copy(sourcePath, destinationPath);
          if (error) throw error;
          generationInputPaths.push(destinationPath);
        }
        if (generationInputPaths.length) {
          const references = [];
          for (const path of generationInputPaths) {
            const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
            if (error || !data?.signedUrl) throw new Error("Could not securely access one of your reference images.");
            references.push({ type: "image_url", image_url: { url: data.signedUrl } });
          }
          requestPayload.input_references = references;
        }
        if (markupSourcePath) {
          generationMarkupPath = `${user.id}/image-studio/${generationId}-markup.png`;
          const { error } = await db.storage.from(BUCKET).copy(markupSourcePath, generationMarkupPath);
          if (error) throw error;
          const { data, error: signedError } = await db.storage.from(BUCKET).createSignedUrl(generationMarkupPath, 3600);
          if (signedError || !data?.signedUrl) throw new Error("Could not securely access the markup overlay.");
          requestPayload.markup = { type: "image_url", image_url: { url: data.signedUrl } };
        }
      } catch (error) {
        if (generationInputPaths.length) await db.storage.from(BUCKET).remove(generationInputPaths);
        if (generationMarkupPath) await db.storage.from(BUCKET).remove([generationMarkupPath]);
        await releaseReservation(db, user.id, requestId);
        throw error;
      }

      const initialSettings = {
        ...Object.fromEntries(Object.entries(requestPayload).filter(([key]) => !["model", "prompt", "input_references", "markup", "provider", "user"].includes(key))),
        provider_options: settings.provider_options || {},
        input_storage_paths: generationInputPaths,
        markup_storage_path: generationMarkupPath || null,
        routing: settings.routing || {},
      };
      const { error: insertError } = await db.from("image_generations").insert({
        id: generationId,
        user_id: user.id,
        request_id: requestId,
        model: modelId,
        provider_slug: endpoint.provider_slug || null,
        prompt,
        settings: initialSettings,
        reserved_cents: reservedCents,
        status: "submitting",
      });
      if (insertError) {
        await releaseReservation(db, user.id, requestId);
        if (generationInputPaths.length) await db.storage.from(BUCKET).remove(generationInputPaths);
        if (generationMarkupPath) await db.storage.from(BUCKET).remove([generationMarkupPath]);
        throw insertError;
      }

      const startedAt = Date.now();
      try {
        const response = await openRouter("/images", {
          method: "POST",
          body: JSON.stringify(requestPayload),
          signal: AbortSignal.timeout(180_000),
        });
        let imagePayload: any;
        try { imagePayload = await response.json(); } catch {
          await updateGeneration(db, generationId, {
            status: "submission_unknown",
            error_message: "OpenRouter returned an unreadable response. Credits remain reserved while the request is reconciled.",
          });
          return json({ error: "OpenRouter returned an unreadable response. Your credits remain reserved while the request is reconciled.", code: "submission_unknown" }, 502);
        }

        const outputs = Array.isArray(imagePayload?.data) ? imagePayload.data : [];
        const persisted = await persistImages(db, user.id, generationId, outputs);
        const { cost: providerCost, generationId: openrouterGenerationId } = await getFinalProviderCost(getOpenRouterKey(), imagePayload);
        const actualModel = String(imagePayload?.model || modelId);
        const generation = await loadOwnedGeneration(db, user.id, generationId);

        if (!Number.isFinite(providerCost) || providerCost < 0) {
          await updateGeneration(db, generationId, {
            actual_model: actualModel,
            storage_paths: persisted.paths,
            output_count: persisted.paths.length,
            openrouter_generation_id: openrouterGenerationId || null,
            status: "completed_settlement_pending",
            error_message: "The image is ready, but OpenRouter has not returned verifiable final usage yet. Reserved credits remain held while billing is reconciled.",
          });
          return json({
            generation: {
              id: generationId, model: modelId, actual_model: actualModel, prompt,
              status: "completed_settlement_pending", images: await signedImagePaths(db, persisted.paths),
              error_message: "Billing reconciliation is pending.",
            },
          }, 202);
        }

        const multiplierValue = await getMultiplier(db);
        try {
          if (providerCost > 0) {
            await settleImage(db, { ...generation, actual_model: actualModel }, providerCost, multiplierValue, startedAt, openrouterGenerationId);
          } else {
            await releaseReservation(db, user.id, requestId);
          }
        } catch {
          await updateGeneration(db, generationId, {
            actual_model: actualModel,
            storage_paths: persisted.paths,
            output_count: persisted.paths.length,
            openrouter_generation_id: openrouterGenerationId || null,
            status: "completed_settlement_pending",
            error_message: "The image is ready, but credit settlement is pending. Reserved credits remain held while billing is reconciled.",
          });
          return json({
            generation: {
              id: generationId, model: modelId, actual_model: actualModel, prompt,
              status: "completed_settlement_pending", images: await signedImagePaths(db, persisted.paths),
              error_message: "Billing reconciliation is pending.",
            },
          }, 202);
        }

        const status = persisted.paths.length ? "completed" : "failed";
        const outputError = persisted.failures.length
          ? "Some generated images could not be saved to your gallery."
          : status === "failed" ? "OpenRouter returned no usable image data." : null;
        await updateGeneration(db, generationId, {
          actual_model: actualModel,
          storage_paths: persisted.paths,
          output_count: persisted.paths.length,
          provider_cost_cents: Math.ceil(providerCost * 100),
          customer_charge_cents: providerCost > 0 ? Math.ceil(Math.ceil(providerCost * 100) * multiplierValue) : 0,
          openrouter_generation_id: openrouterGenerationId || null,
          status,
          error_message: outputError,
          completed_at: new Date().toISOString(),
        });
        const fresh = await loadOwnedGeneration(db, user.id, generationId);
        return json({
          generation: {
            id: fresh.id, model: fresh.model, actual_model: fresh.actual_model, provider_slug: fresh.provider_slug,
            prompt: fresh.prompt, settings: fresh.settings, status: fresh.status,
            provider_cost_cents: fresh.provider_cost_cents, customer_charge_cents: fresh.customer_charge_cents,
            output_count: fresh.output_count, error_message: fresh.error_message, created_at: fresh.created_at,
            images: await signedImagePaths(db, fresh.storage_paths),
          },
        });
      } catch (error) {
        const status = Number((error as any)?.status || 0);
        if ((error as any)?.definitive && status >= 400) {
          await releaseReservation(db, user.id, requestId);
          if (generationInputPaths.length) await db.storage.from(BUCKET).remove(generationInputPaths);
          if (generationMarkupPath) await db.storage.from(BUCKET).remove([generationMarkupPath]);
          await updateGeneration(db, generationId, {
            status: "failed",
            error_message: safeError(error, "OpenRouter rejected the image request."),
            completed_at: new Date().toISOString(),
          });
        } else {
          await updateGeneration(db, generationId, {
            status: "submission_unknown",
            error_message: "The submission outcome is uncertain. Credits remain reserved and Hudby will not automatically submit a duplicate.",
          });
        }
        throw error;
      }
    }

    return json({ error: "Unknown image action." }, 400);
  } catch (error) {
    const message = safeError(error, "Image request failed.");
    const status = Number((error as any)?.status || 0);
    console.error("[imageStudio]", message);
    return json({ error: message }, status >= 400 && status < 500 ? status : 500);
  }
});
