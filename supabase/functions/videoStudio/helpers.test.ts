import {
  analysisReservationCents,
  archiveVideoOutput,
  createVideoUpload,
  ensureVideoStudioBucket,
  getPerSecondRateCents,
  getUpscaleRates,
  getVideoStudioCatalog,
  sanitizeVideoProviderOptions,
  buildVideoProviderOptions,
  resetVideoStudioCatalogCache,
  parseWavDuration,
  getStoredAudioMetadata,
  getStoredVideoImageMetadata,
  estimateScriptDurationSeconds,
  getVideoOutputExpiry,
  getVideoOutputAvailabilityTimestamp,
  deleteVideoUpload,
} from "./helpers.ts";

function assertEquals(actual: unknown, expected: unknown, message = "values differ") {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}
function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

Deno.test("video pricing helpers preserve cents and reject ambiguous SKUs", () => {
  assertEquals(getPerSecondRateCents({ pricing_skus: { per_video_second: 0.012 } }), 2);
  assertEquals(getPerSecondRateCents({ pricing_skus: { cents_per_video_second: 3 } }), 3);
  assertEquals(getPerSecondRateCents({ pricing_skus: { per_video_second: 0.01, per_video_second_with_audio: 0.02 } }), null);
  assertEquals(getUpscaleRates({ pricing_skus: { precise_per_megapixel_second: 0.004, creative_per_megapixel_second: 0.006 } }), { precise: 1, creative: 1 });
  assertEquals(analysisReservationCents({ pricing: { prompt: 0.000001, completion: 0.000002 }, context_length: 8192 }), 2);
  assertEquals(analysisReservationCents({ pricing: { prompt: -1, completion: 0.000002 }, context_length: 8192 }), null);
});

