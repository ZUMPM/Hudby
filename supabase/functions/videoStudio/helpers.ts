const VIDEO_BUCKET = "video-studio";
const VIDEO_BUCKET_MAX_BYTES = 100 * 1024 * 1024;
const VIDEO_BUCKET_MIME_TYPES = ["video/mp4"];

export const VIDEO_OUTPUT_TTL_MS = 24 * 60 * 60 * 1000;

function isExcludedVideoModelVariant(model: any) {
  const id = String(model?.id || "").trim().toLowerCase();
  const name = String(model?.name || "").trim().toLowerCase();
  return /\(tee\)\s*$/i.test(id) || /\(tee\)\s*$/i.test(name) || /preview/i.test(id + " " + name);
}

function getVideoOutputBaseTimestamp(generation: any): number {
  if (!generation || generation.mode === "analysis") return Number.NaN;
  const settings = generation.settings && typeof generation.settings === "object" ? generation.settings : {};
  const explicitAvailableAt = Date.parse(String(settings.output_available_at || ""));
  if (Number.isFinite(explicitAvailableAt)) return explicitAvailableAt;

  const legacyOutputTimes = [settings.output_archived_at, generation.completed_at]
    .map((value) => Date.parse(String(value || "")))
    .filter(Number.isFinite);
  if (legacyOutputTimes.length) return Math.min(...legacyOutputTimes);

  const recordedExpiry = Date.parse(String(settings.expires_at || ""));
  if (Number.isFinite(recordedExpiry)) return recordedExpiry - VIDEO_OUTPUT_TTL_MS;

  const createdAt = Date.parse(String(generation.created_at || ""));
  return Number.isFinite(createdAt) ? createdAt : Number.NaN;
}

export function getVideoOutputExpiry(generation: any): string | null {
  const availableAt = getVideoOutputBaseTimestamp(generation);
  return Number.isFinite(availableAt) ? new Date(availableAt + VIDEO_OUTPUT_TTL_MS).toISOString() : null;
}

export function getVideoOutputAvailabilityTimestamp(generation: any, now = Date.now()): string {
  const settings = generation?.settings && typeof generation.settings === "object" ? generation.settings : {};
  const explicitAvailableAt = Date.parse(String(settings.output_available_at || ""));
  if (Number.isFinite(explicitAvailableAt)) return new Date(explicitAvailableAt).toISOString();

  const legacyOutputTimes = [settings.output_archived_at, generation?.completed_at]
    .map((value) => Date.parse(String(value || "")))
    .filter(Number.isFinite);
  if (legacyOutputTimes.length) return new Date(Math.min(...legacyOutputTimes)).toISOString();

  const recordedExpiry = Date.parse(String(settings.expires_at || ""));
  if (Number.isFinite(recordedExpiry)) return new Date(recordedExpiry - VIDEO_OUTPUT_TTL_MS).toISOString();

  // Called only after the provider confirms completion: never start a new output's
  // retention clock at generation creation when completion metadata is not written yet.
  return new Date(now).toISOString();
}

const VERIFIED_VIDEO_SOURCE_DURATION_LIMITS: Record<string, number> = {
  "x-ai/grok-imagine-video": 8.7,
};

const VERIFIED_VIDEO_REFERENCE_LIMITS: Record<string, number> = {
  "alibaba/happywan": 50,
  "alibaba/happywan-prime": 50,
  "bytedance/seedance-2.5": 50,
  "black-forest-labs/flux-3-1-video": 8,
  "x-ai/grok-imagine-video": 7,
};

const VERIFIED_VIDEO_WORKFLOWS: Record<string, any> = {
  "black-forest-labs/flux-video-edit": { pool: "editing", capabilities: ["video_to_video", "ai_video_editor", "video_effects", "style_transfer"], requires: "video", max_input_bytes: 50 * 1024 * 1024, max_duration_seconds: 15 },
  "runway/aleph-2": { pool: "editing", capabilities: ["video_to_video", "ai_video_editor", "video_effects", "style_transfer"], requires: "video" },
  "black-forest-labs/flux-video-upscale": { pool: "upscale", capabilities: ["video_upscaling"], requires: "video" },
  "heygen/avatar-iv": { pool: "avatar", capabilities: ["talking_photo", "lip_sync", "video_presenter"], requires: "image", requires_audio_reference: true },
  "google/gemini-omni-1.1-flash": { pool: "continuation", capabilities: ["video_extension"], requires: "video", supports_previous_job_id: true },
};

let catalogCache: { expiresAt: number; value: any } | null = null;

export function resetVideoStudioCatalogCache() {
  catalogCache = null;
}

function getModalities(model: any, kind: "input" | "output") {
  const key = kind === "input" ? "input_modalities" : "output_modalities";
  const architectureValue = model?.architecture?.[key];
  const directValue = model?.[key];
  const values = [
    ...(Array.isArray(architectureValue) ? architectureValue : []),
    ...(Array.isArray(directValue) ? directValue : []),
  ];
  return [...new Set(values.map((item: any) =>
    String(typeof item === "string" ? item : item?.type || "").toLowerCase()
  ).filter(Boolean))];
}

