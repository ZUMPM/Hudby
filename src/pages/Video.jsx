import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle, ArrowDownToLine, AudioLines, Captions, ChevronDown, Clock3, Mic, Music2,
  Film, Loader2, Plus,
  Sparkles, Trash2, Upload, X, ImagePlus, Images, Package, MessageCircle, Presentation, Scissors, Palette, Languages, Mic2, ArrowUpRight, ScanEye, FileText,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
import VideoModelPicker from "@/components/hudby/VideoModelPicker";
import TemporaryOutputNotice from "@/components/hudby/TemporaryOutputNotice";
import { extractAudioFromVideo } from "@/lib/videoAudioExtraction";
import {
  VIDEO_STUDIO_TOOLS,
  VIDEO_STUDIO_TOOL_MAP,
  VIDEO_STUDIO_WORKSPACES,
  estimateScriptDurationSeconds,
  getVideoStudioModelPool,
} from "@/lib/videoStudioTools";
import "./Video.css";

const VIDEO_TOOL_ICONS = {
  "text-to-video": Film, "image-to-video": ImagePlus, "first-last-frame": Images, "product-video": Package,
  "talking-photo": MessageCircle, "lip-sync": Captions, "video-presenter": Presentation, "video-to-video": ArrowUpRight,
  "ai-video-editor": Scissors, "video-effects": Sparkles, "style-transfer": Palette, "video-translation": Languages,
  "video-dubbing": Mic2, "video-upscaling": ArrowUpRight, "video-extension": Film, "video-understanding": ScanEye,
  "video-summarizer": FileText, "video-description": FileText, "scene-analyzer": ScanEye,
};

const invokeVideo = async (body) => {
  const { data, error } = await supabase.functions.invoke("videoStudio", { body });
  if (error) throw new Error(error.message || "Video service request failed.");
  if (data?.error) throw new Error(data.error);
  return data;
};


function modelPrice(model, duration, resolution, multiplier, generateAudio = false, aspectRatio = "16:9", imageCount = 0) {
  const options = model?.hudby_pricing_options;
  if (!Array.isArray(options)) return null;
  const option = options.find((item) =>
    Number(item.duration) === Number(duration) &&
    String(item.resolution) === String(resolution) &&
    String(item.aspect_ratio) === String(aspectRatio) &&
    Boolean(item.generate_audio) === Boolean(generateAudio)
  );
  if (!option) return null;
  const imageFee = Number(model?.hudby_input_image_cost_cents);
  if (imageCount > 0 && (model?.hudby_frame_images_enabled === false || !Number.isFinite(imageFee))) return null;
  const providerCents = Number(option.provider_cost_cents) + (Number.isFinite(imageFee) ? imageFee * imageCount : 0);
  // Provider prices and reservation values are stored in cents. Hudby displays
  // credits at $1 = 1 credit; the 25% safety buffer is reservation-only.
  return (providerCents * Number(multiplier || 10)) / 100;
}

function modelHasAnyEstimate(model) {
  return Array.isArray(model?.hudby_pricing_options) && model.hudby_pricing_options.length > 0;
}

function formatCredits(value) {
  const credits = Number(value);
  if (!Number.isFinite(credits)) return "—";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(credits);
}

const statusLabels = {
  submitting: "Submitting", submission_unknown: "Checking submission",
  queued: "Queued", pending: "Queued", processing: "Generating", in_progress: "Generating", completed: "Ready",
  completed_settlement_pending: "Ready · billing check", failed: "Failed",
  cancelled: "Cancelled", expired: "Expired",
};

function isVideoOutputExpired(generation) {
  if (!generation || generation.mode === "analysis") return false;
  if (generation.settings?.output_expired === true) return true;
  if (!["completed", "completed_settlement_pending"].includes(generation.status)) return false;
  const expiry = generation.expires_at || generation.settings?.expires_at;
  return Boolean(expiry && Date.parse(expiry) <= Date.now());
}

