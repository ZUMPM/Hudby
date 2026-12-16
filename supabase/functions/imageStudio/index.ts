import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { requireMfaIfEnrolled } from "../_shared/mfa.ts";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const BUCKET = "chat-attachments";
const MAX_INLINE_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_GENERATED_IMAGE_BYTES = 20 * 1024 * 1024;
const GENERATED_IMAGE_TTL_MS = 24 * 60 * 60 * 1000;
// Sourceful documents a 4.5 MB provider request limit. Reserve 512 KB for prompt/JSON
// overhead and convert the remainder to a conservative raw-image budget before base64 expansion.
const OPENROUTER_PROVIDER_REQUEST_LIMITS_BYTES: Record<string, number> = {
  sourceful: 4.5 * 1024 * 1024,
};

function getInlineImageLimit(endpoints: any[], providerSlug = "") {
  const candidates = providerSlug
    ? endpoints.filter((item: any) => item.provider_slug === providerSlug)
    : endpoints;
  if (!candidates.length) return MAX_INLINE_IMAGE_BYTES;
  const limits = candidates.map((item: any) => {
    const requestLimit = OPENROUTER_PROVIDER_REQUEST_LIMITS_BYTES[String(item.provider_slug || "").toLowerCase()];
    return Number.isFinite(requestLimit)
      ? Math.max(0, Math.floor((requestLimit - 512 * 1024) * 0.75))
      : MAX_INLINE_IMAGE_BYTES;
  });
  return Math.min(MAX_INLINE_IMAGE_BYTES, ...limits);
}

const IMAGE_WORKFLOW_CAPABILITIES: Record<string, { workspace: string; requiresReference: boolean }> = {
  "text-to-image": { workspace: "create", requiresReference: false },
  "portrait": { workspace: "create", requiresReference: false },
  "product-photography": { workspace: "create", requiresReference: false },
  "logo": { workspace: "create", requiresReference: false },
  "character": { workspace: "create", requiresReference: false },
  "art": { workspace: "create", requiresReference: false },
  "image-to-image": { workspace: "edit", requiresReference: true },
  "image-editing": { workspace: "edit", requiresReference: true },
  "inpainting": { workspace: "edit", requiresReference: true },
  "outpainting": { workspace: "edit", requiresReference: true },
  "background": { workspace: "edit", requiresReference: true },
  "enhancer": { workspace: "edit", requiresReference: true },
  "style-transfer": { workspace: "edit", requiresReference: true },
};

function isExcludedImageModelVariant(model: any) {
  const id = String(model?.id || "").trim().toLowerCase();
  const name = String(model?.name || "").trim().toLowerCase();
  return /\(tee\)\s*$/i.test(id) || /\(tee\)\s*$/i.test(name) || /preview/i.test(id + " " + name);
}

