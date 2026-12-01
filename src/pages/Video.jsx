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
  

  return (
    <div className="video-studio h-full min-h-0 flex flex-col gap-0 overflow-hidden" data-workspace={activeWorkspace} data-tool-id={activeToolId}>
      <header className="video-studio__header">
        <div className="video-studio__brand">
          <span className="video-studio__brand-icon"><Film size={21} /></span>
          <div className="min-w-0">
            <span className="video-studio__eyebrow">CREATIVE STUDIO</span>
            <h1>Video Studio</h1>
            <p>Create, transform and refine video with AI-powered workflows.</p>
          </div>
        </div>
        <div className="video-studio__header-meta">Creation · Editing · Analysis</div>
      </header>
      <div className="video-studio__layout grid flex-1 min-h-0">
        
          <aside className="video-studio__history hudby-glass-card rounded-2xl p-3 flex flex-col min-h-0 overflow-hidden">
            <div className="video-studio__history-heading">
              <div><span className="video-studio__eyebrow">YOUR LIBRARY</span><strong>Recent videos</strong></div>
              <button onClick={() => { setActiveId("new"); setPreviewUrl(""); }} aria-label="Start a new video" className="video-studio__new-button hudby-glass-btn h-8 w-8 rounded-lg flex items-center justify-center" title="New video">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="video-studio__history-list space-y-2 overflow-y-auto pr-1 min-h-0">
              {loading && <div className="hudby-muted text-xs p-3">Loading your videos…</div>}
              {!loading && generations.length === 0 && <div className="rounded-xl border border-dashed border-[rgba(var(--hudby-border-rgb),0.7)] p-4 text-center"><Film className="h-6 w-6 mx-auto hudby-muted mb-2"/><p className="hudby-muted text-xs">Your generated videos will appear here.</p></div>}
              {generations.map((item) => (
                <button key={item.id} onClick={() => setActiveId(item.id)} className={`video-studio__history-item w-full text-left rounded-xl p-3 border transition-colors ${activeId === item.id ? "is-active border-[rgba(var(--hudby-accent-rgb),0.55)] bg-[rgba(var(--hudby-accent-rgb),0.08)]" : "border-transparent hover:bg-[rgba(var(--hudby-border-rgb),0.16)]"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium hudby-text-bright truncate">{item.prompt || "Untitled video"}</span>
                    <span className={`h-2 w-2 rounded-full shrink-0 ${isVideoOutputExpired(item) || ["failed","expired"].includes(item.status) ? "bg-red-400" : item.status === "completed" ? "bg-emerald-500" : "bg-amber-400"}`}/>
                  </div>
                  <div className="hudby-muted text-[11px] mt-1 flex items-center justify-between gap-2">
                    <span className="truncate">{item.model}</span>
                    <span className="shrink-0">{isVideoOutputExpired(item) ? (item.status === "completed_settlement_pending" ? "Output expired · billing check" : "Output expired") : statusLabels[item.status] || item.status}</span>
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="video-studio__preview hudby-glass-card rounded-2xl p-3 sm:p-4 flex flex-col min-h-0 overflow-hidden">
            {activeGeneration && <span className="video-studio__floating-status">{activeOutputExpired ? "Output expired" : statusLabels[activeGeneration.status] || activeGeneration.status}</span>}
            <div className="video-studio__stage flex-1 min-h-[180px] rounded-xl overflow-hidden bg-black/90 flex items-center justify-center relative">
              {activeGeneration?.mode === "analysis" && (analysisResult || activeGeneration.settings?.analysis_result) ? <div className="w-full h-full overflow-y-auto p-5 text-left text-sm text-white/90 whitespace-pre-wrap">{analysisResult || activeGeneration.settings.analysis_result}</div> :
                previewUrl ? <video src={previewUrl} controls playsInline className="w-full h-full object-contain" /> :
                previewLoading ? <Loader2 className="h-8 w-8 animate-spin text-white/70"/> :
                activeOutputExpired ?
                  <div className="text-center text-white/80 p-6"><Clock3 className="h-8 w-8 mx-auto mb-3 text-red-300"/><p className="text-sm font-medium">This video output has expired</p><p className="text-xs text-white/55 mt-1">The temporary output is no longer available and cannot be recovered.</p></div> :
                activeGeneration?.status === "expired" ?
                  <div className="text-center text-white/80 p-6"><Clock3 className="h-8 w-8 mx-auto mb-3 text-amber-300"/><p className="text-sm font-medium">This video generation expired</p><p className="text-xs text-white/55 mt-1">The provider job expired before a downloadable output was available.</p></div> :
                activeGeneration && ["submitting","queued","pending","processing","in_progress","submission_unknown"].includes(activeGeneration.status) ?
                  <div className="text-center text-white/80 p-6"><Loader2 className="h-8 w-8 animate-spin mx-auto mb-3"/><p className="text-sm font-medium">Your video is being created</p><p className="text-xs text-white/50 mt-1">This can take a few minutes. You can safely leave this page.</p></div> :
                  <div className="text-center text-white/60 p-6"><div className="h-14 w-14 rounded-2xl border border-white/10 bg-white/5 flex items-center justify-center mx-auto mb-3"><Film className="h-6 w-6"/></div><p className="text-sm font-medium text-white/80">Your next creation starts here</p><p className="text-xs mt-1">Write a prompt and choose a model to generate a video.</p></div>}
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
                    ? {
                        ...row,
                        settings: {
                          ...(row.settings || {}),
                          output_status: "expired",
                          output_expired: true,
                          output_expired_at: row.settings?.output_expired_at || new Date().toISOString(),
                        },
                      }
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
                    {extractingCaptions ? <Loader2 size={13} className="animate-spin" /> : <Captions size={13} />}
                    {extractingCaptions ? "Extracting audio…" : "Create captions"}
                  </button>
                  <button type="button" onClick={() => continueInAudio("voiceover")} className="hudby-glass-btn"><Mic size={13} /> Voiceover</button>
                  <button type="button" onClick={() => continueInAudio("background-music")} className="hudby-glass-btn"><Music2 size={13} /> Soundtrack</button>
                  <button type="button" onClick={() => continueInAudio("sound-effects")} className="hudby-glass-btn"><AudioLines size={13} /> Sound effects</button>
                </div>
              </div>
            )}
                        {activeGeneration?.status === "completed_settlement_pending" && <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-600 dark:text-amber-300 flex gap-2"><AlertCircle className="h-4 w-4 shrink-0"/><span>Your video is ready. Billing reconciliation is still pending, so reserved credits remain held.</span></div>}
            {activeGeneration?.status === "failed" && <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-500"><div className="font-medium">Video generation failed</div><div className="mt-1">{activeGeneration.error_message || "The video provider could not complete this request."}</div><div className="mt-2 text-[11px] opacity-80">Your reserved credits have been released. Try again with another model if this provider continues to fail.</div></div>}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 shrink-0">
              <span className="hudby-muted text-xs">{activeGeneration?.model || "No video selected"}</span>
              <div className="flex gap-2">
                {activeGeneration && ["completed","failed","expired","cancelled"].includes(activeGeneration.status) &&
                  <button onClick={() => deleteGeneration(activeGeneration)} className="hudby-glass-btn h-9 px-3 text-xs inline-flex items-center gap-2"><Trash2 className="h-3.5 w-3.5"/> Remove</button>}
                {previewUrl && <button onClick={downloadVideo} className="hudby-glass-btn h-9 px-3 text-xs inline-flex items-center gap-2"><ArrowDownToLine className="h-3.5 w-3.5"/> Download</button>}
              </div>
            </div>
          </section>

        <aside className="video-studio__composer hudby-glass-card rounded-2xl p-4 flex flex-col min-h-0 overflow-y-auto">
          <div className="video-studio__tool-navigation mb-4">
            <div className="video-studio__picker-label">CHOOSE A WORKSPACE</div>
            <div className="grid grid-cols-3 gap-1.5 mb-3">
              {VIDEO_STUDIO_WORKSPACES.map((workspace) => (
                <button key={workspace.id} type="button" aria-pressed={activeWorkspace === workspace.id} onClick={() => {
                  setActiveWorkspace(workspace.id);
                  const firstTool = VIDEO_STUDIO_TOOLS.find((tool) => tool.workspace === workspace.id);
                  if (firstTool) selectTool(firstTool);
                }} className={`rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${activeWorkspace === workspace.id ? "border-[rgba(var(--hudby-accent-rgb),0.6)] bg-[rgba(var(--hudby-accent-rgb),0.1)] hudby-text-bright" : "border-[rgba(var(--hudby-border-rgb),0.65)] hudby-muted"}`}>
                  {workspace.label}
                </button>
              ))}
            </div>
            <div className="video-studio__picker-label">SELECT A TOOL</div>
            <div className="video-studio__tool-grid grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
              {VIDEO_STUDIO_TOOLS.filter((tool) => tool.workspace === activeWorkspace).map((tool) => {
                const pool = getVideoStudioModelPool(tool, modelCatalog);
                const unavailable = tool.enabled === false || pool.length === 0;
                const ToolIcon = VIDEO_TOOL_ICONS[tool.id] || Film;
                return <button key={tool.id} type="button" aria-pressed={activeToolId === tool.id} disabled={unavailable} onClick={() => selectTool(tool)} title={unavailable ? (tool.disabledReason || "No verified provider model is currently available.") : tool.description}
                  className={`video-studio__tool-card rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors ${activeToolId === tool.id ? "border-[rgba(var(--hudby-accent-rgb),0.6)] bg-[rgba(var(--hudby-accent-rgb),0.1)] hudby-text-bright" : "border-[rgba(var(--hudby-border-rgb),0.65)] hudby-muted"} ${unavailable ? "opacity-45 cursor-not-allowed" : "hover:bg-[rgba(var(--hudby-border-rgb),0.12)]"}`}>
                  <span className="video-studio__tool-icon"><ToolIcon size={15} strokeWidth={1.8} /></span>
                  <span className="video-studio__tool-copy"><span className="video-studio__tool-title">{tool.label}</span>
                  <span className="video-studio__tool-description">{tool.description}</span></span>
                  {unavailable && <span className="block mt-1 text-[9px] opacity-70">{tool.enabled === false ? "Coming soon" : "No verified model"}</span>}
                </button>;
              })}
            </div>
          </div>

          <section className="video-studio__config-section video-studio__model-section">
            <div className="video-studio__section-heading"><span>01</span><div><strong>Model</strong><small>Choose from routes verified for this workflow</small></div></div>
          <div className="video-studio__model-picker mb-4">
            <VideoModelPicker value={modelId} options={availableModels} onChange={setModelId} loading={loading} onRetry={loadModels} disabled={loading} />
          </div>
          </section>

          {(activeTool.requiresVideoUpload || activeTool.mode !== "text" || activeTool.requiresParent) && <section className="video-studio__config-section video-studio__source-section">
            <div className="video-studio__section-heading"><span>02</span><div><strong>Source media</strong><small>{activeTool.mode === "frames" ? "Add the opening and optional ending frame" : activeTool.mode === "references" ? "Add images to guide the generated scene" : activeTool.requiresParent ? "Choose the completed video to extend" : "Upload the clip you want to work with"}</small></div></div>
          {activeTool.requiresVideoUpload && <div className="mb-4 rounded-xl border border-[rgba(var(--hudby-border-rgb),0.7)] p-3">
            <div className="flex items-center justify-between gap-2 mb-2"><span className="text-xs font-semibold hudby-text-bright">SOURCE VIDEO</span><span className="hudby-muted text-[10px]">MP4 · up to 100 MB</span></div>
            {!videoUpload ? <button onClick={() => videoFileRef.current?.click()} disabled={videoUploading} className="w-full rounded-lg border border-dashed border-[rgba(var(--hudby-border-rgb),0.9)] p-4 flex flex-col items-center gap-2 hover:bg-[rgba(var(--hudby-border-rgb),0.12)]">
              {videoUploading ? <Loader2 className="h-5 w-5 animate-spin hudby-muted"/> : <Upload className="h-5 w-5 hudby-muted"/>}
              <span className="text-xs hudby-text-bright">{videoUploading ? `Uploading ${videoUploadProgress}%` : "Upload an MP4 video"}</span>
              <span className="hudby-muted text-[10px]">Private upload · video metadata is verified on the server</span>
            </button> : <div className="space-y-2">
              <video src={videoUpload.previewUrl} controls playsInline className="w-full max-h-32 rounded-lg bg-black"/>
              <div className="flex items-center justify-between gap-2 text-[10px] hudby-muted"><span className="truncate">{videoUpload.name}</span><span>{Math.round(videoUpload.duration_seconds)}s · {videoUpload.width}×{videoUpload.height}</span></div>
              <button onClick={removeVideoUpload} className="text-[10px] text-red-500">Remove uploaded video</button>
            </div>}
            <input ref={videoFileRef} type="file" accept="video/mp4,.mp4" onChange={uploadVideoFile} className="hidden"/>
          </div>}

          {activeTool.requiresParent && <div className="mb-4">
            <label className="text-xs font-medium hudby-muted mb-2 block">VIDEO TO CONTINUE</label>
            <select value={parentGenerationId} onChange={(event) => setParentGenerationId(event.target.value)} className="w-full h-10 rounded-lg border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent px-2 text-xs hudby-text-bright">
              <option value="">Choose a completed generation…</option>
              {generations.filter((item) => item.status === "completed" && item.model === modelId).map((item) => <option key={item.id} value={item.id}>{item.prompt?.slice(0, 70) || item.id}</option>)}
            </select>
          </div>}

          {activeTool.mode && activeTool.mode !== "text" && <div className="mb-4">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={images.length >= Number(activeTool.maxImages || 3)} className="video-studio__reference-upload w-full rounded-xl border border-dashed border-[rgba(var(--hudby-border-rgb),0.9)] p-4 flex flex-col items-center gap-2 hover:bg-[rgba(var(--hudby-border-rgb),0.12)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed">
              <Upload className="h-5 w-5 hudby-muted"/><span className="text-xs hudby-text-bright">{activeTool.mode === "frames" ? (activeTool.frameRole === "last_frame" ? "Add ending frame" : activeTool.frameRole === "first_frame" ? "Add starting frame" : images.length === 0 ? "Add starting frame" : images.length === 1 ? "Add ending frame" : "Frame sequence ready") : "Add reference images"}</span><span className="hudby-muted text-[10px]">{activeTool.mode === "frames" ? "Starting frame first · ending frame second · only supported frame roles are sent" : "PNG, JPG or WebP · 2 MB each / 4 MB total · secure temporary image links"}</span>
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={onSelectImages} className="hidden"/>
            {images.length > 0 && <div className="video-studio__reference-list mt-3">{images.map((image,index) => <div key={image.name+index} className="video-studio__reference-item"><span className="video-studio__reference-thumb"><img src={image.data} alt="" loading="lazy" /></span><span className="video-studio__reference-copy"><strong>{mode === "frames" ? (index === 0 ? "Starting frame" : "Ending frame") : `Reference ${index + 1}`}</strong><small title={image.name}>{image.name}</small></span><button type="button" aria-label={`Remove ${image.name}`} title="Remove image" onClick={() => removeImage(index)}><X className="h-3.5 w-3.5"/></button></div>)}<button type="button" className="video-studio__clear-references" onClick={clearImages}>Remove all reference images</button></div>}
            {activeTool.mode === "frames" && <p className="hudby-muted text-[10px] mt-2">{activeTool.frameRole === "last_frame" ? "This workflow uses the supplied image as its ending frame." : activeTool.frameRole === "first_frame" ? "This workflow uses the supplied image as its opening frame." : "Frame order matters: the first image sets the opening composition; the second guides the ending composition."}</p>}
            {activeTool.mode === "references" && <p className="hudby-muted text-[10px] mt-2">Reference images guide the scene; they are not fixed opening or ending frames.</p>}
          </div>}

          {activeTool.language && <div className="mb-4">
            <label className="text-xs font-medium hudby-muted mb-2 block">TARGET LANGUAGE</label>
            <input value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)} placeholder="e.g. Spanish, French, Japanese" className="w-full h-10 rounded-lg border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent px-3 text-sm hudby-text-bright"/>
          </div>}

          {activeTool.modelPool === "upscale" && selectedModel && <div className="mb-4">
            <label className="text-xs font-medium hudby-muted mb-2 block">UPSCALE FACTOR · PRECISE</label>
            <input type="range" min={Number(selectedModel.upscale_factor?.min ?? 1)} max={Number(selectedModel.upscale_factor?.max ?? 4)} step="0.5" value={upscaleFactor} onChange={(event) => setUpscaleFactor(event.target.value)} className="w-full accent-[rgb(var(--hudby-accent-rgb))]"/>
            <div className="flex justify-between text-[10px] hudby-muted"><span>{selectedModel.upscale_factor?.min ?? 1}×</span><span className="hudby-text-bright font-semibold">{upscaleFactor}×</span><span>{selectedModel.upscale_factor?.max ?? 4}×</span></div>
          </div>}

          </section>}

          {activeTool.requiresConsent && <label className="video-studio__consent mb-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-[11px] hudby-muted">
            <input type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} className="mt-0.5 accent-[rgb(var(--hudby-accent-rgb))]"/>
            <span>I have permission to use this person's likeness and voice, and the uploaded image and script do not violate their rights.</span>
          </label>}

          <section className="video-studio__config-section video-studio__prompt-section">
            <div className="video-studio__section-heading"><span>03</span><div><strong>{activeTool.promptLabel || "Creative direction"}</strong><small>{activeTool.modelPool === "avatar" ? "Write the exact spoken script for this video" : activeTool.analysis ? "Ask a question or describe what to focus on" : "Describe the action, visual treatment and intended result"}</small></div></div>
          <label className="text-xs font-medium hudby-muted mb-2" htmlFor="video-studio-prompt">{activeTool.promptLabel || "PROMPT"}</label>
          <textarea id="video-studio-prompt" aria-label={activeTool.promptLabel || "Video prompt"} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={5000} placeholder={activeTool.promptPlaceholder || "Describe what you want to create…"} className="video-studio__prompt w-full min-h-[124px] resize-y rounded-xl border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent p-3 text-sm hudby-text-bright placeholder:opacity-50 outline-none focus:ring-1 focus:ring-[rgb(var(--hudby-accent-rgb))] mb-2"/>
          <div className="flex justify-end hudby-muted text-[10px] mb-4">{prompt.length}/5000</div>
          </section>

          {(activeTool.modelPool === "generation" || activeTool.requiresParent) && <section className="video-studio__config-section video-studio__format-section">
            <div className="video-studio__section-heading"><span>04</span><div><strong>Video format</strong><small>Only durations, resolutions and ratios priced for this model are available</small></div></div>
            <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs font-medium hudby-muted mb-2 block">DURATION</label>
                <select aria-label="Video duration" value={duration} onChange={(e)=>setDuration(e.target.value)} className="w-full h-10 rounded-lg border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent px-2 text-sm hudby-text-bright">
                  {supportedDurations.length ? supportedDurations.map((value)=><option key={value} value={value}>{value}s</option>) : <option value="">Not listed by model</option>}
                </select>
              </div>
              <div><label className="text-xs font-medium hudby-muted mb-2 block">RESOLUTION</label>
                <select aria-label="Video resolution" value={resolution} onChange={(e)=>setResolution(e.target.value)} className="w-full h-10 rounded-lg border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent px-2 text-sm hudby-text-bright">
                  {(supportedResolutions.length ? supportedResolutions : ["Default"]).map((value)=><option key={value} value={value === "Default" ? "" : value}>{value}</option>)}
                </select>
              </div>
            </div>
            {supportedRatios.length > 0 && <div>
              <label className="text-xs font-medium hudby-muted mb-2 block">ASPECT RATIO</label>
              <div className="grid grid-cols-3 gap-1.5">{supportedRatios.map((ratio)=><button key={ratio} type="button" aria-pressed={aspectRatio===ratio} onClick={()=>setAspectRatio(ratio)} className={`rounded-lg border py-2 text-xs ${aspectRatio===ratio ? "border-[rgba(var(--hudby-accent-rgb),0.6)] bg-[rgba(var(--hudby-accent-rgb),0.1)] hudby-text-bright" : "border-[rgba(var(--hudby-border-rgb),0.65)] hudby-muted"}`}>{ratio}</button>)}</div>
            </div>}
            </div>
          </section>}

          {(activeTool.modelPool === "generation" || activeTool.requiresParent) && <>
            <button type="button" onClick={()=>setShowAdvanced((value)=>!value)} className="flex items-center justify-between mt-4 py-2 text-xs hudby-muted"><span>Advanced settings</span><ChevronDown className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}/></button>
            {showAdvanced && <div className="video-studio__advanced-panel py-3 border-t border-[rgba(var(--hudby-border-rgb),0.5)]">
              <label className={`flex items-center justify-between gap-3 text-xs ${selectedModel?.generate_audio === true ? "hudby-text-bright" : "hudby-muted"}`}><span className="flex items-center gap-2"><AudioLines className="h-4 w-4"/> Generate audio {audioControlNote}</span><input type="checkbox" checked={generateAudio && selectedModel?.generate_audio === true} disabled={!audioToggleAvailable || activeTool.forceAudio} onChange={(e)=>setGenerateAudio(e.target.checked)} className="accent-[rgb(var(--hudby-accent-rgb))]"/></label>
            </div>}
          </>}

          <div className="mt-auto pt-4">
            <div className="video-studio__estimate rounded-xl bg-[rgba(var(--hudby-border-rgb),0.15)] p-3 mb-3">
              <div className="flex items-center justify-between text-xs hudby-muted"><span>Estimated cost</span><span>Hudby Credits</span></div>
              <div className="flex items-baseline gap-1 mt-1"><span className="hudby-text-bright text-2xl font-semibold tabular-nums">{estimatedCost === null ? "—" : formatCredits(estimatedCost)}</span><span className="hudby-muted text-xs">credits</span></div>
              <p className="hudby-muted text-[10px] mt-1">{estimatedCost === null ? "A verified price cannot be calculated for these settings. Choose another model or adjust the inputs." : "Estimated from verified provider pricing. Hudby reserves a safety buffer and reconciles the final charge against reported usage."}</p>
            </div>
            <button className="video-studio__generate hudby-glass-btn w-full h-11 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50" onClick={createVideo} disabled={loading || submitting || !selectedModel || (activeTool.requiresVideoUpload && (!videoUpload || videoUploading)) || (activeTool.requiresParent && !parentGenerationId) || (activeTool.requiresConsent && !consentConfirmed) || (activeTool.language && !targetLanguage.trim()) || (activeTool.mode !== "text" && activeTool.requiresImages && !images.length) || (activeTool.modelPool === "avatar" && estimateScriptDurationSeconds(prompt) > 180) || (activeTool.id !== "video-upscaling" && !activeTool.analysis && !activeTool.language && !prompt.trim()) || estimatedCost === null}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin"/> : <Sparkles className="h-4 w-4"/>}
              {submitting ? "Processing…" : activeTool.buttonLabel || "Generate video"}
            </button>
            <p className="hudby-muted text-[10px] text-center mt-2">Completed video outputs are stored privately in your Hudby library.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
