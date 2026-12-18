import {takeEditorProject} from "@/lib/editorProjectTransfer";
import StudioWorkflowPanel, { StudioToolSwitcher } from "@/components/hudby/StudioWorkflowPanel";
import StudioEditorLauncher from "@/components/hudby/StudioEditorLauncher";
import EditorGenerationSettings from "@/components/hudby/EditorGenerationSettings";
import { HelpTip, StoryBeats, SoundtrackInput, AudioAttachment } from "@/components/hudby/StudioCreativeControls";
import { SelectedStyle } from "@/components/hudby/GenerationStyleGallery";
import { styleDirection } from "@/lib/generationStyles";
import ScenePlanner from "@/components/hudby/ScenePlanner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import GradientASCIIBackground from "@/components/GradientASCIIBackground";
import DotGrid from "@/components/DotGrid";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle, ArrowDownToLine, AudioLines, Captions, ChevronDown, Clock3, Mic, Music2,
  Film, Loader2, Plus, Copy, ChevronUp,
  Sparkles, Trash2, Upload, X, ImagePlus, Images, Package, MessageCircle, Presentation, Scissors, Palette, Languages, Mic2, ArrowUpRight, ScanEye, FileText,
} from "lucide-react";
import { toast } from "sonner";
import { providerLogo } from "@/components/hudby/ChatComposer";
import { supabase } from "@/lib/supabaseClient";
import TemporaryOutputNotice from "@/components/hudby/TemporaryOutputNotice";
import ExpiredOutputDialog from "@/components/hudby/ExpiredOutputDialog";
import ModelPicker from "@/components/hudby/ModelPicker";
import { extractAudioFromVideo } from "@/lib/videoAudioExtraction";
import StudioPromptBar from "@/components/hudby/StudioPromptBar";
import { StudioInspectorNav, StudioComposerActions } from "@/components/hudby/StudioInspectorNav";
import StudioMediaPicker, { openStudioMedia } from "@/components/hudby/StudioMediaPicker";
import { StudioCharacterGallery } from "@/components/hudby/StudioElements";
import { sceneTotal } from "@/lib/creativeScenePlan";
import { downloadBlob } from "@/lib/creativeMedia";
import { assembleSceneMovie, storyboardEditorProject } from "@/lib/sceneMovie";
import StudioSettingsSkeleton from "@/components/hudby/StudioSettingsSkeleton";
import {
  VIDEO_STUDIO_TOOLS,
  VIDEO_STUDIO_TOOL_MAP,
  VIDEO_STUDIO_WORKSPACES,
  estimateScriptDurationSeconds,
  getVideoStudioModelPool,
  getVideoStudioFrameRoles,
} from "@/lib/videoStudioTools";
import "./Video.css";
import "./StudioWorkspace.css";
import "./StudioPolish.css";

const VIDEO_TOOL_ICONS = {
  "text-to-video": Film, "image-to-video": ImagePlus, "first-last-frame": Images, "product-video": Package,
  "talking-photo": MessageCircle, "lip-sync": Captions, "video-presenter": Presentation, "video-to-video": ArrowUpRight,
  "ai-video-editor": Scissors, "video-effects": Sparkles, "style-transfer": Palette, "video-translation": Languages,
  "video-dubbing": Mic2, "video-upscaling": ArrowUpRight, "video-extension": Film, "video-understanding": ScanEye,
  "video-summarizer": FileText, "video-description": FileText, "scene-analyzer": ScanEye,
};

function buildVideoCreativePrompt(prompt, settings) {
  const details = [
    settings.shotComposition && `Shot composition: ${settings.shotComposition}.`,
    settings.cameraMovement && `Camera movement: ${settings.cameraMovement}.`,
    settings.lightingStyle && `Lighting: ${settings.lightingStyle}.`,
    settings.visualStyle && `Visual style: ${settings.visualStyle}.`,
    settings.soundDirection && `Sound direction: ${settings.soundDirection}.`,
    settings.dialogueDirection && `Spoken dialogue: ${settings.dialogueDirection}.`,
    settings.storyBeats?.some(beat=>beat.trim()) && "Story order (within this clip):\n"+settings.storyBeats.filter(beat=>beat.trim()).map((beat,index)=> (index+1)+". "+beat.trim()).join("\n"),
  ].filter(Boolean);
  return [String(prompt || "").trim(), details.length ? "Creative direction:\n" + details.join("\n") : ""].filter(Boolean).join("\n\n");
}

const invokeVideo = async (body) => {
  const { data, error } = await supabase.functions.invoke("videoStudio", { body });
  if (error) {
    let payload = null;
    try {
      if (typeof error.context?.clone === "function") payload = await error.context.clone().json();
    } catch { /* Use original request error when the body is not JSON. */ }
    const message = typeof payload?.error === "string" ? payload.error : payload?.error?.message || error.message || "Video service request failed.";
    throw Object.assign(new Error(message),{
      status:Number(error.context?.status || payload?.status || 0),
      code:String(payload?.code || ""),
    });
  }
  if (data?.error) {
    throw Object.assign(new Error(typeof data.error === "string" ? data.error : data.error.message || "Video service request failed."),{
      status:Number(data.status || 0),
      code:String(data.code || ""),
    });
  }
  return data;
};