Deno.test("video catalog exposes only workflows with matching modalities and verified pricing", async () => {
  resetVideoStudioCatalogCache();
  const base = {
    supported_durations: [5],
    supported_resolutions: ["720p"],
    supported_aspect_ratios: ["16:9"],
  };
  const models = [
    { ...base, id: "provider/text-video", pricing_skus: { per_video_second: 0.01 } },
    { ...base, id: "provider/image-video", pricing_skus: { per_video_second: 0.01, cents_per_image: 2 }, supported_frame_images: ["first_frame", "last_frame"] },
    { ...base, id: "black-forest-labs/flux-video-edit", pricing_skus: { per_video_second: 0.01 } }, 
    { ...base, id: "provider/dynamic-video-editor", supported_tasks: ["generate", "edit"], pricing_skus: { per_video_second: 0.015 } },
    { ...base, id: "black-forest-labs/flux-video-upscale", upscale_factor: { min: 1.5, max: 3 }, creativity: [0, 1], pricing_skus: { precise_per_megapixel_second: 0.035, creative_per_megapixel_second: 0.05 } },
    { ...base, id: "alibaba/happywan", pricing_skus: { per_video_second: 0.05 } },
    { ...base, id: "black-forest-labs/flux-3-1-video", pricing_skus: { per_video_second: 0.05 } },
    { ...base, id: "provider/creative-upscale", upscale_factor: { min: 1, max: 4 }, creativity: [1], pricing_skus: { creative_per_megapixel_second: 0.05 } },
    { ...base, id: "x-ai/grok-imagine-video", supported_tasks: ["generate", "edit"], pricing_skus: { per_video_second: 0.05 } },
    { ...base, id: "heygen/avatar-iv", pricing_skus: { per_video_second: 0.02, per_image: 0.01, reference_image: 0.02 } },
    { ...base, id: "provider/avatar-image-only", pricing_skus: { per_video_second: 0.02, per_image: 0.01 } },
    { ...base, id: "google/gemini-omni-1.1-flash", pricing_skus: { per_video_second: 0.02 } },
    { ...base, id: "provider/preview-video", pricing_skus: { per_video_second: 0.01 } },
    { ...base, id: "provider/tee-video", pricing_skus: { per_video_second: 0.01 } },
  ];
  const metadata = [
    { id: "provider/text-video", architecture: { input_modalities: ["text"], output_modalities: ["video"] } },
    { id: "provider/image-video", architecture: { input_modalities: ["text", "image"], output_modalities: ["video"] } },
    { id: "black-forest-labs/flux-video-edit", architecture: { input_modalities: ["video"], output_modalities: ["video"] } },
    { id: "provider/dynamic-video-editor", architecture: { input_modalities: ["video"], output_modalities: ["video"] } },
    { id: "alibaba/happywan", architecture: { input_modalities: ["text", "image"], output_modalities: ["video"] } },
    { id: "black-forest-labs/flux-3-1-video", architecture: { input_modalities: ["text", "image"], output_modalities: ["video"] } },
    { id: "provider/creative-upscale", architecture: { input_modalities: ["video"], output_modalities: ["video"] } },
    { id: "x-ai/grok-imagine-video", architecture: { input_modalities: ["text", "image", "video"], output_modalities: ["video"] } },
    { id: "black-forest-labs/flux-video-upscale", architecture: { input_modalities: ["video"], output_modalities: ["video"] } },
    { id: "heygen/avatar-iv", architecture: { input_modalities: ["text", "image"], output_modalities: ["video"] } },
    { id: "provider/avatar-image-only", architecture: { input_modalities: ["image"], output_modalities: ["video"] } },
    { id: "google/gemini-omni-1.1-flash", architecture: { input_modalities: ["video"], output_modalities: ["video"] } },
    { id: "provider/preview-video", name: "Provider: Preview Video", architecture: { input_modalities: ["text"], output_modalities: ["video"] } },
    { id: "provider/tee-video", name: "Provider: Video Model (TEE)", architecture: { input_modalities: ["text"], output_modalities: ["video"] } },
  ];
  const analysis = [{
    id: "provider/video-analysis",
    architecture: { input_modalities: ["video"], output_modalities: ["text"] },
    pricing: { prompt: 0.000001, completion: 0.000002 },
    context_length: 8192,
  }];
  const openRouter = async (path: string) => {
    const data = path === "/videos/models" ? models
      : path === "/models?output_modalities=video" ? metadata
      : analysis;
    return new Response(JSON.stringify({ data }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const catalog = await getVideoStudioCatalog(
    openRouter,
    () => [{ duration: 5, resolution: "720p", aspect_ratio: "16:9", generate_audio: false, provider_cost_cents: 5, reference_provider_cost_cents: 5 }],
    new Set(),
  );
  assert(catalog.models.some((model: any) => model.id === "provider/text-video"), "text-to-video model should be available");
  assert(!catalog.models.some((model: any) => model.id === "provider/preview-video"), "preview models should be hidden");
  assert(!catalog.models.some((model: any) => model.id === "provider/tee-video"), "TEE models should be hidden");
  const imageModel = catalog.models.find((model: any) => model.id === "provider/image-video");
  assert(imageModel?.supports_references === true, "image reference model should be available");
  assertEquals(imageModel.hudby_input_image_cost_cents, 2, "cents-denominated image SKU should not be multiplied by 100");
  assertEquals(imageModel.hudby_frame_images_enabled, true);
  assertEquals(catalog.tool_models.editing.map((model: any) => model.id), ["black-forest-labs/flux-video-edit", "provider/dynamic-video-editor", "x-ai/grok-imagine-video"]);
  const dynamicEditor = catalog.tool_models.editing.find((model: any) => model.id === "provider/dynamic-video-editor");
  assert(dynamicEditor?.hudby_capabilities?.includes("video_to_video"), "models advertising the edit task should be eligible for editing workflows");
  const upscaleModel = catalog.tool_models.upscale.find((model: any) => model.id === "black-forest-labs/flux-video-upscale");
  assert(upscaleModel, "models advertising verified upscale pricing and controls should be eligible");
  assertEquals(upscaleModel.hudby_supported_creativity, [0, 1]);
  const happyWan = catalog.models.find((model: any) => model.id === "alibaba/happywan");
  const fluxVideo = catalog.models.find((model: any) => model.id === "black-forest-labs/flux-3-1-video");
  assertEquals(happyWan.hudby_max_reference_images, 50);
  assertEquals(fluxVideo.hudby_max_reference_images, 8);
  const grokVideo = catalog.models.find((model: any) => model.id === "x-ai/grok-imagine-video");
  assertEquals(grokVideo.hudby_max_reference_images, 7);
  assertEquals(grokVideo.hudby_max_duration_seconds, 8.7);
  assertEquals(catalog.tool_models.upscale.map((model: any) => model.id), ["black-forest-labs/flux-video-upscale", "provider/creative-upscale"]);
  const creativeOnlyUpscale = catalog.tool_models.upscale.find((model: any) => model.id === "provider/creative-upscale");
  assertEquals(creativeOnlyUpscale.hudby_supported_creativity, [1]);
  assertEquals(catalog.tool_models.avatar.map((model: any) => model.id), ["heygen/avatar-iv"],
    "avatar workflows only expose models that can accept both portrait and audio references");
  assertEquals(catalog.tool_models.continuation.map((model: any) => model.id), ["google/gemini-omni-1.1-flash"]);
  assertEquals(catalog.analysis_models.map((model: any) => model.id), ["provider/video-analysis"]);
});

Deno.test("video model discovery preserves typed capabilities and provider passthrough rules", async () => {
  resetVideoStudioCatalogCache();
  const model = {
    id: "heygen/avatar-iv",
    required_input_modalities: ["image", "audio"],
    input_modalities: ["text", "image", "audio"],
    output_modalities: [{
      type: "video",
      supported_parameters: {
        duration: { type: "enum", values: [5, 10] },
        resolution: { type: "enum", values: ["720p", "1080p"] },
        aspect_ratio: { type: "enum", values: ["16:9", "9:16"] },
        seed: { type: "integer" },
      },
    }],
    supported_frame_images: [],
    supported_durations: [],
    supported_resolutions: [],
    supported_aspect_ratios: [],
    allowed_passthrough_parameters: ["voice_id", "voice_settings", "motion_prompt"],
    pricing_skus: { per_video_second: 0.05 },
    generate_audio: false,
  };
  const metadata = [{
    id: "heygen/avatar-iv",
    architecture: {
      input_modalities: [
        "text",
        { type: "image", supported_inputs: { role: { type: "enum", values: ["first_frame", "last_frame"] } } },
      ],
      output_modalities: ["video"],
    },
  }];
  const openRouter = async (path: string) => new Response(JSON.stringify({
    data: path === "/videos/models" ? [model] : path === "/models?output_modalities=video" ? metadata : [],
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  const catalog = await getVideoStudioCatalog(openRouter, () => [], new Set());
  const discovered = catalog.tool_models.avatar.find((item: any) => item.id === "heygen/avatar-iv");
  assert(discovered, "HeyGen avatar should be discovered from typed input descriptors");
  assertEquals(discovered.input_modalities, ["text", "image", "audio"]);
  assertEquals(discovered.hudby_required_input_modalities, ["image", "audio"]);
  assertEquals(discovered.supported_frame_images, ["first_frame", "last_frame"],
    "typed frame roles should enrich string-only modality entries without inventing modalities");
  assertEquals(discovered.supported_durations, [5, 10]);
  assertEquals(discovered.supported_resolutions, ["720p", "1080p"]);
  assertEquals(discovered.supported_aspect_ratios, ["16:9", "9:16"]);
  assertEquals(discovered.hudby_seed_enabled, true);
  assertEquals(discovered.hudby_provider_slug, "heygen");
  assertEquals(discovered.hudby_allowed_passthrough_parameters, ["voice_id", "voice_settings", "motion_prompt"]);
  const providerOptions = sanitizeVideoProviderOptions(discovered, {
    voice_id: "voice-123",
    voice_settings: { speed: 1.05 },
    motion_prompt: "Natural head movement",
  });
  assertEquals(buildVideoProviderOptions(discovered, providerOptions), {
    options: { heygen: providerOptions },
  });
  assertEquals(buildVideoProviderOptions({ id: "google/veo-3.1" }, { negativePrompt: "blur" }), {
    options: { "google-vertex": { parameters: { negativePrompt: "blur" } } },
  }, "Google Veo uses the documented parameters wrapper");
  assertEquals(buildVideoProviderOptions({ id: "bytedance/seedance-2.0" }, { watermark: false }), {
    options: { seed: { watermark: false } },
  }, "Seedance routes passthrough options to the Seed provider");
  assertEquals(buildVideoProviderOptions({ id: "alibaba/wan-2.7" }, { prompt_extend: true }), {
    options: { alibaba: { prompt_extend: true } },
  }, "Alibaba video options use the Alibaba provider slug");
  assertEquals(buildVideoProviderOptions({ id: "black-forest-labs/flux-video-upscale" }, { safety_tolerance: 2 }), {
    options: { "black-forest-labs": { safety_tolerance: 2 } },
  }, "Black Forest Labs video options use the documented provider slug");
  assertEquals(buildVideoProviderOptions({ id: "minimax/hailuo-3-max" }, { aigc_watermark: true }), {
    options: { minimax: { aigc_watermark: true } },
  });
  assertEquals(buildVideoProviderOptions({ id: "runway/gen-4.5" }, { contentModeration: "strict" }), {
    options: { runway: { contentModeration: "strict" } },
  });
  assertEquals(buildVideoProviderOptions({ id: "unknown/model" }, { option: true }), null,
    "unknown provider slugs must not be guessed");
  let unsupportedRejected = false;
  try { sanitizeVideoProviderOptions(discovered, { voice_id: "voice-123", arbitrary_key: true }); } catch { unsupportedRejected = true; }
  assert(unsupportedRejected, "unsupported passthrough keys must be rejected instead of silently dropped");
});

Deno.test("avatar script duration is estimated server-side with the same word-rate rule as the UI", () => {
  assertEquals(estimateScriptDurationSeconds(""), 0);
  assertEquals(estimateScriptDurationSeconds("Hello"), 3);
  assertEquals(estimateScriptDurationSeconds("one two three four five six seven eight"), 4);
  assertEquals(estimateScriptDurationSeconds(Array(450).fill("word").join(" ")), 180);
  assertEquals(estimateScriptDurationSeconds(Array(451).fill("word").join(" ")), 181);
});

Deno.test("WAV audio duration is parsed from server-readable PCM headers", () => {
  const seconds = 3;
  const dataSize = 16000 * seconds;
  const bytes = new Uint8Array(44 + dataSize);
  const view = new DataView(bytes.buffer);
  const writeTag = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  writeTag(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  writeTag(8, "WAVE");
  writeTag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeTag(36, "data");
  view.setUint32(40, dataSize, true);
  assertEquals(parseWavDuration(bytes), 3);
  assertEquals(parseWavDuration(new Uint8Array([1, 2, 3, 4])), null);
});

Deno.test("stored lip-sync audio is ownership-checked, size-checked and signed privately", async () => {
  const dataSize = 16000 * 3;
  const bytes = new Uint8Array(44 + dataSize);
  const view = new DataView(bytes.buffer);
  const tag = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  tag(0, "RIFF"); view.setUint32(4, bytes.length - 8, true); tag(8, "WAVE");
  tag(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, 8000, true); view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, "data"); view.setUint32(40, dataSize, true);
  const db = {
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string) => ({ data: bucket === "chat-attachments" && folder === "user-1/video-studio/audio"
          ? [{ name: "track.wav", metadata: { size: bytes.length, mimetype: "audio/wav" } }] : [], error: null }),
        download: async () => ({ data: new Blob([bytes]), error: null }),
        createSignedUrl: async () => ({ data: { signedUrl: "https://private.example/signed.wav" }, error: null }),
      }),
    },
  };
  const metadata = await getStoredAudioMetadata(db, "user-1", "user-1/video-studio/audio/track.wav");
  assertEquals(metadata.duration_seconds, 3);
  assertEquals(metadata.mime_type, "audio/wav");
  assertEquals(metadata.signed_url, "https://private.example/signed.wav");
  let rejected = false;
  try { await getStoredAudioMetadata(db, "user-2", "user-1/video-studio/audio/track.wav"); } catch { rejected = true; }
  assert(rejected, "audio from another user's storage path must be rejected");
});

Deno.test("stored reference images are ownership-checked and size/type validated", async () => {
  const db = {
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string) => ({ data: bucket === "chat-attachments" && folder === "user-1/video-studio"
          ? [{ name: "reference.webp", metadata: { size: 1024, mimetype: "image/webp" } }] : [], error: null }),
        createSignedUrl: async () => ({ data: { signedUrl: "https://private.example/reference.webp" }, error: null }),
      }),
    },
  };
  const metadata = await getStoredVideoImageMetadata(db, "user-1", "user-1/video-studio/reference.webp");
  assertEquals(metadata.size_bytes, 1024);
  assertEquals(metadata.mime_type, "image/webp");
  assertEquals(metadata.signed_url, "https://private.example/reference.webp");
  let rejected = false;
  try { await getStoredVideoImageMetadata(db, "user-2", "user-1/video-studio/reference.webp"); } catch { rejected = true; }
  assert(rejected, "image paths belonging to another user must be rejected");
});