function getVideoDescriptors(model: any, metadata: any, kind: "input" | "output") {
  const key = `${kind}_modalities`;
  const direct = model?.[key];
  const architecture = metadata?.architecture?.[key];
  const fallback = Array.isArray(architecture) && architecture.length ? architecture : metadata?.[key];
  if (!Array.isArray(direct) || !direct.length) return Array.isArray(fallback) ? fallback : [];
  if (!Array.isArray(fallback) || !fallback.length) return direct;
  // Keep the dedicated video catalogue's modality set, but enrich string-only
  // entries with typed descriptors from the general catalogue when available.
  return direct.map((item: any) => {
    const type = typeof item === "string" ? item : item?.type;
    const fallbackItem = fallback.find((candidate: any) => (typeof candidate === "string" ? candidate : candidate?.type) === type);
    if (!fallbackItem || typeof fallbackItem === "string") return item;
    if (typeof item === "string") return fallbackItem;
    return { ...fallbackItem, ...item, supported_parameters: item?.supported_parameters || fallbackItem?.supported_parameters };
  });
}

function getVideoProviderSlug(modelId: string) {
  const id = String(modelId || "").toLowerCase();
  if (id.startsWith("heygen/")) return "heygen";
  if (id.startsWith("google/veo-")) return "google-vertex";
  if (id.startsWith("bytedance/seedance-")) return "seed";
  if (id.startsWith("alibaba/")) return "alibaba";
  if (id.startsWith("black-forest-labs/")) return "black-forest-labs";
  if (id.startsWith("minimax/")) return "minimax";
  if (id.startsWith("runway/")) return "runway";
  return null;
}

export function sanitizeVideoProviderOptions(model: any, supplied: unknown) {
  if (supplied === undefined || supplied === null) return {};
  if (typeof supplied !== "object" || Array.isArray(supplied)) {
    throw new Error("Advanced provider options must be a JSON object.");
  }
  const allowed = new Set(Array.isArray(model?.hudby_allowed_passthrough_parameters)
    ? model.hudby_allowed_passthrough_parameters
    : Array.isArray(model?.allowed_passthrough_parameters) ? model.allowed_passthrough_parameters : []);
  const options = supplied as Record<string, unknown>;
  const unsupported = Object.keys(options).filter((key) => !allowed.has(key) || ["__proto__", "prototype", "constructor"].includes(key));
  if (unsupported.length) {
    throw new Error(`This model does not support these provider options: ${unsupported.join(", ")}.`);
  }
  let serialized = "";
  try { serialized = JSON.stringify(options); } catch { throw new Error("Advanced provider options must contain valid JSON values."); }
  if (!serialized || serialized.length > 8000) throw new Error("Advanced provider options must be smaller than 8 KB.");
  return JSON.parse(serialized);
}

export function buildAvatarVideoPayload(
  modelId: string, prompt: string,
  portrait: { type: string; image_url?: { url: string } } | null,
  audio: { type: string; audio_url?: { url: string } } | null,
) {
  if (!modelId || portrait?.type !== "image_url" || !portrait.image_url?.url?.startsWith("https://") ||
    audio?.type !== "audio_url" || !audio.audio_url?.url?.startsWith("https://")) {
    throw new Error("Avatar generation requires a verified HTTPS portrait and audio reference.");
  }
  return {
    model: modelId,
    ...(prompt ? { prompt } : {}),
    input_references: [portrait, audio],
  };
}

export function buildVideoProviderOptions(model: any, options: Record<string, unknown>) {
  const providerSlugValue = model?.hudby_provider_slug || getVideoProviderSlug(model?.id || "");
  if (typeof providerSlugValue !== "string" || !providerSlugValue) return null;
  const providerSlug = providerSlugValue;
  // Google Veo is the only documented video provider that wraps passthrough values in parameters.
  const values = providerSlug === "google-vertex" ? { parameters: options } : options;
  return { options: { [providerSlug]: values } };
}

