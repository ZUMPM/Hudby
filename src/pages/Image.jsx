import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle, ChevronDown, Download, Image as ImageIcon,
  ImagePlus, Images, Loader2, Plus, SlidersHorizontal,
  Sparkles, Trash2, Upload, WandSparkles, X, Clock3, ExternalLink, Eye, Pencil, Film,
  UserRound, Package, PenTool, Smile, Palette, Paintbrush, Expand, Layers, SwatchBook, FileText, ScanSearch,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
import ModelPicker from "@/components/hudby/ModelPicker";
import TemporaryOutputNotice from "@/components/hudby/TemporaryOutputNotice";
import "./Image.css";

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

const IMAGE_TOOL_ICONS = {
  "text-to-image": ImageIcon, portrait: UserRound, "product-photography": Package, logo: PenTool, character: Smile, art: Palette,
  "image-to-image": Images, "image-editing": WandSparkles, inpainting: Paintbrush, outpainting: Expand, background: Layers,
  enhancer: Sparkles, "style-transfer": SwatchBook, understanding: Eye, description: FileText, ocr: ScanSearch, analyzer: ScanSearch,
};

const TOOL_CATALOG = {
  CREATE: [
    { id: "text-to-image", label: "Text to Image", description: "Create images from a text prompt." },
    { id: "portrait", label: "AI Portrait Generator", description: "Portraits shaped by light, lens and expression." },
    { id: "product-photography", label: "AI Product Photography", description: "Commercial product scenes and studio imagery." },
    { id: "logo", label: "AI Logo Generator", description: "Explore brand marks and logo concepts." },
    { id: "character", label: "AI Character Generator", description: "Build character concepts and turnarounds." },
    { id: "art", label: "AI Art Generator", description: "Create illustration and concept art." },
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
  const [models, setModels] = useState([]);
  const [modelId, setModelId] = useState("");
  const [endpoints, setEndpoints] = useState([]);
  const [providerSlug, setProviderSlug] = useState("");
  const [generations, setGenerations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [prompt, setPrompt] = useState("");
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
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showReferences, setShowReferences] = useState(true);
  const [settingsTab, setSettingsTab] = useState("set");
  const [toolSearch, setToolSearch] = useState("");
  const [activeWorkspace, setActiveWorkspace] = useState("CREATE");
  const [selectedTool, setSelectedTool] = useState("text-to-image");
  const [visionModels, setVisionModels] = useState([]);
  const [visionModelId, setVisionModelId] = useState("");
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionLoaded, setVisionLoaded] = useState(false);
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
      setActiveId((current) => current && items.some((item) => item.id === current) ? current : items[0]?.id || null);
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
    setVisionLoading(true);
    try {
      const data = await invokeImage({ action: "vision_models" });
      const available = data.models || [];
      setVisionModels(available);
      setVisionModelId((current) => current && available.some((item) => item.id === current) ? current : available[0]?.id || "");
    } catch (error) {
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

  const updateSetting = (key, value) => setSettings((current) => ({ ...current, [key]: value }));

  const onSelectReferences = async (event) => {
    const files = Array.from(event.target.files || []);
    const room = Math.max(0, effectiveMaxReferences - references.length);
    const selected = files.slice(0, room);
    if (!selected.length) {
      event.target.value = "";
      return;
    }
    const existingBytes = references.reduce((sum, item) => sum + Number(item.file?.size || 0), 0) + Number(markupReference?.file?.size || 0);
    if (
      selected.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) ||
      existingBytes + selected.reduce((sum, file) => sum + file.size, 0) > maxInlineImageBytes
    ) {
      toast.error(`Use PNG, JPG or WebP images, up to 5 MB each and ${maxInlineImageLabel} MB combined for this routing option. Files stay in browser memory.`);
      event.target.value = "";
      return;
    }
    const added = selected.map((file) => {
      const preview_url = URL.createObjectURL(file);
      previewUrlsRef.current.push(preview_url);
      return { file, name: file.name, type: file.type, preview_url };
    });
    setReferences((current) => [...current, ...added]);
    event.target.value = "";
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
      const finalPrompt = guidance && !isAnalyze ? guidance + "\n\nUser direction: " + prompt.trim() : prompt.trim();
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
    replaceReferences([{
      generation_id: activeGeneration.id,
      image_index: activeImageIndex,
      name: "Selected generated image",
      type: image.media_type || "image/*",
      preview_url: image.url,
    }]);
    setAnalysisResult(null);
    setActiveWorkspace("ANALYZE");
    setSelectedTool("understanding");
    setShowReferences(true);
  };

  const startImageFollowup = (tool, nextPrompt) => {
    if (!activeImage?.url || !activeGeneration?.id || activeImageExpired) return;
    replaceReferences([{
      generation_id: activeGeneration.id,
      image_index: activeImageIndex,
      name: "Selected generated image",
      type: activeImage.media_type || "image/*",
      preview_url: activeImage.url,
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
  const allowedPassthrough = selectedEndpoint?.allowed_passthrough_parameters || [];

  return (
    <div className="image-studio image-studio--reference h-full min-h-0 flex flex-col" data-workspace={activeWorkspace.toLowerCase()} data-tool-id={selectedTool}>
      <div className="image-studio__workspaces">
        <div className="image-studio__workspace-heading">
          <div>
            <div className="text-sm font-semibold hudby-text-bright">Image Studio</div>
            <div className="text-[10px] hudby-muted">Create, edit and understand images in one workspace</div>
          </div>
          <div className="image-studio__workspace-tabs" role="tablist" aria-label="Image workspaces">
            {["CREATE", "EDIT", "ANALYZE"].map((workspace) => (
              <button key={workspace} type="button" role="tab" aria-selected={activeWorkspace === workspace}
                className={activeWorkspace === workspace ? "image-studio__workspace-tab is-active" : "image-studio__workspace-tab"}
                onClick={() => {
                  setActiveWorkspace(workspace);
                  setSelectedTool(TOOL_CATALOG[workspace][0].id);
                  if (workspace === "ANALYZE") replaceReferences(references.slice(0, 1));
                  setAnalysisResult(null);
                  setToolSearch("");
                }}>
                {workspace === "CREATE" ? <Sparkles size={13} /> : workspace === "EDIT" ? <Pencil size={13} /> : <Eye size={13} />}
                {workspace}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="image-studio__layout image-studio__reference-layout">
        <nav className="image-studio__tools card" aria-label="Image tools">
          <label className="image-studio__tool-search">
            <ScanSearch size={14} />
            <input value={toolSearch} onChange={(event) => setToolSearch(event.target.value)} placeholder={`Search ${workspaceTools.length} tools…`} aria-label="Search image tools" />
          </label>
          <div className="image-studio__tool-list">
            <div className="image-studio__tool-group">
              <span>{activeWorkspace === "CREATE" ? "CREATE" : activeWorkspace === "EDIT" ? "EDIT" : "ANALYZE"}</span>
              <span>{workspaceTools.length}</span>
            </div>
            {workspaceTools.filter((tool) => !toolSearch.trim() || (tool.label + " " + tool.description).toLowerCase().includes(toolSearch.trim().toLowerCase())).map((tool) => {
              const ToolIcon = IMAGE_TOOL_ICONS[tool.id] || ImageIcon;
              return (
                <button key={tool.id} type="button" aria-pressed={selectedTool === tool.id}
                  className={selectedTool === tool.id ? "image-studio__tool-item is-active" : "image-studio__tool-item"}
                  onClick={() => {
                    setSelectedTool(tool.id);
                    setAnalysisResult(null);
                    if (tool.id === "logo") {
                      const vectorModel = availableImageModels.find((item) =>
                        item.supported_parameters?.output_format?.type === "enum" &&
                        item.supported_parameters.output_format.values?.includes("svg")
                      );
                      if (vectorModel) setModelId(vectorModel.id);
                    }
                  }}>
                  <span className="image-studio__tool-icon"><ToolIcon size={15} strokeWidth={1.8} /></span>
                  <span className="image-studio__tool-copy"><strong>{tool.label}</strong><small>{tool.description}</small></span>
                </button>
              );
            })}
            {workspaceTools.filter((tool) => !toolSearch.trim() || (tool.label + " " + tool.description).toLowerCase().includes(toolSearch.trim().toLowerCase())).length === 0 &&
              <div className="image-studio__tool-empty">No tools match your search.</div>}
            {activeWorkspace === "CREATE" && selectedTool === "logo" && (
              <p className="image-studio__capability-note">
                {availableImageModels.some((item) => item.supported_parameters?.output_format?.type === "enum" && item.supported_parameters.output_format.values?.includes("svg"))
                  ? "Vector-capable models are prioritized. SVG output is shown only when the selected endpoint supports it."
                  : "No discovered image model currently advertises SVG output; available raster formats remain usable."}
              </p>
            )}
          </div>
        </nav>

        <section className="image-studio__workspace card">
          <div className="image-studio__canvas-header">
            <span className="image-studio__canvas-icon">{isAnalyze ? <Eye size={17} /> : activeWorkspace === "EDIT" ? <Pencil size={17} /> : <WandSparkles size={17} />}</span>
            <div className="min-w-0">
              <h2>{selectedToolConfig?.label || "Image Studio"}</h2>
              <p>{selectedToolConfig?.description || "Create, edit and understand images."}</p>
            </div>
            <span className="image-studio__canvas-spacer" />
            {activeGeneration && <span className="image-studio__status">{activeImageExpired ? "Output expired" : statusLabels[activeGeneration.status] || activeGeneration.status}</span>}
          </div>
          <div className="image-studio__steps" aria-label="Image workflow">
            <div className="image-studio__step is-complete"><span>1</span><b>Choose a tool</b></div>
            <div className="image-studio__step is-current"><span>2</span><b>Configure</b></div>
            <div className="image-studio__step"><span>3</span><b>Create</b></div>
          </div>
          <div className="image-studio__stage">
          {activeGeneration && <span className="image-studio__status image-studio__floating-status">{activeImageExpired ? "Output expired" : statusLabels[activeGeneration.status] || activeGeneration.status}</span>}
          <div className="image-studio__canvas hudby-scroll min-h-0 flex-1 overflow-auto">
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
                  <button type="button" onClick={() => { setPrompt(analysisResult.result || ""); setActiveWorkspace("CREATE"); setSelectedTool("text-to-image"); }}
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
                <div className="image-studio__result-meta">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium hudby-text-bright">{activeGeneration?.actual_model || activeGeneration?.model}</div>
                    <p className="mt-1 line-clamp-2 text-[10px] hudby-muted">{activeGeneration?.prompt}</p>
                    <p className="mt-1 text-[9px] hudby-muted">{activeGeneration?.settings?.tool || "Text to Image"} · {new Date(activeGeneration?.created_at).toLocaleString()}</p>
                  </div>
                  <div className="image-studio__result-actions shrink-0">
                    <button type="button" onClick={() => addImageAsReference(activeImage)} disabled={activeImageExpired || !activeImage?.url}
                      className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><ImagePlus size={12} /> Use as reference</button>
                    <button type="button" onClick={() => startImageFollowup("image-editing", "Make the requested changes while preserving the important subject identity and unaffected details.")}
                      disabled={activeImageExpired || !activeImage?.url} className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Pencil size={12} /> Edit image</button>
                    <button type="button" onClick={animateImageInVideo}
                      disabled={activeImageExpired || !activeImage?.url || activeImage?.hosted_by !== "supabase"}
                      title="Send this private HUDBY image to Video Studio as a temporary reference"
                      className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Film size={12} /> Animate in Video</button>
                    <button type="button" onClick={() => {
                      startImageFollowup("image-to-image", "Create a visually distinct variation of this image while preserving the core subject and visual identity.");
                      if (outputRange && Number(outputRange.max) >= 2) {
                        setSettings((current) => ({ ...current, n: Math.max(2, Number(outputRange.min || 1)) }));
                      }
                    }} disabled={activeImageExpired || !activeImage?.url}
                      className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Images size={12} /> {outputRange && Number(outputRange.max) >= 2 ? "Create variations" : "Create variation"}</button>
                    <button type="button" onClick={() => startImageFollowup("style-transfer", "Apply a new visual style while retaining the subject, composition and important details.")}
                      disabled={activeImageExpired || !activeImage?.url} className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Sparkles size={12} /> Change style</button>
                    <button type="button" onClick={() => startImageFollowup("background", "Replace the background with a refined scene while preserving the subject, edge detail, scale and realistic contact shadows.")}
                      disabled={activeImageExpired || !activeImage?.url} className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><ImageIcon size={12} /> Change background</button>
                    <button type="button" onClick={() => startImageFollowup("enhancer", "Improve lighting, clarity, tonal balance and fine detail without changing the subject identity.")}
                      disabled={activeImageExpired || !activeImage?.url} className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><WandSparkles size={12} /> Improve lighting</button>
                    <button type="button" onClick={() => analyzeThisImage(activeImage)} disabled={activeImageExpired || !activeImage?.url}
                      className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Eye size={12} /> Analyze</button>
                    {activeImage?.url && !activeImageExpired && <a href={activeImage.url} target="_blank" rel="noreferrer" referrerPolicy="no-referrer" className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><ExternalLink size={12} /> Open image</a>}
                    <button type="button" onClick={() => downloadImage(activeImage)} disabled={activeImageExpired || !activeImage?.url}
                      className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Download size={12} /> Download</button>
                    {activeGeneration && (["completed", "completed_output_unavailable", "failed", "completed_settlement_pending"].includes(activeGeneration.status)) &&
                      <button type="button" onClick={() => deleteGeneration(activeGeneration)} className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Trash2 size={12} /> Remove</button>}
                  </div>
                </div>
                {activeImage?.expires_at && (
                  <TemporaryOutputNotice
                    expiresAt={activeImage.expires_at}
                    isBillingPending={activeGeneration?.status === "completed_settlement_pending"}
                    isProviderHosted={activeImage.hosted_by !== "supabase"}
                    onExpired={() => setNow(Date.now())}
                  />
                )}
                {activeImage?.url && activeImage?.hosted_by === "openrouter" && !activeImage?.expires_at && (
                  <div className="image-studio__notice"><Clock3 size={14} /><span>This older image does not have a recorded expiry. Download it while it remains available.</span></div>
                )}
                {activeGeneration?.status === "completed_settlement_pending" && (
                  <div className="image-studio__notice">
                    <AlertCircle size={14} />
                    <span className="flex-1">Your image is ready, but final billing reconciliation is pending. Reserved credits remain held.</span>
                    <button type="button" onClick={() => reconcileGeneration(activeGeneration)} className="underline">Check billing</button>
                  </div>
                )}
                {activeGeneration?.status === "submission_unknown" && (
                  <div className="image-studio__notice">
                    <AlertCircle size={14} /><span className="flex-1">The provider submission outcome is uncertain. HUDBY will not submit a duplicate automatically.</span>
                    <button type="button" onClick={() => reconcileGeneration(activeGeneration)} className="underline">Check status</button>
                  </div>
                )}
                {activeGeneration?.status === "completed" && activeGeneration.error_message && (
                  <div className="image-studio__notice"><AlertCircle size={14} /><span>{activeGeneration.error_message}</span></div>
                )}
                {activeGeneration?.status === "completed_output_unavailable" && activeGeneration.error_message && (
                  <div className="image-studio__error">{activeGeneration.error_message}</div>
                )}
                {activeGeneration?.status === "failed" && activeGeneration.error_message && (
                  <div className="image-studio__error">{activeGeneration.error_message}</div>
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
            ) : (
              <div className="image-studio__welcome">
                <div className="image-studio__welcome-mark">{isAnalyze ? <Eye size={29} /> : <WandSparkles size={29} />}</div>
                <div className="max-w-md text-center">
                  <h2 className="hudby-text-bright text-lg font-semibold">{isAnalyze ? "Understand what you see" : activeWorkspace === "EDIT" ? "Refine an existing image" : "Bring your ideas to life"}</h2>
                  <p className="hudby-muted mt-2 text-xs leading-relaxed">{isAnalyze ? "Add an image, choose an analysis workflow and ask a question. Analysis uses a separately billed vision model." : activeWorkspace === "EDIT" ? "Add a reference image and describe the changes you want. Editing capabilities depend on the selected model." : "Choose an image model, describe what you want to create, and fine-tune the result with professional controls."}</p>
                </div>
                <div className="image-studio__welcome-hints">
                  {isAnalyze ? <><span>Image understanding</span><span>OCR</span><span>Composition</span><span>Visual details</span></> : <><span>Text to image</span><span>Reference editing</span><span>High resolution</span><span>Multiple variations</span></>}
                </div>
              </div>
            )}
          </div>

          </div>
          <div className="image-studio__composer">
          {activeWorkspace !== "EDIT" && (
            <section className="image-studio__setup-section image-studio__prompt-section">
          <div className="image-studio__section-heading"><span>03</span><div><strong>{isAnalyze ? "Ask about your image" : "Describe your image"}</strong><small>{isAnalyze ? "Ask a focused question or leave blank for a general visual analysis" : "Set the subject, composition and visual direction"}</small></div></div>
          <label className="image-control-label mt-2">{isAnalyze ? (selectedTool === "understanding" ? "QUESTION ABOUT THE IMAGE" : "OPTIONAL FOCUS") : "PROMPT"}</label>
          <textarea aria-label={isAnalyze ? "Question about the image" : "Image prompt"} value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={isAnalyze ? 3000 : 4000}
            placeholder={isAnalyze ? "Ask a question about the image, or leave blank for a general analysis…" : "Describe the subject, composition, camera, lighting, materials, mood and visual style…"}
            className="image-studio__prompt" />
          <div className="mt-1 flex justify-between text-[9px] hudby-muted">
            <span>{isAnalyze ? "Vision analysis uses actual token usage for billing." : "Prompt assistance is local and never submits or charges a request."}</span>
            <span>{prompt.length}/{isAnalyze ? 3000 : 4000}</span>
          </div>
          {!isAnalyze && (
            <div className="image-studio__prompt-tools">
              <button type="button" onClick={() => improvePrompt("detail")} className="image-studio__prompt-improve"><WandSparkles size={12} /> Improve prompt</button>
              {[
                ["detail", "Expand details"],
                ["photorealistic", "Photorealistic"],
                ["cinematic", "Cinematic lighting"],
                ["composition", "Better composition"],
                ["product", "Product photography"],
                ["portrait", "Portrait"],
                ["logo", "Logo"],
                ["concept", "Concept art"],
              ].map(([key, label]) => <button type="button" key={key} onClick={() => improvePrompt(key)} className="image-studio__prompt-chip">{label}</button>)}
            </div>
          )}
            </section>
          )}
          <section className="image-studio__setup-section image-studio__reference-section">
          <div className="image-studio__section-heading"><span>{activeWorkspace === "EDIT" ? "03" : "04"}</span><div><strong>Bring in your images</strong><small>{isAnalyze ? "Choose the image to inspect" : activeWorkspace === "EDIT" ? "Add the source image or supporting references" : "Add optional visual references to guide the result"}</small></div></div>
          <div className="mt-2">
            <button type="button" onClick={() => setShowReferences((value) => !value)} className="flex w-full items-center justify-between text-left">
              <span className="flex items-center gap-2 text-xs font-semibold hudby-text-bright"><ImagePlus size={14} /> {isAnalyze ? "Image to analyze" : activeWorkspace === "EDIT" ? (selectedTool === "image-to-image" ? "Source image" : "Image input") : "Reference images"} <span className="hudby-muted font-normal">({references.length}/{effectiveMaxReferences})</span></span>
              <ChevronDown size={14} className={showReferences ? "rotate-180 transition-transform" : "transition-transform"} />
            </button>
            {showReferences && (
              <div className="mt-2">
                {(isAnalyze || maxReferences > 0) ? (
                  <>
                    <button type="button" disabled={references.length >= effectiveMaxReferences || (!isAnalyze && loadingEndpoints)} onClick={() => fileRef.current?.click()}
                      className="image-studio__upload">
                      <Upload size={16} /><span className="text-[11px] font-medium">{isAnalyze ? "Upload image to analyze" : activeWorkspace === "EDIT" ? (selectedTool === "image-to-image" ? "Upload source image" : "Upload image to edit") : "Upload reference images"}</span>
                      <span className="text-[9px] hudby-muted">{activeWorkspace === "EDIT" ? "PNG, JPG or WebP · 5 MB each · 8 MB combined · source for this tool" : "PNG, JPG or WebP · 5 MB each · 8 MB combined"}</span>
                    </button>
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple={!isAnalyze} onChange={onSelectReferences} className="hidden" />
                    {references.length > 0 && <div className="image-studio__reference-grid">
                      {references.map((item, index) => (
                        <div key={item.preview_url || item.name + index} className="image-studio__reference">
                          <img src={item.preview_url} alt={item.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                          <button type="button" title="Remove reference" onClick={() => removeReference(item)}><X size={12} /></button>
                          <span>{item.name}</span>
                        </div>
                      ))}
                    </div>}
                    {!isAnalyze && supportsMarkup && selectedTool === "inpainting" && (
                      <div className="image-studio__markup">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-medium hudby-text-bright">Markup overlay</span>
                          <span className="text-[9px] hudby-muted">Transparent PNG · edit guidance</span>
                        </div>
                        {markupReference ? (
                          <div className="image-studio__markup-preview">
                            <img src={markupReference.preview_url} alt="Markup overlay preview" />
                            <span className="min-w-0 flex-1 truncate text-[9px] hudby-muted">{markupReference.name}</span>
                            <button type="button" onClick={removeMarkup} title="Remove markup"><X size={12} /></button>
                          </div>
                        ) : (
                          <button type="button" className="image-studio__markup-upload" disabled={!references.length} onClick={() => markupFileRef.current?.click()}>
                            <Upload size={13} /> Upload transparent PNG overlay
                          </button>
                        )}
                        <input ref={markupFileRef} type="file" accept="image/png" onChange={onSelectMarkup} className="hidden" />
                        <p className="text-[9px] hudby-muted">Use a transparent PNG with dimensions matching the reference. This is markup-guided editing, not a dedicated inpainting endpoint.</p>
                      </div>
                    )}
                    {markupReference && (!supportsMarkup || isAnalyze) && (
                      <div className="image-studio__notice">
                        <AlertCircle size={13} /><span className="flex-1">The selected workflow or model does not support markup overlays.</span>
                        <button type="button" onClick={removeMarkup} className="underline">Remove</button>
                      </div>
                    )}
                    {!isAnalyze && minReferences > 0 && <p className="mt-2 text-[9px] hudby-muted">This model requires at least {minReferences} reference image(s).</p>}
                    {isAnalyze && <p className="mt-2 text-[9px] hudby-muted">The image is processed in request memory only. HUDBY does not upload or retain a copy.</p>}
                  </>
                ) : <p className="mt-2 rounded-lg bg-[rgba(var(--hudby-border-rgb),0.12)] p-3 text-[10px] hudby-muted">This model does not advertise reference-image input. Choose a model with verified reference support to use editing tools.</p>}
              </div>
            )}
          </div>
          </section>

          {activeWorkspace === "EDIT" && (
            <section className="image-studio__setup-section image-studio__edit-prompt">
              <div className="image-studio__section-heading"><span>04</span><div><strong>Describe the edit</strong><small>Tell the model what to change and what to preserve</small></div></div>
              <label className="image-control-label mt-4">EDIT INSTRUCTIONS</label>
              <textarea aria-label="Image edit instructions" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000}
                placeholder={selectedTool === "image-to-image"
                  ? "Describe the new composition or variation you want, and what should stay consistent…"
                  : "Describe exactly what you want changed. Mention what should remain untouched…"}
                className="image-studio__prompt" />
              <div className="mt-1 flex justify-between text-[9px] hudby-muted">
                <span>Your source image is used as the visual reference.</span>
                <span>{prompt.length}/4000</span>
              </div>
              <div className="image-studio__prompt-tools">
                <button type="button" onClick={() => improvePrompt("detail")} className="image-studio__prompt-improve"><WandSparkles size={12} /> Improve prompt</button>
                {[
                  ["detail", "Expand details"],
                  ["photorealistic", "Photorealistic"],
                  ["cinematic", "Cinematic lighting"],
                  ["composition", "Better composition"],
                  ["product", "Product photography"],
                  ["portrait", "Portrait"],
                  ["concept", "Concept art"],
                ].map(([key, label]) => <button type="button" key={key} onClick={() => improvePrompt(key)} className="image-studio__prompt-chip">{label}</button>)}
              </div>
            </section>
          )}

          <div className="image-studio__composer-footer mt-auto pt-4">
            <button type="button" onClick={isAnalyze ? runAnalysis : createImage}
              disabled={submitting || (isAnalyze
                ? (!visionModelId || !references.length || visionLoading || analysisPendingId)
                : (loading || loadingEndpoints || !selectedModel || !selectedEndpoint || !prompt.trim() ||
                  references.length < minReferences || references.length > maxReferences ||
                  (selectedToolConfig?.requiresReference && !references.length) ||
                  (markupReference && (!supportsMarkup || references.length === 0)) || !!pendingRequestId))}
              className="image-studio__generate hudby-glass-btn mt-3">
              {submitting ? <Loader2 size={16} className="animate-spin" /> : isAnalyze ? <Eye size={16} /> : <Sparkles size={16} />}
              {submitting ? (isAnalyze ? "Analyzing image…" : "Generating image…") : isAnalyze ? "Analyze image" : "Generate image"}
            </button>
            <p className="mt-2 text-center text-[9px] hudby-muted">
              {isAnalyze ? "Vision analysis is billed separately using actual token usage." : "Powered by OpenRouter · Final image charge uses actual provider usage."}
            </p>
            {pendingRequestId && <p className="mt-2 text-center text-[9px] text-amber-500">A previous submission is uncertain. Refresh history and reconcile before generating again.</p>}
            {analysisPendingId && (
              <div className="mt-2 text-center">
                <p className="text-[9px] text-amber-500">Analysis submission is uncertain. It will not be automatically resubmitted.</p>
                <button type="button" onClick={checkAnalysisRequest} className="mt-2 text-[10px] underline hudby-muted">Check analysis status</button>
              </div>
            )}
          </div>

          </div>
        </section>

        <aside className="image-studio__side card">
          <div className="image-studio__side-tabs" role="tablist" aria-label="Image settings and library">
            <button type="button" role="tab" aria-selected={settingsTab === "set"} className={settingsTab === "set" ? "is-active" : ""} onClick={() => setSettingsTab("set")}>Settings</button>
            <button type="button" role="tab" aria-selected={settingsTab === "lib"} className={settingsTab === "lib" ? "is-active" : ""} onClick={() => setSettingsTab("lib")}>Library <span>{generations.length}</span></button>
          </div>
          <div className="image-studio__side-content">
            {settingsTab === "set" ? (
              <>
          {!isAnalyze ? (
            <section className="image-studio__setup-section image-studio__model-section">
              <div className="image-studio__section-heading"><span>02</span><div><strong>Choose a model</strong><small>Only compatible image models and routes are shown</small></div></div>
              <label className="image-control-label mt-2">IMAGE MODEL</label>
              <ModelPicker kind="image" models={availableImageModels} value={modelId} onChange={setModelId} disabled={loading || (activeWorkspace === "EDIT" && !availableImageModels.length)} loading={loading} error={modelsError} onRetry={loadModels} preferAbove />
              {activeWorkspace === "EDIT" && !availableImageModels.length && <p className="mt-2 text-[10px] text-amber-500">No currently discovered image models advertise reference-image input.</p>}
              {selectedModel?.description && <p className="image-studio__model-description mt-2 line-clamp-2 text-[10px] leading-relaxed hudby-muted">{selectedModel.description}</p>}
            </section>
          ) : (
            <section className="image-studio__setup-section image-studio__model-section">
              <div className="image-studio__section-heading"><span>02</span><div><strong>Choose a vision model</strong><small>Models are filtered for image input, text output and published pricing</small></div></div>
              <label className="image-control image-studio__vision-control">
                <span>VISION MODEL</span>
                <select className="image-studio__vision-select" value={visionModelId} onChange={(event) => setVisionModelId(event.target.value)} disabled={visionLoading || !visionModels.length}>
                  {visionModels.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
                </select>
              </label>
              <p className="mt-2 text-[9px] hudby-muted">{visionLoading ? "Discovering image-input models…" : visionModels.length ? "Live model discovery · image input · text output · published token pricing" : "No verified image-analysis models are currently available."}</p>
              {!visionLoading && visionLoaded && !visionModels.length && <button type="button" onClick={() => setVisionLoaded(false)} className="mt-1 text-[10px] underline hudby-muted">Retry model discovery</button>}
            </section>
          )}

          {!isAnalyze && <section className="image-studio__setup-section image-studio__output-settings">
            <div className="image-studio__section-heading"><span>05</span><div><strong>Output settings</strong><small>Available options depend on the selected model and provider</small></div></div>
            <label className="image-control-label mt-2">OUTPUT SETTINGS</label>
            <div className="image-studio__controls">
              {renderEnum("resolution", "Resolution")}
              {renderEnum("aspect_ratio", "Aspect ratio")}
              {renderEnum("quality", "Quality")}
              {renderEnum("output_format", "Output format")}
              {renderEnum("background", "Background")}
              {outputRange && (
                <label className="image-control">
                  <span>Variations</span>
                  <select value={settings.n || outputRange.min || 1} onChange={(event) => updateSetting("n", Number(event.target.value))}>
                    {Array.from({ length: Math.max(1, Math.min(10, Number(outputRange.max) - Number(outputRange.min) + 1)) }, (_, index) => Number(outputRange.min || 1) + index)
                      .map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              )}
              {supported.size?.type === "boolean" && (
                <label className="image-control">
                  <span>Custom size</span>
                  <input value={settings.size || ""} onChange={(event) => updateSetting("size", event.target.value)} placeholder="e.g. 2048x2048" />
                </label>
              )}
            </div>
          </section>}

          {!isAnalyze && <>
          <button type="button" onClick={() => setShowAdvanced((value) => !value)} className="mt-4 flex items-center justify-between border-t pt-3 text-xs hudby-muted" style={{ borderColor: "rgba(var(--hudby-border-rgb),.55)" }}>
            <span className="flex items-center gap-2"><SlidersHorizontal size={13} /> Advanced controls</span>
            <ChevronDown size={14} className={showAdvanced ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
          {showAdvanced && (
            <div className="mt-2 space-y-3">
              {seedSupported && <label className="image-control"><span>Seed (optional)</span><input type="number" min="0" value={settings.seed || ""} onChange={(event) => updateSetting("seed", event.target.value)} placeholder="Random" /></label>}
              {compressionRange && ["jpeg", "webp"].includes(String(settings.output_format || "").toLowerCase()) && <label className="image-control"><span>Output compression · {settings.output_compression ?? 90}</span><input type="range" min={compressionRange.min} max={compressionRange.max} value={settings.output_compression ?? 90} onChange={(event) => updateSetting("output_compression", Number(event.target.value))} /></label>}
              {supportsGif && gifEnabled && <label className="image-control"><span>Animation frames</span><input type="number" min="2" max="64" value={settings.frame_count || 8} onChange={(event) => updateSetting("frame_count", Math.max(2, Math.min(64, Number(event.target.value) || 2)))} /></label>}
              {supportsGif && gifEnabled && <label className="image-control"><span>Frame duration (ms)</span><input type="number" min="20" max="2000" value={settings.frame_duration_ms || 500} onChange={(event) => updateSetting("frame_duration_ms", Math.max(20, Math.min(2000, Number(event.target.value) || 20)))} /></label>}
              <label className="image-control">
                <span>Provider</span>
                <select value={providerSlug} onChange={(event) => setProviderSlug(event.target.value)}>
                  <option value="">Automatic routing</option>
                  {endpoints.filter((item) => item.provider_tag && (activeWorkspace !== "EDIT" || item.supported_parameters?.input_references?.type === "range")).map((item) => <option key={item.provider_slug} value={item.provider_slug}>{providerName(item)}</option>)}
                </select>
              </label>
              <label className="image-control">
                <span>Route preference</span>
                <select value={providerSort} onChange={(event) => setProviderSort(event.target.value)}>
                  <option value="price">Lowest price</option>
                  <option value="throughput">Fastest throughput</option>
                  <option value="latency">Lowest latency</option>
                </select>
              </label>
              <label className="image-control">
                <span>Data policy</span>
                <select value={dataCollection} onChange={(event) => setDataCollection(event.target.value)}>
                  <option value="deny">No model training</option>
                  <option value="allow">Provider default</option>
                </select>
              </label>
              <div className="image-studio__capability-note">
                Generated images are stored privately by HUDBY for 24 hours, then automatically deleted. Download each result before its countdown ends.
              </div>
              {allowedPassthrough.length > 0 && providerSlug && (
                <label className="image-control">
                  <span>Provider-specific options · JSON</span>
                  <textarea value={providerOptionsText} onChange={(event) => setProviderOptionsText(event.target.value)} rows={3} spellCheck={false} />
                  <small>Allowed keys: {allowedPassthrough.join(", ")}</small>
                </label>
              )}
              <div className="image-studio__capability-note">
                Controls are shown only when the selected provider endpoint advertises support. Provider-specific options are restricted to its documented allowlist.
              </div>
            </div>
          )}
          </>}


              </>
            ) : (
              <>
                <div className="image-studio__library-heading">
                  <div><span>YOUR LIBRARY</span><strong>Recent images</strong><small>{generations.length} creations · private history</small></div>
                  <button type="button" title="Refresh image history" aria-label="Refresh image history" onClick={() => loadHistory().catch(() => {})} className="image-studio__icon-button"><Clock3 size={14} /></button>
                </div>
          <div className="image-studio__history-heading">
            <div><span>YOUR LIBRARY</span><strong>Recent images</strong><small>{generations.length} creations</small></div>
            <button type="button" title="New image" aria-label="Start a new image" onClick={() => { setActiveId(null); setActiveImageIndex(0); }}
              className="image-studio__icon-button image-studio__new-button"><Plus size={15} /></button>
          </div>
          <div className="image-studio__history-list hudby-scroll min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
            {loading && <div className="hudby-muted p-3 text-xs">Loading your gallery…</div>}
            {!loading && historyError && <div className="image-studio__error">{historyError}</div>}
            {!loading && !generations.length && (
              <div className="image-studio__empty-history">
                <Images size={23} />
                <p>Your generated images will appear here.</p>
              </div>
            )}
            {generations.map((item) => (
              <button type="button" key={item.id} onClick={() => { setActiveId(item.id); setActiveImageIndex(0); }}
                className={activeGeneration?.id === item.id ? "image-studio__history-item is-active" : "image-studio__history-item"}>
                <span className="image-studio__history-thumb">
                  {item.images?.[0]?.url && (!item.images[0].expires_at || Date.parse(item.images[0].expires_at) > now)
                    ? <img src={item.images[0].url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                    : <ImageIcon size={19} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-medium hudby-text-bright">{item.prompt || "Untitled image"}</span>
                  <span className="mt-1 block truncate text-[9px] hudby-muted">{item.settings?.tool || "Text to Image"} · {item.actual_model || item.model}</span>
                  <span className="mt-1 block text-[9px] hudby-muted">
                    {["completed", "completed_settlement_pending"].includes(item.status) && item.images?.[0]?.expires_at && Date.parse(item.images[0].expires_at) <= now ? "Output expired" : statusLabels[item.status] || item.status} · {new Date(item.created_at).toLocaleDateString()} · {(item.images?.[0]?.hosted_by === "openrouter" || item.images?.[0]?.hosted_by === "supabase")
                      ? formatRemaining(item.images[0].expires_at, now)
                      : item.images?.[0] ? "Legacy saved" : "No output"}
                  </span>
                </span>
              </button>
            ))}
          </div>

              </>
            )}
          </div>
          <div className="image-studio__side-billing">
            <div><small>Image Studio billing</small><strong>Usage-based credits</strong></div>
            <span>{isAnalyze ? "Vision analysis is billed separately using actual token usage." : "Final image charges use actual provider-reported usage."}</span>
          </div>
          <div className="image-studio__side-note"><Clock3 size={13} /> Private outputs are temporary and retained for 24 hours.</div>
        </aside>
      </div>
    </div>
  );
}