Deno.test("video bucket is created private and existing public buckets are rejected", async () => {
  let reads = 0;
  let created: any = null;
  const db = {
    storage: {
      getBucket: async () => {
        reads += 1;
        return reads === 1
          ? { data: null, error: { message: "Bucket not found" } }
          : { data: { id: "video-studio", public: false }, error: null };
      },
      createBucket: async (id: string, options: any) => {
        created = { id, options };
        return { error: null };
      },
    },
  };
  await ensureVideoStudioBucket(db);
  assertEquals(created.id, "video-studio");
  assertEquals(created.options.public, false);
  assertEquals(created.options.fileSizeLimit, 100 * 1024 * 1024);
  assertEquals(created.options.allowedMimeTypes, ["video/mp4"]);

  let rejected = false;
  try {
    await ensureVideoStudioBucket({ storage: { getBucket: async () => ({ data: { id: "video-studio", public: true }, error: null }) } });
  } catch {
    rejected = true;
  }
  assert(rejected, "public video buckets must be rejected");
});

Deno.test("video uploads reject unsupported MIME types and oversized files before creating storage", async () => {
  let touchedStorage = false;
  const db = { storage: { getBucket: async () => { touchedStorage = true; return { data: null, error: null }; } } };
  let mimeRejected = false;
  try {
    await createVideoUpload(db, "user-1", { kind: "video", content_type: "video/quicktime", file_size: 1024 });
  } catch { mimeRejected = true; }
  assert(mimeRejected, "non-MP4 uploads must be rejected");
  let sizeRejected = false;
  try {
    await createVideoUpload(db, "user-1", { kind: "video", content_type: "video/mp4", file_size: 101 * 1024 * 1024 });
  } catch { sizeRejected = true; }
  assert(sizeRejected, "oversized uploads must be rejected");
  assertEquals(touchedStorage, false, "invalid uploads must not provision storage");
});