function centsFromSku(key: string, value: number) {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  return Math.max(1, Math.ceil(normalized.startsWith("cents") ? value : value * 100));
}
export function getPerSecondRateCents(model: any) {
  const entries = Object.entries(model?.pricing_skus || {}).map(([key, raw]) => ({
    key, normalized: key.toLowerCase().replace(/[^a-z0-9]/g, ""), value: Number(raw),
  })).filter((item) => Number.isFinite(item.value) && item.value > 0 &&
    (item.normalized.includes("pervideosecond") || item.normalized.includes("durationseconds") ||
     item.normalized.includes("videooutputsecond") || item.normalized.includes("persecond")) &&
    !item.normalized.includes("input") && !item.normalized.includes("megapixel"));
  if (entries.length !== 1) return null;
  return centsFromSku(entries[0].key, entries[0].value);
}
export function getUpscaleRates(model: any) {
  const entries = Object.entries(model?.pricing_skus || {}).map(([key, raw]) => ({
    key, normalized: key.toLowerCase().replace(/[^a-z0-9]/g, ""), value: Number(raw),
  })).filter((item) => Number.isFinite(item.value) && item.value > 0 &&
    item.normalized.includes("megapixel") && item.normalized.includes("second"));
  const rates: Record<string, number> = {};
  for (const mode of ["precise", "creative"]) {
    const matches = entries.filter((item) => item.normalized.includes(mode));
    if (matches.length === 1) rates[mode] = centsFromSku(matches[0].key, matches[0].value);
  }
  if (!Object.keys(rates).length && entries.length === 1) rates.precise = centsFromSku(entries[0].key, entries[0].value);
  return rates;
}
export function analysisReservationCents(model: any) {
  const promptRate = Number(model?.pricing?.prompt);
  const completionRate = Number(model?.pricing?.completion);
  const context = Number(model?.context_length);
  if (!Number.isFinite(promptRate) || promptRate < 0 || !Number.isFinite(completionRate) || completionRate < 0 ||
      !Number.isFinite(context) || context < 4096) return null;
  const outputTokens = 2048;
  const inputTokens = Math.max(1024, Math.min(100000, context - outputTokens));
  const dollars = promptRate * inputTokens + completionRate * outputTokens;
  if (!Number.isFinite(dollars) || dollars <= 0) return null;
  return Math.max(1, Math.ceil(dollars * 100));
}

