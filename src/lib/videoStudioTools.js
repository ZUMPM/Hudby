export const VIDEO_STUDIO_WORKSPACES = [
  { id: "generate", label: "Create" },
  { id: "edit", label: "Edit" },
  { id: "analyze", label: "Analyze" },
];

export const VIDEO_STUDIO_TOOLS = [
  { id: "text-to-video", workspace: "generate", label: "Text to Video", description: "Create a new video from a written prompt.", modelPool: "generation", mode: "text", promptLabel: "VIDEO PROMPT", promptPlaceholder: "Describe the subject, action, camera movement, lighting and visual style…", buttonLabel: "Generate video" },
  { id: "image-to-video", workspace: "generate", label: "Image to Video", description: "Animate an image into a moving scene.", modelPool: "generation", mode: "references", requiresImages: true, maxImages: 3, promptLabel: "MOTION PROMPT", promptPlaceholder: "Describe how the image should move and what should happen…", buttonLabel: "Animate image" },
  { id: "first-last-frame", workspace: "generate", label: "First / Last Frame", description: "Guide a video with a starting frame and, when supported, an ending frame.", modelPool: "generation", mode: "frames", requiresImages: true, maxImages: 2, promptLabel: "VIDEO PROMPT", promptPlaceholder: "Describe the motion and transition between the supplied frames…", buttonLabel: "Generate from frames" },
  { id: "product-video", workspace: "generate", label: "Product Video", description: "Create a polished product showcase from product imagery and a creative brief.", modelPool: "generation", mode: "references", requiresImages: true, maxImages: 3, promptLabel: "PRODUCT STORY", promptPlaceholder: "Describe the product, its key benefits, the setting, camera movement and the feeling the video should convey…", buttonLabel: "Create product video" },
  { id: "talking-photo", workspace: "generate", label: "Talking Photo", description: "Create a speaking portrait from one image and a script.", modelPool: "avatar", mode: "references", requiresImages: true, maxImages: 1, requiresConsent: true, promptLabel: "SPOKEN SCRIPT", promptPlaceholder: "Write the exact words the person should say…", buttonLabel: "Create talking photo" },
  { id: "lip-sync", workspace: "generate", label: "Lip Sync", description: "Animate a portrait to speak your supplied script.", modelPool: "avatar", mode: "references", requiresImages: true, maxImages: 1, requiresConsent: true, promptLabel: "SPOKEN SCRIPT", promptPlaceholder: "Write the exact words to synchronize to the portrait…", buttonLabel: "Create lip-sync video" },
  { id: "video-presenter", workspace: "generate", label: "AI Presenter", description: "Create a presenter-style video from a portrait and script.", modelPool: "avatar", mode: "references", requiresImages: true, maxImages: 1, requiresConsent: true, promptLabel: "PRESENTER SCRIPT", promptPlaceholder: "Write the presentation script…", buttonLabel: "Create presenter video" },
  { id: "video-to-video", workspace: "edit", label: "Video to Video", description: "Transform an existing clip while preserving its core motion and composition.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "EDIT PROMPT", promptPlaceholder: "Describe the visual changes you want…", buttonLabel: "Transform video" },
  { id: "ai-video-editor", workspace: "edit", label: "AI Video Editor", description: "Edit an uploaded clip with natural-language instructions.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "EDIT INSTRUCTIONS", promptPlaceholder: "Describe the edits, changes or refinements to make…", buttonLabel: "Edit video" },
  { id: "video-effects", workspace: "edit", label: "Video Effects", description: "Apply a visual effect or treatment to an existing clip.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "EFFECT", promptPlaceholder: "Describe the effect and how strongly it should appear…", buttonLabel: "Apply effects" },
  { id: "style-transfer", workspace: "edit", label: "Style Transfer", description: "Restyle an uploaded video while retaining its motion.", modelPool: "editing", requiresVideoUpload: true, promptLabel: "VISUAL STYLE", promptPlaceholder: "Describe the target art direction, medium, palette and texture…", buttonLabel: "Transfer style" },
  { id: "video-translation", workspace: "edit", label: "Translate Video", description: "Translate spoken dialogue into another language.", modelPool: "editing", requiresVideoUpload: true, language: true, promptLabel: "OPTIONAL NOTES", promptPlaceholder: "Add pronunciation, terminology or translation notes…", buttonLabel: "Translate video" },
  { id: "video-dubbing", workspace: "edit", label: "AI Dubbing", description: "Dub spoken dialogue into another language with natural timing.", modelPool: "editing", requiresVideoUpload: true, language: true, promptLabel: "OPTIONAL NOTES", promptPlaceholder: "Add voice, pronunciation or delivery notes…", buttonLabel: "Dub video" },
  { id: "video-upscaling", workspace: "edit", label: "Video Upscaling", description: "Increase video resolution while preserving detail.", modelPool: "upscale", requiresVideoUpload: true, promptLabel: "OPTIONAL NOTES", promptPlaceholder: "Add any preservation or enhancement notes…", buttonLabel: "Upscale video" },
  { id: "video-extension", workspace: "edit", label: "Extend Video", description: "Continue a completed video with the same compatible model.", modelPool: "continuation", requiresParent: true, mode: "text", promptLabel: "CONTINUATION PROMPT", promptPlaceholder: "Describe what should happen next…", buttonLabel: "Extend video" },
  { id: "video-understanding", workspace: "analyze", label: "Video Understanding", description: "Ask questions about the visible and audible content of a clip.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "QUESTION", promptPlaceholder: "What happens in this video? Ask about actions, objects, dialogue or details…", buttonLabel: "Analyze video" },
  { id: "video-summarizer", workspace: "analyze", label: "Video Summarizer", description: "Summarize key events and moments in an uploaded clip.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "OPTIONAL FOCUS", promptPlaceholder: "What should the summary emphasize?", buttonLabel: "Summarize video" },
  { id: "video-description", workspace: "analyze", label: "Video Description", description: "Generate a detailed factual description of a clip.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "OPTIONAL FOCUS", promptPlaceholder: "Add details you want the description to focus on…", buttonLabel: "Describe video" },
  { id: "scene-analyzer", workspace: "analyze", label: "Scene Analyzer", description: "Analyze scenes, transitions, framing, camera movement and lighting.", modelPool: "analysis", analysis: true, requiresVideoUpload: true, promptLabel: "OPTIONAL FOCUS", promptPlaceholder: "Add a question or specify the scene details to inspect…", buttonLabel: "Analyze scenes" },
];

export const VIDEO_STUDIO_TOOL_MAP = Object.fromEntries(VIDEO_STUDIO_TOOLS.map((tool) => [tool.id, tool]));

export function getVideoStudioModelPool(tool, catalog) {
  if (!tool || !catalog) return [];
  const key = tool.analysis ? "analysis" : tool.modelPool;
  const models = Array.isArray(catalog[key]) ? catalog[key] : [];
  const capabilityByTool = {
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
  const capability = capabilityByTool[tool.id];
  return models.filter((model) => {
    if (capability && !model.hudby_capabilities?.includes(capability)) return false;
    if (tool.mode === "frames" && (!model.hudby_frame_images_enabled || !model.supported_frame_images?.length)) return false;
    if (tool.mode === "references" && !model.supports_references) return false;
    return true;
  });
}

export function estimateScriptDurationSeconds(script) {
  const words = String(script || "").trim().split(/\s+/).filter(Boolean).length;
  return words ? Math.max(3, Math.ceil(words / 2.5)) : 0;
}
