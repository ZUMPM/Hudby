export const VIDEO_STUDIO_WORKSPACES = [
  { id: "generate", label: "Create" },
  { id: "edit", label: "Edit" },
  { id: "analyze", label: "Analyze" },
];

export const VIDEO_STUDIO_TOOLS = [
  { id: "text-to-video", workspace: "generate", label: "Text to Video", description: "Create video from a text prompt.", modelPool: "generation", mode: "text", promptLabel: "VIDEO PROMPT", promptPlaceholder: "Describe the subject, action, camera movement, lighting and visual style…", buttonLabel: "Generate video" },
  { id: "image-to-video", workspace: "generate", label: "Image to Video", description: "Add motion to a still image.", modelPool: "generation", mode: "references", requiresImages: true, maxImages: 3, promptLabel: "MOTION PROMPT", promptPlaceholder: "Describe how the image should move and what should happen…", buttonLabel: "Animate image" },
  { id: "first-last-frame", workspace: "generate", label: "First / Last Frame", description: "Set opening and optional ending frames.", modelPool: "generation", mode: "frames", requiresImages: true, maxImages: 2, promptLabel: "VIDEO PROMPT", promptPlaceholder: "Describe the motion and transition between the supplied frames…", buttonLabel: "Generate from frames" },
  { id: "product-video", workspace: "generate", label: "Product Video", description: "Build a product showcase from imagery.", modelPool: "generation", mode: "references", requiresImages: true, maxImages: 3, promptLabel: "PRODUCT STORY", promptPlaceholder: "Describe the product, its key benefits, the setting, camera movement and the feeling the video should convey…", buttonLabel: "Create product video" },
  { id: "talking-photo", workspace: "generate", label: "Talking Photo", description: "Animate a portrait using a generated or uploaded voice track.", modelPool: "avatar", mode: "references", requiresImages: true, requiresAudioUpload: true, maxImages: 1, requiresConsent: true, promptLabel: "MOTION DIRECTION", promptPlaceholder: "Describe the presenter's expression, gestures, framing and subtle movement…", buttonLabel: "Create talking photo" },
  { id: "lip-sync", workspace: "generate", label: "Lip Sync", description: "Synchronize a portrait to an uploaded audio track.", modelPool: "avatar", mode: "references", requiresImages: true, requiresAudioUpload: true, maxImages: 1, requiresConsent: true, promptLabel: "MOTION NOTES", promptPlaceholder: "Optional: describe the expression, framing or subtle movement…", buttonLabel: "Create lip-sync video" },
  { id: "video-presenter", workspace: "generate", label: "Presenter", description: "Create a presenter video using a generated or uploaded narration track.", modelPool: "avatar", mode: "references", requiresImages: true, requiresAudioUpload: true, maxImages: 1, requiresConsent: true, promptLabel: "PRESENTER DIRECTION", promptPlaceholder: "Describe the presenter, delivery, framing, gestures and scene…", buttonLabel: "Create presenter video" },
  { id: "video-to-video", workspace: "edit", label: "Video to Video", description: "Restyle a clip while retaining its motion.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "EDIT PROMPT", promptPlaceholder: "Describe the visual changes you want…", buttonLabel: "Transform video" },
  { id: "ai-video-editor", workspace: "edit", label: "Video Editor", description: "Edit a clip with written instructions.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "EDIT INSTRUCTIONS", promptPlaceholder: "Describe the edits, changes or refinements to make…", buttonLabel: "Edit video" },
  { id: "video-effects", workspace: "edit", label: "Video Effects", description: "Apply a visual effect to a clip.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "EFFECT", promptPlaceholder: "Describe the effect and how strongly it should appear…", buttonLabel: "Apply effects" },
  { id: "style-transfer", workspace: "edit", label: "Style Transfer", description: "Change a clip's visual style.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "VISUAL STYLE", promptPlaceholder: "Describe the target art direction, medium, palette and texture…", buttonLabel: "Transfer style" },
  { id: "video-upscaling", workspace: "edit", label: "Video Upscaling", description: "Increase resolution while preserving detail.", modelPool: "upscale", requiresVideoUpload: true, promptLabel: "OPTIONAL NOTES", promptPlaceholder: "Add any preservation or enhancement notes…", buttonLabel: "Upscale video" },
  { id: "video-extension", workspace: "edit", label: "Extend Video", description: "Continue a completed video.", modelPool: "continuation", requiresParent: true, mode: "text", promptLabel: "CONTINUATION PROMPT", promptPlaceholder: "Describe what should happen next…", buttonLabel: "Extend video" },
  { id: "video-understanding", workspace: "analyze", label: "Video Understanding", description: "Ask questions about a video.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "QUESTION", promptPlaceholder: "What happens in this video? Ask about actions, objects, dialogue or details…", buttonLabel: "Analyze video" },
  { id: "video-summarizer", workspace: "analyze", label: "Video Summarizer", description: "Summarize key events in a clip.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "OPTIONAL FOCUS", promptPlaceholder: "What should the summary emphasize?", buttonLabel: "Summarize video" },
  { id: "video-description", workspace: "analyze", label: "Video Description", description: "Describe a video's content.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "OPTIONAL FOCUS", promptPlaceholder: "Add details you want the description to focus on…", buttonLabel: "Describe video" },
  { id: "scene-analyzer", workspace: "analyze", label: "Scene Analyzer", description: "Review scenes, framing, movement and light.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "OPTIONAL FOCUS", promptPlaceholder: "Add a question or specify the scene details to inspect…", buttonLabel: "Analyze scenes" },
];

export const VIDEO_STUDIO_TOOL_MAP = Object.fromEntries(VIDEO_STUDIO_TOOLS.map((tool) => [tool.id, tool]));

export function getVideoStudioFrameRoles(model) {
  const supported = Array.isArray(model?.supported_frame_images) ? model.supported_frame_images : [];
  return ["first_frame", "last_frame"].filter((role) => supported.includes(role));
}

export function getVideoStudioModelPool(tool, catalog) {
  if (!tool || !catalog) return [];
  const key = tool.analysis ? "analysis" : tool.modelPool;
  const models = Array.isArray(catalog[key]) ? catalog[key] : [];
  const capabilityByTool = {
    "video-to-video": "video_to_video",
    "ai-video-editor": "ai_video_editor",
    "video-effects": "video_effects",
    "style-transfer": "style_transfer",
    "video-upscaling": "video_upscaling",
    "video-extension": "video_extension",
    "talking-photo": "talking_photo",
    "lip-sync": "lip_sync",
    "video-presenter": "video_presenter",
  };
  const capability = capabilityByTool[tool.id];
  return models.filter((model) => {
    if (capability && !model.hudby_capabilities?.includes(capability)) return false;
    if (tool.mode === "frames" && (!model.hudby_frame_images_enabled || getVideoStudioFrameRoles(model).length === 0)) return false;
    if (tool.mode === "references" && !model.supports_references) return false;
    if (tool.requiresAudioUpload && !(tool.modelPool === "avatar"
      ? model.hudby_supports_audio_reference === true
      : model.input_modalities?.includes("audio"))) return false;
    if (tool.modelPool === "avatar" &&
        (!model.input_modalities?.includes("image") || model.hudby_supports_audio_reference !== true || !model.hudby_provider_slug)) return false;
    if (tool.mode === "text" && !(model.hudby_pricing_options || []).some((option) =>
      option.provider_cost_cents !== null && Number.isFinite(Number(option.provider_cost_cents))
    )) return false;
    if (tool.analysis) {
      const required = Array.isArray(model.hudby_required_input_modalities) ? model.hudby_required_input_modalities : [];
      if (required.some((modality) => !["text", "video"].includes(modality))) return false;
    }
    if (tool.requiresVideoUpload && !tool.analysis) {
      const supplied = tool.id === "video-upscaling" ? ["video"] : ["text", "video"];
      const required = Array.isArray(model.hudby_required_input_modalities) ? model.hudby_required_input_modalities : [];
      if (required.some((modality) => !supplied.includes(modality))) return false;
    }
    if (tool.requiresParent) {
      const required = Array.isArray(model.hudby_required_input_modalities) ? model.hudby_required_input_modalities : [];
      if (required.some((modality) => !["text", "video"].includes(modality))) return false;
    }
    // Required modalities are request constraints, not just general model capabilities.
    // Avatar workflows require an explicit, verified audio reference. Script-to-speech
    // is prepared separately in Voice & Audio and returned as a private WAV upload.
    if (tool.modelPool !== "avatar") {
      const required = Array.isArray(model.hudby_required_input_modalities) ? model.hudby_required_input_modalities : [];
      const satisfiable = tool.mode === "text" ? ["text"] : tool.mode === "references" || tool.mode === "frames" ? ["text", "image"] : null;
      if (satisfiable && required.some((modality) => !satisfiable.includes(modality))) return false;
    }
    return true;
  });
}

export function estimateScriptDurationSeconds(script) {
  const words = String(script || "").trim().split(/\s+/).filter(Boolean).length;
  return words ? Math.max(3, Math.ceil(words / 2.5)) : 0;
}