export async function getVideoStudioCatalog(
  openRouter: (path: string, init?: RequestInit) => Promise<Response>,
  getModelPricingOptions: (model: any) => any[],
  failedModels: Set<string>,
) {
  if (catalogCache && catalogCache.expiresAt > Date.now()) return catalogCache.value;
  const [videoResponse, outputResponse, analysisResponse] = await Promise.all([
    openRouter("/videos/models", { method: "GET" }),
    openRouter("/models?output_modalities=video", { method: "GET" }),
    openRouter("/models?input_modalities=video&output_modalities=text", { method: "GET" }),
  ]);
  const [videoPayload, outputPayload, analysisPayload] = await Promise.all([
    videoResponse.json(), outputResponse.json(), analysisResponse.json(),
  ]);
  const outputById = new Map((Array.isArray(outputPayload?.data) ? outputPayload.data : []).map((model: any) => [model.id, model]));
  const allVideoModels = (Array.isArray(videoPayload?.data) ? videoPayload.data : [])
    .filter((model: any) => !isExcludedVideoModelVariant(model) && !isExcludedVideoModelVariant(outputById.get(model?.id)))
    .map((model: any) => {
    const metadata: any = outputById.get(model.id) || {};
    // The dedicated video catalogue is authoritative when it supplies typed descriptors.
    const inputDescriptors = getVideoDescriptors(model, metadata, "input");
    const outputDescriptors = getVideoDescriptors(model, metadata, "output");
    const input = getModalities({ input_modalities: inputDescriptors }, "input");
    const output = getModalities({ output_modalities: outputDescriptors }, "output");
    const videoOutput = outputDescriptors.find((item: any) => (typeof item === "string" ? item : item?.type) === "video");
    const supportedParameters = videoOutput?.supported_parameters && typeof videoOutput.supported_parameters === "object"
      ? videoOutput.supported_parameters : {};
    const values = (field: string, parameter: string) => {
      const direct = model?.[field];
      if (Array.isArray(direct) && direct.length) return direct;
      const advertised = supportedParameters?.[parameter]?.values;
      return Array.isArray(advertised) ? advertised : [];
    };
    const inputImage = inputDescriptors.find((item: any) => (typeof item === "string" ? item : item?.type) === "image");
    const roleValues = inputImage?.supported_inputs?.role?.values;
    const directFrameRoles = values("supported_frame_images", "frame_type");
    const frameRoles = directFrameRoles.length ? directFrameRoles : Array.isArray(roleValues) ? roleValues : [];
    const supportedDurations = values("supported_durations", "duration");
    const supportedResolutions = values("supported_resolutions", "resolution");
    const supportedAspectRatios = values("supported_aspect_ratios", "aspect_ratio");
    const supportedQualities = values("supported_qualities", "quality");
    const supportedTasks = Array.isArray(model?.supported_tasks) ? model.supported_tasks : [];
    const seedEnabled = model?.seed === true || (model?.seed !== false && Boolean(supportedParameters?.seed));
    const override = VERIFIED_VIDEO_WORKFLOWS[model.id];
    const pricingOptions = getModelPricingOptions({ ...model, supported_durations: supportedDurations, supported_resolutions: supportedResolutions, supported_aspect_ratios: supportedAspectRatios });
    const hasReferencePricing = pricingOptions.some((option: any) =>
      option.reference_provider_cost_cents !== null && Number.isFinite(Number(option.reference_provider_cost_cents))
    );
    const imageEntries = Object.entries(model?.pricing_skus || {}).filter(([key, value]) =>
      Number(value) > 0 && /reference.?image|input.?image|per.?image/i.test(key)
    );
    const avatarImageEntries = String(model?.id || "").startsWith("heygen/")
      ? imageEntries.filter(([key]) => /^cents.?per.?image$|^per.?image$/i.test(String(key)))
      : [];
    const selectedImageEntries = avatarImageEntries.length === 1 ? avatarImageEntries : imageEntries;
    const imageCost = selectedImageEntries.length === 0 ? 0 : selectedImageEntries.length === 1
      ? centsFromSku(String(selectedImageEntries[0][0]), Number(selectedImageEntries[0][1]))
      : null;
    const capabilities: string[] = [];
    if (input.includes("text") && output.includes("video")) capabilities.push("text_to_video", "cinematic_video", "animation");
    if (input.includes("image") && output.includes("video")) capabilities.push("image_to_video", "character_animation");
    if (frameRoles.length && input.includes("image")) capabilities.push("first_last_frame");
    if (model.generate_audio === true) capabilities.push("video_with_audio");
    if (supportedTasks.includes("edit") && input.includes("video") && output.includes("video")) {
      capabilities.push("video_to_video", "ai_video_editor", "video_effects", "style_transfer");
    }
    const upscaleRates = getUpscaleRates(model);
    const hasUpscalePrice = Number.isFinite(upscaleRates.precise) ||
      (Array.isArray(model.creativity) && model.creativity.map(Number).includes(1) && Number.isFinite(upscaleRates.creative));
    if (model.upscale_factor && hasUpscalePrice && input.includes("video") && output.includes("video")) {
      capabilities.push("video_upscaling");
    }
    if (override && output.includes("video") && input.includes(override.requires)) capabilities.push(...override.capabilities);
    return {
      ...model,
      supported_durations: supportedDurations,
      supported_resolutions: supportedResolutions,
      supported_aspect_ratios: supportedAspectRatios,
      supported_frame_images: frameRoles,
      supported_qualities: supportedQualities,
      hudby_supported_creativity: Array.isArray(model?.creativity) ? model.creativity : [],
      input_modalities: input,
      output_modalities: output,
      hudby_input_modality_descriptors: inputDescriptors,
      hudby_required_input_modalities: Array.isArray(model?.required_input_modalities) ? model.required_input_modalities : [],
      hudby_max_reference_images: Math.max(1, Math.min(50, Number(
        model?.max_reference_images || model?.max_input_images || inputImage?.supported_inputs?.max_items ||
        VERIFIED_VIDEO_REFERENCE_LIMITS[model.id] || 3
      ))),
      hudby_output_supported_parameters: supportedParameters,
      hudby_supported_tasks: supportedTasks,
      hudby_allowed_passthrough_parameters: Array.isArray(model?.allowed_passthrough_parameters) ? model.allowed_passthrough_parameters : [],
      hudby_supports_audio_reference: override?.requires_audio_reference === true || input.includes("audio"),
      hudby_seed_enabled: seedEnabled,
      hudby_provider_slug: getVideoProviderSlug(model.id),
      hudby_capabilities: [...new Set(capabilities)],
      supports_references: input.includes("image") && imageCost !== null && (hasReferencePricing || override?.pool === "avatar"),
      hudby_frame_images_enabled: frameRoles.length > 0 && input.includes("image") && imageCost !== null && hasReferencePricing,
      hudby_input_image_cost_cents: imageCost,
      hudby_pricing_options: pricingOptions,
      hudby_per_second_price_cents: getPerSecondRateCents(model),
      hudby_upscale_rates: getUpscaleRates(model),
      hudby_max_input_bytes: override?.max_input_bytes || VIDEO_BUCKET_MAX_BYTES,
      hudby_max_duration_seconds: override?.max_duration_seconds || VERIFIED_VIDEO_SOURCE_DURATION_LIMITS[model.id] || null,
      hudby_supports_previous_job_id: override?.supports_previous_job_id === true,
    };
  }).filter((model: any) => !String(model?.id || "").toLowerCase().endsWith(":free") && !isExcludedVideoModelVariant(model) && !failedModels.has(model.id));
  const generation = allVideoModels.filter((model: any) =>
    !VERIFIED_VIDEO_WORKFLOWS[model.id] &&
    model.input_modalities.includes("text") && model.output_modalities.includes("video") &&
    Array.isArray(model.supported_durations) && model.supported_durations.length > 0 &&
    Array.isArray(model.supported_resolutions) && model.supported_resolutions.length > 0 &&
    Array.isArray(model.supported_aspect_ratios) && model.supported_aspect_ratios.length > 0 &&
    model.hudby_pricing_options.length > 0
  );
  const editing = allVideoModels.filter((model: any) =>
    (VERIFIED_VIDEO_WORKFLOWS[model.id]?.pool === "editing" || model.hudby_supported_tasks.includes("edit")) &&
    model.input_modalities.includes("video") && model.output_modalities.includes("video") &&
    model.hudby_per_second_price_cents !== null
  );
  const upscale = allVideoModels.filter((model: any) =>
    (VERIFIED_VIDEO_WORKFLOWS[model.id]?.pool === "upscale" || model.upscale_factor) &&
    model.input_modalities.includes("video") && model.output_modalities.includes("video") &&
    (Number.isFinite(model.hudby_upscale_rates.precise) ||
      (Array.isArray(model.creativity) && model.creativity.map(Number).includes(1) && Number.isFinite(model.hudby_upscale_rates.creative))) &&
    model.upscale_factor
  );
  const avatar = allVideoModels.filter((model: any) =>
    VERIFIED_VIDEO_WORKFLOWS[model.id]?.pool === "avatar" &&
    model.input_modalities.includes("image") && model.hudby_supports_audio_reference === true &&
    model.hudby_per_second_price_cents !== null && model.hudby_input_image_cost_cents !== null
  );
  const continuation = allVideoModels.filter((model: any) =>
    model.hudby_supports_previous_job_id && model.hudby_pricing_options.length > 0
  );
  const analysis = (Array.isArray(analysisPayload?.data) ? analysisPayload.data : [])
    .filter((model: any) =>
      !String(model?.id || "").toLowerCase().endsWith(":free") &&
      !isExcludedVideoModelVariant(model) &&
      getModalities(model, "input").includes("video") &&
      getModalities(model, "output").includes("text") &&
      analysisReservationCents(model) !== null
    )
    .map((model: any) => ({
      ...model,
      input_modalities: getModalities(model, "input"),
      output_modalities: getModalities(model, "output"),
      hudby_analysis_reservation_cents: analysisReservationCents(model),
    }));
  const value = { models: generation, tool_models: { editing, upscale, avatar, continuation }, analysis_models: analysis };
  catalogCache = { expiresAt: Date.now() + 5 * 60 * 1000, value };
  return value;
}