export default function Video() {
  const location = useLocation();
  const navigate = useNavigate();
  const [models, setModels] = useState([]);
  const [toolModels, setToolModels] = useState({ editing: [], upscale: [], avatar: [], continuation: [] });
  const [analysisModels, setAnalysisModels] = useState([]);
  const [activeWorkspace, setActiveWorkspace] = useState("generate");
  const [activeToolId, setActiveToolId] = useState("text-to-video");
  const [multiplier, setMultiplier] = useState(10);
  const [modelId, setModelId] = useState("");
  const [videoUpload, setVideoUpload] = useState(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [parentGenerationId, setParentGenerationId] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("Spanish");
  const [upscaleFactor, setUpscaleFactor] = useState("2");
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [analysisResult, setAnalysisResult] = useState("");
  const videoFileRef = useRef(null);
  const [generations, setGenerations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState("text");
  const [duration, setDuration] = useState("");
  const [resolution, setResolution] = useState("");
  const [aspectRatio, setAspectRatio] = useState("");
  const [generateAudio, setGenerateAudio] = useState(true);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [extractingCaptions, setExtractingCaptions] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [toolSearch, setToolSearch] = useState("");
  const [settingsTab, setSettingsTab] = useState("settings");
  const fileRef = useRef(null);
  const previewRequestRef = useRef(0);
  const pendingHandoffRef = useRef(null);
  const handoffProcessedRef = useRef(false);
  const requestIdRef = useRef(null);
  const videoUploadRef = useRef(null);
  const imagesRef = useRef([]);

  const activeTool = VIDEO_STUDIO_TOOL_MAP[activeToolId] || VIDEO_STUDIO_TOOLS[0];
  const modelCatalog = { generation: models, ...toolModels, analysis: analysisModels };
  const availableModels = useMemo(() => getVideoStudioModelPool(activeTool, modelCatalog), [activeTool, models, toolModels, analysisModels]);
  const selectedModel = availableModels.find((item) => item.id === modelId) || null;
  const activeGeneration = activeId === "new" ? null : generations.find((item) => item.id === activeId) || (activeId ? null : generations[0]) || null;
  const pricingAudioMode = selectedModel?.generate_audio === true ? Boolean(generateAudio) : Boolean(selectedModel?.hudby_audio_pricing_mode);
  const pricedOptions = selectedModel?.hudby_pricing_options?.filter((option) => Boolean(option.generate_audio) === pricingAudioMode) || [];
  const supportedDurations = [...new Set(pricedOptions.map((option) => Number(option.duration)))].sort((a, b) => a - b);
  const selectedDuration = duration ? Number(duration) : supportedDurations[0];
  const supportedResolutions = [...new Set(pricedOptions.filter((option) => Number(option.duration) === selectedDuration).map((option) => option.resolution))];
  const selectedResolution = resolution || supportedResolutions[0] || "";
  const supportedRatios = [...new Set(pricedOptions.filter((option) => Number(option.duration) === selectedDuration && String(option.resolution) === String(selectedResolution)).map((option) => option.aspect_ratio))];
  const audioPricingModes = new Set((selectedModel?.hudby_pricing_options || []).map((option) => Boolean(option.generate_audio)));
  const audioToggleAvailable = selectedModel?.generate_audio === true && audioPricingModes.has(true) && audioPricingModes.has(false);
  const audioControlNote = selectedModel?.generate_audio !== true
    ? (pricingAudioMode ? "· included by model" : "· not supported")
    : audioToggleAvailable ? "" : pricingAudioMode ? "· required by pricing" : "· unavailable at this setting";
  const estimateDuration = duration ? Number(duration) : (supportedDurations[0] || null);
  const estimatedCost = useMemo(() => {
    if (!selectedModel) return null;
    if (activeTool.analysis) {
      const cents = Number(selectedModel.hudby_analysis_reservation_cents);
      return Number.isFinite(cents) && cents > 0 ? (cents * Number(multiplier || 10)) / 100 : null;
    }
    if (activeTool.modelPool === "editing") {
      const rate = Number(selectedModel.hudby_per_second_price_cents);
      return videoUpload && Number.isFinite(rate) && rate > 0 ? (rate * Number(videoUpload.duration_seconds) * Number(multiplier || 10)) / 100 : null;
    }
    if (activeTool.modelPool === "upscale") {
      const rate = Number(selectedModel.hudby_upscale_rates?.precise);
      const factor = Number(upscaleFactor);
      const mp = videoUpload ? (Number(videoUpload.width) * Number(videoUpload.height) * factor * factor) / 1000000 : 0;
      return videoUpload && Number.isFinite(rate) && rate > 0 && Number.isFinite(mp) ? (rate * mp * Number(videoUpload.duration_seconds) * Number(multiplier || 10)) / 100 : null;
    }
    if (activeTool.modelPool === "avatar") {
      const rate = Number(selectedModel.hudby_per_second_price_cents);
      const imageFee = Number(selectedModel.hudby_input_image_cost_cents || 0);
      const seconds = estimateScriptDurationSeconds(prompt);
      return Number.isFinite(rate) && rate > 0 && Number.isFinite(imageFee) && seconds
        ? ((rate * seconds + imageFee) * Number(multiplier || 10)) / 100
        : null;
    }
    return selectedModel && estimateDuration ? modelPrice(selectedModel, estimateDuration, selectedResolution, multiplier, pricingAudioMode, aspectRatio, mode === "text" ? 0 : images.length) : null;
  }, [selectedModel, activeTool, estimateDuration, selectedResolution, multiplier, pricingAudioMode, aspectRatio, mode, images.length, videoUpload, upscaleFactor, prompt]);

  const loadHistory = useCallback(async () => {
    const data = await invokeVideo({ action: "list" });
    setGenerations(data.generations || []);
    return data.generations || [];
  }, []);

  const loadModels = useCallback(async () => {
    const data = await invokeVideo({ action: "models" });
    const decorate = (item) => {
      const provider = String(item.id || "").split("/")[0];
      const rawName = String(item.name || item.id);
      const cleanName = rawName.toLowerCase().startsWith(provider.toLowerCase() + ":") ? rawName.slice(provider.length + 1).trim() : rawName;
      const options = item.hudby_pricing_options || [];
      const durations = [...new Set(options.map((option) => Number(option.duration)).filter(Number.isFinite))].sort((a, b) => a - b);
      const resolutions = [...new Set(options.map((option) => option.resolution).filter(Boolean))];
      return { ...item, name: cleanName, provider, videoMode: true, selectorSubtitle: resolutions.length ? resolutions.join(" / ") + (durations.length ? " · " + durations.join("/") + "s" : "") : (item.input_modalities || []).join(" + ") };
    };
    const available = (data.models || []).filter((item) =>
      item && typeof item.id === "string" && item.id.includes("/") &&
      Array.isArray(item.hudby_pricing_options) && item.hudby_pricing_options.length > 0
    ).map(decorate);
    const rawTools = data.tool_models || {};
    const decoratedTools = Object.fromEntries(Object.entries(rawTools).map(([key, items]) => [key, (items || []).map(decorate)]));
    setModels(available);
    setToolModels({
      editing: decoratedTools.editing || [],
      upscale: decoratedTools.upscale || [],
      avatar: decoratedTools.avatar || [],
      continuation: decoratedTools.continuation || [],
    });
    setAnalysisModels((data.analysis_models || []).map(decorate));
    setMultiplier(Number(data.multiplier) > 0 ? Number(data.multiplier) : 10);
    const preferred = ["google/veo-3.1-fast", "alibaba/wan-2.7"].find((id) => available.some((item) => item.id === id));
    setModelId((current) => current && available.some((item) => item.id === current) ? current : preferred || available[0]?.id || "");
    return available;
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([loadModels(), loadHistory()]).catch((error) => toast.error(error.message || "Could not load the video studio."))
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [loadModels, loadHistory]);

  useEffect(() => {
    if (!availableModels.some((item) => item.id === modelId)) setModelId(availableModels[0]?.id || "");
  }, [activeToolId, availableModels, modelId]);

  useEffect(() => {
    if (!selectedModel || activeTool.analysis || activeTool.requiresVideoUpload || activeTool.modelPool === "avatar") return;
    const audioPriced = (selectedModel.hudby_pricing_options || []).some((option) => option.generate_audio === true);
    const initialAudio = selectedModel.generate_audio === true && audioPriced;
    setGenerateAudio(initialAudio);
    const initialPricingAudio = selectedModel.generate_audio === true
      ? initialAudio
      : Boolean(selectedModel.hudby_audio_pricing_mode);
    const options = (selectedModel.hudby_pricing_options || []).filter((option) => option.generate_audio === initialPricingAudio);
    const availableDurations = [...new Set(options.map((option) => Number(option.duration)))].sort((a, b) => a - b);
    const initialDuration = availableDurations[0];
    const availableResolutions = [...new Set(options.filter((option) => Number(option.duration) === initialDuration).map((option) => option.resolution))];
    const initialResolution = availableResolutions[0];
    const availableRatios = [...new Set(options.filter((option) => Number(option.duration) === initialDuration && option.resolution === initialResolution).map((option) => option.aspect_ratio))];
    setDuration(initialDuration ? String(initialDuration) : "");
    setResolution(initialResolution || "");
    setAspectRatio(availableRatios[0] || "");
    if (activeTool.mode) setMode(activeTool.mode);
  }, [modelId, selectedModel?.id, activeToolId, activeTool.mode]);

  useEffect(() => {
    if (!selectedModel || activeTool.analysis || activeTool.requiresVideoUpload || activeTool.modelPool === "avatar") return;
    const pricingAudioMode = selectedModel.generate_audio === true ? Boolean(generateAudio) : Boolean(selectedModel.hudby_audio_pricing_mode);
    const options = (selectedModel.hudby_pricing_options || []).filter((option) => Boolean(option.generate_audio) === pricingAudioMode);
    const durations = [...new Set(options.map((option) => Number(option.duration)))].sort((a, b) => a - b);
    const nextDuration = durations.includes(Number(duration)) ? Number(duration) : durations[0];
    const resolutions = [...new Set(options.filter((option) => Number(option.duration) === nextDuration).map((option) => option.resolution))];
    const nextResolution = resolutions.includes(resolution) ? resolution : resolutions[0];
    const ratios = [...new Set(options.filter((option) => Number(option.duration) === nextDuration && option.resolution === nextResolution).map((option) => option.aspect_ratio))];
    if (nextDuration && String(nextDuration) !== String(duration)) setDuration(String(nextDuration));
    if (nextResolution && nextResolution !== resolution) setResolution(nextResolution);
    if (!ratios.includes(aspectRatio)) setAspectRatio(ratios[0] || "");
  }, [selectedModel?.id, selectedModel?.hudby_pricing_options, generateAudio, duration, resolution, aspectRatio, activeToolId]);

  const loadPreview = useCallback(async (generation) => {
    if (!generation || !["completed", "completed_settlement_pending"].includes(generation.status)) return;
    if (generation.mode === "analysis") {
      setAnalysisResult(String(generation.settings?.analysis_result || ""));
      setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
      return;
    }
    const requestId = ++previewRequestRef.current;
    setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
    setPreviewLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error("Please sign in again to view this video.");
      const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/videoStudio?action=content&id=${encodeURIComponent(generation.id)}`;
      const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY } });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "The video is no longer available from OpenRouter.");
      }
      const blob = await response.blob();
      const nextUrl = URL.createObjectURL(blob);
      if (requestId !== previewRequestRef.current) { URL.revokeObjectURL(nextUrl); return; }
      setPreviewUrl(nextUrl);
    } catch (error) {
      if (requestId === previewRequestRef.current) toast.error(error.message || "Could not load video preview.");
    } finally {
      if (requestId === previewRequestRef.current) setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeGeneration && ["completed", "completed_settlement_pending"].includes(activeGeneration.status)) {
      loadPreview(activeGeneration);
    } else {
      previewRequestRef.current += 1;
      setPreviewLoading(false);
      setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
    }
  }, [activeGeneration?.id, activeGeneration?.status, loadPreview]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => () => {
    previewRequestRef.current += 1;
  }, []);

  useEffect(() => {
    videoUploadRef.current = videoUpload;
  }, [videoUpload]);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => () => {
    const current = videoUploadRef.current;
    if (current?.previewUrl) URL.revokeObjectURL(current.previewUrl);
    if (current?.path) invokeVideo({ action: "delete_upload", path: current.path }).catch(() => {});
    const imagePaths = imagesRef.current.map((image) => image.path).filter(Boolean);
    if (imagePaths.length) supabase.storage.from("chat-attachments").remove(imagePaths).catch(() => {});
  }, []);

  useEffect(() => {
    const active = generations.filter((item) => ["submitting","submission_unknown","pending","in_progress","completed_settlement_pending"].includes(item.status));
    if (!active.length) return;
    let cancelled = false;
    const poll = async () => {
      for (const item of active) {
        if (cancelled) return;
        try {
          const data = await invokeVideo({ action: "status", generation_id: item.id });
          if (cancelled) return;
          setGenerations((current) => current.map((row) => row.id === item.id
            ? {
                ...row,
                ...data.generation,
                expires_at: data.generation?.expires_at || data.generation?.settings?.expires_at || row.expires_at || null,
              }
            : row));
        } catch (error) {
          console.warn("[videoStudio] status check failed:", error.message);
        }
      }
    };
    const timer = window.setInterval(poll, 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [generations]);

  const onSelectImages = async (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    const limit = Number(activeTool.maxImages || (mode === "frames" ? ((selectedModel?.supported_frame_images || []).includes("last_frame") ? 2 : 1) : 3));
    const files = selectedFiles.slice(0, limit);
    if (selectedFiles.length > limit || files.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) || files.reduce((total, file) => total + file.size, 0) > 4 * 1024 * 1024) {
      toast.error("Use up to " + limit + " image files, 2 MB each and 4 MB total.");
      event.target.value = "";
      return;
    }
    const uploadedPaths = [];
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in again before uploading video reference images.");
      const next = [];
      for (const file of files) {
        const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1] || "png";
        const path = `${authData.user.id}/video-studio/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, file, {
          contentType: file.type,
          upsert: false,
        });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);
        const { data: signedData, error: signedError } = await supabase.storage.from("chat-attachments").createSignedUrl(path, 3600);
        if (signedError || !signedData?.signedUrl) throw signedError || new Error("Could not create a secure image URL.");
        next.push({ name: file.name, data: signedData.signedUrl, path, type: file.type });
      }
      const oldPaths = images.map((image) => image.path).filter(Boolean);
      setImages(next);
      if (oldPaths.length) await supabase.storage.from("chat-attachments").remove(oldPaths);
    } catch (error) {
      if (uploadedPaths.length) await supabase.storage.from("chat-attachments").remove(uploadedPaths);
      toast.error(error.message || "Could not upload reference images.");
    }
    event.target.value = "";
  };

  const clearImages = async () => {
    const paths = images.map((image) => image.path).filter(Boolean);
    setImages([]);
    if (paths.length) {
      const { error } = await supabase.storage.from("chat-attachments").remove(paths);
      if (error) console.warn("[videoStudio] Could not clean up unused input images:", error.message);
    }
  };

  const removeImage = async (index) => {
    const image = images[index];
    setImages((current) => current.filter((_, i) => i !== index));
    if (image?.path) {
      const { error } = await supabase.storage.from("chat-attachments").remove([image.path]);
      if (error) console.warn("[videoStudio] Could not remove input image:", error.message);
    }
  };

  const selectTool = async (tool) => {
    if (tool.enabled === false) {
      toast.info(tool.disabledReason || "This workflow is not available yet.");
      return;
    }
    setActiveWorkspace(tool.workspace);
    setActiveToolId(tool.id);
    setSettingsTab("settings");
    setMode(tool.mode || "text");
    setPrompt("");
    setParentGenerationId("");
    setConsentConfirmed(false);
    setAnalysisResult("");
    setShowAdvanced(false);
    requestIdRef.current = null;
    await clearImages();
    const pool = getVideoStudioModelPool(tool, modelCatalog);
    setModelId(pool[0]?.id || "");
  };

  useEffect(() => {
    const handoff = location.state?.hudbyHandoff;
    if (!handoff) {
      handoffProcessedRef.current = false;
      return;
    }
    if (handoff.target !== "video" || handoff.kind !== "image") {
      handoffProcessedRef.current = false;
      return;
    }
    if (handoffProcessedRef.current || loading) return;

    const tool = VIDEO_STUDIO_TOOLS.find((item) => item.id === handoff.toolId);
    const file = handoff.file;
    if (!tool || tool.id !== "image-to-video" || tool.enabled === false || !(typeof File !== "undefined" && file instanceof File)) {
      handoffProcessedRef.current = true;
      toast.error(tool?.disabledReason || "This image handoff is not supported.");
      navigate(location.pathname, { replace: true, state: null });
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      handoffProcessedRef.current = true;
      toast.error("This image does not meet Video Studio's existing reference upload requirements.");
      navigate(location.pathname, { replace: true, state: null });
      return;
    }
    if (!getVideoStudioModelPool(tool, modelCatalog).length) {
      handoffProcessedRef.current = true;
      toast.error("No verified image-to-video model is currently available.");
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    handoffProcessedRef.current = true;
    pendingHandoffRef.current = { ...handoff, toolId: tool.id };
    setActiveId("new");
    selectTool(tool).catch((error) => {
      pendingHandoffRef.current = null;
      toast.error(error.message || "Could not prepare the image-to-video handoff.");
      navigate(location.pathname, { replace: true, state: null });
    });
  }, [location.state, location.pathname, navigate, loading, modelCatalog, selectTool]);

  useEffect(() => {
    const handoff = pendingHandoffRef.current;
    if (!handoff || activeToolId !== handoff.toolId) return;
    pendingHandoffRef.current = null;
    setPrompt("");
    void onSelectImages({ target: { files: [handoff.file], value: "" } });
    navigate(location.pathname, { replace: true, state: null });
    toast.info("Image added as a temporary Video Studio reference. Add a motion prompt to continue.");
  }, [activeToolId, location.pathname, navigate, onSelectImages]);

  const uploadVideoFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.type !== "video/mp4" || file.size <= 0 || file.size > 100 * 1024 * 1024) {
      toast.error("Choose an MP4 video no larger than 100 MB.");
      return;
    }
    setVideoUploading(true);
    setVideoUploadProgress(0);
    let preview = "";
    let uploadPath = "";
    try {
      preview = URL.createObjectURL(file);
      const metadata = await new Promise((resolve, reject) => {
        const element = document.createElement("video");
        element.preload = "metadata";
        element.onloadedmetadata = () => resolve({ duration_seconds: element.duration, width: element.videoWidth, height: element.videoHeight });
        element.onerror = () => reject(new Error("The MP4 metadata could not be read. Please export a standard MP4 and try again."));
        element.src = preview;
      });
      if (!metadata.duration_seconds || !metadata.width || !metadata.height) throw new Error("The video metadata is incomplete.");
      const prepared = await invokeVideo({ action: "prepare_upload", kind: "video", content_type: file.type, file_size: file.size });
      const upload = prepared.upload;
      uploadPath = upload.path;
      setVideoUploadProgress(20);
      const { error: uploadError } = await supabase.storage.from(upload.bucket || "video-studio")
        .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type });
      if (uploadError) throw uploadError;
      setVideoUploadProgress(100);
      if (videoUpload?.path) await invokeVideo({ action: "delete_upload", path: videoUpload.path }).catch(() => {});
      if (videoUpload?.previewUrl) URL.revokeObjectURL(videoUpload.previewUrl);
      setVideoUpload({ path: upload.path, name: file.name, size: file.size, previewUrl: preview, ...metadata });
      toast.success("Video uploaded securely.");
    } catch (error) {
      if (uploadPath) await invokeVideo({ action: "delete_upload", path: uploadPath }).catch(() => {});
      if (preview) URL.revokeObjectURL(preview);
      toast.error(error.message || "Could not upload the video.");
    } finally {
      setVideoUploading(false);
    }
  };

  const removeVideoUpload = async () => {
    if (!videoUpload) return;
    const current = videoUpload;
    setVideoUpload(null);
    if (current.previewUrl) URL.revokeObjectURL(current.previewUrl);
    try {
      await invokeVideo({ action: "delete_upload", path: current.path });
    } catch (error) {
      toast.error(error.message || "Could not remove the uploaded video.");
    }
  };

  const createVideo = async () => {
    if (!selectedModel) return toast.error("No verified model is available for this tool.");
    const promptRequired = !activeTool.analysis && !activeTool.language && activeTool.id !== "video-upscaling";
    if (promptRequired && !prompt.trim()) return toast.error("Enter a prompt or script before continuing.");
    if (activeTool.requiresVideoUpload && !videoUpload) return toast.error("Upload an MP4 video first.");
    if (activeTool.requiresParent && !parentGenerationId) return toast.error("Choose a completed video to continue.");
    if (activeTool.requiresConsent && !consentConfirmed) return toast.error("Confirm that you have permission to use this person's likeness and voice.");
    if (activeTool.language && !targetLanguage.trim()) return toast.error("Enter a target language.");
    if (activeTool.mode !== "text" && activeTool.requiresImages && !images.length) return toast.error("Add the required reference image.");
    if (activeTool.mode === "frames" && (!(selectedModel.supported_frame_images || []).length || !selectedModel.hudby_frame_images_enabled)) return toast.error("Frame-image pricing or support is not verified for this model.");
    if (activeTool.mode === "references" && !selectedModel.supports_references) return toast.error("Reference-to-video inputs are not verified for this model.");
    if (activeTool.forceAudio && selectedModel.generate_audio !== true) return toast.error("No selected model supports native video audio.");
    if (estimatedCost === null) return toast.error("A reliable estimate is unavailable for these settings. Choose another model or adjust the inputs.");

    setSubmitting(true);
    try {
      const supportedFrameRoles = selectedModel.supported_frame_images || [];
      const imagePayload = images.map((image, index) => ({
        type: "image_url",
        image_url: { url: image.data },
        ...(activeTool.mode === "frames" ? {
          frame_type: activeTool.frameRole || (index === 0
            ? (supportedFrameRoles.includes("first_frame") ? "first_frame" : "last_frame")
            : "last_frame")
        } : {}),
      }));
      const request = {
        action: activeTool.analysis ? "analyze" : "create",
        tool: activeTool.id,
        model: modelId,
        prompt: prompt.trim(),
      };
      if (activeTool.requiresVideoUpload && videoUpload) request.video_input_path = videoUpload.path;
      if (activeTool.modelPool === "generation" || activeTool.requiresParent) {
        if (activeTool.requiresParent) request.parent_generation_id = parentGenerationId;
        // OpenRouter's POST /videos request requires the selected generation
        // settings. Keep these on every standard generation request, not only
        // continuation jobs.
        request.duration = Number(duration || estimateDuration);
        request.resolution = selectedResolution;
        request.aspect_ratio = aspectRatio || supportedRatios[0];
        request.generate_audio = Boolean(generateAudio);
      }
      if (activeTool.language) request.target_language = targetLanguage;
      if (activeTool.modelPool === "upscale") request.upscale_factor = Number(upscaleFactor);
      if (activeTool.requiresConsent) {
        request.consent_confirmed = true;
        request.duration = estimateScriptDurationSeconds(prompt);
        request.input_references = imagePayload.map(({ frame_type, ...item }) => item);
        request.input_storage_paths = images.map((image) => image.path);
      } else if (activeTool.mode === "frames") {
        request.mode = "frames";
        request.frame_images = imagePayload;
        request.input_storage_paths = images.map((image) => image.path);
      } else if (activeTool.mode === "references") {
        request.mode = "references";
        request.input_references = imagePayload.map(({ frame_type, ...item }) => item);
        request.input_storage_paths = images.map((image) => image.path);
      } else if (activeTool.mode === "text") {
        request.mode = "text";
      }
      if (activeTool.forceAudio) request.generate_audio = true;
      if (activeTool.modelPool === "avatar" && estimateScriptDurationSeconds(prompt) > 180) {
        return toast.error("Shorten the script to an estimated maximum of 180 seconds.");
      }
      const requestSignature = JSON.stringify(request);
      if (!requestIdRef.current || requestIdRef.current.signature !== requestSignature) {
        requestIdRef.current = { signature: requestSignature, id: crypto.randomUUID() };
      }
      request.request_id = requestIdRef.current.id;

      const data = await invokeVideo(request);
      const created = data.generation;
      requestIdRef.current = null;
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      if (created.mode === "analysis") setAnalysisResult(String(created.settings?.analysis_result || ""));
      setPrompt("");
      setImages([]);
      if (activeTool.requiresVideoUpload && videoUpload?.previewUrl) {
        URL.revokeObjectURL(videoUpload.previewUrl);
        setVideoUpload(null);
      }
      toast.success(activeTool.analysis ? "Video analysis completed." : "Video job submitted.");
    } catch (error) {
      toast.error(error.message || "Could not start this video workflow.");
    } finally { setSubmitting(false); }
  };

  const deleteGeneration = async (generation) => {
    try {
      await invokeVideo({ action: "delete", id: generation.id });
      setGenerations((current) => current.filter((item) => item.id !== generation.id));
      if (activeId === generation.id) { setActiveId("new"); setPreviewUrl(""); }
      toast.success("Generation removed from history.");
    } catch (error) { toast.error(error.message || "Could not remove generation."); }
  };

  const downloadVideo = () => {
    if (!previewUrl || !activeGeneration) return;
    const anchor = document.createElement("a");
    anchor.href = previewUrl;
    anchor.download = `hudby-video-${activeGeneration.id}.mp4`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const continueInAudio = (toolId) => {
    const videoPrompt = String(activeGeneration?.prompt || "").trim();
    if (!videoPrompt) {
      toast.error("This video has no saved creative prompt to reuse.");
      return;
    }
    let prompt = videoPrompt;
    if (toolId === "background-music") {
      prompt = `Instrumental background music for a video with this creative brief:\n${videoPrompt}\nCreate a music bed that matches the visual mood and pacing.`;
    } else if (toolId === "sound-effects") {
      prompt = `Sound effects for a video with this creative brief:\n${videoPrompt}\nCreate effects that match the described action and environment.`;
    }
    navigate("/voice-audio", {
      state: { hudbyHandoff: { target: "voice-audio", toolId, prompt, source: "video-prompt" } },
    });
  };

  const createVideoCaptions = async () => {
    if (!activeGeneration || !previewUrl || isVideoOutputExpired(activeGeneration)) {
      toast.error("Load an available video before creating captions.");
      return;
    }
    setExtractingCaptions(true);
    try {
      const extracted = await extractAudioFromVideo(previewUrl, "hudby-video-" + activeGeneration.id + "-audio");
      navigate("/voice-audio", {
        state: {
          hudbyHandoff: {
            target: "voice-audio",
            toolId: "captioning",
            source: "video-audio",
            file: extracted.file,
            durationSeconds: extracted.durationSeconds,
            sourceVideoGenerationId: activeGeneration.id,
          },
        },
      });
    } catch (error) {
      toast.error(error?.message || "Could not extract audio from this video.");
    } finally {
      setExtractingCaptions(false);
    }
  };

  const activeOutputExpired = isVideoOutputExpired(activeGeneration);
  const busy = submitting || (activeGeneration && ["submitting","queued","pending","processing","in_progress","submission_unknown"].includes(activeGeneration.status));
  const ActiveToolIcon = VIDEO_TOOL_ICONS[activeToolId] || Film;
  const visibleTools = VIDEO_STUDIO_TOOLS.filter((tool) => {
    if (!toolSearch.trim()) return tool.workspace === activeWorkspace;
    return (tool.label + " " + tool.description + " " + tool.workspace).toLowerCase().includes(toolSearch.trim().toLowerCase());
  });
  const quickPrompts = activeTool.analysis
    ? ["Summarize the key events", "What happens at the start?", "List the objects and people", "Describe the camera work"]
    : ["Slow dolly in", "Orbit shot", "Handheld camera", "Drone flyover", "Tilt up", "Slow motion"];
  const canSubmit = !loading && !submitting && Boolean(selectedModel) &&
    !(activeTool.requiresVideoUpload && (!videoUpload || videoUploading)) &&
    !(activeTool.requiresParent && !parentGenerationId) &&
    !(activeTool.requiresConsent && !consentConfirmed) &&
    !(activeTool.language && !targetLanguage.trim()) &&
    !(activeTool.mode !== "text" && activeTool.requiresImages && !images.length) &&
    !(activeTool.modelPool === "avatar" && estimateScriptDurationSeconds(prompt) > 180) &&
    !(activeTool.id !== "video-upscaling" && !activeTool.analysis && !activeTool.language && !prompt.trim()) &&
    estimatedCost !== null;

  return (
    <div className="video-studio video-studio--reference" data-workspace={activeWorkspace} data-tool-id={activeToolId}>
      <header className="video-studio__top">
        <div className="video-studio__top-brand">
          <span className="video-studio__top-mark"><Film size={20} /></span>
          <div className="min-w-0">
            <h1>Video Studio</h1>
            <p>Generate, edit, extend and understand video with live OpenRouter models.</p>
          </div>
        </div>
        <div className="video-studio__top-actions">
          <span className="video-studio__live"><i />{availableModels.length} models available</span>
          <button type="button" className="video-studio__new" onClick={() => { setActiveId("new"); setPreviewUrl(""); setAnalysisResult(""); setPrompt(""); requestIdRef.current = null; }}>
            <Plus size={15} /> New video
          </button>
        </div>
      </header>

      <div className="video-studio__workspace">
        <nav className="video-studio__tool-rail" aria-label="Video workflows">
          <label className="video-studio__tool-search">
            <ScanEye size={15} />
            <input type="search" value={toolSearch} onChange={(event) => setToolSearch(event.target.value)} placeholder="Search workflows…" aria-label="Search video workflows" />
          </label>
          <div className="video-studio__tool-list">
            {toolSearch.trim()
              ? visibleTools.length
                ? visibleTools.map((tool) => {
                    const ToolIcon = VIDEO_TOOL_ICONS[tool.id] || Film;
                    const pool = getVideoStudioModelPool(tool, modelCatalog);
                    const unavailable = tool.enabled === false || pool.length === 0;
                    return (
                      <button key={tool.id} type="button" aria-pressed={activeToolId === tool.id} disabled={unavailable} onClick={() => selectTool(tool)} className={activeToolId === tool.id ? "video-studio__tool is-active" : "video-studio__tool"}>
                        <span className="video-studio__tool-symbol"><ToolIcon size={15} /></span>
                        <span className="video-studio__tool-label">{tool.label}<small>{tool.description}</small></span>
                      </button>
                    );
                  })
                : <div className="video-studio__tool-empty">No workflows match your search.</div>
              : VIDEO_STUDIO_WORKSPACES.map((workspace) => {
                  const tools = VIDEO_STUDIO_TOOLS.filter((tool) => tool.workspace === workspace.id);
                  return (
                    <section className="video-studio__tool-group" key={workspace.id}>
                      <button type="button" className={activeWorkspace === workspace.id ? "video-studio__group-title is-active" : "video-studio__group-title"} onClick={() => {
                        setActiveWorkspace(workspace.id);
                        const firstTool = tools[0];
                        if (firstTool) selectTool(firstTool);
                      }}>{workspace.label}</button>
                      {tools.map((tool) => {
                        const ToolIcon = VIDEO_TOOL_ICONS[tool.id] || Film;
                        const pool = getVideoStudioModelPool(tool, modelCatalog);
                        const unavailable = tool.enabled === false || pool.length === 0;
                        return (
                          <button key={tool.id} type="button" aria-pressed={activeToolId === tool.id} disabled={unavailable} title={unavailable ? (tool.disabledReason || "No verified provider model is currently available.") : tool.description} onClick={() => selectTool(tool)} className={activeToolId === tool.id ? "video-studio__tool is-active" : "video-studio__tool"}>
                            <span className="video-studio__tool-symbol"><ToolIcon size={15} /></span>
                            <span className="video-studio__tool-label">{tool.label}<small>{tool.description}</small></span>
                          </button>
                        );
                      })}
                    </section>
                  );
                })}
          </div>
        </nav>

        <main className="video-studio__canvas">
          <div className="video-studio__canvas-head">
            <div className="video-studio__canvas-title">
              <span className="video-studio__canvas-icon"><ActiveToolIcon size={17} /></span>
              <div><h2>{activeTool.label}</h2><p>{activeTool.description}</p></div>
            </div>
            <div className="video-studio__canvas-status">
              {activeGeneration ? <><i className={activeGeneration.status === "completed" ? "is-ready" : activeGeneration.status === "failed" || activeOutputExpired ? "is-error" : "is-working"} />{activeOutputExpired ? "Output expired" : statusLabels[activeGeneration.status] || activeGeneration.status}</> : <><i className="is-ready" />Ready to create</>}
            </div>
          </div>

          <div className="video-studio__stage-wrap">
            <div className="video-studio__stage" data-ratio={aspectRatio || "16:9"}>
              {activeGeneration?.mode === "analysis" && (analysisResult || activeGeneration.settings?.analysis_result)
                ? <div className="video-studio__analysis-result"><div className="video-studio__result-heading"><FileText size={16} /> Video analysis</div><div>{analysisResult || activeGeneration.settings.analysis_result}</div></div>
                : previewUrl
                  ? <video src={previewUrl} controls playsInline className="video-studio__video" />
                  : previewLoading
                    ? <div className="video-studio__stage-message"><Loader2 className="animate-spin" size={30} /><strong>Loading your video</strong><span>Preparing your private preview…</span></div>
                    : activeOutputExpired
                      ? <div className="video-studio__stage-message"><Clock3 size={30} /><strong>This video output has expired</strong><span>The temporary output is no longer available and cannot be recovered.</span></div>
                      : activeGeneration?.status === "expired"
                        ? <div className="video-studio__stage-message"><Clock3 size={30} /><strong>This video generation expired</strong><span>The provider job expired before a downloadable output was available.</span></div>
                        : busy
                          ? <div className="video-studio__stage-message"><Loader2 className="animate-spin" size={30} /><strong>Your video is being created</strong><span>This can take a few minutes. You can safely leave this page.</span></div>
                          : activeGeneration?.status === "failed"
                            ? <div className="video-studio__stage-message"><AlertCircle size={30} /><strong>Video generation failed</strong><span>{activeGeneration.error_message || "The video provider could not complete this request."}</span></div>
                            : <div className="video-studio__stage-message video-studio__stage-empty"><span className="video-studio__stage-emblem"><Film size={25} /></span><strong>{activeTool.analysis ? "Understand your video" : activeTool.modelPool === "editing" || activeTool.modelPool === "upscale" ? "Transform your footage" : "Your next creation starts here"}</strong><span>{activeTool.description} Add your source media and describe what you want to achieve.</span></div>}
            </div>

            {activeGeneration && activeGeneration.mode !== "analysis" && ["completed", "completed_settlement_pending"].includes(activeGeneration.status) && activeGeneration.expires_at && (
              <TemporaryOutputNotice
                expiresAt={activeGeneration.expires_at}
                isBillingPending={activeGeneration.status === "completed_settlement_pending"}
                onExpired={() => {
                  previewRequestRef.current += 1;
                  setPreviewLoading(false);
                  setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
                  setGenerations((current) => current.map((row) => row.id === activeGeneration.id
                    ? { ...row, settings: { ...(row.settings || {}), output_status: "expired", output_expired: true, output_expired_at: row.settings?.output_expired_at || new Date().toISOString() } }
                    : row));
                }}
              />
            )}

            {activeGeneration?.status === "completed" && activeGeneration?.mode !== "analysis" && activeGeneration?.prompt?.trim() && (
              <div className="video-studio__audio-handoff">
                <div className="video-studio__audio-handoff-copy">
                  <strong>Continue in Voice &amp; Audio</strong>
                  <span>Extract timed captions from this video's audio, or reuse its creative brief for voiceover and sound design.</span>
                </div>
                <div className="video-studio__audio-handoff-actions">
                  <button type="button" onClick={createVideoCaptions} disabled={extractingCaptions || !previewUrl || activeOutputExpired} className="hudby-glass-btn disabled:opacity-50">
                    {extractingCaptions ? <Loader2 size={13} className="animate-spin" /> : <Captions size={13} />}{extractingCaptions ? "Extracting audio…" : "Create captions"}
                  </button>
                  <button type="button" onClick={() => continueInAudio("voiceover")} className="hudby-glass-btn"><Mic size={13} /> Voiceover</button>
                  <button type="button" onClick={() => continueInAudio("background-music")} className="hudby-glass-btn"><Music2 size={13} /> Soundtrack</button>
                  <button type="button" onClick={() => continueInAudio("sound-effects")} className="hudby-glass-btn"><AudioLines size={13} /> Sound effects</button>
                </div>
              </div>
            )}
            {activeGeneration?.status === "completed_settlement_pending" && <div className="video-studio__billing-note"><AlertCircle size={15} /><span>Your video is ready. Billing reconciliation is still pending, so reserved credits remain held.</span></div>}
            {activeGeneration?.status === "failed" && <div className="video-studio__failure-note"><strong>Video generation failed</strong><span>{activeGeneration.error_message || "The video provider could not complete this request."}</span><small>Your reserved credits are reconciled by the video service. Try another supported model if the provider continues to fail.</small></div>}
            <div className="video-studio__result-actions">
              <span>{activeGeneration?.model || (selectedModel ? selectedModel.name : "No model selected")}</span>
              <div>
                {activeGeneration && ["completed","failed","expired","cancelled"].includes(activeGeneration.status) && <button type="button" onClick={() => deleteGeneration(activeGeneration)}><Trash2 size={14} /> Remove</button>}
                {previewUrl && <button type="button" onClick={downloadVideo}><ArrowDownToLine size={14} /> Download</button>}
              </div>
            </div>
          </div>

          <div className="video-studio__prompt-composer">
            <div className="video-studio__quick-prompts">
              {quickPrompts.map((value) => <button type="button" key={value} onClick={() => setPrompt((current) => current.trim() ? current.trim().replace(/[,\s]+$/, "") + ", " + value : value)}>{value}</button>)}
            </div>
            <label htmlFor="video-studio-prompt" className="video-studio__prompt-label">{activeTool.promptLabel || "CREATIVE DIRECTION"}</label>
            <div className="video-studio__prompt-box">
              <textarea id="video-studio-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={5000} rows={3} placeholder={activeTool.promptPlaceholder || "Describe what you want to create…"} aria-label={activeTool.promptLabel || "Video prompt"} />
              <div className="video-studio__prompt-footer">
                <span>{prompt.length.toLocaleString()} / 5,000</span>
                <span className="video-studio__prompt-cost">{estimatedCost === null ? "Estimate unavailable" : formatCredits(estimatedCost) + " credits"}</span>
                <button type="button" onClick={createVideo} disabled={!canSubmit}>
                  {submitting ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                  {submitting ? "Processing…" : activeTool.buttonLabel || "Generate video"}
                </button>
              </div>
            </div>
          </div>
        </main>

        <aside className="video-studio__settings-rail">
          <div className="video-studio__side-tabs" role="tablist" aria-label="Video settings and library">
            <button type="button" role="tab" aria-selected={settingsTab === "settings"} className={settingsTab === "settings" ? "is-active" : ""} onClick={() => setSettingsTab("settings")}>Settings</button>
            <button type="button" role="tab" aria-selected={settingsTab === "library"} className={settingsTab === "library" ? "is-active" : ""} onClick={() => setSettingsTab("library")}>Library <span>{generations.length}</span></button>
          </div>

          {settingsTab === "library" ? (
            <div className="video-studio__library-panel">
              <div className="video-studio__rail-heading"><strong>Your videos</strong><span>{generations.length} saved</span></div>
              {loading && <div className="video-studio__rail-empty">Loading your library…</div>}
              {!loading && generations.length === 0 && <div className="video-studio__rail-empty"><Film size={24} /><strong>Nothing here yet</strong><span>Your completed videos and analysis results will appear here.</span></div>}
              {generations.map((item) => (
                <button type="button" key={item.id} onClick={() => setActiveId(item.id)} className={activeId === item.id ? "video-studio__library-item is-active" : "video-studio__library-item"}>
                  <span className="video-studio__library-item-icon"><Film size={15} /></span>
                  <span className="video-studio__library-item-copy"><strong>{item.prompt || VIDEO_STUDIO_TOOL_MAP[item.settings?.tool]?.label || "Untitled video"}</strong><small>{item.model}</small></span>
                  <span className={isVideoOutputExpired(item) || ["failed","expired"].includes(item.status) ? "video-studio__library-status is-error" : item.status === "completed" ? "video-studio__library-status is-ready" : "video-studio__library-status is-working"} title={statusLabels[item.status] || item.status} />
                </button>
              ))}
            </div>
          ) : (
            <div className="video-studio__settings-content">
              <div className="video-studio__rail-heading"><strong>Generation settings</strong><span>{availableModels.length} models</span></div>
              <section className="video-studio__setting-section">
                <div className="video-studio__setting-heading"><strong>Model</strong><small>Routes verified for this workflow</small></div>
                <VideoModelPicker value={modelId} options={availableModels} onChange={setModelId} loading={loading} onRetry={loadModels} disabled={loading} />
              </section>

              {(activeTool.requiresVideoUpload || activeTool.mode !== "text" || activeTool.requiresParent) && <section className="video-studio__setting-section">
                <div className="video-studio__setting-heading"><strong>Source media</strong><small>{activeTool.mode === "frames" ? "Add the opening and optional ending frame" : activeTool.mode === "references" ? "Add images to guide the generated scene" : activeTool.requiresParent ? "Choose a completed video to extend" : "Upload the clip you want to work with"}</small></div>

                {activeTool.requiresVideoUpload && <div className="video-studio__upload-card">
                  <div className="video-studio__upload-head"><strong>Source video</strong><span>MP4 · up to 100 MB</span></div>
                  {!videoUpload ? <button type="button" onClick={() => videoFileRef.current?.click()} disabled={videoUploading} className="video-studio__upload-drop">
                    {videoUploading ? <Loader2 className="animate-spin" size={18} /> : <Upload size={18} />}
                    <strong>{videoUploading ? "Uploading " + videoUploadProgress + "%" : "Upload an MP4 video"}</strong>
                    <small>Private upload · metadata is verified on the server</small>
                  </button> : <div className="video-studio__uploaded-video">
                    <video src={videoUpload.previewUrl} controls playsInline />
                    <div><span>{videoUpload.name}</span><small>{Math.round(videoUpload.duration_seconds)}s · {videoUpload.width} × {videoUpload.height}</small></div>
                    <button type="button" onClick={removeVideoUpload}>Remove uploaded video</button>
                  </div>}
                  <input ref={videoFileRef} type="file" accept="video/mp4,.mp4" onChange={uploadVideoFile} className="hidden" />
                </div>}

                {activeTool.requiresParent && <div className="video-studio__setting-field">
                  <label htmlFor="video-studio-parent">Video to continue</label>
                  <select id="video-studio-parent" value={parentGenerationId} onChange={(event) => setParentGenerationId(event.target.value)}>
                    <option value="">Choose a completed generation…</option>
                    {generations.filter((item) => item.status === "completed" && item.model === modelId).map((item) => <option key={item.id} value={item.id}>{item.prompt?.slice(0, 70) || item.id}</option>)}
                  </select>
                </div>}

                {activeTool.mode && activeTool.mode !== "text" && <div className="video-studio__reference-upload">
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={images.length >= Number(activeTool.maxImages || 3)}>
                    <Upload size={17} /><strong>{activeTool.mode === "frames" ? (activeTool.frameRole === "last_frame" ? "Add ending frame" : activeTool.frameRole === "first_frame" ? "Add starting frame" : images.length === 0 ? "Add starting frame" : images.length === 1 ? "Add ending frame" : "Frame sequence ready") : "Add reference images"}</strong>
                    <small>{activeTool.mode === "frames" ? "Starting frame first · ending frame second · only supported frame roles are sent" : "PNG, JPG or WebP · 2 MB each / 4 MB total · secure temporary image links"}</small>
                  </button>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={onSelectImages} className="hidden" />
                  {images.length > 0 && <div className="video-studio__reference-list">{images.map((image, index) => <div key={image.name + index} className="video-studio__reference-item"><img src={image.data} alt="" /><span><strong>{mode === "frames" ? (index === 0 ? "Starting frame" : "Ending frame") : "Reference " + (index + 1)}</strong><small title={image.name}>{image.name}</small></span><button type="button" aria-label={"Remove " + image.name} onClick={() => removeImage(index)}><X size={14} /></button></div>)}<button type="button" className="video-studio__clear-references" onClick={clearImages}>Remove all reference images</button></div>}
                  {activeTool.mode === "frames" && <p>{activeTool.frameRole === "last_frame" ? "This image is used as the ending frame." : activeTool.frameRole === "first_frame" ? "This image is used as the opening frame." : "Frame order matters: first image sets the opening composition; second guides the ending composition."}</p>}
                  {activeTool.mode === "references" && <p>Reference images guide the scene; they are not fixed opening or ending frames.</p>}
                </div>}
              </section>}

              {activeTool.requiresConsent && <label className="video-studio__consent"><input type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} /><span>I have permission to use this person's likeness and voice, and the uploaded image and script do not violate their rights.</span></label>}

              {activeTool.language && <section className="video-studio__setting-section">
                <div className="video-studio__setting-field"><label htmlFor="video-studio-language">Target language</label><input id="video-studio-language" value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)} placeholder="e.g. Spanish, French, Japanese" /></div>
              </section>}

              {activeTool.modelPool === "upscale" && selectedModel && <section className="video-studio__setting-section">
                <div className="video-studio__setting-field"><label htmlFor="video-studio-upscale">Upscale factor · precise</label><input id="video-studio-upscale" type="range" min={Number(selectedModel.upscale_factor?.min ?? 1)} max={Number(selectedModel.upscale_factor?.max ?? 4)} step="0.5" value={upscaleFactor} onChange={(event) => setUpscaleFactor(event.target.value)} /><div className="video-studio__range-labels"><span>{selectedModel.upscale_factor?.min ?? 1}×</span><strong>{upscaleFactor}×</strong><span>{selectedModel.upscale_factor?.max ?? 4}×</span></div></div>
              </section>}

              {(activeTool.modelPool === "generation" || activeTool.requiresParent) && <section className="video-studio__setting-section">
                <div className="video-studio__setting-heading"><strong>Video format</strong><small>Only provider-priced options are selectable</small></div>
                <div className="video-studio__format-grid">
                  <div className="video-studio__setting-field"><label htmlFor="video-studio-duration">Duration</label><select id="video-studio-duration" value={duration} onChange={(event) => setDuration(event.target.value)}>{supportedDurations.length ? supportedDurations.map((value) => <option key={value} value={value}>{value}s</option>) : <option value="">Not listed by model</option>}</select></div>
                  <div className="video-studio__setting-field"><label htmlFor="video-studio-resolution">Resolution</label><select id="video-studio-resolution" value={resolution} onChange={(event) => setResolution(event.target.value)}>{(supportedResolutions.length ? supportedResolutions : ["Default"]).map((value) => <option key={value} value={value === "Default" ? "" : value}>{value}</option>)}</select></div>
                </div>
                {supportedRatios.length > 0 && <div className="video-studio__setting-field"><label>Aspect ratio</label><div className="video-studio__ratio-grid">{supportedRatios.map((ratio) => <button key={ratio} type="button" aria-pressed={aspectRatio === ratio} onClick={() => setAspectRatio(ratio)}>{ratio}</button>)}</div></div>}
              </section>}

              {(activeTool.modelPool === "generation" || activeTool.requiresParent) && <section className="video-studio__setting-section">
                <button type="button" className="video-studio__advanced-toggle" aria-expanded={showAdvanced} onClick={() => setShowAdvanced((value) => !value)}><span>Advanced settings</span><ChevronDown size={15} /></button>
                {showAdvanced && <label className="video-studio__audio-toggle"><span><AudioLines size={15} /> Generate audio <small>{audioControlNote}</small></span><input type="checkbox" checked={generateAudio && selectedModel?.generate_audio === true} disabled={!audioToggleAvailable || activeTool.forceAudio} onChange={(event) => setGenerateAudio(event.target.checked)} /></label>}
              </section>}

              <div className="video-studio__estimate">
                <div><span>Estimated cost</span><small>Hudby Credits</small></div>
                <strong>{estimatedCost === null ? "—" : formatCredits(estimatedCost)} <small>credits</small></strong>
                <p>{estimatedCost === null ? "A verified price cannot be calculated for these settings. Choose another model or adjust the inputs." : "Estimated from verified provider pricing. Final usage is reconciled by the video service."}</p>
              </div>
              <div className="video-studio__retention-note"><Clock3 size={13} /> Generated video outputs are private and retained for 24 hours.</div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}