Deno.test("video upload deletion rejects paths outside the authenticated user's upload folder", async () => {
  let touchedStorage = false;
  const db = { storage: { from: () => ({ remove: async () => { touchedStorage = true; return { error: null }; } }) } };
  let rejected = false;
  try {
    await deleteVideoUpload(db, "user-1", "user-2/uploads/private.mp4");
  } catch { rejected = true; }
  assert(rejected, "cross-user upload deletion must be rejected");
  assertEquals(touchedStorage, false);
});


Deno.test("video archive retries cannot restart retention from a later archive attempt", async () => {
  let providerCalled = false;
  const result = await archiveVideoOutput(
    {},
    {
      openrouter_job_id: "provider-job",
      created_at: "2000-01-01T00:00:00.000Z",
      completed_at: "2000-01-01T00:00:00.000Z",
      settings: { output_archived_at: new Date().toISOString() },
    },
    async () => {
      providerCalled = true;
      throw new Error("An expired output must not be fetched from OpenRouter.");
    },
  );
  assertEquals(result.archived, false);
  assertEquals(result.permanent, true);
  assertEquals(providerCalled, false, "expired provider content must never be requested again");
});

Deno.test("first provider completion anchors retention to availability, not request creation", () => {
  const availableAt = "2026-12-01T00:00:00.000Z";
  assertEquals(
    getVideoOutputAvailabilityTimestamp(
      { created_at: "2026-11-29T00:00:00.000Z", settings: {} },
      Date.parse(availableAt),
    ),
    availableAt,
  );
  assertEquals(
    getVideoOutputAvailabilityTimestamp({
      created_at: "2026-11-29T00:00:00.000Z",
      settings: { output_archived_at: "2026-11-30T23:00:00.000Z" },
    }, Date.parse(availableAt)),
    "2026-11-30T23:00:00.000Z",
    "legacy archive timestamps remain authoritative",
  );
  assertEquals(
    getVideoOutputAvailabilityTimestamp({
      completed_at: "2026-11-30T22:00:00.000Z",
      settings: { output_archived_at: "2026-11-30T23:00:00.000Z" },
    }, Date.parse(availableAt)),
    "2026-11-30T22:00:00.000Z",
    "the earliest known legacy completion/archive timestamp wins",
  );
  assertEquals(
    getVideoOutputAvailabilityTimestamp({
      settings: { expires_at: "2026-12-02T00:00:00.000Z" },
    }, Date.parse(availableAt)),
    "2026-12-01T00:00:00.000Z",
    "a recorded expiry preserves its original 24-hour window",
  );
});

