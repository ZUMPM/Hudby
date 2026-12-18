import {takeEditorProject} from "@/lib/editorProjectTransfer";
import StudioWorkflowPanel, { StudioToolSwitcher } from "@/components/hudby/StudioWorkflowPanel";
import StudioEditorLauncher from "@/components/hudby/StudioEditorLauncher";
import EditorGenerationSettings from "@/components/hudby/EditorGenerationSettings";
import { HelpTip } from "@/components/hudby/StudioCreativeControls";
import { SelectedStyle } from "@/components/hudby/GenerationStyleGallery";
import { styleDirection } from "@/lib/generationStyles";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import GradientASCIIBackground from "@/components/GradientASCIIBackground";
import DotGrid from "@/components/DotGrid";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle, ChevronDown, Download, Image as ImageIcon,
  ImagePlus, Images, Loader2, Plus,
  Sparkles, Trash2, Upload, WandSparkles, X, Clock3, ExternalLink, Eye, Pencil, Film,
  UserRound, Package, PenTool, Smile, Palette, Paintbrush, Expand, Layers, SwatchBook, FileText, ScanSearch, Copy, ChevronUp,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
import ModelPicker from "@/components/hudby/ModelPicker";
import TemporaryOutputNotice from "@/components/hudby/TemporaryOutputNotice";
import ExpiredOutputDialog from "@/components/hudby/ExpiredOutputDialog";
import { providerLogo } from "@/components/hudby/ChatComposer";
import StudioPromptBar from "@/components/hudby/StudioPromptBar";
import { StudioInspectorNav, StudioComposerActions } from "@/components/hudby/StudioInspectorNav";
import StudioMediaPicker, { openStudioMedia } from "@/components/hudby/StudioMediaPicker";
import { ElementSaveForm, StudioCharacterGallery } from "@/components/hudby/StudioElements";
import { fetchCreativeMedia } from "@/lib/creativeProjects";
import StudioSettingsSkeleton from "@/components/hudby/StudioSettingsSkeleton";
import "./Image.css";
import "./StudioWorkspace.css";
import "./StudioPolish.css";

const invokeImage = async (body) => {
  const { data, error } = await supabase.functions.invoke("imageStudio", { body });
  if (error) {
    let payload = null;
    try {
      const response = error.context;
      if (response && typeof response.clone === "function") payload = await response.clone().json();
    } catch { /* retain the SDK's original error */ }
    const message = payload?.error?.message || payload?.error || payload?.message || error.message;
    const failure = new Error(typeof message === "string" ? message : "Image Studio request failed.");
    failure.code = payload?.code;
    failure.status = payload?.status || error.context?.status;
    throw failure;
  }
  if (data?.error) {
    const failure = new Error(data.error);
    failure.code = data.code;
    failure.status = data.status;
    throw failure;
  }
  return data;
};

const statusLabels = {
  submitting: "Generating",
  submission_unknown: "Checking request",
  completed: "Ready",
  completed_settlement_pending: "Billing check",
  completed_output_unavailable: "Output unavailable",
  failed: "Failed",
};

const providerName = (endpoint) => endpoint?.provider_name || endpoint?.provider_slug || "Default provider";
const enumValues = (capabilities, key) => capabilities?.[key]?.type === "enum" ? capabilities[key].values || [] : [];

const aspectRatioShape = (ratio) => {
  const [width, height] = String(ratio).split(":").map(Number);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return [28, 20];
  const scale = Math.min(34 / width, 22 / height);
  return [Math.max(8, Math.round(width * scale)), Math.max(8, Math.round(height * scale))];
};

const IMAGE_TOOL_ICONS = {
  "text-to-image": ImageIcon, portrait: UserRound, "product-photography": Package, logo: PenTool, character: Smile, art: Palette,
  "image-to-image": Images, "image-editing": WandSparkles, inpainting: Paintbrush, outpainting: Expand, background: Layers,
  enhancer: Sparkles, "style-transfer": SwatchBook, understanding: Eye, description: FileText, ocr: ScanSearch, analyzer: ScanSearch,
};

const TOOL_CATALOG = {
  CREATE: [
    { id: "text-to-image", label: "Text to Image", description: "Create images from a text prompt." },
    { id: "portrait", label: "Portrait Generator", description: "Portraits shaped by light, lens and expression." },
    { id: "product-photography", label: "Product Photography", description: "Commercial product scenes and studio imagery." },
    { id: "logo", label: "Logo Generator", description: "Explore brand marks and logo concepts." },
    { id: "character", label: "Character Generator", description: "Build character concepts and turnarounds." },
    { id: "art", label: "Art Generator", description: "Create illustration and concept art." },
  ],
  EDIT: [
    { id: "image-to-image", label: "Image to Image", description: "Guide a new image with a reference." , requiresReference: true },
    { id: "image-editing", label: "Image Editing", description: "Make prompt-led changes to a reference.", requiresReference: true },
    { id: "inpainting", label: "Inpainting Guidance", description: "Localized edit guidance with transparent markup; model support varies.", requiresReference: true },
    { id: "outpainting", label: "Outpainting", description: "Expand scenes with prompt-guided editing; model support varies.", requiresReference: true },
    { id: "background", label: "Background Generator", description: "Replace a scene while preserving the subject.", requiresReference: true },
    { id: "enhancer", label: "Image Enhancer", description: "Prompt-led clarity and lighting; not a dedicated upscaler.", requiresReference: true },
    { id: "style-transfer", label: "Image Style Transfer", description: "Apply a new look while preserving key details.", requiresReference: true },
  ],
  ANALYZE: [
    { id: "understanding", label: "Image Understanding", description: "Ask questions about an image." },
    { id: "description", label: "Image Description", description: "Describe the scene and its details." },
    { id: "ocr", label: "OCR · Text Extraction", description: "Extract visible text in reading order." },
    { id: "analyzer", label: "Image Analyzer", description: "Review composition, lighting and visual details." },
  ],
};

const TOOL_PROMPT_GUIDANCE = {
  portrait: "Create a refined, natural-looking portrait. Prioritize facial anatomy, expression, lens choice, skin texture, styling and intentional lighting.",
  "product-photography": "Create premium commercial product photography. Preserve product geometry and materials; use deliberate studio lighting, controlled reflections and a clean art-directed set.",
  logo: "Create a distinctive, legible brand mark with a clear silhouette, restrained geometry and a professional identity-system sensibility. Avoid mockup scenes unless requested.",
  character: "Develop a visually coherent character design with distinctive silhouette, readable features, consistent materials and intentional costume details.",
  art: "Create a considered art direction with a clear visual hierarchy, deliberate composition, cohesive palette and strong material treatment.",
  "image-to-image": "Use the supplied reference as the visual foundation. Preserve the important subject identity and details while following the requested changes.",
  "image-editing": "Edit the supplied reference carefully. Preserve unaffected details and make only the requested visual changes.",
  inpainting: "Use the supplied transparent markup overlay as localized edit guidance where the selected model supports it. Preserve the rest of the image.",
  outpainting: "Assist an expanded scene composition around the supplied reference. Continue perspective, lighting, materials and background naturally; canvas expansion itself depends on provider support.",
  background: "Replace or redesign the background while preserving the primary subject, its edges, scale, lighting and contact shadows.",
  enhancer: "Enhance or gently restore the photograph: improve clarity, lighting and tonal balance, reduce visible noise or scratches where the model can, and preserve subject identity and original detail. This is prompt-guided editing, not a dedicated restoration or upscaling engine.",
  "style-transfer": "Apply the requested visual style while preserving the subject, composition and key details from the reference.",
};

const formatRemaining = (expiresAt, now) => {
  if (!expiresAt) return "Expiry time unavailable";
  const remaining = Date.parse(expiresAt) - now;
  if (remaining <= 0) return "Expired";
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return hours > 0 ? `${hours}h ${minutes}m remaining` : `${Math.max(1, minutes)}m remaining`;
};

function defaultsFor(values = {}) {
  const choose = (key, preferred) => {
    const options = values[key]?.type === "enum" ? values[key].values || [] : [];
    return options.includes(preferred) ? preferred : options[0] || "";
  };
  return {
    resolution: choose("resolution", "2K"),
    aspect_ratio: choose("aspect_ratio", "1:1"),
    quality: choose("quality", "high") || "auto",
    output_format: choose("output_format", "png") || "png",
    background: choose("background", "auto") || "auto",
    n: values.n?.type === "range" ? Math.max(1, Number(values.n.min || 1)) : 1,
    output_compression: values.output_compression?.type === "range" ? 90 : "",
    seed: "",
    size: "",
    frame_count: values.frame_count?.type === "range" ? Math.max(2, Number(values.frame_count.min || 2)) : 8,
    frame_duration_ms: values.frame_duration_ms?.type === "range" ? 500 : 500,
  };
}