export async function ensureVideoStudioBucket(db: any) {
  const { data, error } = await db.storage.getBucket(VIDEO_BUCKET);
  if (data?.id === VIDEO_BUCKET) {
    if (data.public === true) throw new Error("The video storage bucket must remain private.");
    return;
  }
  if (error && !/not found|does not exist|no such bucket/i.test(String(error.message || ""))) throw error;
  const { error: createError } = await db.storage.createBucket(VIDEO_BUCKET, {
    public: false, fileSizeLimit: VIDEO_BUCKET_MAX_BYTES, allowedMimeTypes: VIDEO_BUCKET_MIME_TYPES,
  });
  if (createError && !/already exists/i.test(String(createError.message || ""))) throw createError;
  const { data: confirmed, error: confirmError } = await db.storage.getBucket(VIDEO_BUCKET);
  if (confirmError || confirmed?.public === true) throw confirmError || new Error("The video storage bucket could not be verified as private.");
}

export async function createVideoUpload(db: any, userId: string, body: any) {
  const kind = body.kind === "video" ? "video" : "";
  const contentType = String(body.content_type || "").toLowerCase();
  const fileSize = Number(body.file_size);
  if (!kind || contentType !== "video/mp4") throw new Error("Choose a supported MP4 video file.");
  if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > VIDEO_BUCKET_MAX_BYTES) {
    throw new Error("The upload exceeds Hudby's 100 MB video limit.");
  }
  await ensureVideoStudioBucket(db);
  const path = `${userId}/uploads/${crypto.randomUUID()}.mp4`;
  const { data, error } = await db.storage.from(VIDEO_BUCKET).createSignedUploadUrl(path);
  if (error || !data?.signedUrl || !data?.token) throw error || new Error("Could not create a secure upload URL.");
  return { bucket: VIDEO_BUCKET, path, signed_url: data.signedUrl, token: data.token, max_bytes: VIDEO_BUCKET_MAX_BYTES };
}

export async function deleteVideoUpload(db: any, userId: string, path: unknown) {
  if (typeof path !== "string" || !path.startsWith(`${userId}/uploads/`) || path.includes("..")) {
    throw new Error("The media upload could not be verified.");
  }
  const { error } = await db.storage.from(VIDEO_BUCKET).remove([path]);
  if (error) throw error;
}