function modelPrice(model, duration, resolution, multiplier, generateAudio = false, aspectRatio = "16:9", imageCount = 0, quality = "") {
  const options = model?.hudby_pricing_options;
  if (!Array.isArray(options)) return null;
  const option = options.find((item) =>
    Number(item.duration) === Number(duration) &&
    String(item.resolution) === String(resolution) &&
    String(item.aspect_ratio) === String(aspectRatio) &&
    Boolean(item.generate_audio) === Boolean(generateAudio) &&
    String(item.quality || "") === String(quality || "")
  );
  if (!option) return null;
  const imageFee = Number(model?.hudby_input_image_cost_cents);
  const outputCostCents = imageCount > 0 ? option.reference_provider_cost_cents : option.provider_cost_cents;
  if (outputCostCents === null || outputCostCents === undefined || !Number.isFinite(Number(outputCostCents))) return null;
  if (imageCount > 0 && (model?.supports_references !== true || !Number.isFinite(imageFee))) return null;
  const providerCents = Number(outputCostCents) + (Number.isFinite(imageFee) ? imageFee * imageCount : 0);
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
  const [audioUpload, setAudioUpload] = useState(null);
  const [audioUploading, setAudioUploading] = useState(false);
  const [parentGenerationId, setParentGenerationId] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("Spanish");
  const [upscaleFactor, setUpscaleFactor] = useState("2");
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const [providerAdvancedOptions, setProviderAdvancedOptions] = useState("{}");
  const [seed, setSeed] = useState("");
  const [quality, setQuality] = useState("");
  const [creativity, setCreativity] = useState("");
  const [analysisResult, setAnalysisResult] = useState("");
  const videoFileRef = useRef(null);
  const audioFileRef = useRef(null);
  const audioRequestRef=useRef(0);
  useEffect(()=>()=>{audioRequestRef.current++;},[]);
  const [generations, setGenerations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [expiredOutput, setExpiredOutput] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [editorIntent,setEditorIntent]=useState(null);
  const transferSeen=useRef(null);
  useEffect(()=>{const id=location.state?.editorProjectTransfer;if(!id||transferSeen.current===id)return;transferSeen.current=id;takeEditorProject(id,"video").then(project=>{if(project)setEditorIntent({initialProject:project});else toast.error("Editor session unavailable. Reopen from Library.");}).catch(err=>toast.error(err.message));},[location.state]);
  const [editorSuspended,setEditorSuspended]=useState(false);
  const [editorAiToolId,setEditorAiToolId]=useState(null);
  const [editorAiJobId,setEditorAiJobId]=useState(null);
  const openWorkspace=(options)=>{if(options.edit||options.template)setEditorIntent(options);else navigate("/library?"+new URLSearchParams(options).toString());};
  const [storyBeats,setStoryBeats]=useState(["","",""]);
  const [dialogueDirection,setDialogueDirection]=useState("");
  const [soundtrack,setSoundtrack]=useState(null);
  const [resultSoundtracks,setResultSoundtracks]=useState({});
  const activeSoundtrack=activeId&&activeId!=="new"?(resultSoundtracks[activeId]||null):soundtrack;
  const updateSoundtrack=(track)=>{if(activeId&&activeId!=="new")setResultSoundtracks(current=>{const next={...current};if(track)next[activeId]=track;else delete next[activeId];return next;});else setSoundtrack(track);};
  const [modelLoadError,setModelLoadError]=useState("");
  const [modelRefreshing,setModelRefreshing]=useState(false);
  const [speechScript, setSpeechScript] = useState("");
  const [avatarMotionPrompt, setAvatarMotionPrompt] = useState("");
  const [avatarExpressiveness, setAvatarExpressiveness] = useState("medium");
  const [avatarRemoveBackground, setAvatarRemoveBackground] = useState(false);
  const [cameraMovement, setCameraMovement] = useState("");
  const [shotComposition, setShotComposition] = useState("");
  const [lightingStyle, setLightingStyle] = useState("");
  const [visualStyle, setVisualStyle] = useState("");
  const [customStyle,setCustomStyle]=useState("");
  const [scenes,setScenes]=useState([]);
  const storyboardIdRef=useRef(crypto.randomUUID());
  const autoAssembleRef=useRef(false);
  const [assemblyError,setAssemblyError]=useState("");
  const [selectedScene,setSelectedScene]=useState(null);
  const [viewingStoryClip,setViewingStoryClip]=useState(null);
  const [batchLabel,setBatchLabel]=useState(""),[batchError,setBatchError]=useState("");
  const batchRequests=useRef(new Map()),stopBatch=useRef(false);
  const [assemblyProgress,setAssemblyProgress]=useState(""),[sceneMovie,setSceneMovie]=useState(null);
  const assemblyController=useRef(null);
  useEffect(()=>()=>{stopBatch.current=true;assemblyController.current?.abort();},[]);
  useEffect(()=>()=>{if(sceneMovie?.url)URL.revokeObjectURL(sceneMovie.url);},[sceneMovie?.url]);
  const [soundDirection, setSoundDirection] = useState("");
  const [composerExpanded, setComposerExpanded] = useState(true);
  const [mode, setMode] = useState("text");
  const [duration, setDuration] = useState("");
  const [durationDraft, setDurationDraft] = useState("");

  const [resolution, setResolution] = useState("");
  const [aspectRatio, setAspectRatio] = useState("");
  const [generateAudio, setGenerateAudio] = useState(true);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [extractingCaptions, setExtractingCaptions] = useState(false);
  const [settingsTab, setSettingsTab] = useState("settings");
  const [inspector,setInspector]=useState("main");
  const [referenceBusy,setReferenceBusy]=useState(false);
  const [imageUploading,setImageUploading]=useState(false);
  const imageUploadingRef=useRef(false);
  const inspectorScroll=useRef(null);
  const openInspector=(id)=>{if(referenceBusy)return;setViewingStoryClip(null);setSettingsTab("settings");setInspector(id);if(id==="scenes")setComposerExpanded(true);};
  useEffect(()=>{if(inspectorScroll.current)inspectorScroll.current.scrollTop=0;},[inspector,settingsTab]);
  const fileRef = useRef(null);
  const previewRequestRef = useRef(0);
  const pendingHandoffRef = useRef(null);
  const handoffProcessedRef = useRef(false);
  const requestIdRef = useRef(null);
  const videoUploadRef = useRef(null);
  const audioUploadRef = useRef(null);
  const submittingRef = useRef(false);
  const imagesRef = useRef([]);

  const activeTool = VIDEO_STUDIO_TOOL_MAP[activeToolId] || VIDEO_STUDIO_TOOLS[0];
  const modelCatalog = { generation: models, ...toolModels, analysis: analysisModels };
  const availableModels = useMemo(() => getVideoStudioModelPool(activeTool, modelCatalog), [activeTool, models, toolModels, analysisModels]);
  const selectedModel = availableModels.find((item) => item.id === modelId) || null;
  const nativeVoiceAvailable=activeTool.modelPool==="generation"&&activeTool.mode!=="frames"&&selectedModel?.hudby_native_voice_reference_enabled===true;
  const nativeVoiceAttached=!!audioUpload&&activeTool.modelPool==="generation";
  const uploadMaxBytes = activeTool.analysis ? 25 * 1024 * 1024 : Number(selectedModel?.hudby_max_input_bytes || 100 * 1024 * 1024);
  const audioMaxBytes = 20 * 1024 * 1024;
  const uploadMaxSeconds = activeTool.analysis ? 60 : (Number(selectedModel?.hudby_max_duration_seconds || 0) || null);
  const frameSlotRoles = getVideoStudioFrameRoles(selectedModel);
  const imageInputLimit = activeTool.mode === "frames"
    ? Math.min(Number(activeTool.maxImages || 2), frameSlotRoles.length)
    : activeTool.modelPool === "avatar"
      ? Number(activeTool.maxImages || 1)
      : Math.min(Number(selectedModel?.hudby_max_reference_images || activeTool.maxImages || 3), 50);
  const imageSlotCount = activeTool.mode === "frames" ? imageInputLimit : Math.min(imageInputLimit, images.length + 1);
  const supportedCreativity = (Array.isArray(selectedModel?.hudby_supported_creativity) ? selectedModel.hudby_supported_creativity : [])
    .map(Number)
    .filter((value) => (value === 0 && Number.isFinite(selectedModel?.hudby_upscale_rates?.precise)) || (value === 1 && Number.isFinite(selectedModel?.hudby_upscale_rates?.creative)));
  const selectedCreativity = supportedCreativity.includes(Number(creativity)) ? Number(creativity) : supportedCreativity[0] ?? null;
  const allowedProviderOptions = new Set(Array.isArray(selectedModel?.hudby_allowed_passthrough_parameters) ? selectedModel.hudby_allowed_passthrough_parameters : []);
  let providerOptions = {};
  let providerOptionsValid = true;
  let providerOptionsError = "";
  try {
    const parsed = JSON.parse(providerAdvancedOptions || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Advanced provider options must be a JSON object.");
    providerOptions = { ...parsed };
    if (activeTool.modelPool === "avatar") {
      if (avatarMotionPrompt.trim() && allowedProviderOptions.has("motion_prompt")) providerOptions.motion_prompt = avatarMotionPrompt.trim();
      if (allowedProviderOptions.has("expressiveness")) providerOptions.expressiveness = avatarExpressiveness;
      if (allowedProviderOptions.has("remove_background")) providerOptions.remove_background = avatarRemoveBackground;
    }
    const unsupported = Object.keys(providerOptions).filter((key) => !allowedProviderOptions.has(key));
    if (unsupported.length) throw new Error("Unsupported options for this model: " + unsupported.join(", "));
    if (JSON.stringify(providerOptions).length > 8000) throw new Error("Advanced provider options must be 8 KB or smaller.");
  } catch (error) {
    providerOptionsValid = false;
    providerOptionsError = error?.message || "Check the advanced provider options JSON.";
  }
  const activeGeneration = activeId === "new" ? null : generations.find((item) => item.id === activeId) || null;
  const videoResultModelId = activeGeneration?.actual_model || activeGeneration?.model || "";
  const videoResultModelRecord = [...models, ...Object.values(toolModels).flat(), ...analysisModels].find((item) => item.id === videoResultModelId) || null;
  const videoResultProvider = String(videoResultModelRecord?.provider || videoResultModelId.split("/")[0] || "AI").toLowerCase();
  const pricingAudioMode = selectedModel?.generate_audio === true ? Boolean(generateAudio) : Boolean(selectedModel?.hudby_audio_pricing_mode);
  const hasImageReferences = images.length > 0 && (activeTool.mode === "references" || activeTool.mode === "frames");
  const pricedOptions = selectedModel?.hudby_pricing_options?.filter((option) =>
    Boolean(option.generate_audio) === pricingAudioMode &&
    (hasImageReferences ? option.reference_provider_cost_cents !== null : option.provider_cost_cents !== null)
  ) || [];
  const supportedDurations = [...new Set(pricedOptions.map((option) => Number(option.duration)))].sort((a, b) => a - b);
  const durationControlActive = activeTool.modelPool === "generation" || activeTool.requiresParent;
  const durationDraftNumber = durationDraft.trim() === "" ? NaN : Number(durationDraft);
  const durationDraftValid = !durationControlActive || (Number.isInteger(durationDraftNumber) && supportedDurations.includes(durationDraftNumber));
  const durationDraftOutOfRange = durationControlActive && Number.isFinite(durationDraftNumber) && supportedDurations.length > 0 &&
    (durationDraftNumber < supportedDurations[0] || durationDraftNumber > supportedDurations[supportedDurations.length - 1]);
  const durationDraftInvalid = durationControlActive && durationDraft.trim() !== "" && !durationDraftValid;
  const durationDraftMessage = durationDraftInvalid
    ? durationDraftOutOfRange
      ? `Unsupported duration. Enter between ${supportedDurations[0]} and ${supportedDurations[supportedDurations.length - 1]} seconds.`
      : supportedDurations.every((value, index) => index === 0 || value === supportedDurations[index - 1] + 1)
        ? `Enter a whole number between ${supportedDurations[0]} and ${supportedDurations[supportedDurations.length - 1]} seconds.`
        : `Unsupported duration. Choose ${supportedDurations.join(", ")} seconds.`
    : "";
  const selectedDuration = duration ? Number(duration) : supportedDurations[0];
  const supportedResolutions = [...new Set(pricedOptions.filter((option) => Number(option.duration) === selectedDuration).map((option) => option.resolution))];
  const selectedResolution = resolution || supportedResolutions[0] || "";
  const supportedRatios = [...new Set(pricedOptions.filter((option) => Number(option.duration) === selectedDuration && String(option.resolution) === String(selectedResolution)).map((option) => option.aspect_ratio))];
  const supportedQualities = [...new Set(pricedOptions.filter((option) =>
    Number(option.duration) === selectedDuration &&
    String(option.resolution) === String(selectedResolution) &&
    String(option.aspect_ratio) === String(aspectRatio || supportedRatios[0] || "")
  ).map((option) => option.quality).filter(Boolean))];
  const selectedQuality = supportedQualities.includes(quality) ? quality : supportedQualities[0] || "";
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
      const rate = Number(selectedModel.hudby_upscale_rates?.[selectedCreativity === 1 ? "creative" : "precise"]);
      const factor = Number(upscaleFactor);
      const mp = videoUpload ? (Number(videoUpload.width) * Number(videoUpload.height) * factor * factor) / 1000000 : 0;
      return videoUpload && Number.isFinite(rate) && rate > 0 && Number.isFinite(mp) ? (rate * mp * Number(videoUpload.duration_seconds) * Number(multiplier || 10)) / 100 : null;
    }
    if (activeTool.modelPool === "avatar") {
      const rate = Number(selectedModel.hudby_per_second_price_cents);
      const imageFee = Number(selectedModel.hudby_input_image_cost_cents || 0);
      const seconds = activeTool.requiresAudioUpload ? Number(audioUpload?.duration_seconds) : estimateScriptDurationSeconds(prompt);
      return Number.isFinite(rate) && rate > 0 && Number.isFinite(imageFee) && seconds
        ? ((rate * seconds + imageFee) * Number(multiplier || 10)) / 100
        : null;
    }
    if(nativeVoiceAttached){if(!nativeVoiceAvailable||!generateAudio)return null;const option=selectedModel.hudby_pricing_options?.find(o=>Number(o.duration)===Number(estimateDuration)&&String(o.resolution)===String(selectedResolution)&&String(o.aspect_ratio)===String(aspectRatio)&&o.generate_audio===true&&String(o.quality||"")===String(selectedQuality||""));if(option?.provider_cost_cents==null||option?.reference_provider_cost_cents==null)return null;return (Math.max(Number(option.provider_cost_cents),Number(option.reference_provider_cost_cents))+Number(selectedModel.hudby_input_image_cost_cents||0)*images.length)*Number(multiplier||10)/100;}
    return selectedModel && estimateDuration ? modelPrice(selectedModel, estimateDuration, selectedResolution, multiplier, pricingAudioMode, aspectRatio, mode === "text" ? 0 : images.length, selectedQuality) : null;
  }, [selectedModel, activeTool, estimateDuration, selectedResolution, multiplier, pricingAudioMode, aspectRatio, mode, images.length, videoUpload, audioUpload?.duration_seconds, upscaleFactor, prompt, selectedQuality, selectedCreativity,nativeVoiceAttached,nativeVoiceAvailable,generateAudio]);

  const loadHistory = useCallback(async () => {
    const data = await invokeVideo({ action: "list" });
    setGenerations(data.generations || []);
    return data.generations || [];
  }, []);

  const loadModels = useCallback(async () => {
    setModelLoadError("");setModelRefreshing(true);
    try {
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
    setModelId((current) => current || preferred || available[0]?.id || "");
    return available;
    } catch(error){setModelLoadError(error.message||"Could not load video models.");throw error;} finally {setModelRefreshing(false);}
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([loadModels(), loadHistory()]).then(results=>{if(!mounted)return;for(const result of results)if(result.status==="rejected")toast.error(result.reason?.message||"Could not load the video studio.");})
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [loadModels, loadHistory]);

  useEffect(() => {
    if (!availableModels.some((item) => item.id === modelId)) setModelId(availableModels[0]?.id || "");
  }, [activeToolId, availableModels, modelId]);

  useEffect(() => {
    if (!selectedModel?.hudby_seed_enabled) setSeed("");
  }, [selectedModel?.id, selectedModel?.hudby_seed_enabled]);

  useEffect(() => {
    setProviderAdvancedOptions("{}");

  }, [selectedModel?.id]);

  useEffect(() => {
    setCreativity("");
  }, [selectedModel?.id]);

  useEffect(() => {
    if (!selectedModel?.upscale_factor) return;
    const min = Number(selectedModel.upscale_factor.min ?? 1);
    const max = Number(selectedModel.upscale_factor.max ?? 4);
    const current = Number(upscaleFactor);
    const next = Math.min(max, Math.max(min, Number.isFinite(current) ? current : min));
    setUpscaleFactor(String(next));
  }, [selectedModel?.id]);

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
    const initialDuration = availableDurations.includes(3) ? 3 : availableDurations[0];
    const availableResolutions = [...new Set(options.filter((option) => Number(option.duration) === initialDuration).map((option) => option.resolution))];
    const initialResolution = availableResolutions[0];
    const availableQualities = [...new Set(options.filter((option) => Number(option.duration) === initialDuration && option.resolution === initialResolution).map((option) => option.quality).filter(Boolean))];
    const initialQuality = availableQualities[0] || "";
    const availableRatios = [...new Set(options.filter((option) => Number(option.duration) === initialDuration && option.resolution === initialResolution && String(option.quality || "") === initialQuality).map((option) => option.aspect_ratio))];
    setDuration(initialDuration ? String(initialDuration) : "");
    setDurationDraft(initialDuration ? String(initialDuration) : "");
    setResolution(initialResolution || "");
    setAspectRatio(availableRatios[0] || "");
    setQuality(initialQuality);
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
    const nextQualities = [...new Set(options.filter((option) => Number(option.duration) === nextDuration && option.resolution === nextResolution).map((option) => option.quality).filter(Boolean))];
    const nextQuality = nextQualities.includes(quality) ? quality : nextQualities[0] || "";
    const ratios = [...new Set(options.filter((option) => Number(option.duration) === nextDuration && option.resolution === nextResolution && String(option.quality || "") === nextQuality).map((option) => option.aspect_ratio))];
    if (nextQuality !== quality) setQuality(nextQuality);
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

  useEffect(() => {
    audioUploadRef.current = audioUpload;
  }, [audioUpload]);

  useEffect(() => () => {
    const current = videoUploadRef.current;
    if (current?.previewUrl) URL.revokeObjectURL(current.previewUrl);
    const currentAudio = audioUploadRef.current;
    if (currentAudio?.previewUrl) URL.revokeObjectURL(currentAudio.previewUrl);
    // Once submission starts, the backend/provider may still be reading these files.
    // Leave their storage paths intact; the generation cleanup path owns them now.
    if (!submittingRef.current) {
      if (current?.path) invokeVideo({ action: "delete_upload", path: current.path }).catch(() => {});
      const imagePaths = imagesRef.current.map((image) => image.path).filter(Boolean);
      if (imagePaths.length) supabase.storage.from("chat-attachments").remove(imagePaths).catch(() => {});
      if (currentAudio?.path) supabase.storage.from("chat-attachments").remove([currentAudio.path]).catch(() => {});
    }
  }, []);

  // Keep the existing polling cadence, but complete a whole sweep before updating state.
  const activeJobKey=generations.filter(item=>["submitting","submission_unknown","queued","pending","processing","in_progress","completed_settlement_pending"].includes(item.status)).map(item=>item.id).sort().join("|");
  const activeJobKeyRef=useRef(activeJobKey);
  useEffect(()=>{activeJobKeyRef.current=activeJobKey;},[activeJobKey]);
  const hasActiveJobs=Boolean(activeJobKey);
  useEffect(() => {
    if(!hasActiveJobs)return;
    let cancelled=false,polling=false;
    const poll=async()=>{
      if(cancelled||polling)return;
      polling=true;
      try{
        const ids=activeJobKeyRef.current.split("|").filter(Boolean),updates=new Map();
        for(const id of ids){
          if(cancelled)return;
          try{
            const data=await invokeVideo({action:"status",generation_id:id});
            if(data?.generation?.id===id)updates.set(id,data.generation);
          }catch(error){console.warn("[videoStudio] status check failed:",error.message);}
        }
        if(!cancelled&&updates.size)setGenerations(current=>current.map(row=>{
          const updated=updates.get(row.id);
          return updated?{...row,...updated,expires_at:updated.expires_at||updated.settings?.expires_at||row.expires_at||null}:row;
        }));
      }finally{polling=false;}
    };
    const timer=window.setInterval(poll,30000);
    return()=>{cancelled=true;window.clearInterval(timer);};
  },[hasActiveJobs]);

  const onSelectImages = async (event,characterId=null) => {
    if(imageUploadingRef.current)return false;
    const selectedFiles = Array.from(event.target.files || []);
    if(!selectedFiles.length)return false;
    const limit = mode === "frames"
      ? Math.min(Number(activeTool.maxImages || 2), getVideoStudioFrameRoles(selectedModel).length)
      : activeTool.modelPool === "avatar"
        ? Number(activeTool.maxImages || 1)
        : Math.min(Number(selectedModel?.hudby_max_reference_images || activeTool.maxImages || 3), 50);
    const remaining = Math.max(0, limit - images.length);
    const files = selectedFiles.slice(0, remaining);
    const existingBytes = images.reduce((total, image) => total + Number(image.size || 0), 0);
    const nextBytes = files.reduce((total, file) => total + file.size, 0);
    if (selectedFiles.length > remaining || files.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) || existingBytes + nextBytes > 40 * 1024 * 1024) {
      toast.error("Add up to " + remaining + " more images. Each must be 2 MB or less, with 40 MB total per generation.");
      event.target.value = "";
      return false;
    }
    imageUploadingRef.current=true;setImageUploading(true);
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
        next.push({ name: file.name, data: signedData.signedUrl, path, type: file.type, size: file.size, characterId });
      }
      setImages((current) => [...current, ...next].slice(0, limit));
      return true;
    } catch (error) {
      if (uploadedPaths.length) await supabase.storage.from("chat-attachments").remove(uploadedPaths);
      toast.error(error.message || "Could not upload reference images.");
      return false;
    } finally {imageUploadingRef.current=false;setImageUploading(false);event.target.value="";}
  };

  const attachLibraryReference=async(item)=>{
    if(referenceBusy||imageUploading||submitting||images.length>=imageInputLimit)return;
    setReferenceBusy(true);
    try{const {source}=await openStudioMedia(item,"image");if(!source?.blob)throw new Error("Choose an image.");
      const attached=await onSelectImages({target:{files:[new File([source.blob],source.name,{type:source.blob.type})],value:""}},item.elementType==="Character"?item.elementId:null);
      if(attached){setComposerExpanded(true);setInspector("main");}
    }catch(error){toast.error(error.message||"Could not attach image.");}finally{setReferenceBusy(false);}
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
    if (referenceBusy || imageUploadingRef.current || audioUploading || videoUploading || submittingRef.current || assemblyController.current) return;
    if (tool.enabled === false) {
      toast.info(tool.disabledReason || "This workflow is not available yet.");
      return;
    }

    // Invalidate any library-video preview request before changing the active
    // generation. A late response must never repopulate the previous tool's stage.
    previewRequestRef.current += 1;
    setPreviewLoading(false);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return "";
    });
    setExpiredOutput(null);

    setInspector("main");setViewingStoryClip(null);
    setActiveWorkspace(tool.workspace);
    setActiveToolId(tool.id);
    setActiveId("new");
    setSettingsTab("settings");
    setMode(tool.mode || "text");
    setPrompt("");
    setSpeechScript("");
    setAvatarMotionPrompt("");
    setAvatarExpressiveness("medium");
    setAvatarRemoveBackground(false);
    setCameraMovement("");
    setShotComposition("");
    setLightingStyle("");
    if(tool.modelPool!=="generation")setVisualStyle("");
    setSelectedScene(null);
    setSoundDirection("");
    setDialogueDirection("");
    setStoryBeats(["","",""]);
    setParentGenerationId("");
    setConsentConfirmed(false);
    setProviderAdvancedOptions("{}");
    setSeed("");
    setCreativity("");
    setAnalysisResult("");
    requestIdRef.current = null;
    await clearImages();
    await clearAudioUpload();
    const pool = getVideoStudioModelPool(tool, modelCatalog);
    setModelId(pool[0]?.id || "");
  };

  useEffect(() => {
    const handoff = location.state?.hudbyHandoff;
    if (!handoff) {
      handoffProcessedRef.current = false;
      return;
    }
    if (handoff.target !== "video" || !["image", "audio"].includes(handoff.kind)) {
      handoffProcessedRef.current = false;
      return;
    }
    if (handoffProcessedRef.current || loading) return;

    const tool = VIDEO_STUDIO_TOOLS.find((item) => item.id === handoff.toolId);
    const file = handoff.file;
    const validImage = handoff.kind === "image" && tool?.id === "image-to-video" &&
      ["image/png", "image/jpeg", "image/webp"].includes(file?.type) && file?.size <= 2 * 1024 * 1024;
    const validAudio = handoff.kind === "audio" && ["talking-photo", "video-presenter"].includes(tool?.id) &&
      tool?.requiresAudioUpload && file?.type === "audio/wav" && file?.size > 0 && file?.size <= 20 * 1024 * 1024;
    if (!tool || tool.enabled === false || !(typeof File !== "undefined" && file instanceof File) || (!validImage && !validAudio)) {
      handoffProcessedRef.current = true;
      toast.error(handoff.kind === "audio"
        ? "This narration handoff is not a supported PCM WAV file."
        : tool?.disabledReason || "This image handoff is not supported.");
      navigate(location.pathname, { replace: true, state: null });
      return;
    }
    if (!getVideoStudioModelPool(tool, modelCatalog).length) {
      handoffProcessedRef.current = true;
      toast.error("No verified model is currently available for this workflow.");
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    handoffProcessedRef.current = true;
    pendingHandoffRef.current = { ...handoff, toolId: tool.id };
    setActiveId("new");
    selectTool(tool).catch((error) => {
      pendingHandoffRef.current = null;
      toast.error(error.message || "Could not prepare the media handoff.");
      navigate(location.pathname, { replace: true, state: null });
    });
  }, [location.state, location.pathname, navigate, loading, modelCatalog, selectTool]);

  useEffect(() => {
    const handoff = pendingHandoffRef.current;
    if (!handoff || activeToolId !== handoff.toolId || !selectedModel || activeTool.id!==handoff.toolId) return;
    pendingHandoffRef.current = null;
    navigate(location.pathname, { replace: true, state: null });
    if (handoff.kind === "image") {
      setPrompt("");
      void onSelectImages({ target: { files: [handoff.file], value: "" } });
      toast.info("Image added as a temporary Video Studio reference. Add a motion prompt to continue.");
    } else {
      setSpeechScript(String(handoff.script || "").slice(0, 5000));
      setPrompt(String(handoff.motionPrompt || "").slice(0, 1000));
      void uploadAudioFile({ file: handoff.file, target: { value: "" } });
      if(typeof handoff.characterId==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(handoff.characterId)){
        // Re-open the private saved character using the current authenticated owner.
        void attachLibraryReference({type:"element",elementId:handoff.characterId,elementType:"Character"});
      }else toast.info("Add a portrait and motion direction to finish your presenter video.");
    }
  }, [activeToolId, selectedModel?.id, location.pathname, navigate, onSelectImages]);

  const uploadVideoFile = async (event, limits=null) => {
    const file = event instanceof File ? event : event.target?.files?.[0];
    if(event?.target)event.target.value = "";
    if (!file) return;
    const maxBytes=limits?.bytes??uploadMaxBytes,maxSeconds=limits?.seconds??uploadMaxSeconds;
    if (file.type !== "video/mp4" || file.size <= 0 || file.size > maxBytes) {
      toast.error("Choose an MP4 video no larger than " + Math.round(maxBytes / (1024 * 1024)) + " MB.");
      return false;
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
      if (maxSeconds && metadata.duration_seconds > maxSeconds) {
        throw new Error("This workflow accepts source videos up to " + maxSeconds + " seconds.");
      }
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
      const attachedVideo={path:upload.path,name:file.name,size:file.size,previewUrl:preview,...metadata};videoUploadRef.current=attachedVideo;setVideoUpload(attachedVideo);
      toast.success("Video uploaded securely.");return true;
    } catch (error) {
      if (uploadPath) await invokeVideo({ action: "delete_upload", path: uploadPath }).catch(() => {});
      if (preview) URL.revokeObjectURL(preview);
      toast.error(error.message || "Could not upload the video.");return false;
    } finally {
      setVideoUploading(false);
    }
  };

  const editWithAI=async(toolId,source,instruction)=>{
    const tool=VIDEO_STUDIO_TOOL_MAP[toolId],pool=tool?getVideoStudioModelPool(tool,modelCatalog):[];
    if(!tool||!pool.length||(!tool.requiresVideoUpload&&tool.id!=="text-to-video"))throw new Error("No verified model is available for this workflow.");
    if(audioUploading||videoUploading||submittingRef.current||busy)throw new Error("Wait for the current operation to finish.");
    setEditorAiToolId(null);setEditorAiJobId(null);
    // Keep the existing editor visible. Reuse the Studio's actual tool selector,
    // private upload, verified model catalog and server-side billing endpoint.
    await selectTool(tool);
    if(tool.requiresVideoUpload){
      if(!source?.blob?.size||source.blob.type!=="video/mp4")throw new Error("This AI tool requires a prepared MP4 clip.");
      const model=pool[0];
      const attached=await uploadVideoFile(new File([source.blob],"editor-source.mp4",{type:"video/mp4"}),{bytes:Number(model.hudby_max_input_bytes||100*1024*1024),seconds:Number(model.hudby_max_duration_seconds||0)||null});
      if(!attached)throw new Error("Could not prepare the selected clip. Your editor remains open.");
    }
    setPrompt(instruction||"");
    setEditorAiToolId(tool.id);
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

  const uploadAudioFile = async (event) => {
    const file = event instanceof File ? event : event.file || event.target?.files?.[0];
    if (event?.target) event.target.value = "";
    if (!file) return;
    const audioMime = ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"].includes(file.type)
      ? file.type
      : !file.type && file.name.toLowerCase().endsWith(".wav") ? "audio/wav" : "";
    if (!audioMime || file.size <= 0 || file.size > audioMaxBytes) {
      toast.error("Use a PCM WAV audio file no larger than 20 MB.");
      return;
    }
    const request=++audioRequestRef.current;
    setAudioUploading(true);
    let preview = "";
    let uploadPath = "";
    try {
      preview = URL.createObjectURL(file);
      const durationSeconds = await new Promise((resolve, reject) => {
        const audio = new Audio();
        audio.preload = "metadata";
        const finish=(error,value)=>{clearTimeout(timeout);audio.onloadedmetadata=null;audio.onerror=null;audio.removeAttribute("src");audio.load();error?reject(error):resolve(value);};
        const timeout=setTimeout(()=>finish(new Error("The WAV audio metadata timed out.")),10000);
        audio.onloadedmetadata = () => finish(null,audio.duration);
        audio.onerror = () => finish(new Error("The WAV audio metadata could not be read."));
        audio.src = preview;
      });
      if (!Number.isFinite(durationSeconds) || durationSeconds < 3 || durationSeconds > (nativeVoiceAvailable?Math.min(15,Number(duration)||15):180)) {
        throw new Error(nativeVoiceAvailable?"Voice reference must be 3–"+Math.min(15,Number(duration)||15)+" seconds.":"Lip-sync audio must be between 3 and 180 seconds.");
      }
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in again before uploading audio.");
      uploadPath = authData.user.id + "/video-studio/audio/" + crypto.randomUUID() + ".wav";
      const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(uploadPath, file, {
        contentType: audioMime,
        upsert: false,
      });
      if (uploadError) throw uploadError;
      if(request!==audioRequestRef.current){await supabase.storage.from("chat-attachments").remove([uploadPath]).catch(()=>{});URL.revokeObjectURL(preview);return;}
      if (audioUpload?.path) await supabase.storage.from("chat-attachments").remove([audioUpload.path]);
      if (audioUpload?.previewUrl) URL.revokeObjectURL(audioUpload.previewUrl);
      const attached={path:uploadPath,name:file.name,size:file.size,type:audioMime,duration_seconds:durationSeconds,previewUrl:preview};
      audioUploadRef.current=attached;
      setAudioUpload(attached);
      toast.success("Audio uploaded securely.");
    } catch (error) {
      if (uploadPath) await supabase.storage.from("chat-attachments").remove([uploadPath]).catch(() => {});
      if (preview) URL.revokeObjectURL(preview);
      if(request===audioRequestRef.current)toast.error(error.message || "Could not upload the audio.");
    } finally {
      if(request===audioRequestRef.current)setAudioUploading(false);
    }
  };

  const removeAudioUpload = async () => {
    if (!audioUpload) return;
    const current = audioUpload;
    audioUploadRef.current = null;
    setAudioUpload(null);
    if (current.previewUrl) URL.revokeObjectURL(current.previewUrl);
    if (current.path) {
      const { error } = await supabase.storage.from("chat-attachments").remove([current.path]);
      if (error) toast.error(error.message || "Could not remove the uploaded audio.");
    }
  };

  const clearAudioUpload = async () => {
    if (!audioUpload) return;
    const current = audioUpload;
    audioUploadRef.current = null;
    setAudioUpload(null);
    if (current.previewUrl) URL.revokeObjectURL(current.previewUrl);
    if (current.path) await supabase.storage.from("chat-attachments").remove([current.path]).catch(() => {});
  };

  const createVideo = async () => {
    if(submittingRef.current||assemblyController.current||viewingStoryClip)return;
    if (!selectedModel) return toast.error("No verified model is available for this tool.");
    if(audioUploading||imageUploadingRef.current||referenceBusy)return toast.error("Wait for uploads to finish.");
    if(selectedScene&&scenes.find(s=>s.id===selectedScene)?.seconds!==Number(duration))return toast.error("Select a supported duration for this scene before generating.");
    if(nativeVoiceAttached&&(!nativeVoiceAvailable||!generateAudio||!consentConfirmed||audioUpload.duration_seconds>Math.min(15,Number(duration))))return toast.error("Use a compatible model, enable AI sound, confirm voice permission and choose a clip at least as long as the recording (max 15s).");
    if (seed.trim() !== "" && (!Number.isSafeInteger(Number(seed)) || Number(seed) < 0)) return toast.error("Seed must be a non-negative whole number.");
    if ((activeTool.modelPool === "generation" || activeTool.requiresParent) && !durationDraftValid) return;
    const promptRequired = !activeTool.analysis && !activeTool.language && activeTool.id !== "video-upscaling" && !activeTool.requiresAudioUpload;
    if (promptRequired && !prompt.trim()) return toast.error("Enter a prompt or script before continuing.");
    if (activeTool.requiresVideoUpload && !videoUpload) return toast.error("Upload an MP4 video first.");
    if (activeTool.requiresAudioUpload && !audioUpload) return toast.error("Upload a WAV audio track first.");
    if (activeTool.requiresVideoUpload && videoUpload && videoUpload.size > uploadMaxBytes) {
      return toast.error("This model accepts source videos up to " + Math.round(uploadMaxBytes / (1024 * 1024)) + " MB. Upload a smaller video.");
    }
    if (activeTool.requiresVideoUpload && videoUpload && uploadMaxSeconds && videoUpload.duration_seconds > uploadMaxSeconds) {
      return toast.error("This workflow accepts source videos up to " + uploadMaxSeconds + " seconds.");
    }
    if (activeTool.requiresParent && !parentGenerationId) return toast.error("Choose a completed video to continue.");
    if (activeTool.requiresConsent && !consentConfirmed) return toast.error("Confirm that you have permission to use this person's likeness and voice.");
    if (activeTool.language && !targetLanguage.trim()) return toast.error("Enter a target language.");
    if (activeTool.mode !== "text" && activeTool.requiresImages && !images.length) return toast.error("Add the required reference image.");
    if (!providerOptionsValid) return toast.error(providerOptionsError);
    if (activeTool.mode === "frames" && (!frameSlotRoles.length || !selectedModel.hudby_frame_images_enabled || images.length > frameSlotRoles.length)) return toast.error("The selected model does not support the supplied first/last frame combination.");
    if (activeTool.mode === "references" && !selectedModel.supports_references) return toast.error("Reference-to-video inputs are not verified for this model.");
    if (activeTool.forceAudio && selectedModel.generate_audio !== true) return toast.error("No selected model supports native video audio.");
    if (estimatedCost === null) return toast.error("A reliable estimate is unavailable for these settings. Choose another model or adjust the inputs.");
    const nativeAudio=selectedModel.generate_audio===true && (generateAudio||activeTool.forceAudio);
    const composedPrompt=activeTool.modelPool==="generation"?buildVideoCreativePrompt(prompt,{cameraMovement,shotComposition,lightingStyle,visualStyle:styleDirection(visualStyle,customStyle),soundDirection:nativeAudio?soundDirection:"",dialogueDirection:nativeAudio?dialogueDirection:"",storyBeats}):prompt;
    const voicePrompt=nativeVoiceAttached?"\n\nUse @Audio1 as the character’s spoken voice reference. Match the spoken delivery and synchronize mouth movement to the recording.":"";
    if(composedPrompt.length+voicePrompt.length>5000)return toast.error("Shorten the prompt or creative direction to stay within 5,000 characters.");

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const imagePayload = images.map((image, index) => ({
        type: "image_url",
        image_url: { url: image.data },
        ...(activeTool.mode === "frames" ? { frame_type: frameSlotRoles[index] } : {}),
      }));
      const request = {
        action: activeTool.analysis ? "analyze" : "create",
        tool: activeTool.id,
        model: modelId,
        prompt: composedPrompt+voicePrompt,
        speech_script: speechScript.trim(),
      };
      if (activeTool.requiresVideoUpload && videoUpload) request.video_input_path = videoUpload.path;
      if (Object.keys(providerOptions).length) request.provider_options = providerOptions;
      if (selectedModel.hudby_seed_enabled && (activeTool.modelPool === "generation" || activeTool.requiresParent) && seed.trim() !== "") request.seed = Number(seed);
      if (selectedQuality && (activeTool.modelPool === "generation" || activeTool.requiresParent)) request.quality = selectedQuality;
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
      if (activeTool.modelPool === "upscale") {
        request.upscale_factor = Number(upscaleFactor);
        if (selectedCreativity !== null) request.creativity = selectedCreativity;
      }
      if (activeTool.requiresConsent) {
        request.consent_confirmed = true;
        request.duration = activeTool.requiresAudioUpload ? Number(audioUpload?.duration_seconds || 0) : estimateScriptDurationSeconds(prompt);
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
      if (activeTool.requiresAudioUpload && audioUpload) {
        request.audio_input_storage_path = audioUpload.path;
        request.input_storage_paths = [...(request.input_storage_paths || []), audioUpload.path];
      }
      if(nativeVoiceAttached){request.native_voice_storage_path=audioUpload.path;request.consent_confirmed=true;}
      if (activeTool.forceAudio) request.generate_audio = true;
      if (activeTool.modelPool === "avatar" && !activeTool.requiresAudioUpload && estimateScriptDurationSeconds(prompt) < 3) {
        return toast.error("Add enough script for at least 3 seconds of speech.");
      }
      if (activeTool.modelPool === "avatar" && !activeTool.requiresAudioUpload && estimateScriptDurationSeconds(prompt) > 180) {
        return toast.error("Shorten the script to an estimated maximum of 180 seconds.");
      }
      if (selectedScene && activeTool.id === "text-to-video") {
        const sceneIndex=scenes.findIndex(scene=>scene.id===selectedScene);
        if(sceneIndex>=0){request.storyboard_id=storyboardIdRef.current;request.storyboard_index=sceneIndex+1;request.storyboard_total=scenes.length;}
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
      if (activeSoundtrack && (activeTool.modelPool==="generation" || activeTool.requiresParent)) {
        setResultSoundtracks(current=>({...current,[created.id]:activeSoundtrack}));
        setSoundtrack(null);
      }
      if(selectedScene&&activeTool.modelPool==="generation")setScenes(current=>current.map(s=>s.id===selectedScene?{...s,generationId:created.id,prompt:prompt.trim(),seconds:Number(request.duration)}:s));
      setSelectedScene(null);
      setActiveId(created.id);
      if (created.mode === "analysis") setAnalysisResult(String(created.settings?.analysis_result || ""));
      if(!editorIntent||!editorAiToolId)setPrompt("");
      setImages([]);
      if ((activeTool.requiresAudioUpload||nativeVoiceAttached) && audioUpload) {
        audioUploadRef.current = null;
        if (audioUpload.previewUrl) URL.revokeObjectURL(audioUpload.previewUrl);
        setAudioUpload(null);
      }
      if (activeTool.requiresVideoUpload && videoUpload?.previewUrl) {
        URL.revokeObjectURL(videoUpload.previewUrl);
        setVideoUpload(null);
      }
      toast.success(activeTool.analysis ? "Video analysis completed." : "Video job submitted.");
      return created;
    } catch (error) {
      toast.error(error.message || "Could not start this video workflow.");
    } finally { submittingRef.current = false; setSubmitting(false); }
  };

  const submitEditorVideo=async()=>{
    if(!editorAiToolId||editorAiToolId!==activeToolId||submitting||busy)return;
    if(!selectedModel||estimatedCost===null||!Number.isFinite(estimatedCost)||!durationDraftValid)return;
    if(!window.confirm("Generate with "+selectedModel.name+"? Estimated "+formatCredits(estimatedCost)+" credits. Final charges may vary based on provider usage."))return;
    const created=await createVideo();
    if(created?.id)setEditorAiJobId(created.id);
  };

  // A storyboard submission is explicitly approved once, then each clip uses
  // the same existing priced create endpoint and independent idempotency key.
  const submitStoryboard=async (items)=>{
    if(submittingRef.current||referenceBusy||imageUploadingRef.current||audioUploading||videoUploading||batchReason||!items.length)return;
    if(items.some(s=>s.generationId||!s.prompt.trim()||!sceneDurations.includes(s.seconds)))return;
    const prepared=items.map(s=>{
      const cost=scenePrice(s.seconds);
      const nativeAudio=selectedModel.generate_audio===true&&generateAudio;
      const composed=buildVideoCreativePrompt(s.prompt,{cameraMovement,shotComposition,lightingStyle,visualStyle:styleDirection(visualStyle,customStyle),soundDirection:nativeAudio?soundDirection:"",dialogueDirection:nativeAudio?dialogueDirection:"",storyBeats});
      // Keep the exact scene as the action, with a bounded continuity brief.
      const prior=scenes[scenes.findIndex(row=>row.id===s.id)-1]?.prompt?.trim();
      const continuity=prior?"\n\nContinuity from preceding scene (context only, do not repeat its events): "+prior.slice(0,350):"";
      const request={action:"create",tool:activeTool.id,model:modelId,prompt:composed.length+continuity.length<=5000?composed+continuity:composed,speech_script:"",duration:s.seconds,resolution:selectedResolution,aspect_ratio:aspectRatio||supportedRatios[0],generate_audio:Boolean(generateAudio),mode:"text",storyboard_id:storyboardIdRef.current,storyboard_index:scenes.findIndex(row=>row.id===s.id)+1,storyboard_total:scenes.length,...(Object.keys(providerOptions).length?{provider_options:providerOptions}:{}),...(selectedQuality?{quality:selectedQuality}:{}),...(selectedModel.hudby_seed_enabled&&seed.trim()!==""?{seed:Number(seed)}:{})};
      return {scene:s,cost,request,signature:JSON.stringify(request)};
    });
    if(!providerOptionsValid||seed.trim()!==""&&(!Number.isSafeInteger(Number(seed))||Number(seed)<0)||prepared.some(p=>p.cost===null||!Number.isFinite(p.cost)||p.request.prompt.length>5000))return toast.error("Review the storyboard prompts and model settings before generating.");
    if(prepared.some(p=>batchRequests.current.has(p.scene.id)&&batchRequests.current.get(p.scene.id).signature!==p.signature))return toast.error("A previous submission was not confirmed. Restore its original scene and settings before retrying to avoid duplicate charges.");
    const total=prepared.reduce((sum,p)=>sum+p.cost,0);
    const approximateReserve=prepared.reduce((sum,p)=>sum+Math.ceil(p.cost*125)/100,0);
    if(!window.confirm("Generate "+prepared.length+" scenes for an estimated "+formatCredits(total)+" credits? Approximately "+formatCredits(approximateReserve)+" credits need to be available for temporary reservations. Each clip is billed independently; stopping prevents additional submissions, not existing jobs."))return;
    submittingRef.current=true;setSubmitting(true);setBatchError("");stopBatch.current=false;setBatchLabel("Preparing storyboard…");
    autoAssembleRef.current=true;setAssemblyError("");
    let accepted=0,attemptSceneId=null;
    try{
      const {data:auth,error}=await supabase.auth.getUser();const uid=auth?.user?.id;if(error||!uid)throw new Error("Sign in again before generating.");
      for(let i=0;i<prepared.length;i++){
        if(stopBatch.current)break;
        const {data:currentAuth}=await supabase.auth.getUser();if(currentAuth?.user?.id!==uid)throw new Error("Account changed. Remaining scenes were not submitted.");
        if(stopBatch.current)break;
        const p=prepared[i];attemptSceneId=p.scene.id;setBatchLabel("Submitting "+(i+1)+" of "+prepared.length+" scenes");
        let entry=batchRequests.current.get(p.scene.id);if(!entry){entry={signature:p.signature,id:crypto.randomUUID()};batchRequests.current.set(p.scene.id,entry);}
        const result=await invokeVideo({...p.request,request_id:entry.id}),created=result?.generation;
        if(!created?.id)throw new Error("Scene submission could not be confirmed. Retry with the same settings.");
        batchRequests.current.delete(p.scene.id);
        setGenerations(current=>[created,...current.filter(g=>g.id!==created.id)]);
        setScenes(current=>current.map(s=>s.id===p.scene.id?{...s,generationId:created.id}:s));
        accepted++;
        if(["failed","cancelled","submission_unknown"].includes(created.status))throw new Error("A scene needs attention. Remaining scenes were not submitted.");
      }
      toast.success(stopBatch.current?"Stopped submitting new scenes. Existing jobs remain active.":"Storyboard submitted. Scene progress updates automatically.");
    }catch(error){
      const remaining=prepared.length-accepted;
      const prefix=accepted+" of "+prepared.length+" new scenes submitted. ";
      const backendFailure=/** @type {Error & {status?:number,code?:string}} */ (error);
      if(backendFailure.status===402||backendFailure.code==="insufficient_credits"){
        // A confirmed credit rejection occurs before any provider request or charge.
        // Clear only its idempotency lock so a lower-cost model can be selected.
        if(attemptSceneId)batchRequests.current.delete(attemptSceneId);
        setBatchError(prefix+error.message+" The remaining "+remaining+" scene"+(remaining===1?" was":"s were")+" not submitted. Add credits or choose a lower-cost model, then use Generate remaining scenes. Previously submitted clips are kept.");
      }else{
        setBatchError(prefix+(error.message||"Submission stopped.")+" Retry only the remaining scenes; HUDBY will reuse an unconfirmed request ID.");
      }
    }
    finally{submittingRef.current=false;setSubmitting(false);setBatchLabel("");}
  };

  const assembleStoryboard=async({openEditor=false,auto=false,sceneIndex=0}={})=>{
    if(assemblyController.current||!storyReady||submittingRef.current)return;
    const controller=new AbortController();assemblyController.current=controller;
    setAssemblyProgress("Preparing full story…");setAssemblyError("");setSceneMovie(null);
    try{
      let uid=null;
      const snapshot=scenes.map(s=>({...s}));
      const result=await assembleSceneMovie({scenes:snapshot,signal:controller.signal,onProgress:setAssemblyProgress,load:async(scene,signal)=>{
        if(!uid){const {data:auth}=await supabase.auth.getUser();uid=auth?.user?.id;if(!uid)throw new Error("Sign in again to assemble your scenes.");}
        const {data:current}=await supabase.auth.getSession();if(current?.session?.user?.id!==uid)throw new Error("Account changed.");
        const response=await fetch(import.meta.env.VITE_SUPABASE_URL+"/functions/v1/videoStudio?action=content&id="+encodeURIComponent(scene.generationId),{headers:{Authorization:"Bearer "+current.session.access_token,apikey:import.meta.env.VITE_SUPABASE_ANON_KEY},cache:"no-store",signal});
        if(!response.ok)throw new Error("A scene is no longer available. Regenerate it before assembling.");
        return {blob:await response.blob()};
      }});
      if(!controller.signal.aborted){
        const movie={url:URL.createObjectURL(result.blob),blob:result.blob,scenes:result.scenes,signature:storySignature};
        setSceneMovie(movie);
        if(openEditor){
          try{setEditorIntent({initialProject:storyboardEditorProject(movie,"Storyboard movie",sceneIndex),sceneMovie:true});}
          catch(error){setAssemblyError(error.message||"Could not open the assembled movie.");}
        }else if(!auto)toast.success("All scenes joined into one video. Open the editor to refine the full story.");
      }
    }catch(error){
      if(!controller.signal.aborted){
        const message=error?.message||"Could not combine the scenes.";
        setAssemblyError(message);
        if(!auto)toast.error(message);
      }
    }
    finally{if(assemblyController.current===controller){assemblyController.current=null;setAssemblyProgress("");}}
  };

  const deleteGeneration = async (generation) => {
    try {
      await invokeVideo({ action: "delete", id: generation.id });
      setGenerations((current) => current.filter((item) => item.id !== generation.id));
      setResultSoundtracks(current=>{const next={...current};delete next[generation.id];return next;});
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
  const selectedParentGeneration = generations.find((item) =>
    item.id === parentGenerationId && item.status === "completed" && item.model === modelId && Boolean(item.openrouter_job_id)
  );
  useEffect(() => {
    if (parentGenerationId && !selectedParentGeneration) setParentGenerationId("");
  }, [parentGenerationId, modelId, generations]);

  const sceneCapable=activeTool.modelPool==="generation";
  const avatarMode=activeTool.modelPool==="avatar";
  const plannedSeconds=sceneTotal(scenes);
  const currentScene=scenes.find(s=>s.id===selectedScene);
  const sceneDurationMismatch=Boolean(currentScene&&currentScene.seconds!==Number(duration));
  const sceneDurations=supportedDurations.filter(d=>pricedOptions.some(option=>Number(option.duration)===d&&String(option.resolution)===String(selectedResolution)&&String(option.aspect_ratio)===String(aspectRatio||supportedRatios[0]||"")&&String(option.quality||"")===String(selectedQuality||"")));
  const scenePrice=seconds=>activeTool.requiresImages&&!images.length?null:modelPrice(selectedModel,seconds,selectedResolution,multiplier,pricingAudioMode,aspectRatio||supportedRatios[0],hasImageReferences?images.length:0,selectedQuality);
  const batchReason=activeTool.id!=="text-to-video"?"Generate these scenes individually with their own references.":nativeVoiceAttached?"Generate voice-reference scenes individually.":!selectedModel||!providerOptionsValid?"Choose a compatible model and valid settings.":"";
  const storyReady=Boolean(scenes.length&&scenes.every(s=>{const g=generations.find(row=>row.id===s.generationId);return g&&["completed","completed_settlement_pending"].includes(g.status)&&!isVideoOutputExpired(g);}));
  const storySignature=scenes.map(s=>s.id+":"+s.generationId+":"+s.seconds).join("|");
  const assembledMovie=sceneMovie?.signature===storySignature?sceneMovie:null;
  const openStoryboardEditor=(sceneIndex=0)=>{
    if(!storyReady)return toast.error("All scenes must finish successfully before the whole story can be edited. Preview any completed scene while the others generate.");
    if(!assembledMovie?.blob||!assembledMovie.scenes?.length){
      void assembleStoryboard({openEditor:true,sceneIndex});
      return;
    }
    try{setEditorIntent({initialProject:storyboardEditorProject(assembledMovie,"Storyboard movie",sceneIndex),sceneMovie:true});}
    catch(error){toast.error(error.message||"Could not open the complete storyboard.");}
  };
  useEffect(()=>{
    if(!storyReady||!autoAssembleRef.current||assembledMovie||assemblyController.current)return;
    const tryAssemble=()=>{
      if(document.visibilityState!=="visible"||!autoAssembleRef.current)return;
      autoAssembleRef.current=false;
      void assembleStoryboard({auto:true});
    };
    document.addEventListener("visibilitychange",tryAssemble);
    tryAssemble();
    return ()=>document.removeEventListener("visibilitychange",tryAssemble);
  },[storyReady,storySignature,assembledMovie]);
  const storyPanel=sceneCapable&&inspector==="scenes"&&settingsTab==="settings"&&scenes.length>0&&!selectedScene&&!viewingStoryClip;
  const storyDrafts=scenes.filter(s=>!s.generationId),storyPrices=storyDrafts.map(s=>scenePrice(s.seconds));
  const storyEstimate=storyPrices.length&&storyPrices.every(Number.isFinite)?storyPrices.reduce((sum,value)=>sum+value,0):null;
  const storyCompleted=scenes.filter(s=>{const g=generations.find(row=>row.id===s.generationId);return g&&["completed","completed_settlement_pending"].includes(g.status)&&!isVideoOutputExpired(g);}).length;
  const storyCanGenerate=Boolean(storyPanel&&!batchReason&&!submitting&&!assemblyProgress&&!referenceBusy&&!imageUploading&&!audioUploading&&!videoUploading&&!modelRefreshing&&storyEstimate!==null&&storyDrafts.length&&storyDrafts.every(s=>s.prompt.trim()&&sceneDurations.includes(s.seconds)));
  const storyActionReady=Boolean(storyPanel&&!submitting&&!assemblyProgress&&(assembledMovie||storyReady||storyCanGenerate));
  const storyAction=()=>{if(!storyActionReady)return;if(assembledMovie)downloadBlob(assembledMovie.blob,"hudby-story."+(assembledMovie.blob.type.includes("mp4")?"mp4":"webm"));else if(storyReady)void assembleStoryboard({openEditor:true});else void submitStoryboard(storyDrafts);};
  const referenceCapable=Boolean(selectedModel&&(activeTool.mode==="frames"||activeTool.mode==="references"||activeTool.modelPool==="avatar")&&imageInputLimit>images.length);
  const inspectorOptions=[{id:"characters",label:"Characters",description:"Your reusable portraits"},...(avatarMode?[{id:"voice",label:"Voice track",description:audioUpload?"Narration attached":"Generate or upload narration"},{id:"performance",label:"Performance",description:"Expression and motion"}]:[]),...(referenceCapable?[{id:"references",label:"Reference library",description:"Choose an existing image",disabled:referenceBusy||submitting}]:[]),...(sceneCapable?[{id:"scenes",label:"Scenes",description:scenes.length?plannedSeconds+"s · "+scenes.length+" clips":"Plan a longer video"},{id:"direction",label:"Creative direction",description:"Camera, lighting and action"}]:[]),...(sceneCapable||activeTool.requiresParent?[{id:"sound",label:"Voice & sound",description:"Native audio, narration and music"}]:[]),...(selectedModel?.hudby_allowed_passthrough_parameters?.length||durationControlActive&&(supportedQualities.length>1||selectedModel?.hudby_seed_enabled)?[{id:"advanced",label:"Advanced",description:"Model-specific options"}]:[])];
  const canSubmit = !storyPanel && !viewingStoryClip && !assemblyProgress && !referenceBusy && !imageUploading && !sceneDurationMismatch && !loading && !submitting && Boolean(selectedModel) &&
    !(activeTool.requiresVideoUpload && (!videoUpload || videoUploading)) &&
    !(activeTool.requiresAudioUpload && (!audioUpload || audioUploading)) &&
    !(activeTool.requiresParent && !selectedParentGeneration) &&
    !(activeTool.requiresConsent && !consentConfirmed) &&
    !audioUploading && !(nativeVoiceAttached&&(!nativeVoiceAvailable||!generateAudio||!consentConfirmed||audioUpload.duration_seconds>Math.min(15,Number(duration)))) &&
    !(activeTool.language && !targetLanguage.trim()) &&
    !(activeTool.mode !== "text" && activeTool.requiresImages && !images.length) &&
    !(activeTool.modelPool === "avatar" && !activeTool.requiresAudioUpload && (estimateScriptDurationSeconds(prompt) < 3 || estimateScriptDurationSeconds(prompt) > 180)) &&
    !(activeTool.id !== "video-upscaling" && !activeTool.analysis && !activeTool.language && !activeTool.requiresAudioUpload && !prompt.trim()) &&
    estimatedCost !== null && durationDraftValid &&
    providerOptionsValid;

  const completed = Boolean(activeGeneration && ["completed", "completed_settlement_pending"].includes(activeGeneration.status));
  useEffect(() => {
    if (completed && activeGeneration?.mode !== "analysis") setComposerExpanded(false);
  }, [activeGeneration?.id, activeGeneration?.status, activeGeneration?.mode]);
  const mediaReady = activeTool.requiresVideoUpload ? Boolean(videoUpload && !videoUploading) : activeTool.requiresAudioUpload ? Boolean(audioUpload && !audioUploading && images.length > 0) : activeTool.requiresImages ? images.length > 0 : activeTool.requiresParent ? Boolean(parentGenerationId) : true;
  const promptExamples = activeTool.id === "video-upscaling"
    ? []
    : activeTool.analysis
    ? ["Summarize the key events", "What happens at the start?", "List the objects and people", "Describe the camera work"]
    : activeTool.workspace === "edit"
      ? ["Keep the original motion", "Change the visual mood", "Add a cinematic look", "Make it slow motion"]
      : ["Slow dolly in", "Orbit shot", "Handheld camera", "Drone flyover", "Tilt up", "Slow motion"];
  const uploadLabel = activeTool.mode === "frames"
    ? (frameSlotRoles[images.length] === "last_frame" ? "Add ending frame" : "Add starting frame")
    : activeTool.mode === "references" ? "Add reference images" : "Add source media";
  const aspectShape = (ratio) => {
    const parts = String(ratio).split(":").map(Number);
    if (!parts[0] || !parts[1]) return [1, 1];
    const scale = 24 / Math.max(parts[0], parts[1]);
    return [Math.round(parts[0] * scale), Math.round(parts[1] * scale)];
  };

  const editorAiGeneration=editorAiJobId?generations.find(item=>item.id===editorAiJobId):null;
  const editorVideoResult=editorAiJobId&&activeGeneration?.id===editorAiJobId&&
    ["completed","completed_settlement_pending"].includes(activeGeneration.status)&&
    previewUrl&&!activeOutputExpired?{id:editorAiJobId,url:previewUrl,name:activeGeneration.prompt||"Generated video"}:null;
  const editorVideoControls=editorAiToolId===activeToolId&&editorIntent?(
    <EditorGenerationSettings
      toolLabel={activeTool.label} models={availableModels} modelId={modelId} onModelChange={setModelId}
      onRetry={()=>loadModels().catch(e=>toast.error(e.message))}
      loading={loading||modelRefreshing||videoUploading} busy={submitting||Boolean(busy)}
      sourceLabel={activeTool.requiresVideoUpload?videoUpload?.name:""}
      estimate={estimatedCost} estimateNote="Provider estimate. Final charges can vary; HUDBY verifies and bills the job through the normal Video Studio service."
      actionLabel={activeTool.buttonLabel||"Generate video"} onGenerate={submitEditorVideo}
      canGenerate={canSubmit&&editorAiToolId===activeToolId}
      issue={!availableModels.length?"No compatible model for this action.":activeTool.requiresVideoUpload&&!videoUpload?"The selected clip must finish uploading first.":estimatedCost===null?"Choose compatible model settings to see a credit estimate.":!durationDraftValid?durationDraftMessage:!prompt.trim()&&activeTool.id!=="video-upscaling"?"Describe your edit above.":""}
      status={editorAiGeneration?statusLabels[editorAiGeneration.status]||editorAiGeneration.status:""}
      statusError={editorAiGeneration?.status==="failed"?editorAiGeneration.error_message||"Generation failed.":""}
    >
      {(activeTool.modelPool==="generation"||activeTool.requiresParent)&&<>
        <div className="ce-inline-row">
          <label className="ce-inline-field"><span>Duration</span><select aria-label="Generated video duration" value={duration||""} disabled={!selectedModel||submitting} onChange={ev=>{setDuration(ev.target.value);setDurationDraft(ev.target.value);}}>{supportedDurations.map(v=><option key={v} value={v}>{v} seconds</option>)}</select></label>
          <label className="ce-inline-field"><span>Resolution</span><select aria-label="Generated video resolution" value={selectedResolution} disabled={submitting} onChange={ev=>setResolution(ev.target.value)}>{supportedResolutions.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
        </div>
        <div className="ce-inline-row">
          <label className="ce-inline-field"><span>Aspect ratio</span><select aria-label="Generated video aspect ratio" value={aspectRatio||supportedRatios[0]||""} disabled={submitting} onChange={ev=>setAspectRatio(ev.target.value)}>{supportedRatios.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
          {supportedQualities.length>0&&<label className="ce-inline-field"><span>Quality</span><select value={selectedQuality} disabled={submitting} aria-label="Generated video quality" onChange={ev=>setQuality(ev.target.value)}>{supportedQualities.map(v=><option key={v} value={v}>{v}</option>)}</select></label>}
        </div>
        {audioToggleAvailable&&<label className="ce-inline-audio"><input type="checkbox" checked={generateAudio} disabled={submitting} onChange={ev=>setGenerateAudio(ev.target.checked)}/> Generate audio with clip</label>}
      </>}
      {activeTool.modelPool==="upscale"&&<>
        <label className="ce-inline-field"><span>Upscale factor</span><select aria-label="Video upscale factor" value={String(upscaleFactor)} disabled={submitting} onChange={ev=>setUpscaleFactor(ev.target.value)}>
          {[1,1.5,2,2.5,3,3.5,4].filter(v=>v>=Number(selectedModel?.upscale_factor?.min??1)&&v<=Number(selectedModel?.upscale_factor?.max??4)).map(v=><option key={v} value={v}>{v}×</option>)}
        </select></label>
        {supportedCreativity.length>1&&<label className="ce-inline-field"><span>Upscaling style</span><select aria-label="Video upscale creativity" value={selectedCreativity===null?"":String(selectedCreativity)} disabled={submitting} onChange={ev=>setCreativity(ev.target.value)}>
          {supportedCreativity.map(v=><option key={v} value={v}>{v===1?"Creative":"Precise"}</option>)}
        </select></label>}
      </>}
    </EditorGenerationSettings>
  ):null;

  return (
    <div className="video-studio video-studio--reference" data-workspace={activeWorkspace} data-tool-id={activeToolId}>
      <div className="studio" data-component="VideoStudio">
        <header className="top">
          <div className="ttl">
            <span className="tmark"><Film size={21} /></span>
            <div><AnimatedPageTitle text="Video Studio" fontSize={20} /><p className="sub">Generate, edit, extend and understand video with live OpenRouter models.</p></div>
          </div>
          <div className="live" title="Models and pricing are loaded from HUDBY's live OpenRouter catalogue">
            <span className="dot" /><span>{loading ? "Loading models…" : availableModels.length + " models live · OpenRouter"}</span>
          </div>
        </header>

        <div className="body">
          <nav className="card tools" aria-label="Video workflows" data-component="ToolList">
            <StudioWorkflowPanel groups={VIDEO_STUDIO_WORKSPACES.map((workspace) => ({ ...workspace, tools: VIDEO_STUDIO_TOOLS.filter((tool) => tool.workspace === workspace.id) }))} value={activeToolId} disabled={submitting||audioUploading||videoUploading||referenceBusy||imageUploading} onSelect={selectTool} kind="video" toolIcons={VIDEO_TOOL_ICONS} modelCounts={Object.fromEntries(VIDEO_STUDIO_TOOLS.map(tool=>[tool.id,getVideoStudioModelPool(tool,modelCatalog).length]))} countsLoading={loading||modelRefreshing} styleProps={activeTool.modelPool==="generation"?{value:visualStyle,custom:customStyle,onChange:style=>{setVisualStyle(style);setComposerExpanded(true);},onCustom:setCustomStyle}:null} onCharacters={()=>openInspector("characters")} onLibrary={openWorkspace} />
          </nav>

          <section className="card canvas" data-component="Canvas">
            <div className="chead">
              <span className="hic"><ActiveToolIcon size={18} /></span>
              <div className="studio-canvas-title">
                <h2><StudioToolSwitcher groups={VIDEO_STUDIO_WORKSPACES.map(w=>({...w,tools:VIDEO_STUDIO_TOOLS.filter(t=>t.workspace===w.id)}))} value={activeToolId} onSelect={selectTool} disabled={submitting||audioUploading||videoUploading||referenceBusy||imageUploading} toolIcons={VIDEO_TOOL_ICONS} modelCounts={Object.fromEntries(VIDEO_STUDIO_TOOLS.map(t=>[t.id,getVideoStudioModelPool(t,modelCatalog).length]))} loading={loading||modelRefreshing}/></h2>
                {activeGeneration ? <div className="studio-result-meta">
                  <span className="image-studio__model-mark" aria-hidden="true">
                    <img src={providerLogo(videoResultProvider)} alt="" loading="lazy" onError={(event) => {
                      event.currentTarget.style.display = "none";
                      if (event.currentTarget.nextElementSibling instanceof HTMLElement) event.currentTarget.nextElementSibling.style.display = "grid";
                    }} />
                    <span className="image-studio__model-mark-fallback">{videoResultProvider.split(/[-_.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AI"}</span>
                  </span>
                  <span className="studio-result-meta__model" title={videoResultModelRecord?.name || videoResultModelId}>
                    {videoResultModelRecord?.name || String(videoResultModelId || "Video model").split("/").pop().replace(/[-_]/g, " ")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={activeGeneration.created_at || undefined}>{activeGeneration.created_at ? new Date(activeGeneration.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "Time unavailable"}</time>
                </div> : <p>{activeTool.description}</p>}
              </div>
              <span className="sp" />
              {activeTool.requiresVideoUpload && <span className="need"><Upload size={13} />Needs video</span>}
              {activeTool.requiresImages && <span className="need"><ImagePlus size={13} />Needs images</span>}
              {activeGeneration && <span className="need">{activeOutputExpired ? "Output expired" : statusLabels[activeGeneration.status] || activeGeneration.status}</span>}
              {activeGeneration && <button type="button" className="ab" onClick={() => { setActiveId("new"); setPreviewUrl(""); setAnalysisResult(""); setPrompt(""); setSelectedScene(null); requestIdRef.current = null; }}><Sparkles size={14} />Tool guide</button>}
            </div>
            {completed && activeGeneration.mode !== "analysis" && <div className="studio-output-toolbar" aria-label="Video output actions">
              {activeGeneration.expires_at && <TemporaryOutputNotice compact expiresAt={activeGeneration.expires_at} isBillingPending={activeGeneration.status === "completed_settlement_pending"} onExpired={() => {
                previewRequestRef.current += 1;
                setPreviewLoading(false);
                setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
                setGenerations((current) => current.map((row) => row.id === activeGeneration.id
                  ? { ...row, settings: { ...(row.settings || {}), output_status: "expired", output_expired: true, output_expired_at: row.settings?.output_expired_at || new Date().toISOString() } }
                  : row));
              }} />}
              <div className="studio-output-actions"><button type="button" className="studio-output-action" title="Open timeline editor" disabled={!previewUrl || activeOutputExpired} onClick={() => scenes.some(scene=>scene.generationId===activeGeneration?.id)&&storyReady?openStoryboardEditor(Math.max(0,scenes.findIndex(scene=>scene.generationId===activeGeneration?.id))):setEditorIntent({media:"video",edit:"Clip",direct:true})}><Film size={14}/><span>{assembledMovie?"Edit full storyboard":scenes.some(scene=>scene.generationId===activeGeneration.id)?"Edit scene":"Edit timeline"}</span></button>
                <button type="button" className="studio-output-action" title="Copy prompt" aria-label="Copy prompt" disabled={!activeGeneration.prompt} onClick={async () => { try { await navigator.clipboard.writeText(activeGeneration.prompt || ""); toast.success("Prompt copied."); } catch { toast.error("Could not copy the prompt."); } }}><Copy size={14} /><span>Copy prompt</span></button>
                <button type="button" className="studio-output-action studio-output-action--primary" title="Download video" aria-label="Download video" onClick={downloadVideo} disabled={!previewUrl || activeOutputExpired}><ArrowDownToLine size={14} /><span>Download</span></button>
              </div>
            </div>}
            <div className="stage">
              {viewingStoryClip&&<div className="si-story-clip-return"><button type="button" onClick={()=>openInspector("scenes")}><ChevronUp size={14}/> Back to storyboard</button><span>Scene {scenes.findIndex(s=>s.id===viewingStoryClip)+1} of {scenes.length}</span></div>}{storyPanel?<div className="si-story-stage"><div className="si-story-stage-head"><span><Film size={16}/> STORYBOARD</span><strong>{plannedSeconds}s · {scenes.length} scenes</strong></div>{assembledMovie?<><video src={assembledMovie.url} controls playsInline className="si-story-player"/><div className="si-story-stage-actions"><button type="button" className="studio-output-action" onClick={()=>openStoryboardEditor()}><Film size={15}/> Open editor</button><button type="button" className="studio-output-action studio-output-action--primary" onClick={storyAction}><ArrowDownToLine size={15}/> Download video</button></div></>:<><div className="si-story-stage-title"><h3>{assemblyProgress?"Assembling your film":storyReady?"Your story is ready to assemble":batchLabel?"Submitting your story":storyCompleted?"Your story is taking shape":"Bring your story to life"}</h3><p>{assemblyProgress||batchLabel||(storyReady?"Join the finished scenes into one continuous video.":storyCompleted+" of "+scenes.length+" scenes ready. Review your scene descriptions in the right panel.")}</p></div><div className="si-story-progress" role="progressbar" aria-label="Completed scenes" aria-valuemin={0} aria-valuemax={scenes.length} aria-valuenow={storyCompleted}><span style={{width:100*storyCompleted/scenes.length+"%"}}/></div><div className="si-story-stage-scenes">{scenes.map((s,i)=>{const g=generations.find(row=>row.id===s.generationId),done=g&&["completed","completed_settlement_pending"].includes(g.status)&&!isVideoOutputExpired(g);return <div key={s.id}><span className={"si-story-stage-index"+(done?" ready":"")}>{done?"✓":i+1}</span><div><strong>Scene {i+1}</strong><small>{s.prompt||"Add a description"}</small></div><span>{s.seconds}s</span></div>;})}</div></>}</div>:<>
              {activeGeneration && <DotGrid className="studio-dot-grid" baseColor="#350068" activeColor="#ffffff" shape="circle" dotSize={4} gap={12} proximity={220} strength={0.5} swell={0.15} glow={0.25} fade={0.5} intro mouseInteraction />}
              <div id="intro" className={activeGeneration ? "" : "studio-empty-state"}>
                {!activeGeneration && <>
                  <GradientASCIIBackground />
                  
                  <div className="studio-empty-state__content">
                    <span className="studio-empty-state__eyebrow">VIDEO STUDIO</span>
                    <h3>{activeTool.requiresVideoUpload ? "Bring a video to work with" : activeTool.requiresAudioUpload ? "Match a portrait to audio" : activeTool.requiresImages ? "Turn images into motion" : activeTool.requiresParent ? "Continue your video project" : "Turn your idea into motion"}</h3>
                    <p>{activeTool.requiresVideoUpload ? "Upload a clip to analyze or edit." : activeTool.requiresAudioUpload ? "Add a portrait and WAV audio to synchronize speech." : activeTool.requiresImages ? "Add an image and describe the movement." : activeTool.requiresParent ? "Choose a clip and describe what happens next." : "Describe your scene. Choose a model and create."}</p>
                    {activeTool.requiresImages && images.length === 0 && <button type="button" className="drop" onClick={() => fileRef.current?.click()} disabled={loading || !selectedModel}>
                      <span className="big-ic"><Upload size={22} /></span><b>{uploadLabel}</b><small>PNG, JPG or WebP · 2 MB each · private upload</small>
                    </button>}
                    {activeTool.requiresVideoUpload && !videoUpload && <button type="button" className="drop" onClick={() => videoFileRef.current?.click()} disabled={videoUploading || submitting}>
                      <span className="big-ic">{videoUploading ? <Loader2 size={22} className="animate-spin" /> : <Upload size={22} />}</span><b>{videoUploading ? "Uploading " + videoUploadProgress + "%" : "Upload an MP4 video"}</b><small>Private upload · MP4 · up to {Math.round(uploadMaxBytes / (1024 * 1024))} MB{uploadMaxSeconds ? " · " + uploadMaxSeconds + "s max" : ""}</small>
                    </button>}
                  </div>
                </>}
              </div>

              {expiredOutput && <ExpiredOutputDialog generation={expiredOutput} mediaType="video" modelName={videoResultModelRecord?.name} providerName={videoResultProvider} onClose={() => setExpiredOutput(null)} />}
              <div id="feed" aria-live="polite">
                {activeGeneration && <article className="gcard fresh">
                  <div className="gmed">
                    {activeGeneration.mode === "analysis"
                      ? <div className="tx"><div className="result-heading"><FileText size={15} />Video analysis</div><p>{analysisResult || activeGeneration.settings?.analysis_result || activeGeneration.error_message || "Analysis result is not available."}</p></div>
                      : previewUrl
                        ? <video src={previewUrl} controls playsInline className="video-output" />
                        : <div className="video-output video-output--empty">
                            {previewLoading || busy
                              ? <div><Loader2 size={28} className="animate-spin" /><b>{previewLoading ? "Loading your video" : "Your video is being created"}</b><span>This can take a few minutes. You can safely leave this page.</span></div>
                              : activeOutputExpired || activeGeneration.status === "expired"
                                ? <div><Clock3 size={28} /><b>This video output has expired</b><span>The temporary output is no longer available.</span></div>
                                : activeGeneration.status === "failed"
                                  ? <div><AlertCircle size={28} /><b>Video generation failed</b><span>{activeGeneration.error_message || "The provider could not complete this request."}</span></div>
                                  : <div><Film size={28} /><b>{statusLabels[activeGeneration.status] || "Preparing video"}</b><span>Your private video will appear here when it is ready.</span></div>}
                          </div>}
                  </div>
                </article>}
              </div>
              </>}
            </div>

            <StudioPromptBar id="video-studio-prompt-content" expanded={composerExpanded} onToggle={() => setComposerExpanded((value) => !value)}>
            <div className="composer" data-component="PromptBar" data-story-overview={storyPanel?"true":"false"}>
              <div className="composer__body" id="video-studio-composer-body">
              <div className="cbox">
                {!storyPanel&&<>{activeTool.requiresImages && <div className="slots">
                  {activeTool.mode !== "frames" && <div className="hint si-inline-help"><span>References</span><HelpTip text={"Up to "+imageInputLimit+" images, 2 MB each."}/></div>}
                  {Array.from({ length: activeTool.mode==="frames"?imageSlotCount:Math.min(imageSlotCount,images.length+1) }).map((_, index) => {
                    const image = images[index];
                    const label = activeTool.mode === "frames" ? (frameSlotRoles[index] === "first_frame" ? "First frame" : "Last frame") : avatarMode?"Character portrait":"Reference " + (index + 1);
                    return <div key={index} className={"slot " + (image ? "has" : "")}>
                      {image
                        ? <><img src={image.data} alt={label} /><span className="nm">{image.name}</span><button type="button" className="sx" aria-label={"Remove " + label} onClick={() => removeImage(index)} disabled={submitting||referenceBusy||imageUploading}><X size={11} /></button></>
                        : <button type="button" onClick={() => fileRef.current?.click()} disabled={loading || !selectedModel || referenceBusy||imageUploading||submitting||images.length >= imageInputLimit}><ImagePlus size={17} /><span>{label}</span><i className={index === 0 ? "rq" : ""}>{index === 0 ? "required" : "optional"}</i></button>}
                    </div>;
                  })}
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={referenceBusy||imageUploading||submitting} onChange={onSelectImages} className="hidden" />
                </div>}
                {(activeTool.modelPool==="generation"||activeTool.requiresParent)&&<div className="scc-composer-assets"><SoundtrackInput key={"composer-"+(activeId||"draft")} compact track={activeSoundtrack} onChange={updateSoundtrack} disabled={submitting} onError={message=>toast.error(message)} canEdit={Boolean(previewUrl&&!activeOutputExpired)} onEdit={()=>setEditorIntent({media:"video",edit:"Audio",direct:true})}/><HelpTip text="Uploaded music or narration is mixed in the editor. It is not a native AI voice reference."/></div>}
                {(activeTool.requiresAudioUpload||nativeVoiceAttached)&&<div className="scc-composer-assets">{audioUpload?<AudioAttachment track={audioUpload} role="AI voice reference" compact disabled={submitting||audioUploading} onRemove={removeAudioUpload}/>:<button type="button" className="scc-add" disabled={submitting||audioUploading} onClick={()=>audioFileRef.current?.click()}>{audioUploading?<Loader2 size={14} className="animate-spin"/>:<Mic size={14}/>} {audioUploading?"Uploading…":"Add WAV voice track"}</button>}</div>}
                {activeTool.modelPool==="generation"&&(visualStyle||selectedScene)&&<div className="scc-composer-assets">{visualStyle&&<SelectedStyle value={visualStyle} custom={customStyle} disabled={submitting} onClear={()=>setVisualStyle("")}/>}{selectedScene&&<span className="gsg-chip">Scene {scenes.findIndex(s=>s.id===selectedScene)+1}<button type="button" disabled={submitting} onClick={()=>{setSelectedScene(null);openInspector("scenes");}} aria-label="Return to storyboard"><X size={13}/></button></span>}</div>}
                {activeTool.id !== "video-upscaling" && <textarea className="pr" id="video-studio-prompt" rows={2} value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && canSubmit) { event.preventDefault(); createVideo(); } }} maxLength={5000} placeholder={activeTool.promptPlaceholder || "Describe what you want to create…"} aria-label={activeTool.promptLabel || "Video prompt"} />}
                {activeTool.requiresConsent && <label className="cons"><input type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} /><span>I have permission to use this person's likeness and voice, and the uploaded image and script do not violate their rights.</span></label>}
                </>}
                {storyPanel&&<div className="si-story-composer-note"><strong>{assembledMovie?"Your full video is ready":"Storyboard · "+plannedSeconds+"s"}</strong><span>{assembledMovie?"Download your film or open it in the editor.":storyReady?"All scenes are ready. Assemble them into one video.":batchReason||"Edit individual scenes in the right column. Generate the story when you are ready."}</span></div>}
                <div className="si-composer-toolstrip">
                  <StudioComposerActions activePanel={inspector} onCharacters={()=>openInspector("characters")} sceneLabel={plannedSeconds?"Scenes · "+plannedSeconds+"s":"Scenes"} disabled={submitting||referenceBusy||imageUploading||audioUploading||videoUploading} onUpload={referenceCapable?()=>fileRef.current?.click():null} onLibrary={referenceCapable?()=>openInspector("references"):null} onScenes={sceneCapable?()=>openInspector("scenes"):null} onSound={avatarMode?()=>openInspector("voice"):sceneCapable||activeTool.requiresParent?()=>openInspector("sound"):null} onSettings={()=>openInspector("main")}/>
                  
                  {!storyPanel&&<details className="si-prompt-suggestions"><summary>{activeTool.analysis?"Example questions":"Prompt ideas"}</summary><div className="pre">
                {promptExamples.map((value) => <button key={value} type="button" className="pp" onClick={() => setPrompt((current) => current.trim() ? current.trim().replace(/[,\s]+$/, "") + ", " + value : value)}>{!activeTool.analysis && <Plus size={12} />}{value}</button>)}
              </div></details>}
                </div>
                <div className="crow">
                  {!storyPanel&&((completed && activeGeneration.mode !== "analysis" && activeGeneration.prompt?.trim()) || previewUrl || ["completed", "failed", "expired", "cancelled"].includes(activeGeneration?.status)) && (
                    <div
                      className="image-studio__quick-actions video-studio__quick-actions"
                      aria-label="Video actions"
                      onMouseOver={(event) => {
                        const trigger = event.target instanceof Element ? event.target.closest("[data-tooltip]") : null;
                        if (!(trigger instanceof HTMLElement)) return;
                        const rect = trigger.getBoundingClientRect();
                        trigger.style.setProperty("--quick-tooltip-x", `${rect.left + rect.width / 2}px`);
                        trigger.style.setProperty("--quick-tooltip-y", `${Math.max(12, rect.top - 7)}px`);
                      }}
                      onFocus={(event) => {
                        const trigger = event.target instanceof Element ? event.target.closest("[data-tooltip]") : null;
                        if (!(trigger instanceof HTMLElement)) return;
                        const rect = trigger.getBoundingClientRect();
                        trigger.style.setProperty("--quick-tooltip-x", `${rect.left + rect.width / 2}px`);
                        trigger.style.setProperty("--quick-tooltip-y", `${Math.max(12, rect.top - 7)}px`);
                      }}
                    >
                      {completed && activeGeneration.mode !== "analysis" && activeGeneration.prompt?.trim() && <>
                        <button type="button" title="Create captions" aria-label="Create captions" data-tooltip="Create captions" onClick={createVideoCaptions} disabled={extractingCaptions || !previewUrl || activeOutputExpired}>
                          {extractingCaptions ? <Loader2 size={15} className="animate-spin" /> : <Captions size={15} />}
                        </button>
                        <button type="button" title="Voiceover" aria-label="Voiceover" data-tooltip="Voiceover" onClick={() => continueInAudio("voiceover")}><Mic size={15} /></button>
                        <button type="button" title="Soundtrack" aria-label="Soundtrack" data-tooltip="Soundtrack" onClick={() => continueInAudio("background-music")}><Music2 size={15} /></button>
                        <button type="button" title="Sound effects" aria-label="Sound effects" data-tooltip="Sound effects" onClick={() => continueInAudio("sound-effects")}><AudioLines size={15} /></button>
                      </>}
                      {previewUrl && <button type="button" title="Download" aria-label="Download" data-tooltip="Download" onClick={downloadVideo}><ArrowDownToLine size={15} /></button>}
                      {["completed", "failed", "expired", "cancelled"].includes(activeGeneration.status) && <button type="button" title="Delete" aria-label="Delete generation" data-tooltip="Delete" onClick={() => deleteGeneration(activeGeneration)}><Trash2 size={15} /></button>}
                    </div>
                  )}
                  <div className="sum">
                    {canSubmit
                      ? <>{selectedModel && <span className="sc">{selectedModel.name}</span>}{(activeTool.modelPool === "generation" || activeTool.requiresParent) && duration && <span className="sc">{duration}s</span>}{(activeTool.modelPool === "generation" || activeTool.requiresParent) && resolution && <span className="sc">{resolution}</span>}{(activeTool.modelPool === "generation" || activeTool.requiresParent) && aspectRatio && <span className="sc">{aspectRatio}</span>}{selectedModel?.generate_audio && <span className="sc">{generateAudio ? "Audio on" : "Audio off"}</span>}</>
                      : <span className="why">{storyPanel?"Generate your storyboard from Scenes.":sceneDurationMismatch?"Choose a supported scene duration.":imageUploading?"Uploading reference…":loading ? "Loading verified models…" : !selectedModel ? "No verified model is available for this workflow." : activeTool.requiresVideoUpload && !videoUpload ? "Upload a video to continue." : activeTool.requiresImages && !images.length ? "Add a reference image to continue." : activeTool.requiresAudioUpload && !audioUpload ? "Attach a WAV voice track." : activeTool.requiresParent && !selectedParentGeneration ? "Choose a completed video from this model to continue." : activeTool.requiresConsent && !consentConfirmed ? "Confirm permission to continue." : activeTool.modelPool === "avatar" && !activeTool.requiresAudioUpload && prompt.trim() && estimateScriptDurationSeconds(prompt) < 3 ? "Add enough script for at least 3 seconds of speech." : "Add a prompt to continue."}</span>}
                  </div>
                  {!storyPanel&&activeTool.id !== "video-upscaling" && <span className="cnt">{prompt.length.toLocaleString()} / 5,000</span>}
                  <button type="button" className="gen" onClick={storyPanel?storyAction:createVideo} disabled={storyPanel?!storyActionReady:!canSubmit} title={storyPanel?"Storyboard action":"Generate (⌘ + Enter)"}>{storyPanel?(batchLabel?"Submitting…":assemblyProgress?"Assembling…":assembledMovie?"Download video":storyReady?"Assemble video":batchReason?"Select a scene":"Generate story"):submitting?"Processing…":selectedScene?"Generate scene":activeTool.buttonLabel||"Generate video"}{(!storyPanel||!storyReady&&!assembledMovie&&!batchReason)&&<span className="gc2"><Sparkles size={13}/>{(storyPanel?storyEstimate:estimatedCost)===null?"—":formatCredits(storyPanel?storyEstimate:estimatedCost)}</span>}</button>
                </div>
              </div>
              </div>
            </div>
            </StudioPromptBar>
          </section>

          <aside className="card side" data-component="SettingsPanel">
            <div className="tabs" role="tablist" aria-label="Video settings and library">
              <button type="button" role="tab" aria-selected={settingsTab === "settings"} className={settingsTab === "settings" ? "on" : ""} onClick={() => openInspector("main")}>Settings</button>
              <button type="button" role="tab" aria-selected={settingsTab === "library"} className={settingsTab === "library" ? "on" : ""} disabled={referenceBusy} onClick={() => setSettingsTab("library")}>Library</button>
            </div>
            <div ref={inspectorScroll} className="sb" data-avatar-workflow={avatarMode?"true":"false"} data-studio-inspector={settingsTab==="settings"?inspector:"history"}>
              {settingsTab === "settings" && loading ? <StudioSettingsSkeleton /> : settingsTab === "settings" ? <>
                <StudioInspectorNav value={inspector} onChange={openInspector} options={inspectorOptions} headingOnly/>
                {inspector==="characters"&&<StudioCharacterGallery busy={referenceBusy||imageUploading||submitting||audioUploading||videoUploading} canAttach={referenceCapable} unavailableReason={activeTool.mode==="text"?"Use an image-based workflow to animate a saved character.":images.length>=imageInputLimit?"Remove a reference before choosing another character.":"Choose a compatible model to use a portrait."} onAttach={attachLibraryReference} onSwitch={activeTool.mode==="text"&&getVideoStudioModelPool(VIDEO_STUDIO_TOOL_MAP["image-to-video"],modelCatalog).length?async()=>{if((prompt.trim()||images.length)&&!window.confirm("Switch workflow? Your current prompt and attachments will be cleared."))return;await selectTool(VIDEO_STUDIO_TOOL_MAP["image-to-video"]);setInspector("characters");}:null} getCurrentSource={images[0]?.path?async()=>(await openStudioMedia({type:"upload",path:images[0].path,title:images[0].name},"image")).source:null}/>}
                {inspector==="references"&&<div className="si-reference-panel"><StudioMediaPicker kind="image" onBack={()=>openInspector("main")} onSelect={attachLibraryReference} busy={referenceBusy} actionLabel="Use as reference" referencesOnly/></div>}
                <section className="sec" data-sec="model">
                  <div className="lab">Model <span>{availableModels.length} via OpenRouter</span></div>
                  <ModelPicker models={availableModels} value={modelId} onChange={setModelId} disabled={submitting||modelRefreshing} loading={loading||modelRefreshing} error={modelLoadError} onRetry={() => loadModels().catch((error) => toast.error(error.message || "Could not reload video models."))} />
                  {!availableModels.length&&!loading&&!modelRefreshing&&<div className="scc-model-empty"><span>{modelLoadError?"Model catalog could not load.":activeTool.modelPool==="avatar"?"No verified portrait + audio model is supported by the connected video service. The secure audio-reference update must be released before this tool can generate; no credits will be charged.":"No compatible priced model for this workflow."}</span><button type="button" className="scc-add" disabled={submitting} onClick={()=>loadModels().catch(e=>toast.error(e.message))}>Refresh models</button></div>}
                </section>
                {activeTool.requiresVideoUpload && <section className="sec" data-sec="source-video">
                  <div className="lab">Source video <span>MP4 · up to {Math.round(uploadMaxBytes / (1024 * 1024))} MB{uploadMaxSeconds ? " · " + uploadMaxSeconds + "s max" : ""}</span></div>
                  {!videoUpload ? <button type="button" className="drop" onClick={() => videoFileRef.current?.click()} disabled={videoUploading}>
                    <span className="big-ic">{videoUploading ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}</span><b>{videoUploading ? "Uploading " + videoUploadProgress + "%" : "Upload an MP4 video"}</b><small>Private upload · metadata is verified on the server</small>
                  </button> : <div className="source-preview">
                    <video src={videoUpload.previewUrl} controls playsInline /><div className="hint">{videoUpload.name} · {Math.round(videoUpload.duration_seconds)}s · {videoUpload.width} × {videoUpload.height}</div><button type="button" className="ab" onClick={removeVideoUpload} disabled={submitting}>Remove uploaded video</button>
                  </div>}
                  <input ref={videoFileRef} type="file" accept="video/mp4,.mp4" onChange={uploadVideoFile} className="hidden" />
                </section>}

                {avatarMode&&<section className="sec si-avatar-steps" data-sec="avatar-steps"><div className="studio-setting-heading">Character setup</div><button type="button" onClick={()=>openInspector("characters")}><span className="si-step-number">{images.length?"✓":"1"}</span><span><strong>Character</strong><small>{images[0]?.name||"Choose a saved portrait or upload"}</small></span><span>›</span></button><button type="button" onClick={()=>openInspector("voice")}><span className="si-step-number">{audioUpload?"✓":"2"}</span><span><strong>Voice track</strong><small>{audioUpload?"Narration attached":"Generate or upload WAV narration"}</small></span><span>›</span></button><button type="button" onClick={()=>openInspector("performance")}><span className="si-step-number">3</span><span><strong>Performance</strong><small>Optional motion and expression</small></span><span>›</span></button><p className="hint">Confirm likeness and voice permission in the prompt before generating.</p></section>}
                {activeTool.modelPool === "avatar" && <section className="sec" data-sec="avatar-script">
                  <div className="lab">Spoken script <HelpTip text="Optional when uploading your own audio. Generate narration in Voice & Audio and return using Use in Talking Photo or Use in Presenter. A selected saved character can return with the narration."/></div>
                  <textarea className="fld" rows={5} maxLength={5000} value={speechScript} onChange={(event) => setSpeechScript(event.target.value)} placeholder="Write the exact words your presenter should speak…" aria-label="Presenter spoken script" disabled={submitting} />
                  <button type="button" className="ab" disabled={!speechScript.trim() || submitting||imageUploading||referenceBusy||audioUploading} onClick={() => navigate("/voice-audio", {
                    state: { hudbyHandoff: { target: "voice-audio", toolId: "voiceover", prompt: speechScript.trim(), source: "video-presenter-script", characterId: images[0]?.characterId||null, motionPrompt:prompt.trim().slice(0,1000) } },
                  })}><Mic size={13}/>Generate voice track</button>
                  <div className="si-inline-help"><span>{images[0]?.characterId?"Saved character selected":"Select a saved character to reuse it"}</span><HelpTip text={images[0]?.characterId?"Your saved character will return with this narration.":"Select a saved character first to bring the same portrait back automatically."}/></div>
                </section>}
                {activeTool.modelPool === "avatar" && <section className="sec" data-sec="avatar-controls">
                  <div className="lab">Presenter controls <span>{selectedModel?.hudby_provider_slug||"Model-specific"}</span></div>
                  {allowedProviderOptions.has("motion_prompt") && <>
                    <label className="hint" htmlFor="video-avatar-motion-prompt">Movement and gesture direction</label>
                    <textarea id="video-avatar-motion-prompt" className="fld" rows={3} maxLength={800} value={avatarMotionPrompt} onChange={(event) => setAvatarMotionPrompt(event.target.value)} placeholder="e.g. Natural eye contact, gentle head nods, relaxed shoulders and subtle hand gestures." disabled={submitting}/>
                  </>}
                  {allowedProviderOptions.has("expressiveness") && <>
                    <label className="hint" htmlFor="video-avatar-expressiveness">Expression intensity</label>
                    <select id="video-avatar-expressiveness" className="fld" value={avatarExpressiveness} onChange={(event) => setAvatarExpressiveness(event.target.value)} disabled={submitting}>
                      <option value="low">Subtle</option><option value="medium">Natural</option><option value="high">Expressive</option>
                    </select>
                  </>}
                  {allowedProviderOptions.has("remove_background") && <label className="cons"><input type="checkbox" checked={avatarRemoveBackground} onChange={(event) => setAvatarRemoveBackground(event.target.checked)} disabled={submitting}/><span>Remove the portrait background</span></label>}
                  <div className="si-inline-help"><span>Voice settings</span><HelpTip text="Choose the speaking voice in Voice & Audio before returning the generated WAV narration here."/></div>
                </section>}
                {activeTool.requiresAudioUpload && <section className="sec" data-sec="source-audio">
                  <div className="lab">Audio track <span>WAV · up to 20 MB · 3–180 seconds</span></div>
                  {!audioUpload ? <button type="button" className="drop" onClick={() => audioFileRef.current?.click()} disabled={audioUploading || submitting}>
                    <span className="big-ic">{audioUploading ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}</span>
                    <b>{audioUploading ? "Uploading audio…" : "Upload a WAV audio track"}</b>
                    <small>PCM WAV · private upload · duration verified on the server</small>
                  </button> : <div className="source-preview">
                    <AudioAttachment track={audioUpload} role="AI voice reference" disabled={submitting||audioUploading} onRemove={removeAudioUpload}/>
                  </div>}
                  
                </section>}
                {activeTool.requiresParent && <section className="sec" data-sec="parent-video">
                  <div className="lab">Previous video</div>
                  <select className="fld" value={parentGenerationId} onChange={(event) => setParentGenerationId(event.target.value)} aria-label="Choose a completed video to extend">
                    <option value="">Choose a completed video…</option>
                    {generations.filter((item) => item.status === "completed" && item.model === modelId && item.openrouter_job_id).map((item) => <option key={item.id} value={item.id}>{item.prompt?.slice(0, 75) || item.id}</option>)}
                  </select>
                </section>}
                {activeTool.requiresConsent && <section className="sec"><div className="lab">Likeness permission</div><p className="hint">Confirm permission to use the person's likeness and voice before generating.</p></section>}
                {selectedModel?.hudby_provider_slug && selectedModel.hudby_allowed_passthrough_parameters?.length > 0 && <section className="sec" data-sec="provider-options">
                  <div className="lab">{activeTool.modelPool === "avatar" ? "Voice and motion" : "Advanced model options"} <span>{selectedModel.hudby_provider_slug}</span></div>
                  <div className="lab" style={{ marginTop: 12 }}>Provider-specific options</div>
                  <textarea className="fld" rows={4} maxLength={8000} value={providerAdvancedOptions} onChange={(event) => setProviderAdvancedOptions(event.target.value)} spellCheck={false} aria-label="Advanced provider options" placeholder='{"negativePrompt":"blurry, distorted"}' />
                  <p className={providerOptionsValid ? "hint" : "hint is-invalid"}>{providerOptionsValid ? "Optional JSON. Only these documented keys are accepted: " + selectedModel.hudby_allowed_passthrough_parameters.join(", ") + "." : providerOptionsError}</p>
                </section>}
                {activeTool.language && <section className="sec" data-sec="language">
                  <div className="lab">Target language</div>
                  <select className="fld" value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)}>{["Spanish", "French", "German", "Japanese", "Portuguese", "Hindi", "Korean", "Arabic"].map((language) => <option key={language} value={language}>{language}</option>)}</select>
                </section>}
                {activeTool.modelPool === "upscale" && selectedModel && <section className="sec" data-sec="upscale-factor">
                  {supportedCreativity.length > 1 && <div className="video-upscale-mode">
                    <div className="lab">Processing mode <b>{selectedCreativity === 1 ? "Creative" : "Precise"}</b></div>
                    <div className="seg" role="group" aria-label="Upscaling processing mode">
                      {supportedCreativity.map((value) => <button key={value} type="button" className={selectedCreativity === value ? "on" : ""} aria-pressed={selectedCreativity === value} onClick={() => setCreativity(String(value))}>{value === 1 ? "Creative" : "Precise"}</button>)}
                    </div>
                  </div>}
                  <div className="lab">Upscale factor <b>{upscaleFactor}×</b></div>
                  <input type="range" min={Number(selectedModel.upscale_factor?.min ?? 1)} max={Number(selectedModel.upscale_factor?.max ?? 4)} step="0.5" value={upscaleFactor} onChange={(event) => setUpscaleFactor(event.target.value)} aria-label="Upscale factor" />
                  <div className="rngl"><span>{selectedModel.upscale_factor?.min ?? 1}×</span><span>{selectedModel.upscale_factor?.max ?? 4}×</span></div>
                </section>}
                {(activeTool.modelPool === "generation" || activeTool.requiresParent) && <section className="sec" data-sec="video-format">
                  <div className="studio-setting-heading">Video format</div>{sceneCapable&&<div className="si-video-mode"><button type="button" aria-pressed={!selectedScene} disabled={submitting} onClick={()=>{setSelectedScene(null);openInspector("main");}}>Single clip</button><button type="button" aria-pressed={Boolean(selectedScene)} disabled={submitting} onClick={()=>openInspector("scenes")}>Scenes {plannedSeconds?("· "+plannedSeconds+"s"):""}</button></div>}
                  <><div className="lab">Clip duration {supportedDurations.length>0&&<HelpTip text={supportedDurations.every((value,index)=>index===0||value===supportedDurations[index-1]+1)?"Supported duration: "+supportedDurations[0]+"–"+supportedDurations[supportedDurations.length-1]+" seconds per clip.":"Supported durations: "+supportedDurations.join(", ")+" seconds per clip."}/>} <b>{duration ? duration + "s" : "—"}</b></div>
                  <div className="video-duration-control">
                    <input
                      className={`fld video-duration-input${durationDraftInvalid ? " is-invalid" : ""}`}
                      type="number"
                      min={supportedDurations[0] ?? 1}
                      max={supportedDurations[supportedDurations.length - 1] ?? 30}
                      step="1"
                      inputMode="numeric"
                      value={durationDraft}
                      disabled={!selectedModel || supportedDurations.length === 0 || submitting||Boolean(selectedScene)}
                      aria-invalid={durationDraftInvalid}
                      aria-describedby={durationDraftInvalid ? "video-duration-hint" : undefined}
                      onChange={(event) => {
                        const nextDraft = event.target.value;
                        setDurationDraft(nextDraft);
                        const nextValue = nextDraft.trim() === "" ? NaN : Number(nextDraft);
                        if (Number.isInteger(nextValue) && supportedDurations.includes(nextValue)) {
                          setDuration(String(nextValue));
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          event.currentTarget.blur();
                        }
                      }}
                      aria-label="Video duration in seconds"
                    />
                    <div className="video-duration-stepper" aria-label="Adjust duration">
                      <button type="button" aria-label="Increase duration" disabled={!selectedModel || supportedDurations.length < 2 || submitting||Boolean(selectedScene)} onClick={() => {
                        const current = Number(durationDraft || duration || supportedDurations[0]);
                        const closestIndex = supportedDurations.reduce((best, value, index) =>
                          Math.abs(value - current) < Math.abs(supportedDurations[best] - current) ? index : best, 0);
                        const next = supportedDurations[Math.min(closestIndex + 1, supportedDurations.length - 1)];
                        setDuration(String(next)); setDurationDraft(String(next));
                      }}><ChevronUp size={13} /></button>
                      <button type="button" aria-label="Decrease duration" disabled={!selectedModel || supportedDurations.length < 2 || submitting||Boolean(selectedScene)} onClick={() => {
                        const current = Number(durationDraft || duration || supportedDurations[0]);
                        const closestIndex = supportedDurations.reduce((best, value, index) =>
                          Math.abs(value - current) < Math.abs(supportedDurations[best] - current) ? index : best, 0);
                        const next = supportedDurations[Math.max(closestIndex - 1, 0)];
                        setDuration(String(next)); setDurationDraft(String(next));
                      }}><ChevronDown size={13} /></button>
                    </div>
                  </div>
                  {selectedScene&&<button type="button" className="si-element-secondary" onClick={()=>openInspector("scenes")}>{sceneDurationMismatch?"Resolve scene duration":"Edit selected scene duration"}</button>}
                  {(durationDraftInvalid||!supportedDurations.length)&&<p id="video-duration-hint" className={`hint video-duration-hint${durationDraftInvalid ? " is-invalid" : ""}`} role={durationDraftInvalid ? "status" : undefined}>{durationDraftInvalid?durationDraftMessage:"No verified durations are available for this model."}</p>}
                  </>

                  <div className="lab" style={{ marginTop: 14 }}>Resolution <b>{resolution || "—"}</b></div>
                  <div className="seg" role="group" aria-label="Video resolution">{supportedResolutions.map((value) => <button key={value} type="button" className={resolution === value ? "on" : ""} aria-pressed={resolution === value} onClick={() => setResolution(value)}>{value}</button>)}</div>
                  <div className="lab" style={{ marginTop: 14 }}>Aspect ratio <b>{aspectRatio || "—"}</b></div>
                  <div className="rg">{supportedRatios.map((ratio) => {
                    const shape = aspectShape(ratio);
                    return <button key={ratio} type="button" className={"rt " + (aspectRatio === ratio ? "on" : "")} aria-pressed={aspectRatio === ratio} onClick={() => setAspectRatio(ratio)}><i style={{ width: shape[0], height: shape[1] }} />{ratio}</button>;
                  })}</div>
                  {supportedDurations.length === 0 && <p className="hint">The selected model has no verified duration and resolution combinations.</p>}

                </section>}

                {sceneCapable&&<section hidden={inspector!=="scenes"} className="sec si-scenes-panel" data-sec="scene-plan"><ScenePlanner forceOpen supported={sceneDurations} currentDuration={duration} requestedLength={null} priceForScene={scenePrice} onGenerateAll={submitStoryboard} batchBusy={Boolean(batchLabel)} batchLabel={batchLabel} batchReason={batchReason} batchError={batchError} onStop={()=>{stopBatch.current=true;}} onAssemble={storyReady?()=>assembleStoryboard({openEditor:true}):null} onEditStory={index=>openStoryboardEditor(index)} assemblyError={assemblyError} assembling={Boolean(assemblyProgress)} assemblyProgress={assemblyProgress} onCancelAssembly={()=>assemblyController.current?.abort()} onDownload={assembledMovie?()=>downloadBlob(assembledMovie.blob,"hudby-story."+(assembledMovie.blob.type.includes("mp4")?"mp4":"webm")):null} onEditMovie={assembledMovie?()=>openStoryboardEditor():null} onView={scene=>{const item=generations.find(g=>g.id===scene.generationId);if(!item)return;setViewingStoryClip(scene.id);setSelectedScene(null);setActiveId(item.id);setPreviewUrl("");setAnalysisResult("");setComposerExpanded(false);setExpiredOutput(isVideoOutputExpired(item)?item:null);}} scenes={scenes} onScenes={next=>{if(batchRequests.current.size){toast.error("Resolve the unconfirmed storyboard submission before changing the plan.");return;}if(!scenes.length&&next.length)storyboardIdRef.current=crypto.randomUUID();autoAssembleRef.current=false;setAssemblyError("");const previous=scenes.find(s=>s.id===selectedScene),updated=next.find(s=>s.id===selectedScene);setScenes(next);if(viewingStoryClip&&!next.some(s=>s.id===viewingStoryClip))setViewingStoryClip(null);if(!updated)setSelectedScene(null);else if(previous){if(updated.seconds!==previous.seconds){setDuration(String(updated.seconds));setDurationDraft(String(updated.seconds));}if(updated.prompt!==previous.prompt)setPrompt(updated.prompt);}}} selected={selectedScene} disabled={submitting||modelRefreshing||Boolean(assemblyProgress)} generations={generations} onSelect={scene=>{if(batchRequests.current.has(scene.id)){toast.error('Retry the unconfirmed scene through Generate story to reuse its request ID.');return;}setViewingStoryClip(null);setSelectedScene(scene.id);setDuration(String(scene.seconds));setDurationDraft(String(scene.seconds));setPrompt(scene.prompt);setActiveId("new");setPreviewUrl("");setAnalysisResult("");setExpiredOutput(null);setComposerExpanded(true);requestIdRef.current=null;}}/></section>}
                {activeTool.modelPool === "generation" && <details open={inspector==="direction"} className="sec video-studio__creative-settings" data-sec="creative-direction">
                  <summary className="lab">Camera & direction <span>Optional</span></summary>
                  <label className="hint" htmlFor="video-shot-composition">Shot composition</label>
                  <select id="video-shot-composition" className="fld" value={shotComposition} onChange={(event) => setShotComposition(event.target.value)} disabled={submitting}>
                    <option value="">Model decides</option><option value="wide establishing shot">Wide establishing shot</option><option value="medium shot">Medium shot</option><option value="close-up">Close-up</option><option value="extreme close-up">Extreme close-up</option><option value="over-the-shoulder shot">Over the shoulder</option><option value="tracking shot">Tracking shot</option><option value="aerial shot">Aerial shot</option>
                  </select>
                  <label className="hint" htmlFor="video-camera-movement">Camera movement</label>
                  <select id="video-camera-movement" className="fld" value={cameraMovement} onChange={(event) => setCameraMovement(event.target.value)} disabled={submitting}>
                    <option value="">Model decides</option><option value="slow cinematic dolly-in">Slow dolly in</option><option value="smooth dolly-out">Dolly out</option><option value="slow orbit around the subject">Orbit</option><option value="steady tracking movement">Tracking</option><option value="subtle handheld camera">Handheld</option><option value="crane rise">Crane rise</option><option value="locked-off static camera">Static camera</option>
                  </select>
                  <label className="hint" htmlFor="video-lighting-style">Lighting</label>
                  <select id="video-lighting-style" className="fld" value={lightingStyle} onChange={(event) => setLightingStyle(event.target.value)} disabled={submitting}>
                    <option value="">Model decides</option><option value="soft natural daylight">Natural daylight</option><option value="warm golden-hour light">Golden hour</option><option value="dramatic cinematic lighting">Cinematic dramatic</option><option value="soft studio lighting">Studio softbox</option><option value="neon practical lighting">Neon</option><option value="low-key moody lighting">Low-key moody</option>
                  </select>
                  <div className="scc-label"><span>Action sequence</span><HelpTip text="Camera, lighting and action are prompt guidance for a single clip."/></div>
                  <StoryBeats beats={storyBeats} onChange={setStoryBeats} disabled={submitting}/>
                </details>}
                {(activeTool.modelPool === "generation" || activeTool.requiresParent) && supportedQualities.length > 1 && <section className="sec" data-sec="quality">
                  <div className="lab">Quality <span>{selectedQuality || "Default"}</span></div>
                  <div className="seg" role="group" aria-label="Video quality">
                    {supportedQualities.map((value) => <button key={value} type="button" className={selectedQuality === value ? "on" : ""} aria-pressed={selectedQuality === value} onClick={() => setQuality(value)}>{value}</button>)}
                  </div>
                </section>}
                {(activeTool.modelPool === "generation" || activeTool.requiresParent) && selectedModel?.hudby_seed_enabled && <section className="sec" data-sec="seed">
                  <div className="lab">Seed <HelpTip text="Reuse a seed with identical settings for more consistent results. Determinism is not guaranteed."/></div>
                  <input className="fld" type="number" min="0" step="1" inputMode="numeric" value={seed} onChange={(event) => setSeed(event.target.value)} placeholder="Random seed" disabled={submitting} />

                </section>}
                {(activeTool.modelPool === "generation" || activeTool.requiresParent) && <section className="sec video-studio__additional-settings" data-sec="additional-settings">
                  <div className="sw">
                    <div><b>AI-generated sound <HelpTip text={audioControlNote||"Generate synchronized sound using the selected model. Cost follows the existing model pricing."}/></b></div>
                    <button type="button" role="switch" className={"tg " + (generateAudio && selectedModel?.generate_audio === true ? "on" : "")} aria-checked={generateAudio && selectedModel?.generate_audio === true} disabled={!audioToggleAvailable || activeTool.forceAudio || submitting} onClick={() => setGenerateAudio((value) => !value)} />
                  </div>
                  {(nativeVoiceAvailable||nativeVoiceAttached)&&<div className="scc-native-audio"><div className="scc-label"><span>Character voice reference</span><HelpTip text="Upload a PCM WAV to guide the character’s speech and lip movement. Model output may differ from the recording."/></div>{audioUpload?<AudioAttachment track={audioUpload} role="AI voice reference" disabled={submitting||audioUploading} onRemove={removeAudioUpload}/>:<button type="button" className="scc-add" disabled={submitting||audioUploading||!generateAudio} onClick={()=>audioFileRef.current?.click()}><Mic size={14}/> {audioUploading?"Uploading…":"Upload voice reference (WAV)"}</button>}{audioUpload&&<label className="cons"><input type="checkbox" checked={consentConfirmed} onChange={e=>setConsentConfirmed(e.target.checked)}/><span>I have permission to use this voice.</span></label>}</div>}
                  {activeTool.modelPool==="generation"&&selectedModel?.generate_audio===true&&(generateAudio||activeTool.forceAudio)&&<div className="scc-native-audio"><label htmlFor="video-sound-direction">Sound direction <HelpTip text="Describe ambience, sound effects or music for native audio generation."/></label><textarea id="video-sound-direction" className="fld" rows={2} value={soundDirection} onChange={e=>setSoundDirection(e.target.value)} placeholder="Rain, quiet footsteps, soft ambience…" maxLength={400} disabled={submitting}/><label htmlFor="video-dialogue-direction">Dialogue / voice <HelpTip text="Guide the spoken words, language or voice. Exact speech and timing depend on the selected model."/></label><textarea id="video-dialogue-direction" className="fld" rows={3} value={dialogueDirection} onChange={e=>setDialogueDirection(e.target.value)} placeholder="Character says… (optional)" maxLength={800} disabled={submitting}/></div>}
                  </section>}
                {(activeTool.modelPool === "generation" || activeTool.requiresParent) && <section className="sec studio-mix-section" data-sec="audio-mix"><SoundtrackInput key={"settings-"+(activeId||"draft")} track={activeSoundtrack} onChange={updateSoundtrack} disabled={submitting} onError={message=>toast.error(message)} canEdit={Boolean(previewUrl&&!activeOutputExpired)} onEdit={()=>setEditorIntent({media:"video",edit:"Audio",direct:true})}/>
                </section>}
                <StudioInspectorNav value={inspector} onChange={openInspector} options={inspectorOptions} linksOnly/>
              </> : <>
                <div className="lh"><b>Your videos</b><span>{generations.length} saved</span></div>
                {loading && <div className="empty2">Loading your library…</div>}
                {!loading && generations.length === 0 && <div className="empty2"><b>Nothing here yet</b>Everything you create appears here for 24 hours.</div>}
                <div className="hg">{generations.map((item) => <button key={item.id} type="button" className={"history-tile " + (activeId === item.id ? "on" : "")} onClick={() => { setViewingStoryClip(null);setSelectedScene(null); setActiveId(item.id); setPreviewUrl(""); setAnalysisResult(""); setPrompt(item.prompt || ""); setComposerExpanded(false); setExpiredOutput(item.status === "expired" || isVideoOutputExpired(item) ? item : null); }} title={item.prompt || item.model}>
                  <span className="history-tile__icon"><Film size={18} /></span><b>{item.settings?.storyboard?.index ? "Scene "+item.settings.storyboard.index+" of "+item.settings.storyboard.total+" · " : ""}{item.prompt || VIDEO_STUDIO_TOOL_MAP[item.settings?.tool]?.label || "Untitled video"}</b><small>{item.model}</small><em>{statusLabels[item.status] || item.status}</em>
                </button>)}</div>
              </>}
            </div>
            {!storyPanel&&<div className="costbox">
              <div><small className="si-cost-label">{selectedScene?"Clip estimate":"Estimated credits"} <HelpTip text="Provider estimate. The final charge may vary."/></small><b><Sparkles size={14} />{estimatedCost === null ? "—" : formatCredits(estimatedCost)}<em>credits</em></b></div>
              {estimatedCost===null&&<span>Choose model and settings to see estimate.</span>}
            </div>}
            <div className="note"><Clock3 size={14}/><span>Outputs expire in 24 hours</span><HelpTip text="Generated outputs are kept privately for 24 hours, then deleted."/></div>
          </aside>
        </div>
      </div>

      <input ref={audioFileRef} type="file" accept="audio/wav,audio/x-wav,audio/wave,audio/vnd.wave,.wav" onChange={uploadAudioFile} style={{display:"none"}} disabled={audioUploading||submitting}/>
      {editorIntent && <StudioEditorLauncher scenePlan={scenes.length&&(editorIntent.sceneMovie||(!editorIntent.initialProject&&scenes.some(scene=>scene.generationId===activeGeneration?.id)))?scenes.map((scene,index)=>{const generation=generations.find(g=>g.id===scene.generationId);return {id:scene.id,label:"Scene "+(index+1),prompt:scene.prompt,ready:Boolean(generation&&["completed","completed_settlement_pending"].includes(generation.status)&&!isVideoOutputExpired(generation)),status:generation?.status||"not_generated",current:generation?.id===activeGeneration?.id};}):[]} aiWorkspace={editorVideoControls} selectedAIAction={editorAiToolId} onAIPromptChange={setPrompt} onResultOpen={()=>{setEditorAiToolId(null);setEditorAiJobId(null);}} kind="video" intent={editorIntent} suspended={editorSuspended} onResume={()=>setEditorSuspended(false)} generatedResult={editorVideoResult} aiTools={VIDEO_STUDIO_TOOLS.filter(t=>t.id==="text-to-video"||t.workspace==="edit"&&t.requiresVideoUpload).map(t=>({...t,available:getVideoStudioModelPool(t,modelCatalog).length>0}))} onAIEdit={editWithAI} track={editorIntent.sceneMovie?null:activeSoundtrack} current={editorIntent.sceneMovie&&assembledMovie?{url:assembledMovie.url,name:"Storyboard movie"}:previewUrl&&!activeOutputExpired?{url:previewUrl,name:activeGeneration?.prompt||"Generated video"}:videoUpload?.previewUrl?{url:videoUpload.previewUrl,name:videoUpload.name}:null} onClose={()=>{setEditorSuspended(false);setEditorIntent(null);setEditorAiToolId(null);setEditorAiJobId(null);}} onSaved={()=>{setEditorSuspended(false);setEditorIntent(null);setEditorAiToolId(null);setEditorAiJobId(null);toast.success("Saved a new private creative project.");}} onLibrary={()=>navigate("/library?"+new URLSearchParams({media:"video",...(editorIntent.edit?{edit:editorIntent.edit}:{}),...(editorIntent.template?{template:editorIntent.template}:{})}).toString())}/>}
    </div>
  );
}
