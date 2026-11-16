import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, ArrowDownToLine, AudioLines, Check, ChevronDown, Clapperboard,
  Film, Loader2, Plus, RefreshCw,
  Sparkles, Trash2, Upload, Video as VideoIcon, WandSparkles, X
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
import VideoModelPicker from "@/components/hudby/VideoModelPicker";

const invokeVideo = async (body) => {
  const { data, error } = await supabase.functions.invoke("videoStudio", { body });
  if (error) throw new Error(error.message || "Video service request failed.");
  if (data?.error) throw new Error(data.error);
  return data;
};


const providerFavicon = (model) => {
  const provider = String(model?.id || "").split("/")[0].toLowerCase();
  const domains = { google: "google.com", alibaba: "alibaba.com", bytedance: "bytedance.com", heygen: "heygen.com" };
  return domains[provider] ? "https://www.google.com/s2/favicons?domain=" + domains[provider] + "&sz=64" : "";
};
const providerLabel = (model) => {
  const provider = String(model?.id || "").split("/")[0];
  return provider === "google" ? "Google" : provider === "alibaba" ? "Alibaba" : provider === "bytedance" ? "ByteDance" : provider === "heygen" ? "HeyGen" : provider;
};
const formatCredits = (cents) => (Math.max(0, Number(cents || 0)) / 100).toFixed(2);
const fileAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ""));
  reader.onerror = () => reject(new Error("Could not read this image."));
  reader.readAsDataURL(file);
});