export default function ImageStudio() {
  const navigate = useNavigate();
  const location=useLocation();
  const [models, setModels] = useState([]);
  const [modelId, setModelId] = useState("");
  const [endpoints, setEndpoints] = useState([]);
  const [providerSlug, setProviderSlug] = useState("");
  const [generations, setGenerations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [expiredOutput, setExpiredOutput] = useState(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [prompt, setPrompt] = useState("");
  const [editorIntent,setEditorIntent]=useState(null);
  const transferSeen=useRef(null);
  useEffect(()=>{const id=location.state?.editorProjectTransfer;if(!id||transferSeen.current===id)return;transferSeen.current=id;takeEditorProject(id,"image").then(project=>{if(project)setEditorIntent({initialProject:project});else toast.error("Editor session unavailable. Reopen from Library.");}).catch(err=>toast.error(err.message));},[location.state]);
  const [editorSuspended,setEditorSuspended]=useState(false);
  const [editorAiToolId,setEditorAiToolId]=useState(null);
  const [editorAiJobId,setEditorAiJobId]=useState(null);
  const openWorkspace=(options)=>{if(options.edit||options.template)setEditorIntent(options);else navigate("/library?"+new URLSearchParams(options).toString());};
  const [imageStyle,setImageStyle]=useState("");
  const [customStyle,setCustomStyle]=useState("");
  const [composerExpanded, setComposerExpanded] = useState(true);
  const [settings, setSettings] = useState({});
  const [providerOptionsText, setProviderOptionsText] = useState("{}");
  const [providerSort, setProviderSort] = useState("price");
  const [dataCollection, setDataCollection] = useState("deny");
  const [references, setReferences] = useState([]);
  const [markupReference, setMarkupReference] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modelsError, setModelsError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [loadingEndpoints, setLoadingEndpoints] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReferences, setShowReferences] = useState(true);
  const [settingsTab, setSettingsTab] = useState("settings");
  const [inspector,setInspector]=useState("main");
  const [referenceBusy,setReferenceBusy]=useState(false);
  const [elementSource,setElementSource]=useState(null);
  const inspectorScroll=useRef(null);
  const openInspector=(id)=>{if(referenceBusy)return;setSettingsTab("settings");setInspector(id);};
  useEffect(()=>{if(inspectorScroll.current)inspectorScroll.current.scrollTop=0;},[inspector,settingsTab]);
  const [activeWorkspace, setActiveWorkspace] = useState("CREATE");
  const [selectedTool, setSelectedTool] = useState("text-to-image");
  const [visionModels, setVisionModels] = useState([]);
  const [visionModelId, setVisionModelId] = useState("");
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionLoaded, setVisionLoaded] = useState(false);
  const [visionError,setVisionError]=useState("");
  const [analysisResult, setAnalysisResult] = useState(null);
  const [analysisPendingId, setAnalysisPendingId] = useState(null);
  const [pendingRequestId, setPendingRequestId] = useState(null);
  const [now, setNow] = useState(Date.now());
  const fileRef = useRef(null);
  const markupFileRef = useRef(null);
  const previewUrlsRef = useRef([]);
  const endpointRequestRef = useRef(0);

  const availableImageModels = useMemo(() => {
    const candidates = activeWorkspace === "EDIT"
      ? models.filter((item) => item.supported_parameters?.input_references?.type === "range")
      : models;
    if (activeWorkspace === "CREATE" && selectedTool === "logo") {
      const supportsSvg = (item) => item.supported_parameters?.output_format?.type === "enum" &&
        item.supported_parameters.output_format.values?.includes("svg");
      return [...candidates].sort((a, b) => Number(supportsSvg(b)) - Number(supportsSvg(a)));
    }
    return candidates;
  }, [activeWorkspace, models, selectedTool]);
  const selectedModel = availableImageModels.find((item) => item.id === modelId) || null;
  const providerEndpoint = endpoints.find((item) => item.provider_slug === providerSlug) || null;
  const selectedEndpoint = activeWorkspace === "EDIT"
    ? (providerEndpoint?.supported_parameters?.input_references?.type === "range" ? providerEndpoint : endpoints.find((item) => item.supported_parameters?.input_references?.type === "range") || endpoints[0] || null)
    : providerEndpoint || endpoints[0] || null;
  const isAnalyze = activeWorkspace === "ANALYZE";
  const maxInlineImageBytes = isAnalyze
    ? 5 * 1024 * 1024
    : providerSlug
      ? Number(selectedEndpoint?.max_inline_image_bytes || 8 * 1024 * 1024)
      : endpoints.length
        ? Math.min(...endpoints.map((item) => Number(item.max_inline_image_bytes || 8 * 1024 * 1024)))
        : 8 * 1024 * 1024;
  const maxInlineImageLabel = (maxInlineImageBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "");
  const activeGeneration = generations.find((item) => item.id === activeId) || null;
  const activeImages = activeGeneration?.images || [];
  const activeImage = activeImages[activeImageIndex] || activeImages[0] || null;
  const generationModelId = activeGeneration?.actual_model || activeGeneration?.model || "";
  const activeModelRecord = models.find((item) => item.id === generationModelId) || null;
  const modelProviderFromId = String(activeGeneration?.actual_model || activeGeneration?.model || "AI").split("/")[0].toLowerCase();
  const activeModelProvider = String(activeModelRecord?.provider || "").toLowerCase() === "openrouter" || !activeModelRecord?.provider
    ? modelProviderFromId
    : String(activeModelRecord.provider).toLowerCase();
  const workspaceTools = TOOL_CATALOG[activeWorkspace] || TOOL_CATALOG.CREATE;
  const selectedToolConfig = workspaceTools.find((item) => item.id === selectedTool) || workspaceTools[0];
  const supported = !selectedModel
    ? {}
    : providerSlug
      ? selectedEndpoint?.supported_parameters || selectedModel.supported_parameters || {}
      : selectedModel.supported_parameters || {};
  const referenceRange = supported.input_references?.type === "range" ? supported.input_references : null;
  const maxReferences = referenceRange ? Number(referenceRange.max || 0) : 0;
  const minReferences = referenceRange ? Number(referenceRange.min || 0) : 0;
  const effectiveMaxReferences = isAnalyze ? 1 : maxReferences;
  const activeImageExpiry = activeImage?.expires_at ? Date.parse(activeImage.expires_at) : null;
  const activeImageExpired = Number.isFinite(activeImageExpiry) && activeImageExpiry <= now;
  const supportsMarkup = supported.markup?.type === "boolean";
  const supportsGif = enumValues(supported, "output_format").includes("gif");
  const loadHistory = useCallback(async () => {
    setHistoryError("");
    try {
      const data = await invokeImage({ action: "list" });
      const items = data.generations || [];
      setGenerations(items);
      setActiveId((current) => current && items.some((item) => item.id === current) ? current : null);
      return items;
    } catch (error) {
      setHistoryError(error.message || "Could not load your image history.");
      throw error;
    }
  }, []);

  const loadModels = useCallback(async () => {
    setModelsError("");
    try {
      const data = await invokeImage({ action: "models" });
      const available = data.models || [];
      if (!available.length) throw new Error("OpenRouter returned no image-generation models.");
      setModels(available);
      setModelId((current) => current && available.some((item) => item.id === current)
        ? current
        : available[0]?.id || "");
      return available;
    } catch (error) {
      setModelsError(error.message || "Could not load image models.");
      throw error;
    }
  }, []);

  const loadVisionModels = useCallback(async () => {
    setVisionError("");
    setVisionLoading(true);
    try {
      const data = await invokeImage({ action: "vision_models" });
      const available = data.models || [];
      setVisionModels(available);
      setVisionModelId((current) => current && available.some((item) => item.id === current) ? current : available[0]?.id || "");
    } catch (error) {
      setVisionError(error.message || "Could not load image-analysis models.");
      toast.error(error.message || "Could not load image-analysis models.");
    } finally {
      setVisionLoading(false);
      setVisionLoaded(true);
    }
  }, []);

  const loadEndpoints = useCallback(async (id) => {
    const requestId = ++endpointRequestRef.current;
    if (!id) {
      setEndpoints([]);
      setLoadingEndpoints(false);
      return;
    }
    setEndpoints([]);
    setLoadingEndpoints(true);
    try {
      const data = await invokeImage({ action: "endpoints", model: id });
      if (requestId !== endpointRequestRef.current) return;
      const available = data.endpoints || [];
      if (!available.length) throw new Error("OpenRouter returned no available providers for this image model.");
      setEndpoints(available);
      setProviderSlug((current) => current && available.some((item) => item.provider_slug === current && item.provider_tag) ? current : "");
    } catch (error) {
      if (requestId !== endpointRequestRef.current) return;
      setEndpoints([]);
      toast.error(error.message || "Could not load model capabilities.");
    } finally {
      if (requestId === endpointRequestRef.current) setLoadingEndpoints(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([loadModels(), loadHistory()]).then((results) => {
      if (!mounted) return;
      if (results[0].status === "rejected") toast.error(results[0].reason?.message || "Could not load image models.");
      if (results[1].status === "rejected") toast.error(results[1].reason?.message || "Could not load your image history.");
    }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [loadModels, loadHistory]);

  useEffect(() => {
    if (modelId) loadEndpoints(modelId);
    else {
      setEndpoints([]);
      setProviderSlug("");
    }
  }, [modelId, loadEndpoints]);

  useEffect(() => {
    if (activeWorkspace !== "EDIT" || !models.length) return;
    const current = models.find((item) => item.id === modelId);
    if (current?.supported_parameters?.input_references?.type === "range") return;
    setModelId(availableImageModels[0]?.id || "");
  }, [activeWorkspace, models, modelId, availableImageModels]);

  useEffect(() => {
    if (availableImageModels.length && !availableImageModels.some((item) => item.id === modelId)) {
      setModelId(availableImageModels[0].id);
    }
  }, [availableImageModels, modelId]);

  useEffect(() => {
    const tools = TOOL_CATALOG[activeWorkspace] || TOOL_CATALOG.CREATE;
    if (!tools.some((tool) => tool.id === selectedTool)) {
      setSelectedTool(tools[0]?.id || "");
      setPrompt("");
      setAnalysisResult(null);
      setMarkupReference(null);
    }
  }, [activeWorkspace, selectedTool]);

  useEffect(() => {
    if (activeWorkspace !== "EDIT" || !providerSlug || !endpoints.length) return;
    const chosen = endpoints.find((item) => item.provider_slug === providerSlug);
    if (chosen && chosen.supported_parameters?.input_references?.type !== "range") setProviderSlug("");
  }, [activeWorkspace, endpoints, providerSlug]);

  useEffect(() => {
    if (activeWorkspace === "EDIT" && providerSlug && selectedEndpoint?.supported_parameters?.input_references?.type !== "range") {
      setProviderSlug("");
    }
  }, [activeWorkspace, providerSlug, selectedEndpoint]);

  useEffect(() => {
    if (!selectedModel) {
      setSettings({});
      return;
    }
    const capabilities = providerSlug
      ? selectedEndpoint?.supported_parameters || {}
      : selectedModel.supported_parameters || {};
    setSettings(defaultsFor(capabilities));
    setProviderOptionsText("{}");
  }, [modelId, providerSlug, selectedEndpoint]);

  useEffect(() => {
    return () => {
      for (const url of previewUrlsRef.current) URL.revokeObjectURL(url);
      previewUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (activeWorkspace === "ANALYZE" && !visionLoaded && !visionLoading) loadVisionModels();
  }, [activeWorkspace, visionLoaded, visionLoading, loadVisionModels]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!activeGeneration) {

      return;
    }
    if (activeImages.length && ["completed", "completed_settlement_pending"].includes(activeGeneration.status)) {
      setComposerExpanded(false);
    }
  }, [activeGeneration?.id, activeGeneration?.status, activeImages.length]);

  const updateSetting = (key, value) => setSettings((current) => ({ ...current, [key]: value }));

  const onSelectReferences = async (event) => {
    const files = Array.from(event.target.files || []);
    const room = Math.max(0, effectiveMaxReferences - references.length);
    const selected = files.slice(0, room);
    if (!selected.length) {
      event.target.value = "";
      return false;
    }
    const existingBytes = references.reduce((sum, item) => sum + Number(item.file?.size || 0), 0) + Number(markupReference?.file?.size || 0);
    if (
      selected.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) ||
      existingBytes + selected.reduce((sum, file) => sum + file.size, 0) > maxInlineImageBytes
    ) {
      toast.error(`Use PNG, JPG or WebP images, up to 5 MB each and ${maxInlineImageLabel} MB combined for this routing option. Files stay in browser memory.`);
      event.target.value = "";
      return false;
    }
    const added = selected.map((file) => {
      const preview_url = URL.createObjectURL(file);
      previewUrlsRef.current.push(preview_url);
      return { file, name: file.name, type: file.type, preview_url };
    });
    setReferences((current) => [...current, ...added]);
    event.target.value = "";
    return true;
  };

  const attachLibraryReference=async(item)=>{
    if(referenceBusy||submitting||references.length>=effectiveMaxReferences)return;
    setReferenceBusy(true);
    try{const {source}=await openStudioMedia(item,"image");if(!source?.blob)throw new Error("Choose an image.");
      const attached=await onSelectReferences({target:{files:[new File([source.blob],source.name,{type:source.blob.type})],value:""}});
      if(attached){setShowReferences(true);setComposerExpanded(true);setInspector("main");}
    }catch(error){toast.error(error.message||"Could not attach image.");}finally{setReferenceBusy(false);}
  };
  const onSelectMarkup = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== "image/png" || file.size > 2 * 1024 * 1024) {
      toast.error("Markup overlays must be transparent PNG files up to 2 MB.");
      event.target.value = "";
      return;
    }
    if (!references.length) {
      toast.error("Add a reference image before adding a markup overlay.");
      event.target.value = "";
      return;
    }
    const existingBytes = references.reduce((sum, item) => sum + Number(item.file?.size || 0), 0);
    if (existingBytes + file.size > maxInlineImageBytes) {
      toast.error(`Reference and markup data must stay under ${maxInlineImageLabel} MB combined for this routing option.`);
      event.target.value = "";
      return;
    }
    const preview_url = URL.createObjectURL(file);
    previewUrlsRef.current.push(preview_url);
    if (markupReference?.preview_url) {
      URL.revokeObjectURL(markupReference.preview_url);
      previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== markupReference.preview_url);
    }
    setMarkupReference({ file, name: file.name, preview_url });
    event.target.value = "";
  };

  const removeMarkup = () => {
    if (!markupReference) return;
    if (markupReference.preview_url?.startsWith("blob:")) {
      URL.revokeObjectURL(markupReference.preview_url);
      previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== markupReference.preview_url);
    }
    setMarkupReference(null);
  };

  const replaceReferences = (nextReferences) => {
    const retained = new Set(nextReferences.map((item) => item.preview_url).filter(Boolean));
    for (const item of references) {
      if (item.preview_url?.startsWith("blob:") && !retained.has(item.preview_url)) {
        URL.revokeObjectURL(item.preview_url);
        previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== item.preview_url);
      }
    }
    setReferences(nextReferences);
  };

  const editWithAI=async(toolId,source,instruction)=>{
    const group=Object.entries(TOOL_CATALOG).find(([workspace,tools])=>workspace!=="ANALYZE"&&tools.some(t=>t.id===toolId));
    if(!group||submitting||pendingRequestId)throw new Error("Wait for the current request to finish.");
    const [workspace,tools]=group,tool=tools.find(t=>t.id===toolId);
    if(tool.requiresReference){
      if(!source?.blob?.size||source.blob.size>5*1024*1024||!["image/png","image/jpeg","image/webp"].includes(source.blob.type))throw new Error("Use a supported canvas image up to 5 MB.");
      if(!models.some(m=>m.supported_parameters?.input_references?.type==="range"))throw new Error("No compatible image editing model.");
      const file=new File([source.blob],source.name,{type:source.blob.type}),preview_url=URL.createObjectURL(file);
      previewUrlsRef.current.push(preview_url);replaceReferences([{file,name:file.name,type:file.type,preview_url}]);
    }else replaceReferences([]);
    if(markupReference?.preview_url){URL.revokeObjectURL(markupReference.preview_url);previewUrlsRef.current=previewUrlsRef.current.filter(url=>url!==markupReference.preview_url);}setMarkupReference(null);
    setActiveWorkspace(workspace);setSelectedTool(toolId);setActiveId(null);setActiveImageIndex(0);setPrompt(instruction||"");setAnalysisResult(null);openInspector("main");setComposerExpanded(true);setEditorAiToolId(toolId);setEditorAiJobId(null);
  };
  const removeReference = (reference) => {
    replaceReferences(references.filter((item) => item !== reference));
  };

  const createImage = async () => {
    if (pendingRequestId) {
      await loadHistory().catch(() => {});
      toast.message("This request may already have reached OpenRouter. Check its history status before starting another generation.");
      return;
    }
    if (!selectedModel || !prompt.trim()) return toast.error("Choose a model and describe the image you want.");
    if (loadingEndpoints || !selectedEndpoint) return toast.error("Model capabilities are still loading.");
    // Generated outputs are privately stored by HUDBY and expire after 24 hours.
    if (selectedToolConfig?.requiresReference && references.length === 0) return toast.error("Add a reference image for this editing workflow.");
    if (references.length < minReferences || references.length > maxReferences) {
      return toast.error(minReferences ? `This model requires at least ${minReferences} reference image(s).` : "This model does not accept reference images.");
    }
    if (markupReference && (!supportsMarkup || references.length === 0)) {
      return toast.error("Remove the markup overlay or choose a supported image-editing model with a reference image.");
    }
    setSubmitting(true);
    const requestId = crypto.randomUUID();
    let requestSubmitted = false;
    try {
      let provider_options = {};
      try {
        provider_options = JSON.parse(providerOptionsText || "{}");
        if (!provider_options || typeof provider_options !== "object" || Array.isArray(provider_options)) throw new Error();
      } catch {
        throw new Error("Provider options must be a valid JSON object.");
      }
      const input_images = references.map((item, index) => {
        if (item.file) return { file_key: "reference_" + index };
        return { generation_id: item.generation_id, image_index: item.image_index || 0 };
      });
      const guidance = TOOL_PROMPT_GUIDANCE[selectedTool];
      const basePrompt = guidance && !isAnalyze ? guidance + "\n\nUser direction: " + prompt.trim() : prompt.trim();
      const style = !isAnalyze ? styleDirection(imageStyle,customStyle) : "";
      const finalPrompt = style ? basePrompt + "\n\nVisual style: " + style : basePrompt;
      if (style && finalPrompt.length > 4000) throw new Error("Shorten the image prompt or clear the visual style to stay within 4,000 characters.");
      const formData = new FormData();
      formData.append("action", "create");
      formData.append("request_id", requestId);
      formData.append("model", modelId);
      formData.append("provider_slug", providerSlug);
      formData.append("prompt", finalPrompt);
      formData.append("settings", JSON.stringify({
        ...settings,
        provider_options,
        workflow: activeWorkspace.toLowerCase(),
        tool: selectedTool,
        routing: { sort: providerSort, data_collection: dataCollection, zdr: false },
      }));
      formData.append("input_images", JSON.stringify(input_images));
      references.forEach((item, index) => {
        if (item.file) formData.append("reference_" + index, item.file, item.file.name);
      });
      if (markupReference?.file) formData.append("markup_file", markupReference.file, markupReference.file.name);
      requestSubmitted = true;
      const data = await invokeImage(formData);
      const created = data.generation;
      setPendingRequestId(null);
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      setActiveImageIndex(0);
      if (created.status === "completed_output_unavailable") {
        toast.error(created.error_message || "HUDBY could not store an image output from the provider.");
      } else {
        toast.success(created.status === "completed_settlement_pending" ? "Image ready. Billing reconciliation is pending." : "Image generation complete.");
      }
      return created;
    } catch (error) {
      toast.error(error.message || "Could not generate image.");
      if (error.code === "submission_unknown" || (requestSubmitted && (!error.status || error.status >= 500))) {
        setPendingRequestId(requestId);
        loadHistory().then((items) => {
          const pending = items.find((item) => item.request_id === requestId);
          if (pending) setActiveId(pending.id);
        }).catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const submitEditorImage=async()=>{
    if(!editorAiToolId||editorAiToolId!==selectedTool||submitting||pendingRequestId)return;
    if(!selectedModel||!selectedEndpoint||!prompt.trim())return;
    if(!window.confirm("Generate using "+selectedModel.name+"? This model uses provider-usage-based credits. The final charge is calculated by HUDBY."))return;
    const created=await createImage();
    if(created?.id)setEditorAiJobId(created.id);
  };

  const runAnalysis = async () => {
    if (analysisPendingId) {
      toast.message("This analysis request has an uncertain outcome and will not be resubmitted.");
      return;
    }
    const reference = references[0];
    if (!reference) return toast.error("Add an image to analyze first.");
    if (!visionModelId) return toast.error("Choose an image-analysis model.");
    setSubmitting(true);
    const requestId = crypto.randomUUID();
    let requestSubmitted = false;
    try {
      const formData = new FormData();
      formData.append("action", "analyze");
      formData.append("request_id", requestId);
      formData.append("model", visionModelId);
      formData.append("analysis_type", selectedTool);
      formData.append("prompt", prompt.trim());
      if (reference.file) {
        formData.append("image_input", JSON.stringify({ file_key: "image_file" }));
        formData.append("image_file", reference.file, reference.file.name);
      } else {
        formData.append("image_input", JSON.stringify({ generation_id: reference.generation_id, image_index: reference.image_index || 0 }));
      }
      requestSubmitted = true;
      const data = await invokeImage(formData);
      setAnalysisResult(data.analysis || null);
      setAnalysisPendingId(null);
      if (data.analysis?.status === "completed_settlement_pending") {
        toast.message("Analysis is ready. Token billing reconciliation is pending.");
      } else {
        toast.success("Image analysis complete.");
      }
    } catch (error) {
      toast.error(error.message || "Could not analyze this image.");
      if (error.code === "submission_unknown" || (requestSubmitted && (!error.status || error.status >= 500))) setAnalysisPendingId(requestId);
    } finally {
      setSubmitting(false);
    }
  };

  const reconcileAnalysis = async () => {
    if (!analysisResult?.id) return;
    try {
      const data = await invokeImage({ action: "analysis_reconcile", id: analysisResult.id });
      setAnalysisResult(data.analysis || null);
      toast.success("Image-analysis billing has been reconciled.");
    } catch (error) {
      toast.error(error.message || "Analysis billing is still being reconciled.");
    }
  };

  const checkAnalysisRequest = async () => {
    if (!analysisPendingId) return;
    try {
      const data = await invokeImage({ action: "analysis_lookup", request_id: analysisPendingId });
      setAnalysisResult(data.analysis || null);
      if (["completed", "completed_settlement_pending", "failed"].includes(data.analysis?.status)) {
        setAnalysisPendingId(null);
      }
      toast.message(data.analysis?.status === "submission_unknown"
        ? "The provider outcome is still uncertain. HUDBY will not resubmit this request."
        : "Analysis request status refreshed.");
    } catch (error) {
      toast.error(error.message || "Could not check the analysis request.");
    }
  };

  const improvePrompt = (style) => {
    const additions = {
      detail: "Add precise subject details, material qualities, environmental context and fine visual texture.",
      photorealistic: "Use a photorealistic treatment, natural proportions, believable materials and physically plausible light.",
      cinematic: "Use cinematic lighting with motivated key light, controlled contrast, subtle atmospheric depth and intentional color grading.",
      composition: "Strengthen the composition with a clear focal point, balanced negative space, deliberate framing and a coherent visual hierarchy.",
      product: "Use premium commercial product-photography direction, clean reflections, accurate materials and a controlled studio environment.",
      portrait: "Prioritize expressive eyes, natural skin texture, believable anatomy, flattering lens perspective and refined portrait lighting.",
      logo: "Prioritize a distinctive silhouette, strong legibility at small sizes, restrained geometry and a coherent brand mark.",
      concept: "Develop a cohesive concept-art direction with clear shape language, material contrast and a deliberate palette.",
    };
    const addition = additions[style];
    if (!addition) return;
    setPrompt((current) => current.trim() ? current.trim() + "\n\n" + addition : addition);
  };

  const addImageAsReference = (image, generation = activeGeneration, imageIndex = activeImageIndex) => {
    if (!image?.url || !generation?.id) return;
    const existing = references.find((item) => item.generation_id === generation.id && Number(item.image_index || 0) === Number(imageIndex || 0));
    if (existing) {
      replaceReferences(references.filter((item) => item !== existing));
      toast.success("Reference removed.");
      return;
    }
    if (references.length >= Math.max(1, effectiveMaxReferences)) {
      toast.error("Remove a reference image before adding another.");
      return;
    }
    setReferences((current) => [...current, {
      generation_id: generation.id,
      image_index: imageIndex,
      name: "Generated image",
      type: image.media_type || "image/*",
      preview_url: image.url,
    }]);
    setShowReferences(true);

    toast.success("Added as a temporary reference.");
  };

  const animateImageInVideo = async () => {
    if (!activeImage?.url || activeImageExpired || (activeImage.expires_at && Date.parse(activeImage.expires_at) <= Date.now())) {
      toast.error("This image is no longer available to use as a video reference.");
      return;
    }
    if (activeImage.hosted_by !== "supabase") {
      toast.error("Only privately stored HUDBY images can be transferred securely. Download this older image and upload it in Video Studio.");
      return;
    }
    try {
      const response = await fetch(activeImage.url, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw new Error("The private image could not be opened. It may have expired.");
      const blob = await response.blob();
      if (activeImage.expires_at && Date.parse(activeImage.expires_at) <= Date.now()) {
        throw new Error("This image expired while it was being prepared. Generate or select a new image.");
      }
      const mimeType = String(blob.type || activeImage.media_type || "").toLowerCase();
      if (!["image/png", "image/jpeg", "image/webp"].includes(mimeType)) {
        throw new Error("Video references currently support PNG, JPEG, and WebP images.");
      }
      if (!blob.size || blob.size > 2 * 1024 * 1024) {
        throw new Error("Video Studio's existing reference limit is 2 MB per image. Download and optimize this image before transferring it.");
      }
      const extension = mimeType === "image/jpeg" ? "jpg" : mimeType.split("/")[1];
      const file = new File([blob], `hudby-image-reference.${extension}`, { type: mimeType });
      navigate("/video", {
        state: {
          hudbyHandoff: {
            target: "video",
            kind: "image",
            toolId: "image-to-video",
            file,
          },
        },
      });
    } catch (error) {
      toast.error(error.message || "Could not send this image to Video Studio.");
    }
  };

  const analyzeThisImage = (image) => {
    if (!image?.url || !activeGeneration) return;
    if (activeWorkspace === "ANALYZE" && selectedTool === "understanding") {
      // Turning the analysis workflow off clears every reference chip it had active.
      replaceReferences([]);
      setAnalysisResult(null);
      setActiveWorkspace("CREATE");
      setSelectedTool("text-to-image");
      setPrompt("");
      setShowReferences(false);
      return;
    }
    replaceReferences([{
      generation_id: activeGeneration.id,
      image_index: activeImageIndex,
      name: "Selected generated image",
      type: image.media_type || "image/*",
      preview_url: image.url,
      source_tool: "understanding",
    }]);
    setAnalysisResult(null);
    setActiveWorkspace("ANALYZE");
    setSelectedTool("understanding");
    setShowReferences(true);

  };

  const startImageFollowup = (tool, nextPrompt) => {
    if (!activeImage?.url || !activeGeneration?.id || activeImageExpired) return;
    const isSameActiveTool = activeWorkspace === "EDIT" && selectedTool === tool;
    if (isSameActiveTool) {
      // Turning the active workflow off clears all reference chips from the composer.
      replaceReferences([]);
      setActiveWorkspace("CREATE");
      setSelectedTool("text-to-image");
      setPrompt("");
      setAnalysisResult(null);
      setShowReferences(false);
      return;
    }
    replaceReferences([{
      generation_id: activeGeneration.id,
      image_index: activeImageIndex,
      name: "Selected generated image",
      type: activeImage.media_type || "image/*",
      preview_url: activeImage.url,
      source_tool: tool,
    }]);
    setActiveWorkspace("EDIT");
    setSelectedTool(tool);
    setPrompt(nextPrompt);
    setAnalysisResult(null);
    setShowReferences(true);

  };

  const reconcileGeneration = async (generation) => {
    try {
      const data = await invokeImage({ action: "reconcile", id: generation.id });
      setGenerations((current) => current.map((item) => item.id === generation.id ? data.generation : item));
      toast.success("Image billing has been reconciled.");
    } catch (error) {
      toast.error(error.message || "Billing is still being reconciled.");
      loadHistory().catch(() => {});
    }
  };

  const deleteGeneration = async (generation) => {
    try {
      const data = await invokeImage({ action: "delete", id: generation.id });
      if (data.output_removed) {
        setGenerations((current) => current.filter((item) => item.id !== generation.id));
        if (activeId === generation.id) {
          const next = generations.find((item) => item.id !== generation.id);
          setActiveId(next?.id || null);
        }
        setActiveImageIndex(0);
        toast.success("Removed from history. Billing records remain protected.");
        return;
      }
      setGenerations((current) => current.filter((item) => item.id !== generation.id));
      if (activeId === generation.id) {
        const next = generations.find((item) => item.id !== generation.id);
        setActiveId(next?.id || null);
        setActiveImageIndex(0);
      }
      toast.success("Creation removed from history.");
    } catch (error) {
      toast.error(error.message || "Could not remove this creation.");
    }
  };

  const downloadImage = async (image) => {
    if (!image?.url) return;
    if (image.expires_at && Date.parse(image.expires_at) <= Date.now()) {
      toast.error("This temporary image has expired. HUDBY cannot recover it.");
      return;
    }
    try {
      const response = await fetch(image.url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!response.ok) throw new Error("Image download failed. The temporary link may have expired.");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      const extension = ({ "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg", "image/gif": "gif" })[image.media_type] || "png";
      anchor.download = "hudby-image." + extension;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (error) {
      const fallback = document.createElement("a");
      fallback.href = image.url;
      fallback.target = "_blank";
      fallback.rel = "noreferrer";
      fallback.referrerPolicy = "no-referrer";
      document.body.appendChild(fallback);
      fallback.click();
      fallback.remove();
      toast.message("Opened the temporary image link. If it opens in a tab, save the image before it expires.");
    }
  };

  const refreshAll = async () => {
    const results = await Promise.allSettled([loadModels(), loadHistory()]);
    if (results.every((item) => item.status === "fulfilled")) toast.success("Image Studio refreshed.");
    else {
      if (results[0].status === "rejected") toast.error(results[0].reason?.message || "Could not refresh image models.");
      if (results[1].status === "rejected") toast.error(results[1].reason?.message || "Could not refresh image history.");
    }
  };

  const renderEnum = (key, label) => {
    let options = enumValues(supported, key);
    if (key === "background" && !["png", "webp"].includes(String(settings.output_format || "").toLowerCase())) {
      options = options.filter((value) => value !== "transparent");
    }
    if (!options.length) return null;
    return (
      <label className="image-control" key={key}>
        <span>{label}</span>
        <select value={options.includes(settings[key]) ? settings[key] : options[0]} onChange={(event) => {
          const value = event.target.value;
          updateSetting(key, value);
          if (key === "output_format" && !["png", "webp"].includes(value) && settings.background === "transparent") {
            updateSetting("background", "auto");
          }
        }}>
          {options.map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}
        </select>
      </label>
    );
  };

  const outputRange = supported.n?.type === "range" ? supported.n : null;
  const compressionRange = supported.output_compression?.type === "range" ? supported.output_compression : null;
  const seedSupported = supported.seed?.type === "boolean";
  const gifEnabled = settings.output_format === "gif";
  const currentSettings = Object.fromEntries(Object.entries(settings));
  const allowedPassthrough = selectedEndpoint?.allowed_passthrough_parameters || [];
  const imageToolGroups = Object.entries(TOOL_CATALOG).map(([workspace, tools]) => ({
    workspace,
    label: workspace === "CREATE" ? "Create" : workspace === "EDIT" ? "Edit" : "Understand",
    tools,
  })).filter((group) => group.tools.length > 0);
  const ActiveToolIcon = IMAGE_TOOL_ICONS[selectedTool] || ImageIcon;
  const inspectorOptions=[{id:"characters",label:"Characters",description:"Your reusable portraits"},...(inspector==="save-element"?[{id:"save-element",label:"Save element",description:"Create a reusable private reference"}]:[]),...((isAnalyze||effectiveMaxReferences>0)?[{id:"references",label:"Reference library",description:"Choose an existing image",disabled:referenceBusy||submitting||references.length>=effectiveMaxReferences}]:[]),...(!isAnalyze&&(seedSupported||compressionRange&&["jpeg","webp"].includes(String(currentSettings.output_format||"").toLowerCase())||supportsGif&&gifEnabled)?[{id:"advanced",label:"Advanced",description:"Seed and output options"}]:[])];
  const canSubmit = !referenceBusy && !loading && !loadingEndpoints && !submitting && (isAnalyze
    ? Boolean(visionModelId && references.length && !visionLoading && !analysisPendingId)
    : Boolean(selectedModel && selectedEndpoint && prompt.trim() &&
      references.length >= minReferences && references.length <= maxReferences &&
      (!selectedToolConfig?.requiresReference || references.length > 0) &&
      (!markupReference || (supportsMarkup && references.length > 0)) && !pendingRequestId));
  const promptExamples = isAnalyze
    ? ["Describe the scene", "Extract visible text", "Review composition", "Identify key details"]
    : activeWorkspace === "EDIT"
      ? ["Preserve the subject", "Change the visual mood", "Replace the background", "Improve lighting and detail"]
      : ["Photorealistic", "Cinematic lighting", "Editorial composition", "Premium product photography", "Minimalist design"];

  const editorAiGeneration=editorAiJobId?generations.find(item=>item.id===editorAiJobId):null;
  const editorImageResult=editorAiJobId&&activeGeneration?.id===editorAiJobId&&activeImage?.url&&!activeImageExpired&&!submitting?
    {id:editorAiJobId,url:activeImage.url,name:activeGeneration.prompt||"Generated image"}:null;
  const editorImageControls=editorAiToolId===selectedTool&&editorIntent?(
    <EditorGenerationSettings toolLabel={selectedToolConfig?.label||"Image generation"}
      models={availableImageModels} modelId={modelId} onModelChange={setModelId}
      onRetry={()=>loadModels().catch(e=>toast.error(e.message))} loading={loading||loadingEndpoints}
      busy={submitting||Boolean(pendingRequestId)} sourceLabel={references[0]?.name||""}
      estimate={null} estimateNote="Provider-usage-based credits. HUDBY calculates and charges actual usage through Image Studio."
      actionLabel={selectedToolConfig?.requiresReference?"Generate edited image":"Generate image"}
      onGenerate={submitEditorImage} canGenerate={canSubmit}
      issue={!availableImageModels.length?"No compatible image model.":!prompt.trim()?"Describe your image or edit above.":selectedToolConfig?.requiresReference&&!references.length?"The edited canvas reference must be prepared first.":loadingEndpoints?"Loading model capabilities…":""}
      status={editorAiGeneration?statusLabels[editorAiGeneration.status]||editorAiGeneration.status:pendingRequestId?"Checking whether a previous request reached the provider.":""}
      statusError={editorAiGeneration?.status==="failed"?editorAiGeneration.error_message||"Generation failed.":""}
    >
      {["aspect_ratio","resolution","quality","output_format"].some(key=>enumValues(supported,key).length>0)&&<div className="ce-inline-row">{["aspect_ratio","resolution","quality","output_format"].filter(key=>enumValues(supported,key).length>0).map(key=><label className="ce-inline-field" key={key}><span>{{aspect_ratio:"Aspect ratio",resolution:"Resolution",quality:"Quality",output_format:"Format"}[key]}</span>
        <select aria-label={"Image "+key.replace("_"," ")} value={enumValues(supported,key).includes(settings[key])?settings[key]:enumValues(supported,key)[0]} disabled={submitting} onChange={ev=>updateSetting(key,ev.target.value)}>{enumValues(supported,key).map(value=><option key={value} value={value}>{value}</option>)}</select>
      </label>)}</div>}
    </EditorGenerationSettings>
  ):null;

  return (
    <div className="image-studio image-studio--reference" data-workspace={activeWorkspace.toLowerCase()} data-tool-id={selectedTool}>
      <div className="studio" data-component="ImageStudio">
        <header className="top">
          <div className="ttl">
            <span className="tmark"><ImageIcon size={21} /></span>
            <div><AnimatedPageTitle text="Image Studio" fontSize={20} /><p className="sub">Create, edit and understand images with live OpenRouter models.</p></div>
          </div>
          <div className="live" title="Models and pricing are loaded from HUDBY's live OpenRouter catalogue">
            <span className="dot" /><span>{isAnalyze ? (visionLoading ? "Loading vision models…" : visionModels.length + " vision models live · OpenRouter") : (loading ? "Loading models…" : availableImageModels.length + " models live · OpenRouter")}</span>
          </div>
        </header>

        <div className="body">
          <nav className="card tools" aria-label="Image workflows" data-component="ToolList">
            <StudioWorkflowPanel groups={imageToolGroups} value={selectedTool} disabled={submitting||referenceBusy} onSelect={(tool, group) => {
              setInspector("main");setActiveWorkspace(group.workspace);
              setSelectedTool(tool.id);
              if (group.workspace === "ANALYZE") setImageStyle("");
              setActiveId(null);
              setActiveImageIndex(0);
              setPrompt("");
              if (group.workspace === "ANALYZE") replaceReferences(references.slice(0, 1));
              setAnalysisResult(null);
            }} kind="image" toolIcons={IMAGE_TOOL_ICONS} modelCounts={Object.fromEntries(imageToolGroups.flatMap(group=>group.tools.map(tool=>[tool.id,group.workspace==="ANALYZE"?(visionLoaded&&!visionError?visionModels.length:undefined):group.workspace==="EDIT"?models.filter(item=>item.supported_parameters?.input_references?.type==="range").length:models.length])))} countsLoading={loading||visionLoading} styleProps={isAnalyze?null:{value:imageStyle,custom:customStyle,onChange:style=>{setImageStyle(style);setComposerExpanded(true);},onCustom:setCustomStyle,onCreateReference:activeWorkspace==="CREATE"&&selectedTool==="text-to-image"?(description)=>{if(prompt.trim()&&!window.confirm("Replace the current prompt with a style-reference prompt?"))return;setImageStyle("custom");setPrompt("Create a representative reference image showing this visual aesthetic: "+description);setComposerExpanded(true);}:undefined}} onCharacters={()=>openInspector("characters")} onLibrary={openWorkspace} />
          </nav>

          <section className="card canvas" data-component="Canvas">
            <div className="chead">
              <span className="hic"><ActiveToolIcon size={18} /></span>
              <div className="studio-canvas-title">
                <h2><StudioToolSwitcher groups={imageToolGroups} value={selectedTool} disabled={submitting||referenceBusy} toolIcons={IMAGE_TOOL_ICONS} onSelect={(tool, group) => {
              setInspector("main");setActiveWorkspace(group.workspace);
              setSelectedTool(tool.id);
              if (group.workspace === "ANALYZE") setImageStyle("");
              setActiveId(null);
              setActiveImageIndex(0);
              setPrompt("");
              if (group.workspace === "ANALYZE") replaceReferences(references.slice(0, 1));
              setAnalysisResult(null);
            }}/></h2>
                {activeGeneration ? <div className="studio-result-meta">
                  <span className="image-studio__model-mark" aria-hidden="true">
                    <img src={providerLogo(activeModelProvider)} alt="" loading="lazy" onError={(event) => {
                      event.currentTarget.style.display = "none";
                      if (event.currentTarget.nextElementSibling instanceof HTMLElement) event.currentTarget.nextElementSibling.style.display = "grid";
                    }} />
                    <span className="image-studio__model-mark-fallback">{activeModelProvider.split(/[-_.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AI"}</span>
                  </span>
                  <span className="studio-result-meta__model" title={activeModelRecord?.name || generationModelId}>
                    {activeModelRecord?.name || String(generationModelId || "Image model").split("/").pop().replace(/[-_]/g, " ")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={activeGeneration.created_at || undefined}>
                    {activeGeneration.created_at ? new Date(activeGeneration.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "Time unavailable"}
                  </time>
                </div> : <p>{selectedToolConfig?.description || "Create, edit and understand images."}</p>}
              </div>
              <span className="sp" />
              {selectedToolConfig?.requiresReference && <span className="need"><ImagePlus size={13} />Needs image</span>}
              {activeGeneration && <span className="need">{activeImageExpired ? "Output expired" : statusLabels[activeGeneration.status] || activeGeneration.status}</span>}
              {(activeGeneration || analysisResult) && <button type="button" className="ab" onClick={() => { setActiveId(null); setActiveImageIndex(0); setAnalysisResult(null); setPrompt(""); }}><Sparkles size={14} />New image</button>}
            </div>
            {activeImages.length > 0 && activeGeneration && <div className="studio-output-toolbar" aria-label="Image output actions">
              {activeImage?.expires_at && <TemporaryOutputNotice compact expiresAt={activeImage.expires_at} isBillingPending={activeGeneration.status === "completed_settlement_pending"} isProviderHosted={activeImage.hosted_by !== "supabase"} onExpired={() => setNow(Date.now())} />}
              <div className="studio-output-actions"><button type="button" className="studio-output-action" title="Open canvas editor" disabled={activeImageExpired || !activeImage?.url} onClick={() => setEditorIntent({media:"image",edit:"Adjust",direct:true})}><ImageIcon size={14}/><span>Edit canvas</span></button><button type="button" className="studio-output-action" disabled={referenceBusy||activeImageExpired||!activeImage?.url||!["image/png","image/jpeg","image/webp"].includes(activeImage?.media_type)} onClick={()=>{setElementSource({url:activeImage.url,name:activeGeneration.prompt||"Untitled element"});openInspector("save-element");}}><UserRound size={14}/><span>{selectedTool==="character"?"Save character":"Save element"}</span></button>
                <button type="button" className="studio-output-action" title="Copy prompt" aria-label="Copy prompt" disabled={!activeGeneration.prompt} onClick={async () => { try { await navigator.clipboard.writeText(activeGeneration.prompt || ""); toast.success("Prompt copied."); } catch { toast.error("Could not copy the prompt."); } }}><Copy size={14} /><span>Copy prompt</span></button>
                <button type="button" className="studio-output-action studio-output-action--primary" title="Download image" aria-label="Download image" onClick={() => downloadImage(activeImage)} disabled={activeImageExpired || !activeImage?.url}><Download size={14} /><span>Download</span></button>
              </div>
              {activeGeneration.status === "completed_settlement_pending" && <button type="button" className="studio-output-action" onClick={() => reconcileGeneration(activeGeneration)}><AlertCircle size={13} /><span>Check billing</span></button>}
            </div>}
            <div className="stage">
              {(activeGeneration || analysisResult) && <DotGrid className="studio-dot-grid" baseColor="#4b1b82" activeColor="#ffffff" shape="circle" dotSize={4} gap={11} proximity={220} strength={0.5} swell={0.15} glow={0.3} fade={0.5} intro mouseInteraction />}
              {!activeGeneration && !analysisResult && <div id="intro" className="studio-empty-state">
                <GradientASCIIBackground />
                
                <div className="studio-empty-state__content">
                  <span className="studio-empty-state__eyebrow">IMAGE STUDIO</span>
                  <h3>{isAnalyze ? "Understand any image" : selectedToolConfig?.requiresReference ? "Start with a source image" : "Bring your idea to life"}</h3>
                  <p>{isAnalyze ? "Upload an image and ask a question." : selectedToolConfig?.requiresReference ? "Add an image and describe your changes." : "Describe your idea. Choose a model and create."}</p>
                  {(isAnalyze || selectedToolConfig?.requiresReference) && references.length === 0 && <button type="button" className="drop" onClick={() => fileRef.current?.click()} disabled={loading || loadingEndpoints || (!isAnalyze && !selectedModel)}>
                    <span className="big-ic"><Upload size={22} /></span><b>{isAnalyze ? "Upload an image to analyze" : "Add a source image"}</b><small>PNG, JPG or WebP · private upload</small>
                  </button>}
                </div>
              </div>}

              {expiredOutput && <ExpiredOutputDialog generation={expiredOutput} mediaType="image" modelName={models.find((item) => item.id === (expiredOutput?.actual_model || expiredOutput?.model))?.name} providerName={activeModelProvider} onClose={() => setExpiredOutput(null)} />}
              <div id="feed" className="image-studio__result-feed" aria-live="polite">

            {isAnalyze && analysisResult ? (
              <div className="image-studio__analysis-result">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold hudby-text-bright">{analysisResult.analysis_type || selectedToolConfig?.label || "Image analysis"}</div>
                    <div className="mt-1 text-[10px] hudby-muted">{analysisResult.actual_model || analysisResult.model} · {Number(analysisResult.total_tokens || 0).toLocaleString()} tokens</div>
                  </div>
                  {analysisResult.status === "completed_settlement_pending" && (
                    <button type="button" onClick={reconcileAnalysis} className="hudby-glass-btn px-3 py-2 text-[10px]">Reconcile billing</button>
                  )}
                </div>
                <div className="image-studio__analysis-copy">{analysisResult.result || analysisResult.error_message || "No analysis text was returned."}</div>
                {analysisResult.status === "completed_settlement_pending" && (
                  <div className="image-studio__notice"><AlertCircle size={14} /><span>Analysis is ready. Token-based credit settlement is still being reconciled; reserved credits remain held.</span></div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setPrompt(analysisResult.result || ""); setActiveWorkspace("CREATE"); setSelectedTool("text-to-image"); setAnalysisResult(null); }}
                    className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-3 text-[10px]"><Sparkles size={12} /> Turn analysis into a prompt</button>
                  <button type="button" onClick={() => { setAnalysisResult(null); setPrompt(""); }}
                    className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-3 text-[10px]"><Plus size={12} /> New analysis</button>
                </div>
              </div>
            ) : activeImages.length > 0 ? (
              <div className="image-studio__result-wrap">
                <div className="image-studio__main-image">
                  {activeImage?.url && !activeImageExpired
                    ? <img src={activeImage.url} alt={activeGeneration?.prompt || "Generated image"} decoding="async" referrerPolicy="no-referrer" />
                    : activeImageExpired
                      ? <div className="image-studio__expired"><Clock3 size={25} /><strong>Temporary image expired</strong><span>HUDBY does not retain a copy and cannot recover this image. Re-upload your downloaded original to continue editing.</span></div>
                      : <Loader2 className="animate-spin" />}
                </div>
                {activeImages.length > 1 && (
                  <div className="image-studio__thumbnails">
                    {activeImages.map((image, index) => (
                      <button type="button" key={image.url || image.path || index} onClick={() => setActiveImageIndex(index)}
                        className={activeImageIndex === index ? "image-studio__thumbnail is-active" : "image-studio__thumbnail"}>
                        {image.url && (!image.expires_at || Date.parse(image.expires_at) > now)
                          ? <img src={image.url} alt={`Generated variation ${index + 1}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                          : <span className="image-studio__thumbnail-expired"><Clock3 size={13} /></span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : activeGeneration ? (
              <div className="image-studio__welcome">
                <div className="image-studio__welcome-mark">
                  {["failed", "completed_output_unavailable"].includes(activeGeneration.status) ? <AlertCircle size={27} /> : <Loader2 size={27} className="animate-spin" />}
                </div>
                <div className="max-w-md text-center">
                  <h2 className="hudby-text-bright text-lg font-semibold">{statusLabels[activeGeneration.status] || activeGeneration.status}</h2>
                  <p className="hudby-muted mt-2 text-xs leading-relaxed">{activeGeneration.error_message || "This image request has not returned an available output yet."}</p>
                  <p className="hudby-muted mt-3 line-clamp-3 text-[10px]">{activeGeneration.prompt}</p>
                  {["submitting", "completed_settlement_pending", "submission_unknown"].includes(activeGeneration.status) && (
                    <button type="button" onClick={() => reconcileGeneration(activeGeneration)} className="hudby-glass-btn mt-4 px-3 py-2 text-[10px]">Check request and billing</button>
                  )}
                  {["failed", "completed_output_unavailable", "completed_settlement_pending"].includes(activeGeneration.status) && (
                    <button type="button" onClick={() => deleteGeneration(activeGeneration)} className="hudby-glass-btn mt-4 px-3 py-2 text-[10px]">Remove from history</button>
                  )}
                </div>
              </div>
            ) : null}
                
              </div>
            </div>

            <StudioPromptBar id="image-studio-prompt-content" expanded={composerExpanded} onToggle={() => setComposerExpanded((value) => !value)}>
            <div className="composer" data-component="PromptBar" data-has-image-actions={activeImages.length > 0 && Boolean(activeGeneration) ? "true" : "false"}>
              <div className="composer__body" id="image-studio-composer-body">
              <div className="cbox">
                {showReferences && (isAnalyze || maxReferences > 0) && <div className="slots">
                  {Array.from({ length: isAnalyze ? 1 : Math.max(1, Math.min(4, effectiveMaxReferences || maxReferences, references.length+1)) }).map((_, index) => {
                    const item = references[index];
                    const label = isAnalyze ? "Image to analyze" : activeWorkspace === "EDIT" ? "Source image" : "Reference " + (index + 1);
                    return <div key={index} className={"slot " + (item ? "has" : "")}>
                      {item ? <><img src={item.preview_url} alt={item.name} /><span className="nm">{item.name}</span><button type="button" className="sx" title={"Remove " + label} aria-label={"Remove " + label} onClick={() => removeReference(item)}><X size={11} /></button></>
                        : <button type="button" onClick={() => fileRef.current?.click()} disabled={references.length >= effectiveMaxReferences || (!isAnalyze && loadingEndpoints)}><ImagePlus size={17} /><span>{label}</span><i className={index === 0 && (isAnalyze || selectedToolConfig?.requiresReference) ? "rq" : ""}>{index === 0 && (isAnalyze || selectedToolConfig?.requiresReference) ? "required" : "optional"}</i></button>}
                    </div>;
                  })}
                </div>}
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple={!isAnalyze} disabled={referenceBusy||submitting} onChange={onSelectReferences} className="hidden" />
                {references.length > 0 && !isAnalyze && supportsMarkup && selectedTool === "inpainting" && <div className="image-studio__markup">
                  {markupReference ? <div className="image-studio__markup-preview"><img src={markupReference.preview_url} alt="Markup overlay preview" /><span>{markupReference.name}</span><button type="button" onClick={removeMarkup} title="Remove markup"><X size={12} /></button></div>
                    : <button type="button" className="image-studio__markup-upload" onClick={() => markupFileRef.current?.click()}><Upload size={13} />Upload transparent PNG markup</button>}
                  <input ref={markupFileRef} type="file" accept="image/png" onChange={onSelectMarkup} className="hidden" />
                  <div className="si-inline-help"><span>PNG overlay</span><HelpTip text="Use a transparent PNG with dimensions matching the source image."/></div>
                </div>}
                {markupReference && (!supportsMarkup || isAnalyze) && <div className="image-studio__notice"><AlertCircle size={13} /><span className="flex-1">This model or workflow does not support markup overlays.</span><button type="button" onClick={removeMarkup} className="underline">Remove</button></div>}
                {!isAnalyze&&imageStyle&&<div className="scc-composer-assets"><SelectedStyle value={imageStyle} custom={customStyle} onClear={()=>setImageStyle("")} disabled={submitting}/></div>}
                <textarea className="pr" id="image-studio-prompt" rows={2} value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && canSubmit) { event.preventDefault(); isAnalyze ? runAnalysis() : createImage(); } }} maxLength={isAnalyze ? 3000 : 4000} placeholder={isAnalyze ? "Ask a question about the image, or leave blank for a general analysis…" : activeWorkspace === "EDIT" ? "Describe the changes you want and what should stay untouched…" : "Describe the image you want to create…"} aria-label={isAnalyze ? "Question about the image" : "Image prompt"} />
              </div>
                <div className="si-composer-toolstrip">
                  <StudioComposerActions activePanel={inspector} onCharacters={()=>openInspector("characters")} disabled={submitting||referenceBusy} onUpload={effectiveMaxReferences>references.length?()=>{setShowReferences(true);fileRef.current?.click();}:null} onLibrary={effectiveMaxReferences>references.length?()=>openInspector("references"):null} onSettings={()=>openInspector("main")}/>
                  {!isAnalyze && <button type="button" className="si-inline-improve" onClick={() => improvePrompt("detail")} disabled={submitting}><WandSparkles size={13} />Improve prompt</button>}
                  <details className="si-prompt-suggestions"><summary>{isAnalyze?"Example questions":"Prompt ideas"}</summary><div className="pre">
                    {promptExamples.map((value) => <button key={value} type="button" className="pp" onClick={() => setPrompt((current) => current.trim() ? current.trim().replace(/[\s,]+$/, "") + ", " + value : value)}>{!isAnalyze && <Plus size={12} />}{value}</button>)}
                  </div></details>
                </div>
                <div className="crow">
                {activeImages.length > 0 && activeGeneration && (
                  <div
                    className="image-studio__quick-actions"
                    aria-label="Image actions"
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
                    <button type="button" title="Use as reference" aria-label="Use as reference" data-tooltip="Use as reference" aria-pressed={references.some((item) => item.generation_id === activeGeneration.id && Number(item.image_index || 0) === Number(activeImageIndex || 0))} className={references.some((item) => item.generation_id === activeGeneration.id && Number(item.image_index || 0) === Number(activeImageIndex || 0)) ? "is-active" : ""} onClick={() => addImageAsReference(activeImage)} disabled={activeImageExpired || !activeImage?.url}><ImagePlus size={15} /></button>
                    <button type="button" title="Edit image" aria-label="Edit image" data-tooltip="Edit image" aria-pressed={activeWorkspace === "EDIT" && selectedTool === "image-editing"} className={activeWorkspace === "EDIT" && selectedTool === "image-editing" ? "is-active" : ""} onClick={() => startImageFollowup("image-editing", "Make the requested changes while preserving the important subject identity and unaffected details.")} disabled={activeImageExpired || !activeImage?.url}><Pencil size={15} /></button>
                    <button type="button" title="Download image" aria-label="Download image" data-tooltip="Download image" onClick={() => downloadImage(activeImage)} disabled={activeImageExpired || !activeImage?.url}><Download size={15} /></button>
                    <button type="button" title="Animate in Video Studio" aria-label="Animate in Video Studio" data-tooltip="Animate in Video Studio" onClick={animateImageInVideo} disabled={activeImageExpired || !activeImage?.url || activeImage?.hosted_by !== "supabase"}><Film size={15} /></button>
                    <button type="button" title={outputRange && Number(outputRange.max) >= 2 ? "Create variations" : "Create variation"} aria-label="Create variation" data-tooltip={outputRange && Number(outputRange.max) >= 2 ? "Create variations" : "Create variation"} aria-pressed={activeWorkspace === "EDIT" && selectedTool === "image-to-image"} className={activeWorkspace === "EDIT" && selectedTool === "image-to-image" ? "is-active" : ""} onClick={() => {
                      startImageFollowup("image-to-image", "Create a visually distinct variation of this image while preserving the core subject and visual identity.");
                      if (outputRange && Number(outputRange.max) >= 2) setSettings((current) => ({ ...current, n: Math.max(2, Number(outputRange.min || 1)) }));
                    }} disabled={activeImageExpired || !activeImage?.url}><Images size={15} /></button>
                    <button type="button" title="Change style" aria-label="Change style" data-tooltip="Change style" aria-pressed={activeWorkspace === "EDIT" && selectedTool === "style-transfer"} className={activeWorkspace === "EDIT" && selectedTool === "style-transfer" ? "is-active" : ""} onClick={() => startImageFollowup("style-transfer", "Apply a new visual style while retaining the subject, composition and important details.")} disabled={activeImageExpired || !activeImage?.url}><Sparkles size={15} /></button>
                    <button type="button" title="Change background" aria-label="Change background" data-tooltip="Change background" aria-pressed={activeWorkspace === "EDIT" && selectedTool === "background"} className={activeWorkspace === "EDIT" && selectedTool === "background" ? "is-active" : ""} onClick={() => startImageFollowup("background", "Replace the background with a refined scene while preserving the subject, edge detail, scale and realistic contact shadows.")} disabled={activeImageExpired || !activeImage?.url}><ImageIcon size={15} /></button>
                    <button type="button" title="Improve lighting" aria-label="Improve lighting" data-tooltip="Improve lighting" aria-pressed={activeWorkspace === "EDIT" && selectedTool === "enhancer"} className={activeWorkspace === "EDIT" && selectedTool === "enhancer" ? "is-active" : ""} onClick={() => startImageFollowup("enhancer", "Improve lighting, clarity, tonal balance and fine detail without changing the subject identity.")} disabled={activeImageExpired || !activeImage?.url}><WandSparkles size={15} /></button>
                    <button type="button" title="Analyze image" aria-label="Analyze image" data-tooltip="Analyze image" aria-pressed={activeWorkspace === "ANALYZE" && selectedTool === "understanding"} className={activeWorkspace === "ANALYZE" && selectedTool === "understanding" ? "is-active" : ""} onClick={() => analyzeThisImage(activeImage)} disabled={activeImageExpired || !activeImage?.url}><Eye size={15} /></button>
                    {activeImage?.url && !activeImageExpired && <a href={activeImage.url} target="_blank" rel="noreferrer" referrerPolicy="no-referrer" title="Open image in new tab" aria-label="Open image in new tab"><ExternalLink size={15} /></a>}
                    {["completed", "completed_output_unavailable", "failed", "completed_settlement_pending"].includes(activeGeneration.status) &&
                      <button type="button" title="Remove from history" aria-label="Remove from history" className="is-danger" onClick={() => deleteGeneration(activeGeneration)}><Trash2 size={15} /></button>}
                  </div>
                )}

                  <div className="sum">
                    {canSubmit
                      ? <>{selectedModel && <span className="sc">{selectedModel.name}</span>}{isAnalyze && <span className="sc">{visionModels.find((item) => item.id === visionModelId)?.name || "Vision model"}</span>}{currentSettings.resolution && <span className="sc">{currentSettings.resolution}</span>}{currentSettings.aspect_ratio && <span className="sc">{currentSettings.aspect_ratio}</span>}{currentSettings.output_format && <span className="sc">{String(currentSettings.output_format).toUpperCase()}</span>}</>
                      : <span className="why">{loading ? "Loading verified models…" : isAnalyze && !references.length ? "Add an image to analyze." : !isAnalyze && selectedToolConfig?.requiresReference && !references.length ? "Add a reference image to continue." : !isAnalyze && !selectedModel ? "No verified image model is available." : !prompt.trim() && !isAnalyze ? "Describe the image you want to create." : "Choose valid settings to continue."}</span>}
                  </div>
                  <span className="cnt">{prompt.length}/{isAnalyze ? 3000 : 4000}</span>
                  <button type="button" className="gen" onClick={isAnalyze ? runAnalysis : createImage} disabled={!canSubmit}>
                    {submitting ? <Loader2 size={14} className="animate-spin" /> : isAnalyze ? <Eye size={14} /> : <Sparkles size={14} />}
                    {submitting ? (isAnalyze ? "Analyzing…" : "Generating…") : isAnalyze ? "Analyze image" : "Generate image"}
                  </button>
                </div>
                {pendingRequestId && <p className="hint">A previous submission is uncertain. Check history and reconcile before generating again.</p>}
                {analysisPendingId && <p className="hint">Analysis submission is uncertain. <button type="button" className="underline" onClick={checkAnalysisRequest}>Check analysis status</button></p>}
              </div>
            </div>
            </StudioPromptBar>

          </section>

          <aside className="card side" data-component="SettingsPanel">
            <div className="tabs" role="tablist" aria-label="Image settings and library">
              <button type="button" role="tab" aria-selected={settingsTab === "settings"} className={settingsTab === "settings" ? "on" : ""} onClick={() => openInspector("main")}>Settings</button>
              <button type="button" role="tab" aria-selected={settingsTab === "library"} className={settingsTab === "library" ? "on" : ""} disabled={referenceBusy} onClick={() => setSettingsTab("library")}>Library</button>
            </div>
            <div ref={inspectorScroll} className="sb" data-studio-inspector={settingsTab==="settings"?inspector:"history"}>
              {settingsTab === "settings" && (isAnalyze ? visionLoading : loading) ? <StudioSettingsSkeleton /> : settingsTab === "settings" ? <>
                <StudioInspectorNav value={inspector} onChange={openInspector} options={inspectorOptions} headingOnly/>
                {inspector==="save-element"&&elementSource&&<ElementSaveForm key={elementSource.url} defaultName={selectedTool==="character"?"My character":""} lockType={selectedTool==="character"} getSource={()=>fetchCreativeMedia(elementSource.url,elementSource.name,"image")} onCancel={()=>{setElementSource(null);openInspector("main");}} onSaved={()=>{setElementSource(null);openInspector("main");toast.success("Saved to your private Elements.");}}/>}
                {inspector==="characters"&&<StudioCharacterGallery busy={referenceBusy||submitting} canAttach={!loading&&!loadingEndpoints&&effectiveMaxReferences>references.length} unavailableReason={references.length>=effectiveMaxReferences&&references.length?"Remove a reference to make room for a character.":"Choose a model that accepts image references."} onAttach={attachLibraryReference} getCurrentSource={activeImage?.url&&!activeImageExpired&&["image/png","image/jpeg","image/webp"].includes(activeImage?.media_type)?()=>fetchCreativeMedia(activeImage.url,"Character portrait","image"):null}/>}
                {inspector==="references"&&<div className="si-reference-panel"><StudioMediaPicker kind="image" onBack={()=>openInspector("main")} onSelect={attachLibraryReference} busy={referenceBusy} actionLabel="Use as reference" referencesOnly/></div>}
                <section className="sec" data-sec="model">
                  <div className="lab">Model <span>{isAnalyze ? (visionLoading ? "Loading…" : visionModels.length + " via OpenRouter") : availableImageModels.length + " via OpenRouter"}</span></div>
                  {!isAnalyze
                    ? <ModelPicker kind="image" models={availableImageModels} value={modelId} onChange={setModelId} disabled={loading || loadingEndpoints} loading={loading} error={modelsError} onRetry={() => loadModels().catch((error) => toast.error(error.message || "Could not reload image models."))} preferAbove />
                    : <ModelPicker kind="image" models={visionModels} value={visionModelId} onChange={setVisionModelId} disabled={visionLoading || !visionModels.length} loading={visionLoading} error={visionError} onRetry={loadVisionModels} preferAbove />}
                  {isAnalyze&&visionLoaded&&!visionLoading&&!visionModels.length&&<div className="scc-model-empty"><span>{visionError?"Analysis models could not load.":"No compatible analysis model is available."}</span><button type="button" className="scc-add" onClick={loadVisionModels}>Refresh models</button></div>}
                </section>

                {!isAnalyze && <section className="sec" data-sec="output-settings">
                  <div className="lab">Output settings <HelpTip text="Only settings supported by your selected model are shown."/></div>
                  <div className="image-studio__controls">
                    {enumValues(supported, "aspect_ratio").length > 0 && <div className="image-control image-control--aspect"><span>Aspect ratio</span><div className="image-studio__aspect-ratios" role="group" aria-label="Image aspect ratio">
                      {enumValues(supported, "aspect_ratio").map((ratio) => {
                        const shape = aspectRatioShape(ratio);
                        const selectedRatio = enumValues(supported, "aspect_ratio").includes(settings.aspect_ratio) ? settings.aspect_ratio : enumValues(supported, "aspect_ratio")[0];
                        return <button key={ratio} type="button" className={"image-studio__ratio-option " + (selectedRatio === ratio ? "on" : "")} aria-pressed={selectedRatio === ratio} onClick={() => updateSetting("aspect_ratio", ratio)}><i style={{ width: shape[0], height: shape[1] }} />{ratio}</button>;
                      })}
                    </div></div>}
                    {renderEnum("resolution", "Resolution")}
                    {renderEnum("quality", "Quality")}
                    {renderEnum("output_format", "Output format")}
                    {renderEnum("background", "Background")}
                    {outputRange && <label className="image-control"><span>Variations</span><select className="fld" value={settings.n || outputRange.min || 1} onChange={(event) => updateSetting("n", Number(event.target.value))}>
                      {Array.from({ length: Math.max(1, Math.min(10, Number(outputRange.max) - Number(outputRange.min) + 1)) }, (_, index) => Number(outputRange.min || 1) + index).map((value) => <option key={value} value={value}>{value}</option>)}
                    </select></label>}
                    {supported.size?.type === "boolean" && <label className="image-control"><span>Custom size</span><input className="fld" value={settings.size || ""} onChange={(event) => updateSetting("size", event.target.value)} placeholder="e.g. 2048x2048" /></label>}
                  </div>
                </section>}
                {!isAnalyze && (seedSupported||compressionRange&&["jpeg","webp"].includes(String(settings.output_format||"").toLowerCase())||supportsGif&&gifEnabled) && <details open={inspector==="advanced"} className="sec studio-advanced-settings" data-sec="additional-settings"><summary className="lab">Advanced <span>Optional</span></summary>
                  <div className="studio-advanced-body">
                    {seedSupported && <label className="image-control"><span>Seed (optional)</span><input className="fld" type="number" min="0" value={settings.seed || ""} onChange={(event) => updateSetting("seed", event.target.value)} placeholder="Random" /></label>}
                    {compressionRange && ["jpeg", "webp"].includes(String(settings.output_format || "").toLowerCase()) && <label className="image-control"><span>Output compression · {settings.output_compression ?? 90}</span><input type="range" min={compressionRange.min} max={compressionRange.max} value={settings.output_compression ?? 90} onChange={(event) => updateSetting("output_compression", Number(event.target.value))} /> </label>}
                    {supportsGif && gifEnabled && <label className="image-control"><span>Animation frames</span><input className="fld" type="number" min="2" max="64" value={settings.frame_count || 8} onChange={(event) => updateSetting("frame_count", Math.max(2, Math.min(64, Number(event.target.value) || 2)))} /></label>}
                    {supportsGif && gifEnabled && <label className="image-control"><span>Frame duration (ms)</span><input className="fld" type="number" min="20" max="2000" value={settings.frame_duration_ms || 500} onChange={(event) => updateSetting("frame_duration_ms", Math.max(20, Math.min(2000, Number(event.target.value) || 20)))} /></label>}
                    {/* Provider routing and data-policy controls intentionally stay on automatic defaults in Image Studio. */}
                  </div>
                </details>}
                <StudioInspectorNav value={inspector} onChange={openInspector} options={inspectorOptions} linksOnly/>
              </> : <>
                <div className="lh"><b>Your images</b><span>{generations.length} saved</span></div>
                {loading && <div className="empty2">Loading your library…</div>}
                {!loading && historyError && <div className="empty2">{historyError}</div>}
                {!loading && generations.length === 0 && <div className="empty2"><b>Nothing here yet</b>Everything you create appears here for 24 hours.</div>}
                <div className="hg">{generations.map((item) => {
                  const image = item.images?.[0];
                  const expired = Boolean(item.status === "expired" || image?.output_expired === true || (image?.expires_at && Date.parse(image.expires_at) <= now));
                  const imageAvailable = Boolean(image?.url && !expired);
                  const canUseAsReference = imageAvailable && image?.hosted_by === "supabase";
                  return <article key={item.id} className={"history-tile " + (activeId === item.id ? "on" : "")}>
                    <button type="button" className="history-tile__select" onClick={() => { setActiveId(item.id); setActiveImageIndex(0); setComposerExpanded(false); setExpiredOutput(expired ? item : null); }} title={item.prompt || item.model}>
                      <span className="history-tile__image">
                        {imageAvailable ? <img src={image.url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="history-tile__icon"><ImageIcon size={18} /></span>}
                      </span>
                      <b>{item.prompt || "Untitled image"}</b><small>{item.created_at ? new Date(item.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "Saved image"}</small><em>{expired ? "Expired" : statusLabels[item.status] || item.status}</em>
                    </button>
                    <div className="history-tile__actions" aria-label="Library image actions">
                      <button type="button" title="Use as reference" aria-label="Use as reference" disabled={!canUseAsReference}
                        onClick={() => addImageAsReference(image, item, 0)}><ImagePlus size={13} /></button>
                      <button type="button" title="Download image" aria-label="Download image" disabled={!imageAvailable}
                        onClick={() => downloadImage(image)}><Download size={13} /></button>
                      <button type="button" title="Delete from library" aria-label="Delete from library"
                        onClick={() => deleteGeneration(item)}><Trash2 size={13} /></button>
                    </div>
                  </article>;
                })}</div>
              </>}
            </div>
            <div className="costbox">
              <div><small className="si-cost-label">{isAnalyze ? "Analysis cost" : "Image cost"} <HelpTip text={isAnalyze?"Charged by actual token usage.":"Final charge reflects provider usage."}/></small><b><Sparkles size={14} />Usage-based<em>credits</em></b></div>
            </div>
            <div className="note"><Clock3 size={14} /><span>Outputs expire in 24 hours</span><HelpTip text="Generated outputs are kept privately for 24 hours, then deleted."/></div>
          </aside>
        </div>


      </div>

      {editorIntent && <StudioEditorLauncher aiWorkspace={editorImageControls} selectedAIAction={editorAiToolId} onAIPromptChange={setPrompt} onResultOpen={()=>{setEditorAiToolId(null);setEditorAiJobId(null);}} kind="image" intent={editorIntent} suspended={editorSuspended} onResume={()=>setEditorSuspended(false)} generatedResult={editorImageResult} onAIEdit={editWithAI} aiTools={[TOOL_CATALOG.CREATE[0],...TOOL_CATALOG.EDIT].map(t=>({...t,available:t.requiresReference?models.some(m=>m.supported_parameters?.input_references?.type==="range"):models.length>0}))} current={activeImage?.url&&!activeImageExpired?{url:activeImage.url,name:activeGeneration?.prompt||"Generated image"}:null} onClose={()=>{setEditorSuspended(false);setEditorIntent(null);setEditorAiToolId(null);setEditorAiJobId(null);}} onSaved={()=>{setEditorSuspended(false);setEditorIntent(null);setEditorAiToolId(null);setEditorAiJobId(null);toast.success("Saved a new private creative project.");}} onLibrary={()=>navigate("/library?"+new URLSearchParams({media:"image",...(editorIntent.edit?{edit:editorIntent.edit}:{}),...(editorIntent.template?{template:editorIntent.template}:{})}).toString())}/>}
    </div>
  );
}