function readBoxes(bytes: Uint8Array, start: number, end: number) {
  const boxes: any[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
    let header = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      const large = view.getBigUint64(offset + 8);
      if (large > BigInt(Number.MAX_SAFE_INTEGER)) break;
      size = Number(large);
      header = 16;
    } else if (size === 0) size = end - offset;
    if (size < header || offset + size > end) break;
    boxes.push({ type, start: offset, end: offset + size, header });
    offset += size;
  }
  return boxes;
}
function findMoov(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 4; i + 4 <= bytes.length; i++) {
    if (String.fromCharCode(...bytes.slice(i, i + 4)) !== "moov") continue;
    let size = view.getUint32(i - 4);
    const start = i - 4;
    let header = 8;
    if (size === 1 && i + 12 <= bytes.length) {
      const large = view.getBigUint64(i + 4);
      if (large > BigInt(Number.MAX_SAFE_INTEGER)) continue;
      size = Number(large);
      header = 16;
    }
    if (size >= header && start + size <= bytes.length) return { start, end: start + size, header };
  }
  return null;
}
function parseMoov(bytes: Uint8Array, moov: any) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const children = readBoxes(bytes, moov.start + moov.header, moov.end);
  const mvhd = children.find((box) => box.type === "mvhd");
  if (!mvhd) return null;
  const content = mvhd.start + mvhd.header;
  const version = bytes[content];
  const timescale = view.getUint32(content + (version === 1 ? 20 : 12));
  const duration = version === 1 ? Number(view.getBigUint64(content + 24)) : view.getUint32(content + 16);
  if (!timescale || !duration) return null;
  let width = 0, height = 0;
  for (const trak of children.filter((box) => box.type === "trak")) {
    const trackChildren = readBoxes(bytes, trak.start + trak.header, trak.end);
    const tkhd = trackChildren.find((box) => box.type === "tkhd");
    const mdia = trackChildren.find((box) => box.type === "mdia");
    if (!tkhd || !mdia) continue;
    const mediaChildren = readBoxes(bytes, mdia.start + mdia.header, mdia.end);
    const hdlr = mediaChildren.find((box) => box.type === "hdlr");
    if (!hdlr) continue;
    const handler = String.fromCharCode(...bytes.slice(hdlr.start + hdlr.header + 8, hdlr.start + hdlr.header + 12));
    if (handler !== "vide") continue;
    const trackWidth = view.getUint32(tkhd.end - 8) / 65536;
    const trackHeight = view.getUint32(tkhd.end - 4) / 65536;
    if (trackWidth > width && trackHeight > height) { width = Math.round(trackWidth); height = Math.round(trackHeight); }
  }
  const durationSeconds = duration / timescale;
  if (!width || !height || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
  return { duration_seconds: durationSeconds, width, height };
}
async function inspectMp4(url: string, size: number) {
  const chunk = Math.min(8 * 1024 * 1024, size);
  let response = await fetch(url, { headers: { Range: `bytes=0-${chunk - 1}` }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error("The uploaded MP4 could not be inspected.");
  let bytes = new Uint8Array(await response.arrayBuffer());
  let moov = findMoov(bytes);
  if (!moov && size > chunk) {
    const start = Math.max(0, size - chunk);
    response = await fetch(url, { headers: { Range: `bytes=${start}-${size - 1}` }, signal: AbortSignal.timeout(20000) });
    if (response.ok) { bytes = new Uint8Array(await response.arrayBuffer()); moov = findMoov(bytes); }
  }
  if (!moov && size <= 50 * 1024 * 1024) {
    response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (response.ok) { bytes = new Uint8Array(await response.arrayBuffer()); moov = findMoov(bytes); }
  }
  if (!moov) throw new Error("Hudby could not verify the MP4 duration and dimensions. Export a standard MP4 with fast-start enabled and try again.");
  const metadata = parseMoov(bytes, moov);
  if (!metadata || metadata.duration_seconds > 600 || metadata.width > 8192 || metadata.height > 8192) {
    throw new Error("The MP4 duration or dimensions could not be safely verified.");
  }
  return metadata;
}

export async function getStoredVideoMetadata(db: any, userId: string, path: unknown, maxBytes = VIDEO_BUCKET_MAX_BYTES) {
  if (typeof path !== "string" || !path.startsWith(`${userId}/uploads/`) || path.includes("..")) {
    throw new Error("The uploaded video does not belong to your account.");
  }
  const folder = `${userId}/uploads`;
  const fileName = path.slice(folder.length + 1);
  const { data: files, error } = await db.storage.from(VIDEO_BUCKET).list(folder, { search: fileName, limit: 20 });
  if (error) throw error;
  const file = (files || []).find((item: any) => item.name === fileName);
  if (!file) throw new Error("The uploaded video could not be found. Upload it again.");
  const size = Number(file.metadata?.size || 0);
  const mime = String(file.metadata?.mimetype || file.metadata?.contentType || "").toLowerCase();
  if (!size || size > maxBytes || mime !== "video/mp4") throw new Error("This model does not support the uploaded file type or size.");
  const { data: signed, error: signedError } = await db.storage.from(VIDEO_BUCKET).createSignedUrl(path, 3600);
  if (signedError || !signed?.signedUrl) throw signedError || new Error("Could not create a secure video URL.");
  const head = await fetch(signed.signedUrl, { method: "HEAD", signal: AbortSignal.timeout(15000) });
  if (!head.ok) throw new Error("The uploaded video could not be verified.");
  const contentLength = Number(head.headers.get("content-length") || size);
  if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > maxBytes) throw new Error("The uploaded video exceeds this model's file-size limit.");
  const range = await fetch(signed.signedUrl, { headers: { Range: "bytes=0-31" }, signal: AbortSignal.timeout(15000) });
  if (!range.ok) throw new Error("The uploaded video could not be inspected.");
  const header = new Uint8Array(await range.arrayBuffer());
  if (header.length < 12 || String.fromCharCode(...header.slice(4, 8)) !== "ftyp") throw new Error("Only standard MP4 video files are supported.");
  const metadata = await inspectMp4(signed.signedUrl, contentLength);
  return { path, signed_url: signed.signedUrl, size_bytes: contentLength, mime_type: "video/mp4", ...metadata };
}


export const VIDEO_REFERENCE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const VIDEO_REFERENCE_IMAGES_MAX_TOTAL_BYTES = 40 * 1024 * 1024;
export const VIDEO_REFERENCE_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];