function getVerifiedImageCapabilities(model: any, endpoint: any = null) {
  const parameters = endpoint?.supported_parameters || model?.supported_parameters || {};
  const reference = parameters.input_references?.type === "range" ? parameters.input_references : null;
  return {
    input_modalities: model?.architecture?.input_modalities || [],
    output_modalities: model?.architecture?.output_modalities || [],
    parameters,
    supports_references: !!reference,
    min_references: reference ? Number(reference.min || 0) : 0,
    max_references: reference ? Math.min(16, Number(reference.max || 0)) : 0,
    supports_markup: parameters.markup?.type === "boolean",
    supported_output_formats: parameters.output_format?.type === "enum" ? parameters.output_format.values || [] : [],
    supports_variations: parameters.n?.type === "range",
  };
}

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
  return (extract(value) || fallback)
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/https?:\/\/[^\s]+/gi, "[URL redacted]")
    .replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi, "[image data redacted]")
    .slice(0, 500);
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
    // Never copy provider response bodies into logs or surfaced errors; they can contain sensitive media references.
    throw Object.assign(new Error(`OpenRouter returned HTTP ${response.status}.`), {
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
  if (!/^[a-z0-9._-]+\/[a-z0-9._:/-]+$/i.test(modelId) || modelId.toLowerCase().endsWith(":free")) throw new Error("Choose a valid paid image model.");
  const [response, pricingResponse] = await Promise.all([
    openRouter("/images/models", { method: "GET" }),
    openRouter("/models?output_modalities=image", { method: "GET" }),
  ]);
  const [payload, pricingPayload] = await Promise.all([response.json(), pricingResponse.json()]);
  const model = (Array.isArray(payload?.data) ? payload.data : []).find((item: any) => item.id === modelId);
  const pricedModel = (Array.isArray(pricingPayload?.data) ? pricingPayload.data : []).find((item: any) => item.id === modelId);
  const pricing = pricedModel?.pricing || {};
  const prompt = Number(pricing.prompt), completion = Number(pricing.completion);
  const image = Number(pricing.image ?? 0), request = Number(pricing.request ?? 0);
  if (!model || !Array.isArray(model.architecture?.output_modalities) || !model.architecture.output_modalities.includes("image") ||
      !Number.isFinite(prompt) || !Number.isFinite(completion) || !Number.isFinite(image) || !Number.isFinite(request) ||
      prompt < 0 || completion < 0 || image < 0 || request < 0 ||
      (prompt === 0 && completion === 0 && image === 0 && request === 0)) {
    throw new Error("This image model is no longer available with verified paid pricing. Refresh the model list and choose a paid model.");
  }
  return { ...model, pricing };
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


function normalizeExpiry(value: unknown): string | null {
  if (value == null || value === "") return null;
  const numeric = Number(value);
  const date = Number.isFinite(numeric) && numeric > 0
    ? new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric)
    : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function extensionForImageType(mimeType: string) {
  return ({
    "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp",
    "image/gif": "gif", "image/avif": "avif", "image/svg+xml": "svg",
  } as Record<string, string>)[mimeType] || "";
}

function normalizeImageMime(value: unknown, fallback = "png") {
  const raw = String(value || "").split(";")[0].trim().toLowerCase();
  if (raw.startsWith("image/")) return raw;
  const format = String(value || fallback).toLowerCase();
  return ({
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
    webp: "image/webp", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml",
  } as Record<string, string>)[format] || "image/png";
}

function sanitizeGeneratedSvg(bytes: Uint8Array) {
  const source = new TextDecoder().decode(bytes);
  if (source.length > MAX_GENERATED_IMAGE_BYTES || !/<svg[\s>]/i.test(source) ||
      /<\s*(script|foreignObject|iframe|object|embed)\b/i.test(source) ||
      /\bon[a-z]+\s*=/i.test(source) || /javascript\s*:/i.test(source) ||
      /(?:href|src)\s*=\s*["']\s*(?:https?:|\/\/)/i.test(source) ||
      /url\(\s*["']?(?:https?:|\/\/)/i.test(source)) {
    throw new Error("The generated SVG did not pass image safety validation.");
  }
  return new TextEncoder().encode(source);
}

function validateGeneratedImage(bytes: Uint8Array, mimeType: string) {
  if (!bytes.length || bytes.length > MAX_GENERATED_IMAGE_BYTES) throw new Error("Generated image exceeds the temporary image size limit.");
  if (mimeType === "image/png" && bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10") return bytes;
  if (mimeType === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return bytes;
  if (mimeType === "image/webp" && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return bytes;
  if (mimeType === "image/gif" && ["GIF87a", "GIF89a"].includes(String.fromCharCode(...bytes.slice(0, 6)))) return bytes;
  if (mimeType === "image/avif" && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp" && ["avif", "avis"].includes(String.fromCharCode(...bytes.slice(8, 12)))) return bytes;
  if (mimeType === "image/svg+xml") return sanitizeGeneratedSvg(bytes);
  throw new Error("The provider returned an unsupported or invalid image format.");
}

async function readResponseBytes(response: Response, maxBytes: number) {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("Generated image exceeds the temporary image size limit.");
  if (!response.body) throw new Error("The provider returned an empty image.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel().catch(() => {}); throw new Error("Generated image exceeds the temporary image size limit."); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

async function readGeneratedImage(item: any, defaultFormat: string) {
  const rawData = typeof item?.b64_json === "string" ? item.b64_json
    : typeof item?.b64Json === "string" ? item.b64Json
    : typeof item?.data === "string" ? item.data : "";
  if (rawData) {
    const dataMatch = rawData.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i);
    const encoded = dataMatch ? dataMatch[2] : rawData;
    const mimeType = normalizeImageMime(dataMatch?.[1] || item?.media_type || item?.mime_type || defaultFormat, defaultFormat);
    if (!extensionForImageType(mimeType) || encoded.length > Math.ceil(MAX_GENERATED_IMAGE_BYTES * 4 / 3) + 16 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      throw new Error("The provider returned invalid or unsupported base64 image data.");
    }
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let offset = 0; offset < binary.length; offset++) bytes[offset] = binary.charCodeAt(offset);
    return { bytes: validateGeneratedImage(bytes, mimeType), mimeType };
  }
  const url = typeof item?.url === "string" ? item.url : "";
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("The provider returned no usable image output."); }
  const trustedHost = parsed.hostname === "storage.googleapis.com" || parsed.hostname.endsWith(".openrouter.ai");
  if (parsed.protocol !== "https:" || !trustedHost || parsed.username || parsed.password) throw new Error("The provider returned an untrusted image URL.");
  const response = await fetch(parsed.href, { signal: AbortSignal.timeout(30_000), redirect: "error" });
  if (!response.ok) throw new Error("HUDBY could not retrieve the provider-hosted image.");
  const mimeType = normalizeImageMime(response.headers.get("content-type") || item?.media_type || defaultFormat, defaultFormat);
  if (!extensionForImageType(mimeType)) throw new Error("The provider returned an unsupported image format.");
  const bytes = await readResponseBytes(response, MAX_GENERATED_IMAGE_BYTES);
  return { bytes: validateGeneratedImage(bytes, mimeType), mimeType };
}

async function persistOutputImages(db: ReturnType<typeof getServiceClient>, userId: string, generationId: string, payload: any, defaultFormat: string) {
  const outputs = Array.isArray(payload?.data) ? payload.data.slice(0, 10) : [];
  const expiresAt = new Date(Date.now() + GENERATED_IMAGE_TTL_MS).toISOString();
  const generationRef = String(payload?.id || payload?.generation_id || "");
  const images = [];
  let failures = 0;
  for (let index = 0; index < outputs.length; index++) {
    try {
      const { bytes, mimeType } = await readGeneratedImage(outputs[index], defaultFormat);
      const path = userId + "/generated-images/image-studio/" + generationId + "-" + index + "." + extensionForImageType(mimeType);
      const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: mimeType, cacheControl: "86400", upsert: false });
      if (error) throw error;
      images.push({ path, media_type: mimeType, hosted_by: "supabase", expires_at: expiresAt, openrouter_generation_id: generationRef || null });
    } catch { failures++; }
  }
  return { images, failures, requested: outputs.length };
}

function isValidImageDataUrl(value: unknown, maxBytes = 5 * 1024 * 1024, allowed = ["image/png", "image/jpeg", "image/webp"]) {
  if (typeof value !== "string") return false;
  const match = value.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i);
  if (!match || !allowed.includes(match[1].toLowerCase()) || match[2].length > Math.ceil(maxBytes * 4 / 3) + 8) return false;
  try {
    const header = atob(match[2].slice(0, 32));
    const bytes = Array.from(header).map((character) => character.charCodeAt(0));
    const mime = match[1].toLowerCase();
    if (mime === "image/png") return bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10";
    if (mime === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    if (mime === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    return false;
  } catch {
    return false;
  }
}

async function getGenerationImages(db: ReturnType<typeof getServiceClient>, generation: any) {
  const outputs = Array.isArray(generation?.output_images) ? generation.output_images : [];
  if (outputs.length) {
    const images = [];
    for (const item of outputs) {
      if (typeof item?.path === "string") {
        const expiry = normalizeExpiry(item.expires_at);
        if (expiry && Date.parse(expiry) <= Date.now()) { images.push({ ...item, url: null, expired: true }); continue; }
        const remaining = expiry ? Math.max(1, Math.floor((Date.parse(expiry) - Date.now()) / 1000)) : 3600;
        const { data, error } = await db.storage.from(BUCKET).createSignedUrl(item.path, Math.min(24 * 60 * 60, remaining));
        images.push({ ...item, url: error ? null : data?.signedUrl || null, expired: false });
      } else if (typeof item?.url === "string") images.push(item);
    }
    return images;
  }
  return await signedImagePaths(db, generation?.storage_paths);
}

async function resolveOwnedImageInput(db: ReturnType<typeof getServiceClient>, userId: string, input: any) {
  if (typeof input?.data_url === "string") {
    if (!isValidImageDataUrl(input.data_url, 5 * 1024 * 1024)) {
      throw Object.assign(new Error("Reference images must be PNG, JPG or WebP files up to 5 MB each."), { status: 400, definitive: true });
    }
    return input.data_url;
  }
  const generationId = String(input?.generation_id || "");
  const index = Number(input?.image_index ?? 0);
  if (!generationId || !Number.isInteger(index) || index < 0 || index > 15) {
    throw Object.assign(new Error("A reference image could not be verified. Re-upload the image and try again."), { status: 400, definitive: true });
  }
  const generation = await loadOwnedGeneration(db, userId, generationId);
  const outputs = Array.isArray(generation.output_images) ? generation.output_images : [];
  const output = outputs[index];
  if (output?.path || output?.url) {
    const expiry = normalizeExpiry(output.expires_at);
    if (expiry && Date.parse(expiry) <= Date.now()) throw Object.assign(new Error("This generated reference has expired. Re-upload your downloaded original."), { status: 410, definitive: true });
    if (output.path) {
      const remaining = expiry ? Math.max(1, Math.floor((Date.parse(expiry) - Date.now()) / 1000)) : 900;
      const { data, error } = await db.storage.from(BUCKET).createSignedUrl(output.path, Math.min(900, remaining));
      if (error || !data?.signedUrl) throw Object.assign(new Error("This generated reference is no longer available. Re-upload your downloaded original."), { status: 410, definitive: true });
      return data.signedUrl;
    }
    return output.url;
  }
  const legacyPath = Array.isArray(generation.storage_paths) ? generation.storage_paths[index] : null;
  if (!legacyPath) throw Object.assign(new Error("This image is no longer available. Re-upload your downloaded original."), { status: 410, definitive: true });
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(legacyPath, 900);
  if (error || !data?.signedUrl) throw Object.assign(new Error("This historical image could not be opened. Re-upload your downloaded original."), { status: 410, definitive: true });
  return data.signedUrl;
}

async function readJsonLimited(req: Request, maxBytes = 12 * 1024 * 1024) {
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw Object.assign(new Error("Image request is too large. Keep combined reference and markup images under 8 MB."), { status: 413, definitive: true });
  }
  if (!req.body) return {};
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw Object.assign(new Error("Image request is too large. Keep combined reference and markup images under 8 MB."), { status: 413, definitive: true });
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw Object.assign(new Error("Image request must contain valid JSON."), { status: 400, definitive: true }); }
}

async function readLimitedBytes(req: Request, maxBytes: number) {
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw Object.assign(new Error("Image upload is too large. Keep combined reference and markup files under 8 MB."), { status: 413, definitive: true });
  }
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw Object.assign(new Error("Image upload is too large. Keep combined reference and markup files under 8 MB."), { status: 413, definitive: true });
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

async function fileToDataUrl(file: File, maxBytes: number, allowed: string[]) {
  if (!file || file.size <= 0 || file.size > maxBytes || !allowed.includes(file.type)) {
    throw Object.assign(new Error("Image files must use an allowed image format and stay within the per-file size limit."), { status: 400, definitive: true });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 32 * 1024;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  const dataUrl = "data:" + file.type + ";base64," + btoa(binary);
  if (!isValidImageDataUrl(dataUrl, maxBytes, allowed)) {
    throw Object.assign(new Error("The uploaded file content does not match its declared image type."), { status: 400, definitive: true });
  }
  return dataUrl;
}

async function readRequestBody(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) return await readJsonLimited(req);
  const bytes = await readLimitedBytes(req, 9 * 1024 * 1024);
  let form: FormData;
  try {
    form = await new Response(bytes, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw Object.assign(new Error("Image upload form data could not be read."), { status: 400, definitive: true });
  }
  const body: Record<string, any> = {};
  const files: Record<string, File> = {};
  for (const [key, value] of form.entries()) {
    if (value instanceof File) files[key] = value;
    else body[key] = value;
  }
  for (const key of ["settings", "input_images", "image_input"]) {
    if (typeof body[key] === "string") {
      try { body[key] = JSON.parse(body[key]); }
      catch { throw Object.assign(new Error("Image request contains invalid structured fields."), { status: 400, definitive: true }); }
    }
  }

  const allowedFileKeys = new Set(["markup_file", "image_file"]);
  let totalBytes = 0;
  if (Array.isArray(body.input_images)) {
    for (const input of body.input_images) {
      const fileKey = String(input?.file_key || "");
      if (!fileKey) continue;
      if (!/^reference_\d{1,2}$/.test(fileKey) || !files[fileKey]) {
        throw Object.assign(new Error("A reference image upload is missing or invalid."), { status: 400, definitive: true });
      }
      allowedFileKeys.add(fileKey);
      totalBytes += files[fileKey].size;
      input.data_url = await fileToDataUrl(files[fileKey], 5 * 1024 * 1024, ["image/png", "image/jpeg", "image/webp"]);
      delete input.file_key;
    }
  }
  if (files.markup_file) {
    allowedFileKeys.add("markup_file");
    totalBytes += files.markup_file.size;
    if (files.markup_file.size > 2 * 1024 * 1024) {
      throw Object.assign(new Error("Markup overlays must be transparent PNG files up to 2 MB."), { status: 413, definitive: true });
    }
    body.markup_data_url = await fileToDataUrl(files.markup_file, 2 * 1024 * 1024, ["image/png"]);
  }
  if (body.image_input?.file_key === "image_file") {
    if (!files.image_file) throw Object.assign(new Error("The image to analyze was not received."), { status: 400, definitive: true });
    allowedFileKeys.add("image_file");
    totalBytes += files.image_file.size;
    body.image_input = { data_url: await fileToDataUrl(files.image_file, 5 * 1024 * 1024, ["image/png", "image/jpeg", "image/webp"]) };
  }
  if (Object.keys(files).some((key) => !allowedFileKeys.has(key))) {
    throw Object.assign(new Error("The request contains an unsupported file field."), { status: 400, definitive: true });
  }
  if (totalBytes > 8 * 1024 * 1024) {
    throw Object.assign(new Error("Combined reference and markup image data must be 8 MB or less."), { status: 413, definitive: true });
  }
  return body;
}

async function getVisionModel(modelId: string) {
  if (!/^[a-z0-9._-]+\/[a-z0-9._:/-]+$/i.test(modelId) || modelId.toLowerCase().endsWith(":free")) {
    throw Object.assign(new Error("Choose a valid image-analysis model."), { status: 400, definitive: true });
  }
  const response = await openRouter("/models?input_modalities=image&output_modalities=text", { method: "GET" });
  const payload = await response.json();
  const model = (Array.isArray(payload?.data) ? payload.data : []).find((item: any) => item.id === modelId);
  const inputs = model?.architecture?.input_modalities || [];
  const outputs = model?.architecture?.output_modalities || [];
  const promptPrice = Number(model?.pricing?.prompt);
  const completionPrice = Number(model?.pricing?.completion);
  const imagePrice = Number(model?.pricing?.image ?? 0);
  const requestPrice = Number(model?.pricing?.request ?? 0);
  if (!model || !inputs.includes("image") || !outputs.includes("text") ||
      !Number.isFinite(promptPrice) || !Number.isFinite(completionPrice) ||
      !Number.isFinite(imagePrice) || !Number.isFinite(requestPrice) ||
      promptPrice < 0 || completionPrice < 0 || imagePrice < 0 || requestPrice < 0 ||
      (promptPrice === 0 && completionPrice === 0 && imagePrice === 0 && requestPrice === 0)) {
    throw Object.assign(new Error("This model does not have verified image-input, text-output and token-pricing capabilities."), { status: 409, definitive: true });
  }
  return model;
}

async function settleAnalysis(db: ReturnType<typeof getServiceClient>, record: any, cost: number, usage: any, generationId: string, startedAt: number) {
  const providerCents = Math.ceil(cost * 100);
  const multiplierValue = await getMultiplier(db);
  const customerCents = Math.max(0, Math.ceil(providerCents * multiplierValue));
  const inputTokens = Math.max(0, Number(usage?.prompt_tokens || record.input_tokens || 0));
  const outputTokens = Math.max(0, Number(usage?.completion_tokens || record.output_tokens || 0));
  const totalTokens = Math.max(0, Number(usage?.total_tokens || inputTokens + outputTokens));
  const { data, error } = await db.rpc("settle_openrouter_usage", {
    p_user_id: record.user_id,
    p_request_id: record.request_id,
    p_reserved_cents: record.reserved_cents,
    p_customer_charge_cents: customerCents,
    p_provider_cost_cents: providerCents,
    p_source: "image_analysis",
    p_model: record.model,
    p_actual_model: record.actual_model || record.model,
    p_input_tokens: inputTokens,
    p_output_tokens: outputTokens,
    p_total_tokens: totalTokens,
    p_latency_ms: Math.max(0, Date.now() - startedAt),
    p_generation_id: generationId || null,
    p_provider_cost_estimated: false,
    p_description: "Image analysis — " + record.model,
    p_cache_miss_tokens: 0,
    p_cache_hit_tokens: 0,
    p_completion_tokens: outputTokens,
  });
  if (error) throw error;
  return { providerCents, customerCents, usage: data };
}
async function getFinalProviderCost(apiKey: string, payload: any) {
  const rawCost = payload?.usage?.cost ?? payload?.usage?.total_cost;
  let cost = rawCost == null ? Number.NaN : Number(rawCost);
  const generationId = String(payload?.id || payload?.generation_id || "");
  if ((!Number.isFinite(cost) || cost <= 0) && generationId) {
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

async function loadOwnedAnalysis(db: ReturnType<typeof getServiceClient>, userId: string, id: string) {
  const { data, error } = await db.from("image_analysis_requests").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Image analysis request not found.");
  return data;
}

async function updateAnalysis(db: ReturnType<typeof getServiceClient>, id: string, values: Record<string, unknown>) {
  const { error } = await db.from("image_analysis_requests")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await getUser(req);
    const db = getServiceClient();
    const url = new URL(req.url);
    const body = req.method === "POST" ? await readRequestBody(req) : {};
    const action = String(body.action || url.searchParams.get("action") || "");

    if (action === "models") {
      const response = await openRouter("/images/models", { method: "GET" });
      const payload = await response.json();
      const pricingResponse = await openRouter("/models?output_modalities=image", { method: "GET" });
      const pricingPayload = await pricingResponse.json();
      const pricingModelsById = new Map((Array.isArray(pricingPayload?.data) ? pricingPayload.data : []).map((model: any) => [model.id, model]));
      const pricingById = new Map((Array.isArray(pricingPayload?.data) ? pricingPayload.data : []).map((model: any) => [model.id, model.pricing || {}]));
      const models = (Array.isArray(payload?.data) ? payload.data : [])
        .filter((model: any) => {
          const pricingModel = pricingModelsById.get(model?.id);
          if (String(model?.id || "").toLowerCase().endsWith(":free") || isExcludedImageModelVariant(model) || isExcludedImageModelVariant(pricingModel)) return false;
          const pricing: any = pricingById.get(model?.id) || {};
          const prompt = Number(pricing.prompt), completion = Number(pricing.completion);
          const image = Number(pricing.image ?? 0), request = Number(pricing.request ?? 0);
          return model?.id && model?.architecture?.output_modalities?.includes("image") &&
            Number.isFinite(prompt) && Number.isFinite(completion) && Number.isFinite(image) && Number.isFinite(request) &&
            prompt >= 0 && completion >= 0 && image >= 0 && request >= 0 &&
            (prompt > 0 || completion > 0 || image > 0 || request > 0);
        })
        .map((model: any) => ({
          id: model.id,
          name: model.name || model.id,
          description: model.description || "",
          architecture: model.architecture || {},
          supported_parameters: model.supported_parameters || {},
          pricing: pricingById.get(model.id) || {},
          supports_streaming: model.supports_streaming === true,
          endpoints: model.endpoints || "",
        }));
      return json({ models, multiplier: await getMultiplier(db) });
    }

    if (action === "vision_models") {
      const response = await openRouter("/models?input_modalities=image&output_modalities=text", { method: "GET" });
      const payload = await response.json();
      const models = (Array.isArray(payload?.data) ? payload.data : [])
        .filter((model: any) => {
          if (String(model?.id || "").toLowerCase().endsWith(":free") || isExcludedImageModelVariant(model)) return false;
          const input = model?.architecture?.input_modalities || [];
          const output = model?.architecture?.output_modalities || [];
          const promptPrice = Number(model?.pricing?.prompt);
          const completionPrice = Number(model?.pricing?.completion);
          const imagePrice = Number(model?.pricing?.image ?? 0);
          const requestPrice = Number(model?.pricing?.request ?? 0);
          return model?.id && input.includes("image") && output.includes("text") &&
            Number.isFinite(promptPrice) && Number.isFinite(completionPrice) &&
            Number.isFinite(imagePrice) && Number.isFinite(requestPrice) &&
            promptPrice >= 0 && completionPrice >= 0 && imagePrice >= 0 && requestPrice >= 0 &&
            (promptPrice > 0 || completionPrice > 0 || imagePrice > 0 || requestPrice > 0);
        })
        .map((model: any) => ({
          id: model.id,
          name: model.name || model.id,
          description: model.description || "",
          context_length: model.context_length || null,
          pricing: { prompt: model.pricing.prompt, completion: model.pricing.completion, image: model.pricing.image ?? "0", request: model.pricing.request ?? "0" },
        }));
      return json({ models });
    }

    if (action === "endpoints") {
      const modelId = String(body.model || "").trim();
      const model = await getModel(modelId);
      const endpoints = await getEndpoints(modelId);
      const endpointsWithLimits = endpoints.map((item: any) => ({
        ...item,
        max_inline_image_bytes: getInlineImageLimit([item], item.provider_slug),
      }));
      return json({
        model: {
          id: model.id,
          name: model.name || model.id,
          architecture: model.architecture || {},
          supported_parameters: model.supported_parameters || {},
          supports_streaming: model.supports_streaming === true,
        },
        endpoints: endpointsWithLimits,
      });
    }

    if (action === "list") {
      const { data, error } = await db.from("image_generations")
        .select("id,request_id,model,actual_model,provider_slug,prompt,settings,storage_paths,output_images,status,estimated_provider_cost_cents,provider_cost_cents,customer_charge_cents,output_count,error_message,created_at,completed_at")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(60);
      if (error) throw error;
      const visibleGenerations = (data || []).filter((item: any) => item.settings?.hidden_from_history !== true);
      const generations = await Promise.all(visibleGenerations.map(async (item: any) => ({
        ...item,
        images: await getGenerationImages(db, item),
      })));
      return json({ generations });
    }

    if (action === "reconcile") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (!["submitting", "completed_settlement_pending", "submission_unknown"].includes(generation.status)) {
        return json({ error: "This image does not need billing reconciliation." }, 409);
      }
      if (!generation.openrouter_generation_id) {
        if (generation.status === "submitting") {
          await updateGeneration(db, generation.id, {
            status: "submission_unknown",
            error_message: "The Edge Function did not save an OpenRouter generation reference. The outcome is uncertain; reserved credits remain held and this request will not be resubmitted automatically.",
          });
        }
        return json({ error: "OpenRouter has not supplied a generation reference yet. The reservation remains protected; do not resubmit this request automatically." }, 409);
      }
      const { cost, generationId } = await getFinalProviderCost(getOpenRouterKey(), { id: generation.openrouter_generation_id });
      if (!Number.isFinite(cost) || cost <= 0) {
        return json({ error: "OpenRouter has not returned a verified positive image cost yet. Reserved credits remain held safely." }, 409);
      }
      const multiplierValue = await getMultiplier(db);
      try {
        await settleImage(db, generation, cost, multiplierValue, new Date(generation.created_at).getTime(), generationId);
      } catch {
        return json({ error: "Final usage is available, but settlement is still pending. Reserved credits remain held safely." }, 202);
      }
      const providerCents = Math.ceil(cost * 100);
      const customerCents = Math.ceil(providerCents * multiplierValue);
      const outputImages = Array.isArray(generation.output_images) ? generation.output_images : [];
      const hasLegacyOutput = Array.isArray(generation.storage_paths) && generation.storage_paths.length > 0;
      await updateGeneration(db, generation.id, {
        provider_cost_cents: providerCents,
        customer_charge_cents: customerCents,
        status: outputImages.length || hasLegacyOutput ? "completed" : "completed_output_unavailable",
        error_message: outputImages.length || hasLegacyOutput ? null : "OpenRouter completed and billed this request, but did not return a usable temporary image URL. No image copy was saved and this request will not be resubmitted.",
        completed_at: new Date().toISOString(),
      });
      const fresh = await loadOwnedGeneration(db, user.id, generation.id);
      return json({ generation: { ...fresh, images: await getGenerationImages(db, fresh) } });
    }

    if (action === "delete") {
      const generation = await loadOwnedGeneration(db, user.id, String(body.id || ""));
      if (generation.status === "completed_settlement_pending") {
        // A pending billing record must remain intact so its reservation can still be reconciled.
        // Only remove this user's generated output objects; never delete the billing row or inputs.
        const outputPaths: string[] = Array.isArray(generation.output_images)
          ? generation.output_images
            .map((item: { path?: unknown } | null) => item?.path)
            .filter((path: unknown): path is string =>
              typeof path === "string" &&
              (path.startsWith(`${user.id}/generated-images/image-studio/`) || path.startsWith(`${user.id}/image-studio/`))
            )
          : [];
        if (outputPaths.length) {
          const { error: storageError } = await db.storage.from(BUCKET).remove([...new Set(outputPaths)]);
          if (storageError) throw storageError;
        }
        const retainedSettings = generation.settings && typeof generation.settings === "object" && !Array.isArray(generation.settings)
          ? generation.settings
          : {};
        await updateGeneration(db, generation.id, {
          output_images: [],
          output_count: 0,
          settings: { ...retainedSettings, hidden_from_history: true },
        });
        return json({ ok: true, output_removed: true, hidden_from_history: true });
      }
      if (!["completed", "completed_output_unavailable", "failed"].includes(generation.status)) {
        return json({ error: "Only finished generations can be removed from history." }, 409);
      }
      // Remove only this user's Image Studio outputs and legacy Image Studio inputs.
      const inputPaths = Array.isArray(generation.settings?.input_storage_paths) ? generation.settings.input_storage_paths : [];
      const markupPath = typeof generation.settings?.markup_storage_path === "string" ? [generation.settings.markup_storage_path] : [];
      const outputPaths = Array.isArray(generation.output_images) ? generation.output_images.map((item: any) => item?.path).filter((path: any) => typeof path === "string") : [];
      const paths = [...new Set([...(generation.storage_paths || []), ...inputPaths, ...markupPath, ...outputPaths].filter((path: any) =>
        typeof path === "string" && (path.startsWith(`${user.id}/image-studio/`) || path.startsWith(`${user.id}/generated-images/image-studio/`))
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

      const suppliedRequestId = String(body.request_id || "").trim();
      const requestId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedRequestId)
        ? suppliedRequestId : crypto.randomUUID();
      const { data: existingRequest, error: existingRequestError } = await db.from("image_generations")
        .select("*").eq("request_id", requestId).maybeSingle();
      if (existingRequestError) throw existingRequestError;
      if (existingRequest) {
        if (existingRequest.user_id !== user.id) return json({ error: "This request identifier is already in use." }, 409);
        return json({ generation: { ...existingRequest, images: await getGenerationImages(db, existingRequest) } });
      }

      const model = await getModel(modelId);
      const endpoints = await getEndpoints(modelId);
      const requestedProvider = String(body.provider_slug || "").trim();
      const requestedTool = String(body.settings?.tool || "text-to-image").trim();
      const workflowRequiresReference = IMAGE_WORKFLOW_CAPABILITIES[requestedTool]?.requiresReference === true;
      const endpoint = requestedProvider
        ? endpoints.find((item: any) => item.provider_slug === requestedProvider)
        : workflowRequiresReference
          ? endpoints.find((item: any) => item.supported_parameters?.input_references?.type === "range") || endpoints[0]
          : endpoints[0];
      if (!endpoint) return json({ error: "The selected provider is no longer available for this model. Refresh its provider list." }, 409);

      const verifiedCapabilities = getVerifiedImageCapabilities(model, requestedProvider || workflowRequiresReference ? endpoint : null);
      const supported = verifiedCapabilities.parameters;
      const settings = body.settings && typeof body.settings === "object" ? body.settings : {};
      const workflow = String(settings.workflow || "create");
      const tool = String(settings.tool || "text-to-image");
      const workflowCapability = IMAGE_WORKFLOW_CAPABILITIES[tool];
      if (!workflowCapability || workflowCapability.workspace !== workflow) {
        return json({ error: "This image tool is not available in the selected workspace." }, 400);
      }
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

      const inputImages = Array.isArray(body.input_images) ? body.input_images : [];
      if (inputImages.length > 16) return json({ error: "A maximum of 16 reference images can be submitted." }, 400);
      const inputDescriptor = supported.input_references;
      const maxReferences = inputDescriptor?.type === "range" ? Math.min(16, Number(inputDescriptor.max)) : 0;
      const minReferences = inputDescriptor?.type === "range" ? Number(inputDescriptor.min || 0) : 0;
      if (inputImages.length < minReferences || inputImages.length > maxReferences) {
        return json({ error: inputImages.length ? "This model does not support that number of reference images." : "This model requires reference images. Add the required image(s) first." }, 400);
      }
      if (workflowCapability.requiresReference && inputImages.length === 0) {
        return json({ error: "This editing workflow requires at least one reference image." }, 400);
      }
      const supportsMarkup = supported.markup?.type === "boolean";
      const markupDataUrl = typeof body.markup_data_url === "string" ? body.markup_data_url : "";
      if (markupDataUrl && (!supportsMarkup || inputImages.length === 0 || !isValidImageDataUrl(markupDataUrl, 2 * 1024 * 1024, ["image/png"]))) {
        return json({ error: "Markup requires a supported editing model, a reference image and a transparent PNG overlay up to 2 MB." }, 400);
      }
      let totalReferenceBytes = markupDataUrl ? Math.ceil(markupDataUrl.length * 3 / 4) : 0;
      const referenceUrls = [];
      for (const input of inputImages) {
        if (typeof input?.data_url === "string") {
          if (!isValidImageDataUrl(input.data_url, 5 * 1024 * 1024)) {
            return json({ error: "Reference images must be PNG, JPG or WebP files up to 5 MB each." }, 400);
          }
          totalReferenceBytes += Math.ceil(input.data_url.length * 3 / 4);
        }
        referenceUrls.push(await resolveOwnedImageInput(db, user.id, input));
      }
      const maxInlineImageBytes = getInlineImageLimit(endpoints, requestedProvider);
      if (totalReferenceBytes > maxInlineImageBytes) {
        const limitMb = (maxInlineImageBytes / (1024 * 1024)).toFixed(1);
        return json({ error: `Combined reference and markup image data must be ${limitMb} MB or less for this routing option.` }, 413);
      }
      if (referenceUrls.length) {
        requestPayload.input_references = referenceUrls.map((url: string) => ({ type: "image_url", image_url: { url } }));
      }
      if (markupDataUrl) {
        requestPayload.markup = { type: "image_url", image_url: { url: markupDataUrl } };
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

      // Reference and markup bytes remain request-scoped memory only; no HUDBY image files are created.
      const initialSettings = {
        ...Object.fromEntries(Object.entries(requestPayload).filter(([key]) => !["model", "prompt", "input_references", "markup", "provider", "user"].includes(key))),
        provider_options: settings.provider_options || {},
        routing: settings.routing || {},
        workflow: String(settings.workflow || "create").slice(0, 32),
        tool: String(settings.tool || "text-to-image").slice(0, 64),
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
        const { data: duplicate } = await db.from("image_generations").select("*").eq("request_id", requestId).maybeSingle();
        if (duplicate) {
          if (duplicate.user_id !== user.id) return json({ error: "This request identifier is already in use." }, 409);
          return json({ generation: { ...duplicate, images: await getGenerationImages(db, duplicate) } });
        }
        await releaseReservation(db, user.id, requestId);
        throw insertError;
      }

      const startedAt = Date.now();
      try {
        const response = await openRouter("/images", {
          method: "POST",
          body: JSON.stringify(requestPayload),
          signal: AbortSignal.timeout(120_000),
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
        const persistedOutput = await persistOutputImages(db, user.id, generationId, imagePayload, String(requestPayload.output_format || "png"));
        const outputImages = persistedOutput.images;
        const { cost: providerCost, generationId: openrouterGenerationId } = await getFinalProviderCost(getOpenRouterKey(), imagePayload);
        const actualModel = String(imagePayload?.model || modelId);
        const generation = await loadOwnedGeneration(db, user.id, generationId);
        const missingUrlMessage = persistedOutput.failures
          ? "OpenRouter returned image output, but HUDBY could not safely store it. Provider usage will still be reconciled."
          : "OpenRouter completed the request but did not return a supported image output.";

        if (!Number.isFinite(providerCost) || providerCost <= 0) {
          await updateGeneration(db, generationId, {
            actual_model: actualModel,
            output_images: outputImages,
            output_count: outputImages.length,
            openrouter_generation_id: openrouterGenerationId || null,
            status: "completed_settlement_pending",
            error_message: outputImages.length ? "The image is ready, but OpenRouter usage is not yet verifiable. Reserved credits remain held while billing is reconciled." : missingUrlMessage + " Billing reconciliation is also pending.",
          });
          return json({
            generation: {
              id: generationId, model: modelId, actual_model: actualModel, prompt,
              status: "completed_settlement_pending", images: await getGenerationImages(db, { output_images: outputImages }),
              error_message: outputImages.length ? "Billing reconciliation is pending." : missingUrlMessage,
            },
          }, 202);
        }

        const multiplierValue = await getMultiplier(db);
        try {
          await settleImage(db, { ...generation, actual_model: actualModel }, providerCost, multiplierValue, startedAt, openrouterGenerationId);
        } catch {
          await updateGeneration(db, generationId, {
            actual_model: actualModel,
            output_images: outputImages,
            output_count: outputImages.length,
            openrouter_generation_id: openrouterGenerationId || null,
            status: "completed_settlement_pending",
            error_message: "The image response was received, but credit settlement is pending. Reserved credits remain held while billing is reconciled.",
          });
          return json({
            generation: {
              id: generationId, model: modelId, actual_model: actualModel, prompt,
              status: "completed_settlement_pending", images: await getGenerationImages(db, { output_images: outputImages }),
              error_message: "Billing reconciliation is pending.",
            },
          }, 202);
        }

        const status = outputImages.length ? "completed" : "completed_output_unavailable";
        const outputError = outputImages.length
          ? (persistedOutput.failures > 0 || outputImages.length < outputs.length ? "Some requested outputs could not be stored. Download available images before their 24-hour expiry." : null)
          : missingUrlMessage;
        await updateGeneration(db, generationId, {
          actual_model: actualModel,
          output_images: outputImages,
          output_count: outputImages.length,
          provider_cost_cents: Math.ceil(providerCost * 100),
          customer_charge_cents: Math.ceil(Math.ceil(providerCost * 100) * multiplierValue),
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
            images: await getGenerationImages(db, fresh),
          },
        });
      } catch (error) {
        const status = Number((error as any)?.status || 0);
        if ((error as any)?.definitive && status >= 400) {
          await releaseReservation(db, user.id, requestId);
          await updateGeneration(db, generationId, {
            status: "failed",
            error_message: safeError(error, "OpenRouter rejected the image request."),
            completed_at: new Date().toISOString(),
          });
        } else {
          await updateGeneration(db, generationId, {
            status: "submission_unknown",
            error_message: "The submission outcome is uncertain. Credits remain reserved and HUDBY will not automatically submit a duplicate.",
          });
          (error as any).code = "submission_unknown";
        }
        throw error;
      }
    }

    if (action === "analysis_lookup") {
      const requestId = String(body.request_id || "");
      if (!requestId) return json({ error: "Analysis request reference is required." }, 400);
      const { data, error } = await db.from("image_analysis_requests")
        .select("*").eq("request_id", requestId).eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "No analysis request was found for this reference." }, 404);
      return json({ analysis: data });
    }

    if (action === "analysis_reconcile") {
      const record = await loadOwnedAnalysis(db, user.id, String(body.id || ""));
      if (record.status !== "completed_settlement_pending" || !record.openrouter_generation_id) {
        return json({ error: "This analysis does not have a reconciliable provider usage reference yet." }, 409);
      }
      const { cost, generationId } = await getFinalProviderCost(getOpenRouterKey(), { id: record.openrouter_generation_id });
      if (!Number.isFinite(cost) || cost <= 0) {
        return json({ error: "OpenRouter has not returned a verified positive analysis cost yet. Reserved credits remain held safely." }, 409);
      }
      try {
        const settled = await settleAnalysis(db, record, cost, {
          prompt_tokens: record.input_tokens,
          completion_tokens: record.output_tokens,
          total_tokens: record.total_tokens,
        }, generationId, new Date(record.created_at).getTime());
        await updateAnalysis(db, record.id, {
          status: "completed",
          provider_cost_cents: settled.providerCents,
          customer_charge_cents: settled.customerCents,
          completed_at: new Date().toISOString(),
          error_message: null,
        });
      } catch {
        return json({ error: "Analysis usage is available, but credit settlement is still pending. Reserved credits remain held." }, 202);
      }
      return json({ analysis: await loadOwnedAnalysis(db, user.id, record.id) });
    }

    if (action === "analyze") {
      const modelId = String(body.model || "").trim();
      const analysisType = String(body.analysis_type || "understanding");
      const requestPrompt = String(body.prompt || "").trim().slice(0, 3000);
      const allowedTypes = ["understanding", "description", "ocr", "analyzer"];
      if (!allowedTypes.includes(analysisType)) return json({ error: "Choose a supported image-analysis workflow." }, 400);
      const suppliedRequestId = String(body.request_id || "").trim();
      const requestId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedRequestId)
        ? suppliedRequestId : crypto.randomUUID();
      const { data: existing, error: existingError } = await db.from("image_analysis_requests")
        .select("*").eq("request_id", requestId).maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        if (existing.user_id !== user.id) return json({ error: "This analysis request identifier is already in use." }, 409);
        if (existing.status === "submission_unknown") {
          return json({ error: "The previous analysis submission has an uncertain outcome. It will not be submitted again automatically.", code: "submission_unknown", analysis: existing }, 409);
        }
        return json({ analysis: existing });
      }

      const model = await getVisionModel(modelId);
      const imageInput = body.image_input;
      if (!imageInput || (typeof imageInput.data_url !== "string" && typeof imageInput.generation_id !== "string")) {
        return json({ error: "Add an image to analyze first." }, 400);
      }
      const imageUrl = await resolveOwnedImageInput(db, user.id, imageInput);
      const promptByType: Record<string, string> = {
        understanding: "Study the image carefully and answer the user's question with specific visual evidence.",
        description: "Write a detailed, accurate description of the image, including the main subject, scene, composition, visible details and style.",
        ocr: "Extract all visible text exactly as written. Preserve line breaks and reading order. Do not invent text that is unclear.",
        analyzer: "Analyze the image in structured sections: subject, objects, composition, camera perspective, lighting, color palette, materials, textures, visual style, mood and notable details. Clearly distinguish visible facts from reasonable interpretation.",
      };
      const systemPrompt = promptByType[analysisType];
      const userPrompt = analysisType === "understanding"
        ? (requestPrompt || "What is shown in this image?")
        : requestPrompt
          ? systemPrompt + "\n\nAdditional focus: " + requestPrompt
          : systemPrompt;

      const pricing = model.pricing || {};
      const promptPrice = Number(pricing.prompt);
      const completionPrice = Number(pricing.completion);
      const priceMultiplier = await getMultiplier(db);
      const imagePrice = Number(pricing.image ?? 0);
      const requestPrice = Number(pricing.request ?? 0);
      const estimatedProviderCost = (32_000 * promptPrice) + (2_000 * completionPrice) + imagePrice + requestPrice;
      const reservedCents = Math.max(1, Math.ceil(estimatedProviderCost * 100 * priceMultiplier * 1.25));
      const { data: reservation, error: reserveError } = await db.rpc("reserve_openrouter_credits", {
        p_user_id: user.id,
        p_request_id: requestId,
        p_reserved_cents: reservedCents,
      });
      if (reserveError) throw reserveError;
      if (reservation?.reserved !== true) {
        return json({ error: "There are not enough available Hudby Credits to reserve this image-analysis request. No analysis was submitted.", code: "insufficient_credits" }, 402);
      }

      const { data: inserted, error: insertError } = await db.from("image_analysis_requests").insert({
        user_id: user.id,
        request_id: requestId,
        model: modelId,
        prompt: userPrompt,
        analysis_type: analysisType,
        reserved_cents: reservedCents,
        status: "submitting",
      }).select("*").single();
      if (insertError) {
        const { data: duplicate } = await db.from("image_analysis_requests").select("*").eq("request_id", requestId).maybeSingle();
        if (duplicate) {
          if (duplicate.user_id !== user.id) return json({ error: "This analysis request identifier is already in use." }, 409);
          return json({ analysis: duplicate });
        }
        await releaseReservation(db, user.id, requestId);
        throw insertError;
      }

      const startedAt = Date.now();
      try {
        const response = await openRouter("/chat/completions", {
          method: "POST",
          body: JSON.stringify({
            model: modelId,
            stream: false,
            max_tokens: 2000,
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: [
                  { type: "text", text: userPrompt },
                  { type: "image_url", image_url: { url: imageUrl } },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(90_000),
        });
        const payload = await response.json();
        const messageContent = payload?.choices?.[0]?.message?.content;
        const resultText = typeof messageContent === "string"
          ? messageContent
          : Array.isArray(messageContent)
            ? messageContent.map((part: any) => typeof part?.text === "string" ? part.text : "").filter(Boolean).join("\n")
            : "";
        if (!resultText.trim()) throw Object.assign(new Error("The selected vision model returned no readable analysis."), { status: 502, definitive: false });
        const usage = payload?.usage || {};
        const generationId = String(payload?.id || payload?.generation_id || "");
        const actualModel = String(payload?.model || modelId);
        const providerUsage = await getFinalProviderCost(getOpenRouterKey(), payload);
        const cost = providerUsage.cost;
        const tokenValues = {
          input_tokens: Math.max(0, Number(usage.prompt_tokens || 0)),
          output_tokens: Math.max(0, Number(usage.completion_tokens || 0)),
          total_tokens: Math.max(0, Number(usage.total_tokens || 0)),
        };
        await updateAnalysis(db, inserted.id, {
          actual_model: actualModel,
          result: resultText,
          input_tokens: tokenValues.input_tokens,
          output_tokens: tokenValues.output_tokens,
          total_tokens: tokenValues.total_tokens,
          openrouter_generation_id: providerUsage.generationId || generationId || null,
        });
        if (!Number.isFinite(cost) || cost < 0) {
          await updateAnalysis(db, inserted.id, {
            status: "completed_settlement_pending",
            error_message: "Analysis is ready, but OpenRouter has not returned verifiable token usage cost. Reserved credits remain held while billing is reconciled.",
          });
          return json({ analysis: { ...inserted, ...tokenValues, actual_model: actualModel, result: resultText, status: "completed_settlement_pending", openrouter_generation_id: providerUsage.generationId || generationId || null } }, 202);
        }
        try {
          const settled = await settleAnalysis(db, { ...inserted, actual_model: actualModel, ...tokenValues }, cost, usage, providerUsage.generationId || generationId, startedAt);
          await updateAnalysis(db, inserted.id, {
            status: "completed",
            provider_cost_cents: settled.providerCents,
            customer_charge_cents: settled.customerCents,
            completed_at: new Date().toISOString(),
            error_message: null,
          });
        } catch {
          await updateAnalysis(db, inserted.id, {
            status: "completed_settlement_pending",
            error_message: "Analysis is ready, but credit settlement is pending. Reserved credits remain held while billing is reconciled.",
          });
          return json({ analysis: { ...inserted, ...tokenValues, actual_model: actualModel, result: resultText, status: "completed_settlement_pending" } }, 202);
        }
        return json({ analysis: await loadOwnedAnalysis(db, user.id, inserted.id) });
      } catch (error) {
        const providerStatus = Number((error as any)?.status || 0);
        if ((error as any)?.definitive && providerStatus >= 400 && providerStatus !== 408) {
          await releaseReservation(db, user.id, requestId);
          await updateAnalysis(db, inserted.id, {
            status: "failed",
            error_message: safeError(error, "OpenRouter rejected the image-analysis request."),
            completed_at: new Date().toISOString(),
          });
        } else {
          await updateAnalysis(db, inserted.id, {
            status: "submission_unknown",
            error_message: "The analysis submission outcome is uncertain. Reserved credits remain held and HUDBY will not automatically submit a duplicate.",
          });
          (error as any).code = "submission_unknown";
        }
        throw error;
      }
    }

    return json({ error: "Unknown image action." }, 400);
  } catch (error) {
    const message = safeError(error, "Image request failed.");
    const status = Number((error as any)?.status || 0);
    console.error("[imageStudio]", message);
    return json({ error: message, ...((error as any)?.code ? { code: (error as any).code } : {}) }, status >= 400 && status < 500 ? status : 500);
  }
});