function modelPrice(model, duration, resolution, multiplier, generateAudio = false, aspectRatio = "16:9", imageCount = 0) {
  if (Array.isArray(model?.hudby_pricing_options)) {
    const option = model.hudby_pricing_options.find((item) =>
      Number(item.duration) === Number(duration) &&
      String(item.resolution) === String(resolution) &&
      String(item.aspect_ratio) === String(aspectRatio) &&
      Boolean(item.generate_audio) === Boolean(generateAudio)
    );
    if (!option) return null;
    const imageFee = Number(model?.hudby_input_image_cost_cents);
    if (imageCount > 0 && (model?.hudby_frame_images_enabled === false || !Number.isFinite(imageFee))) return null;
    const providerCents = Number(option.provider_cost_cents) + (Number.isFinite(imageFee) ? imageFee * imageCount : 0);
    return Math.ceil(providerCents * Number(multiplier || 10) * 1.25);
  }
  const skus = model?.pricing_skus && typeof model.pricing_skus === "object" ? model.pricing_skus : {};
  const normalizedResolution = String(resolution || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const entries = Object.entries(skus)
    .map(([key, raw]) => ({ key, value: Number(raw), normalized: key.toLowerCase().replace(/[^a-z0-9]/g, "") }))
    .filter((item) => Number.isFinite(item.value) && item.value > 0);

  const isAudioSpecific = (item) => item.normalized.includes("withaudio") || item.normalized.includes("withoutaudio");
  let candidates = entries.filter((item) =>
    item.normalized.includes("pervideosecond") ||
    item.normalized.includes("durationseconds") ||
    item.normalized === "generate" ||
    item.normalized.startsWith("generate")
  );
  const audioMatches = candidates.filter((item) =>
    item.normalized.includes("withaudio") ? generateAudio :
    item.normalized.includes("withoutaudio") ? !generateAudio : false
  );
  if (audioMatches.length) candidates = audioMatches;
  else if (candidates.some(isAudioSpecific)) candidates = candidates.filter((item) => !isAudioSpecific(item));

  const resolutionMatches = normalizedResolution
    ? candidates.filter((item) => item.normalized.includes(normalizedResolution))
    : [];
  if (resolutionMatches.length) candidates = resolutionMatches;
  else if (normalizedResolution && candidates.some((item) => /(?:720p|1080p|4k|2k|1k)/.test(item.normalized))) {
    candidates = candidates.filter((item) => !/(?:720p|1080p|4k|2k|1k)/.test(item.normalized));
  }

  if (!candidates.length) return null;
  const mostSpecific = Math.max(...candidates.map((item) =>
    (isAudioSpecific(item) ? 2 : 0) + (normalizedResolution && item.normalized.includes(normalizedResolution) ? 2 : 0) +
    (item.normalized.includes("pervideosecond") || item.normalized.includes("durationseconds") ? 1 : 0)
  ));
  const best = candidates.filter((item) =>
    (isAudioSpecific(item) ? 2 : 0) + (normalizedResolution && item.normalized.includes(normalizedResolution) ? 2 : 0) +
    (item.normalized.includes("pervideosecond") || item.normalized.includes("durationseconds") ? 1 : 0) === mostSpecific
  );
  if (best.length !== 1) return null;

  // OpenRouter exposes both per-second SKUs and a generic "generate" SKU.
  // Treat generic generation pricing as a per-second rate for reservation purposes:
  // this intentionally over-reserves if the provider bills a flat clip fee; settlement
  // later charges the actual usage and releases the unused reservation.
  return Math.ceil(best[0].value * Number(duration) * 100 * Number(multiplier || 10) * 1.25);
}

function modelHasAnyEstimate(model) {
  if (Array.isArray(model?.hudby_pricing_options)) return model.hudby_pricing_options.length > 0;
  const durations = model?.supported_durations || [];
  const resolutions = model?.supported_resolutions || [];
  const audioModes = model?.generate_audio === true ? [false, true] : [false];
  return resolutions.some((resolution) =>
    audioModes.some((audio) =>
      durations.some((duration) => modelPrice(model, duration, resolution, 10, audio, (model?.supported_aspect_ratios || ["16:9"])[0]) !== null)
    )
  );
}

const statusLabels = {
  submitting: "Submitting", submission_unknown: "Checking submission",
  pending: "Queued", in_progress: "Generating", completed: "Ready",
  completed_settlement_pending: "Ready · billing check", failed: "Failed",
  cancelled: "Cancelled", expired: "Expired",
};

export default function Video() {
  const [models, setModels] = useState([]);
  const [multiplier, setMultiplier] = useState(10);
  const [modelId, setModelId] = useState("");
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
  const [showAdvanced, setShowAdvanced] = useState(false);
  const fileRef = useRef(null);
  const previewRequestRef = useRef(0);

  const selectedModel = models.find((item) => item.id === modelId) || null;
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
  const estimatedCost = useMemo(() => selectedModel && estimateDuration ? modelPrice(selectedModel, estimateDuration, resolution, multiplier, pricingAudioMode, aspectRatio, mode === "text" ? 0 : images.length) : null,
    [selectedModel, estimateDuration, resolution, multiplier, pricingAudioMode, aspectRatio, mode, images.length]);

  const loadHistory = useCallback(async () => {
    const data = await invokeVideo({ action: "list" });
    setGenerations(data.generations || []);
    return data.generations || [];
  }, []);

  const loadModels = useCallback(async () => {
    const data = await invokeVideo({ action: "models" });
    const available = (data.models || [])
      .filter((item) =>
        item && typeof item.id === "string" && item.id.includes("/") &&
        !/(?:^|[-/])(edit|upscale)(?:[-/]|$)/i.test(item.id) &&
        Array.isArray(item.supported_frame_images) && item.supported_frame_images.length > 0 &&
        Array.isArray(item.supported_durations) && item.supported_durations.length > 0 &&
        Array.isArray(item.supported_resolutions) && item.supported_resolutions.length > 0 &&
        Array.isArray(item.supported_aspect_ratios) && item.supported_aspect_ratios.length > 0 &&
        item.pricing_skus && typeof item.pricing_skus === "object" && !Array.isArray(item.pricing_skus) && modelHasAnyEstimate(item)
      )
      .map((item) => {
        const provider = item.id.split("/")[0];
        const rawName = String(item.name || item.id);
        const cleanName = rawName.toLowerCase().startsWith(provider.toLowerCase() + ":")
          ? rawName.slice(provider.length + 1).trim()
          : rawName;
        const pricingOptions = item.hudby_pricing_options || [];
        const durations = [...new Set(pricingOptions.map((option) => option.duration))].sort((x, y) => x - y);
        const resolutions = [...new Set(pricingOptions.map((option) => option.resolution))];
        return {
          ...item,
          name: cleanName,
          provider,
          videoMode: true,
          selectorSubtitle: resolutions.join(" / ") + " · " + (durations.length > 1 ? durations[0] + "–" + durations[durations.length - 1] + "s" : (durations[0] ? durations[0] + "s" : "video")),
        };
      });
    setModels(available);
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
    if (!selectedModel) return;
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
    setMode((current) => current === "frames" && (!(selectedModel.supported_frame_images || []).length || !selectedModel.hudby_frame_images_enabled) || current === "references" && !selectedModel.supports_references ? "text" : current);
  }, [modelId, selectedModel?.id]);

  useEffect(() => {
    if (!selectedModel) return;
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
  }, [selectedModel?.id, selectedModel?.hudby_pricing_options, generateAudio, duration, resolution, aspectRatio]);

  const loadPreview = useCallback(async (generation) => {
    if (!generation || !["completed", "completed_settlement_pending"].includes(generation.status)) return;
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
    const active = generations.filter((item) => ["submitting","submission_unknown","pending","in_progress","completed_settlement_pending"].includes(item.status));
    if (!active.length) return;
    let cancelled = false;
    const poll = async () => {
      for (const item of active) {
        if (cancelled) return;
        try {
          if (item.status === "submission_unknown") continue;
          const data = await invokeVideo({ action: "status", id: item.id });
          if (cancelled) return;
          setGenerations((current) => current.map((row) => row.id === item.id ? data.generation : row));
        } catch (error) {
          console.warn("[videoStudio] status check failed:", error.message);
        }
      }
    };
    const timer = window.setInterval(poll, 25000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [generations]);

  const onSelectImages = async (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    const limit = mode === "frames" ? ((selectedModel?.supported_frame_images || []).includes("last_frame") ? 2 : 1) : 3;
    const files = selectedFiles.slice(0, limit);
    if (selectedFiles.length > limit || files.some((file) => !file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) || files.reduce((total, file) => total + file.size, 0) > 4 * 1024 * 1024) {
      toast.error("Use up to " + limit + " image files, 2 MB each and 4 MB total.");
      event.target.value = "";
      return;
    }
    try {
      const next = await Promise.all(files.map(async (file) => ({ name: file.name, data: await fileAsDataUrl(file), type: file.type })));
      setImages(next);
    } catch (error) { toast.error(error.message); }
    event.target.value = "";
  };

  const createVideo = async () => {
    if (!selectedModel || !prompt.trim()) return toast.error("Choose a model and describe your video.");
    if (estimatedCost === null) return toast.error("Pricing is unavailable for this model. Generation is disabled to protect your credits.");
    if (mode !== "text" && !images.length) return toast.error("Add at least one reference image.");
    if (mode === "frames" && (!(selectedModel.supported_frame_images || []).length || !selectedModel.hudby_frame_images_enabled)) return toast.error("Frame-image pricing or support is not verified for this model.");
    if (mode === "references" && !selectedModel.supports_references) return toast.error("Reference-to-video inputs are not verified for this model.");
    if (generateAudio && selectedModel.generate_audio !== true) return toast.error("This model does not support generated audio.");
    setSubmitting(true);
    try {
      const supportedFrameRoles = selectedModel.supported_frame_images || [];
      const imagePayload = images.map((image, index) => ({
        type: "image_url",
        image_url: { url: image.data },
        ...(mode === "frames" ? {
          frame_type: index === 0
            ? (supportedFrameRoles.includes("first_frame") ? "first_frame" : "last_frame")
            : "last_frame"
        } : {}),
      }));
      const data = await invokeVideo({
        action: "create", model: modelId, prompt: prompt.trim(), mode,
        ...(duration ? { duration: Number(duration) } : {}),
        ...(resolution ? { resolution } : {}),
        ...(aspectRatio ? { aspect_ratio: aspectRatio } : {}),
        ...(selectedModel.generate_audio === true ? { generate_audio: Boolean(generateAudio) } : {}),
        ...(mode === "frames" ? { frame_images: imagePayload } : {}),
        ...(mode === "references" ? { input_references: imagePayload.map(({ frame_type, ...item }) => item) } : {}),
      });
      const created = data.generation;
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      setPrompt("");
      setImages([]);
      toast.success("Video generation started.");
    } catch (error) {
      toast.error(error.message || "Could not start video generation.");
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

  const busy = submitting || (activeGeneration && ["submitting","pending","in_progress","submission_unknown"].includes(activeGeneration.status));
  

  return (
    <div className="video-studio h-full min-h-0 flex flex-col gap-5 overflow-hidden">
      <div className="video-studio__header flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-11 w-11 rounded-2xl flex items-center justify-center border border-[rgba(var(--hudby-accent-rgb),0.22)] bg-[rgba(var(--hudby-accent-rgb),0.09)]">
            <Clapperboard className="h-5 w-5" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </div>
          <div>
            <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">Video Studio</h1>
            <p className="hudby-muted text-sm">Create cinematic videos with leading AI models.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => Promise.all([loadModels(), loadHistory()]).catch((e) => toast.error(e.message))} className="hudby-glass-btn h-9 px-3 text-xs inline-flex items-center gap-2">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <span className="hudby-glass-card rounded-xl px-3 py-2 text-xs hudby-muted">{models.length} models available</span>
        </div>
      </div>

      <div className="video-studio__layout grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4 flex-1 min-h-0 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(190px,0.72fr)_minmax(0,1.8fr)] gap-4 min-h-0 overflow-hidden">
          <aside className="video-studio__history hudby-glass-card rounded-2xl p-3 flex flex-col min-h-0 overflow-hidden">
            <div className="flex items-center justify-between px-1 pb-3">
              <div className="text-sm font-semibold hudby-text-bright">Your creations</div>
              <button onClick={() => { setActiveId("new"); setPreviewUrl(""); }} className="hudby-glass-btn h-7 w-7 rounded-lg flex items-center justify-center" title="New video">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 overflow-y-auto pr-1 min-h-0">
              {loading && <div className="hudby-muted text-xs p-3">Loading your videos…</div>}
              {!loading && generations.length === 0 && <div className="rounded-xl border border-dashed border-[rgba(var(--hudby-border-rgb),0.7)] p-4 text-center"><Film className="h-6 w-6 mx-auto hudby-muted mb-2"/><p className="hudby-muted text-xs">Your generated videos will appear here.</p></div>}
              {generations.map((item) => (
                <button key={item.id} onClick={() => setActiveId(item.id)} className={`w-full text-left rounded-xl p-3 border transition-colors ${activeId === item.id ? "border-[rgba(var(--hudby-accent-rgb),0.55)] bg-[rgba(var(--hudby-accent-rgb),0.08)]" : "border-transparent hover:bg-[rgba(var(--hudby-border-rgb),0.16)]"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium hudby-text-bright truncate">{item.prompt || "Untitled video"}</span>
                    <span className={`h-2 w-2 rounded-full shrink-0 ${item.status === "completed" ? "bg-emerald-500" : ["failed","expired"].includes(item.status) ? "bg-red-400" : "bg-amber-400"}`}/>
                  </div>
                  <div className="hudby-muted text-[11px] mt-1 flex items-center justify-between gap-2">
                    <span className="truncate">{item.model}</span>
                    <span className="shrink-0">{statusLabels[item.status] || item.status}</span>
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="video-studio__preview hudby-glass-card rounded-2xl p-3 sm:p-4 flex flex-col min-h-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 pb-3 shrink-0">
              <div className="text-sm font-semibold hudby-text-bright flex items-center gap-2"><VideoIcon className="h-4 w-4"/> Preview</div>
              {activeGeneration && <span className="hudby-muted text-xs">{statusLabels[activeGeneration.status] || activeGeneration.status}</span>}
            </div>
            <div className="video-studio__stage flex-1 min-h-[180px] rounded-xl overflow-hidden bg-black/90 flex items-center justify-center relative">
              {previewUrl ? <video src={previewUrl} controls playsInline className="w-full h-full object-contain" /> :
                previewLoading ? <Loader2 className="h-8 w-8 animate-spin text-white/70"/> :
                activeGeneration && ["submitting","pending","in_progress","submission_unknown"].includes(activeGeneration.status) ?
                  <div className="text-center text-white/80 p-6"><Loader2 className="h-8 w-8 animate-spin mx-auto mb-3"/><p className="text-sm font-medium">Your video is being created</p><p className="text-xs text-white/50 mt-1">This can take a few minutes. You can safely leave this page.</p></div> :
                  <div className="text-center text-white/60 p-6"><div className="h-14 w-14 rounded-2xl border border-white/10 bg-white/5 flex items-center justify-center mx-auto mb-3"><Film className="h-6 w-6"/></div><p className="text-sm font-medium text-white/80">Your next creation starts here</p><p className="text-xs mt-1">Write a prompt and choose a model to generate a video.</p></div>}
            </div>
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
        </div>

        <aside className="video-studio__composer hudby-glass-card rounded-2xl p-4 flex flex-col min-h-0 overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm font-semibold hudby-text-bright">Create video</div>
            <WandSparkles className="h-4 w-4" style={{ color: "rgb(var(--hudby-accent-rgb))" }}/>
          </div>

          <div className="video-studio__model-picker mb-4">
            <VideoModelPicker value={modelId} options={models} onChange={setModelId} disabled={loading || !models.length} />
          </div>


          <label className="text-xs font-medium hudby-muted mb-2">GENERATION MODE</label>
          <div className="grid grid-cols-3 gap-1.5 mb-4">
            {[["text","Text"],["frames","Frames"],["references","Refs"]].map(([value,label]) => {
              const unsupported = value === "frames" && (!(selectedModel?.supported_frame_images || []).length || !selectedModel?.hudby_frame_images_enabled) || value === "references" && !selectedModel?.supports_references;
              const disabledReason = value === "frames" ? "This model does not support frame images" : "Reference inputs are not verified for this model";
              return <button key={value} disabled={unsupported} onClick={() => { setMode(value); setImages([]); }} title={unsupported ? disabledReason : undefined} className={`rounded-lg border py-2 text-[11px] font-medium disabled:opacity-35 disabled:cursor-not-allowed ${mode === value ? "border-[rgba(var(--hudby-accent-rgb),0.6)] bg-[rgba(var(--hudby-accent-rgb),0.1)] hudby-text-bright" : "border-[rgba(var(--hudby-border-rgb),0.65)] hudby-muted"}`}>{label}</button>;
            })}
          </div>

          {mode !== "text" && <div className="mb-4">
            <button onClick={() => fileRef.current?.click()} className="w-full rounded-xl border border-dashed border-[rgba(var(--hudby-border-rgb),0.9)] p-4 flex flex-col items-center gap-2 hover:bg-[rgba(var(--hudby-border-rgb),0.12)] transition-colors">
              <Upload className="h-5 w-5 hudby-muted"/><span className="text-xs hudby-text-bright">Upload reference images</span><span className="hudby-muted text-[10px]">PNG, JPG or WebP · 2 MB each / 4 MB total · sent directly to OpenRouter</span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" multiple onChange={onSelectImages} className="hidden"/>
            {images.length > 0 && <div className="mt-2 space-y-1">{images.map((image,index) => <div key={image.name+index} className="flex items-center justify-between rounded-lg bg-[rgba(var(--hudby-border-rgb),0.14)] px-2 py-1.5 text-xs"><span className="truncate">{image.name}</span><button onClick={() => setImages((current) => current.filter((_,i)=>i!==index))}><X className="h-3.5 w-3.5"/></button></div>)}</div>}
            {mode === "frames" && <p className="hudby-muted text-[10px] mt-2">First image = starting frame. Second image = ending frame.</p>}
          </div>}

          <label className="text-xs font-medium hudby-muted mb-2">PROMPT</label>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={5000} placeholder="Describe the scene, subject, camera movement, lighting, mood and visual style…" className="video-studio__prompt w-full min-h-[124px] resize-y rounded-xl border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent p-3 text-sm hudby-text-bright placeholder:opacity-50 outline-none focus:ring-1 focus:ring-[rgb(var(--hudby-accent-rgb))] mb-2"/>
          <div className="flex justify-end hudby-muted text-[10px] mb-4">{prompt.length}/5000</div>

          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium hudby-muted mb-2 block">DURATION</label>
              <select value={duration} onChange={(e)=>setDuration(e.target.value)} className="w-full h-10 rounded-lg border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent px-2 text-sm hudby-text-bright">
                {supportedDurations.length ? supportedDurations.map((value)=><option key={value} value={value}>{value}s</option>) : <option value="">Not listed by model</option>}
              </select>
            </div>
            <div><label className="text-xs font-medium hudby-muted mb-2 block">RESOLUTION</label>
              <select value={resolution} onChange={(e)=>setResolution(e.target.value)} className="w-full h-10 rounded-lg border border-[rgba(var(--hudby-border-rgb),0.8)] bg-transparent px-2 text-sm hudby-text-bright">
                {(supportedResolutions.length ? supportedResolutions : ["Default"]).map((value)=><option key={value} value={value === "Default" ? "" : value}>{value}</option>)}
              </select>
            </div>
          </div>

          {supportedRatios.length > 0 && <div className="mt-3"><label className="text-xs font-medium hudby-muted mb-2 block">ASPECT RATIO</label>
            <div className="grid grid-cols-3 gap-1.5">{supportedRatios.map((ratio)=><button key={ratio} onClick={()=>setAspectRatio(ratio)} className={`rounded-lg border py-2 text-xs ${aspectRatio===ratio ? "border-[rgba(var(--hudby-accent-rgb),0.6)] bg-[rgba(var(--hudby-accent-rgb),0.1)] hudby-text-bright" : "border-[rgba(var(--hudby-border-rgb),0.65)] hudby-muted"}`}>{ratio}</button>)}</div>
          </div>}

          <button onClick={()=>setShowAdvanced((value)=>!value)} className="flex items-center justify-between mt-4 py-2 text-xs hudby-muted"><span>Advanced settings</span><ChevronDown className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}/></button>
          {showAdvanced && <div className="py-2 border-t border-[rgba(var(--hudby-border-rgb),0.5)]">
            <label className={`flex items-center justify-between gap-3 text-xs ${selectedModel?.generate_audio === true ? "hudby-text-bright" : "hudby-muted"}`}><span className="flex items-center gap-2"><AudioLines className="h-4 w-4"/> Generate audio {audioControlNote}</span><input type="checkbox" checked={generateAudio && selectedModel?.generate_audio === true} disabled={!audioToggleAvailable} onChange={(e)=>setGenerateAudio(e.target.checked)} className="accent-[rgb(var(--hudby-accent-rgb))]"/></label>
          </div>}

          <div className="mt-auto pt-4">
            <div className="video-studio__estimate rounded-xl bg-[rgba(var(--hudby-border-rgb),0.15)] p-3 mb-3">
              <div className="flex items-center justify-between text-xs hudby-muted"><span>Estimated cost</span><span>Hudby Credits</span></div>
              <div className="flex items-baseline gap-1 mt-1"><span className="hudby-text-bright text-2xl font-semibold tabular-nums">{estimatedCost === null ? "—" : formatCredits(estimatedCost)}</span><span className="hudby-muted text-xs">credits</span></div>
              <p className="hudby-muted text-[10px] mt-1">{estimatedCost === null ? "This model has no unambiguous published price for these settings. Choose another model to continue." : "Estimated from the live model price, including a 25% reservation buffer. Final charge uses reported usage."}</p>
            </div>
            <button className="video-studio__generate w-full h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity" onClick={createVideo} disabled={loading || submitting || !selectedModel || !prompt.trim() || estimatedCost === null || (mode !== "text" && !images.length) || (mode === "frames" && !(selectedModel?.supported_frame_images || []).length)} style={{ background: "rgb(var(--hudby-accent-rgb))" }}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin"/> : <Sparkles className="h-4 w-4"/>}
              {submitting ? "Starting generation…" : "Generate video"}
            </button>
            <p className="hudby-muted text-[10px] text-center mt-2">Videos are streamed from OpenRouter. Hudby does not store generated video files.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