export async function getStoredVideoImageMetadata(db: any, userId: string, path: unknown) {
  const folder = `${userId}/video-studio`;
  if (typeof path !== "string" || !path.startsWith(`${folder}/`) || path.includes("..")) {
    throw new Error("The uploaded image does not belong to your account.");
  }
  const fileName = path.slice(folder.length + 1);
  if (!fileName || fileName.includes("/")) throw new Error("The uploaded image path is invalid.");
  const { data: files, error } = await db.storage.from("chat-attachments").list(folder, { search: fileName, limit: 20 });
  if (error) throw error;
  const file = (files || []).find((item: any) => item.name === fileName);
  if (!file) throw new Error("The uploaded image could not be found. Upload it again.");
  const size = Number(file.metadata?.size || 0);
  const mime = String(file.metadata?.mimetype || file.metadata?.contentType || "").toLowerCase();
  if (!size || size > VIDEO_REFERENCE_IMAGE_MAX_BYTES || !VIDEO_REFERENCE_IMAGE_MIME_TYPES.includes(mime)) {
    throw new Error("Reference images must be PNG, JPG or WebP files no larger than 2 MB each.");
  }
  const { data: signed, error: signedError } = await db.storage.from("chat-attachments").createSignedUrl(path, 86400);
  if (signedError || !signed?.signedUrl) throw signedError || new Error("The image could not be securely accessed.");
  return { path, signed_url: signed.signedUrl, size_bytes: size, mime_type: mime };
}

export const VIDEO_AUDIO_MAX_BYTES = 20 * 1024 * 1024;
export const VIDEO_AUDIO_MAX_DURATION_SECONDS = 180;
export const VIDEO_AUDIO_MIME_TYPES = ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"];

export function estimateScriptDurationSeconds(script: unknown): number {
  const words = String(script || "").trim().split(/\s+/).filter(Boolean).length;
  return words ? Math.max(3, Math.ceil(words / 2.5)) : 0;
}

export function parseWavDuration(bytes: Uint8Array) {
  if (bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const readTag = (offset: number) => String.fromCharCode(...bytes.slice(offset, offset + 4));
  if (readTag(0) !== "RIFF" || readTag(8) !== "WAVE") return null;
  let format = 0, channels = 0, sampleRate = 0, byteRate = 0, dataSize = 0;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const tag = readTag(offset);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    if (chunkSize > bytes.length - chunkStart) return null;
    if (tag === "fmt " && chunkSize >= 16) {
      format = view.getUint16(chunkStart, true);
      channels = view.getUint16(chunkStart + 2, true);
      sampleRate = view.getUint32(chunkStart + 4, true);
      byteRate = view.getUint32(chunkStart + 8, true);
    } else if (tag === "data") {
      dataSize = chunkSize;
    }
    offset = chunkStart + chunkSize + (chunkSize % 2);
  }
  if (![1, 3].includes(format) || channels < 1 || sampleRate < 8000 || byteRate <= 0 || dataSize <= 0) return null;
  const duration = dataSize / byteRate;
  return Number.isFinite(duration) && duration > 0 ? duration : null;
}