Deno.test("video output expiry is absolute, stable, and excludes analysis results", () => {
  assertEquals(
    getVideoOutputExpiry({ settings: { expires_at: "2026-12-01T12:00:00.000Z" } }),
    "2026-12-01T12:00:00.000Z",
    "stored expiry remains the fallback when no availability timestamp exists",
  );
  assertEquals(
    getVideoOutputExpiry({
      settings: {
        output_available_at: "2026-11-30T12:00:00.000Z",
        expires_at: "2026-12-03T12:00:00.000Z",
      },
    }),
    "2026-12-01T12:00:00.000Z",
    "a later stored expiry must never extend the original availability window",
  );
  assertEquals(
    getVideoOutputExpiry({ settings: { output_archived_at: "2026-11-30T12:00:00.000Z" } }),
    "2026-12-01T12:00:00.000Z",
    "legacy archived outputs derive expiry from their archive timestamp",
  );
  assertEquals(
    getVideoOutputExpiry({
      settings: {
        output_available_at: "2026-11-30T12:00:00.000Z",
        output_archived_at: "2026-11-30T18:00:00.000Z",
      },
    }),
    "2026-12-01T12:00:00.000Z",
    "archiving later must never extend the 24-hour availability window",
  );
  assertEquals(
    getVideoOutputExpiry({
      completed_at: "2026-11-30T12:00:00.000Z",
      settings: { output_archived_at: "2026-11-30T18:00:00.000Z" },
    }),
    "2026-12-01T12:00:00.000Z",
    "a later archive timestamp must not extend an earlier completed output",
  );
  assertEquals(
    getVideoOutputExpiry({ completed_at: "2026-11-30T12:00:00.000Z" }),
    "2026-12-01T12:00:00.000Z",
    "provider-only completed outputs derive expiry from completion",
  );
  assertEquals(
    getVideoOutputExpiry({ mode: "analysis", settings: { output_archived_at: "2026-11-30T12:00:00.000Z" } }),
    null,
    "analysis results are not temporary video media",
  );
});