export async function getStoredAudioMetadata(db: any, userId: string, path: unknown) {
  const folder = `${userId}/video-studio/audio`;
  if (typeof path !== "string" || !path.startsWith(`${folder}/`) || path.includes("..")) {
    throw new Error("The uploaded audio does not belong to your account.");
  }
  const fileName = path.slice(folder.length + 1);
  if (!fileName || fileName.includes("/")) throw new Error("The uploaded audio path is invalid.");
  const { data: files, error } = await db.storage.from("chat-attachments").list(folder, { search: fileName, limit: 20 });
  if (error) throw error;
  const file = (files || []).find((item: any) => item.name === fileName);
  if (!file) throw new Error("The uploaded audio could not be found. Upload it again.");
  const size = Number(file.metadata?.size || 0);
  const mime = String(file.metadata?.mimetype || file.metadata?.contentType || "").toLowerCase();
  if (!size || size > VIDEO_AUDIO_MAX_BYTES || !VIDEO_AUDIO_MIME_TYPES.includes(mime)) {
    throw new Error("Use an uncompressed WAV audio file no larger than 20 MB.");
  }
  const { data: blob, error: downloadError } = await db.storage.from("chat-attachments").download(path);
  if (downloadError || !blob) throw downloadError || new Error("The uploaded audio could not be inspected.");
  if (blob.size <= 0 || blob.size > VIDEO_AUDIO_MAX_BYTES) throw new Error("The uploaded audio exceeds the 20 MB limit.");
  const durationSeconds = parseWavDuration(new Uint8Array(await blob.arrayBuffer()));
  if (!durationSeconds || durationSeconds < 3 || durationSeconds > VIDEO_AUDIO_MAX_DURATION_SECONDS) {
    throw new Error("The audio must be a valid PCM WAV between 3 and 180 seconds.");
  }
  const { data: signed, error: signedError } = await db.storage.from("chat-attachments").createSignedUrl(path, 86400);
  if (signedError || !signed?.signedUrl) throw signedError || new Error("The audio could not be securely accessed.");
  return { path, signed_url: signed.signedUrl, size_bytes: blob.size, mime_type: mime, duration_seconds: durationSeconds };
}

export async function archiveVideoOutput(db: any, generation: any, openRouter: (path: string, init?: RequestInit) => Promise<Response>) {
  if (!generation?.openrouter_job_id) return { archived: false, permanent: true, error: "Provider job reference is missing." };
  const originalSettings = generation.settings && typeof generation.settings === "object" ? generation.settings : {};
  const availableAtValue = getVideoOutputBaseTimestamp(generation);
  const availableAtMs = Number.isFinite(availableAtValue) ? availableAtValue : Date.now();
  const expiresAt = new Date(availableAtMs + VIDEO_OUTPUT_TTL_MS).toISOString();
  if (originalSettings.output_expired === true || Date.parse(expiresAt) <= Date.now()) {
    return { archived: false, permanent: true, error: "This temporary video output has expired." };
  }
  const availableAt = new Date(availableAtMs).toISOString();

  try {
    await ensureVideoStudioBucket(db);
    const response = await openRouter(`/videos/${encodeURIComponent(generation.openrouter_job_id)}/content?index=0`, {
      method: "GET", signal: AbortSignal.timeout(120000),
    });
    const contentType = response.headers.get("Content-Type") || "video/mp4";
    const length = Number(response.headers.get("Content-Length") || 0);
    if (length > VIDEO_BUCKET_MAX_BYTES) throw new Error("The completed video exceeds Hudby's private storage limit.");
    const blob = await response.blob();
    if (!blob.size || blob.size > VIDEO_BUCKET_MAX_BYTES) throw new Error("The completed video exceeds Hudby's private storage limit.");
    const path = `${generation.user_id}/outputs/${generation.id}/output.mp4`;
    const { error } = await db.storage.from(VIDEO_BUCKET).upload(path, blob, {
      contentType, upsert: true, cacheControl: "3600",
    });
    if (error) throw error;
    const archivedAt = String(originalSettings.output_archived_at || new Date().toISOString());
    const settings = {
      ...originalSettings,
      output_storage_path: path,
      output_mime_type: contentType,
      output_bytes: blob.size,
      output_archived_at: archivedAt,
      output_available_at: availableAt,
      expires_at: expiresAt,
      output_storage_error: null,
      output_status: "available",
      output_expired: false,
      output_retention_policy_version: 1,
    };
    const { error: updateError } = await db.from("video_generations").update({
      settings, updated_at: new Date().toISOString(),
    }).eq("id", generation.id);
    if (updateError) throw updateError;
    return { archived: true, path, expires_at: expiresAt };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const permanent = /410|expired|exceeds Hudby's private storage limit/i.test(message);
    // Even when private archival fails, the provider fallback is user-accessible.
    // Start its retention clock once and never extend it on a retry.
    const fallbackSettings = {
      ...originalSettings,
      output_available_at: availableAt,
      expires_at: expiresAt,
      output_status: /410|expired/i.test(message) ? "unavailable" : "available",
      output_expired: false,
      output_retention_policy_version: 1,
      output_storage_error: message.slice(0, 400),
    };
    await db.from("video_generations").update({ settings: fallbackSettings, updated_at: new Date().toISOString() }).eq("id", generation.id);
    return { archived: false, permanent, error: message, expires_at: expiresAt };
  }
}

export function extractResponseText(response: any) {
  if (typeof response?.output_text === "string") return response.output_text;
  const parts: string[] = [];
  for (const item of Array.isArray(response?.output) ? response.output : []) {
    for (const content of Array.isArray(item?.content) ? item.content : []) {
      if (typeof content?.text === "string" && ["output_text", "text"].includes(String(content.type || "output_text"))) {
        parts.push(content.text);
      }
    }
  }
  return parts.join("\n").trim();
}

export { VIDEO_BUCKET, VIDEO_BUCKET_MAX_BYTES, VERIFIED_VIDEO_WORKFLOWS };
