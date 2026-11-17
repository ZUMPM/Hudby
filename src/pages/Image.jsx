import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, Check, ChevronDown, Download, Image as ImageIcon,
  ImagePlus, Images, Loader2, Plus, RefreshCw, Search, SlidersHorizontal,
  Sparkles, Trash2, Upload, WandSparkles, X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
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
  failed: "Failed",
};

const providerName = (endpoint) => endpoint?.provider_name || endpoint?.provider_slug || "Default provider";
const enumValues = (capabilities, key) => capabilities?.[key]?.type === "enum" ? capabilities[key].values || [] : [];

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

function formatCredits(value) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function estimatePrice(endpoint, settings, multiplier, referenceCount = 0) {
  const outputLines = (endpoint?.pricing || []).filter((item) => item.billable === "output_image");
  const resolution = String(settings.resolution || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const line = outputLines.find((item) => item.variant && String(item.variant).toLowerCase().replace(/[^a-z0-9]/g, "").includes(resolution))
    || outputLines.find((item) => !item.variant);
  const inputLine = (endpoint?.pricing || []).find((item) => ["input_image", "input_reference"].includes(item.billable));
  if (!line || !Number.isFinite(Number(line.cost_usd))) return null;
  const n = Math.max(1, Number(settings.n || 1));
  if (line.unit === "image") {
    let providerCost = Number(line.cost_usd) * n;
    if (referenceCount > 0 && inputLine) {
      if (inputLine.unit !== "image" || !Number.isFinite(Number(inputLine.cost_usd))) return null;
      providerCost += Number(inputLine.cost_usd) * referenceCount;
    }
    return { credits: providerCost * multiplier, label: "Estimated from per-image pricing; final charge uses actual provider usage" };
  }
  if (line.unit === "megapixel") {
    const tier = String(settings.resolution || "1K").toLowerCase();
    const megapixels = tier.includes("4k") ? 16 : tier.includes("2k") ? 4 : tier.includes("1.5k") ? 2.25 : tier.includes("768") ? 0.6 : 1;
    let providerCost = Number(line.cost_usd) * megapixels * n;
    if (referenceCount > 0 && inputLine) {
      if (inputLine.unit !== "image" || !Number.isFinite(Number(inputLine.cost_usd))) return null;
      providerCost += Number(inputLine.cost_usd) * referenceCount;
    }
    return { credits: providerCost * multiplier, label: "Approximate; final charge uses provider usage" };
  }
  return null;
}

function ImageModelSelect({ models, value, onChange, disabled, loading, error, onRetry }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rootRef = useRef(null);
  const selected = models.find((item) => item.id === value);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return models.filter((item) => !term || [item.name, item.id, item.description].join(" ").toLowerCase().includes(term));
  }, [models, search]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const key = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div className="image-model-select" ref={rootRef}>
      <button type="button" disabled={disabled} className="image-model-select__trigger" onClick={() => setOpen((v) => !v)}>
        <span className="min-w-0 text-left">
          <span className="block truncate text-[13px] font-semibold hudby-text-bright">{selected?.name || (error ? "Image models unavailable" : loading ? "Loading image models…" : "Choose an image model")}</span>
          <span className="block truncate text-[10px] hudby-muted">{selected?.id || error || "OpenRouter image catalogue"}</span>
        </span>
        <ChevronDown size={15} className={open ? "rotate-180 transition-transform" : "transition-transform"} />
      </button>
      {open && (
        <div className="image-model-select__menu hudby-popover-panel">
          <div className="image-model-select__search">
            <Search size={14} />
            <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search models or providers…" />
          </div>
          <div className="image-model-select__list">
            {filtered.map((item) => (
              <button key={item.id} type="button" className={item.id === value ? "image-model-select__option is-active" : "image-model-select__option"}
                onClick={() => { onChange(item.id); setOpen(false); setSearch(""); }}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium">{item.name}</span>
                  <span className="block truncate text-[10px] opacity-60">{item.id}</span>
                </span>
                {item.id === value && <Check size={14} />}
              </button>
            ))}
            {!filtered.length && (
              <div className="p-4 text-center text-xs hudby-muted">
                <div>{error || (loading ? "Loading image models…" : "No matching image models.")}</div>
                {error && <button type="button" className="mt-2 underline" onClick={onRetry}>Retry model loading</button>}
              </div>
            )}
          </div>
          <div className="image-model-select__footer">{models.length} image models in the live OpenRouter catalogue</div>
        </div>
      )}
    </div>
  );
}

export default function ImageStudio() {
  const [models, setModels] = useState([]);
  const [multiplier, setMultiplier] = useState(10);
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
  const [zdrOnly, setZdrOnly] = useState(false);
  const [references, setReferences] = useState([]);
  const [markupReference, setMarkupReference] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modelsError, setModelsError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [loadingEndpoints, setLoadingEndpoints] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showReferences, setShowReferences] = useState(true);
  const fileRef = useRef(null);
  const markupFileRef = useRef(null);
  const previewUrlsRef = useRef([]);
  const referencePathsRef = useRef([]);
  const endpointRequestRef = useRef(0);

  const selectedModel = models.find((item) => item.id === modelId) || null;
  const selectedEndpoint = endpoints.find((item) => item.provider_slug === providerSlug) || endpoints[0] || null;
  const activeGeneration = generations.find((item) => item.id === activeId) || null;
  const activeImages = activeGeneration?.images || [];
  const activeImage = activeImages[activeImageIndex] || activeImages[0] || null;
  const supported = providerSlug
    ? selectedEndpoint?.supported_parameters || {}
    : selectedModel?.supported_parameters || selectedEndpoint?.supported_parameters || {};
  const referenceRange = supported.input_references?.type === "range" ? supported.input_references : null;
  const maxReferences = referenceRange ? Number(referenceRange.max || 0) : 0;
  const supportsMarkup = supported.markup?.type === "boolean" || modelId.startsWith("openai/gpt-image-2.6");
  const supportsGif = enumValues(supported, "output_format").includes("gif");
  const minReferences = referenceRange ? Number(referenceRange.min || 0) : 0;
  const estimated = providerSlug ? estimatePrice(selectedEndpoint, settings, multiplier, references.length) : null;
  const priceLine = providerSlug
    ? (selectedEndpoint?.pricing || []).find((item) => item.billable === "output_image" && item.variant && String(item.variant).toLowerCase().replace(/[^a-z0-9]/g, "").includes(String(settings.resolution || "").toLowerCase().replace(/[^a-z0-9]/g, "")))
      || (selectedEndpoint?.pricing || []).find((item) => item.billable === "output_image" && !item.variant)
    : null;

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
      setMultiplier(Number(data.multiplier) > 0 ? Number(data.multiplier) : 10);
      const preferred = ["openai/gpt-image-2.6-flare", "bytedance-seed/seedream-5-0-flash", "google/gemini-nano-banana-2.1"];
      setModelId((current) => current && available.some((item) => item.id === current)
        ? current
        : preferred.find((id) => available.some((item) => item.id === id)) || available[0]?.id || "");
      return available;
    } catch (error) {
      setModelsError(error.message || "Could not load image models.");
      throw error;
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
  }, [modelId, loadEndpoints]);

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
    referencePathsRef.current = [...references.map((item) => item.path), ...(markupReference?.path ? [markupReference.path] : [])];
  }, [references, markupReference]);

  useEffect(() => {
    return () => {
      for (const url of previewUrlsRef.current) URL.revokeObjectURL(url);
      if (referencePathsRef.current.length) {
        supabase.storage.from("chat-attachments").remove(referencePathsRef.current).catch(() => {});
      }
    };
  }, []);

  const updateSetting = (key, value) => setSettings((current) => ({ ...current, [key]: value }));

  const onSelectReferences = async (event) => {
    const files = Array.from(event.target.files || []);
    const room = Math.max(0, maxReferences - references.length);
    const selected = files.slice(0, room);
    if (!maxReferences || !selected.length) {
      event.target.value = "";
      return;
    }
    if (selected.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) ||
      selected.reduce((sum, file) => sum + file.size, 0) > 40 * 1024 * 1024) {
      toast.error("Use PNG, JPG or WebP images, up to 10 MB each and 40 MB total per upload.");
      event.target.value = "";
      return;
    }
    const uploaded = [];
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in again before uploading reference images.");
      for (const file of selected) {
        const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1] || "png";
        const path = `${authData.user.id}/image-studio/${crypto.randomUUID()}-reference.${extension}`;
        const { error } = await supabase.storage.from("chat-attachments").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        const preview_url = URL.createObjectURL(file);
        previewUrlsRef.current.push(preview_url);
        uploaded.push({ path, name: file.name, type: file.type, preview_url });
      }
      setReferences((current) => [...current, ...uploaded]);
    } catch (error) {
      if (uploaded.length) await supabase.storage.from("chat-attachments").remove(uploaded.map((item) => item.path));
      toast.error(error.message || "Could not upload reference images.");
    }
    event.target.value = "";
  };

  const onSelectMarkup = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== "image/png" || file.size > 10 * 1024 * 1024) {
      toast.error("Markup overlays must be transparent PNG files up to 10 MB.");
      event.target.value = "";
      return;
    }
    if (!references.length) {
      toast.error("Upload a reference image before adding a markup overlay.");
      event.target.value = "";
      return;
    }
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in again before uploading a markup overlay.");
      const path = `${authData.user.id}/image-studio/${crypto.randomUUID()}-markup.png`;
      const { error } = await supabase.storage.from("chat-attachments").upload(path, file, { contentType: "image/png", upsert: false });
      if (error) throw error;
      const preview_url = URL.createObjectURL(file);
      previewUrlsRef.current.push(preview_url);
      if (markupReference) {
        if (markupReference.preview_url?.startsWith("blob:")) {
          URL.revokeObjectURL(markupReference.preview_url);
          previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== markupReference.preview_url);
        }
        await supabase.storage.from("chat-attachments").remove([markupReference.path]);
      }
      setMarkupReference({ path, name: file.name, preview_url });
    } catch (error) {
      toast.error(error.message || "Could not upload the markup overlay.");
    }
    event.target.value = "";
  };

  const removeMarkup = async () => {
    if (!markupReference) return;
    if (markupReference.preview_url?.startsWith("blob:")) {
      URL.revokeObjectURL(markupReference.preview_url);
      previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== markupReference.preview_url);
    }
    const path = markupReference.path;
    setMarkupReference(null);
    const { error } = await supabase.storage.from("chat-attachments").remove([path]);
    if (error) console.warn("[imageStudio] markup cleanup failed:", error.message);
  };

  const removeReference = async (reference) => {
    setReferences((current) => current.filter((item) => item.path !== reference.path));
    if (reference.preview_url?.startsWith("blob:")) {
      URL.revokeObjectURL(reference.preview_url);
      previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== reference.preview_url);
    }
    const { error } = await supabase.storage.from("chat-attachments").remove([reference.path]);
    if (error) console.warn("[imageStudio] reference cleanup failed:", error.message);
  };

  const createImage = async () => {
    if (!selectedModel || !prompt.trim()) return toast.error("Choose a model and describe the image you want.");
    if (loadingEndpoints || !selectedEndpoint) return toast.error("Model capabilities are still loading.");
    if (references.length < minReferences || references.length > maxReferences) {
      return toast.error(minReferences ? `This model requires at least ${minReferences} reference image(s).` : "This model does not accept reference images.");
    }
    if (markupReference && (!supportsMarkup || references.length === 0)) {
      return toast.error("Remove the markup overlay or choose a supported image-editing model with a reference image.");
    }
    setSubmitting(true);
    try {
      let provider_options = {};
      try {
        provider_options = JSON.parse(providerOptionsText || "{}");
        if (!provider_options || typeof provider_options !== "object" || Array.isArray(provider_options)) throw new Error();
      } catch {
        throw new Error("Provider options must be a valid JSON object.");
      }
      const data = await invokeImage({
        action: "create",
        model: modelId,
        provider_slug: providerSlug,
        prompt: prompt.trim(),
        settings: {
          ...settings,
          provider_options,
          routing: { sort: providerSort, data_collection: dataCollection, zdr: zdrOnly },
        },
        input_storage_paths: references.map((item) => item.path),
        markup_storage_path: markupReference?.path || null,
      });
      const created = data.generation;
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      setActiveImageIndex(0);
      toast.success("Image generation complete.");
    } catch (error) {
      toast.error(error.message || "Could not generate image.");
      if (error.code === "submission_unknown") {
        loadHistory().catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const reconcileGeneration = async (generation) => {
    try {
      const data = await invokeImage({ action: "reconcile", id: generation.id });
      setGenerations((current) => current.map((item) => item.id === generation.id ? data.generation : item));
      toast.success("Image billing has been reconciled.");
    } catch (error) {
      toast.error(error.message || "Billing is still being reconciled.");
    }
  };

  const deleteGeneration = async (generation) => {
    try {
      await invokeImage({ action: "delete", id: generation.id });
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
    try {
      const response = await fetch(image.url);
      if (!response.ok) throw new Error("Image download failed.");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = image.path?.split("/").pop() || "hudby-image.png";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      toast.error(error.message || "Could not download image.");
    }
  };

  const useAsReference = async (image) => {
    if (!image?.path || references.length >= maxReferences) return;
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in again before using a generated image as a reference.");
      const extension = image.path.split(".").pop()?.replace(/[^a-z0-9]/gi, "") || "png";
      const path = `${authData.user.id}/image-studio/${crypto.randomUUID()}-reference.${extension}`;
      const { error: copyError } = await supabase.storage.from("chat-attachments").copy(image.path, path);
      if (copyError) throw copyError;
      const { data, error } = await supabase.storage.from("chat-attachments").createSignedUrl(path, 3600);
      if (error || !data?.signedUrl) {
        await supabase.storage.from("chat-attachments").remove([path]);
        throw new Error("Could not prepare this image as a reference.");
      }
      setReferences((current) => [...current, {
        path,
        name: path.split("/").pop() || "Generated image",
        type: "image/*",
        preview_url: data.signedUrl,
      }]);
      setShowReferences(true);
      toast.success("Added to reference images.");
    } catch (error) {
      toast.error(error.message || "Could not use this image as a reference.");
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
    <div className="image-studio h-full min-h-0 flex flex-col gap-4 overflow-hidden">
      <header className="image-studio__header flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="image-studio__brand-icon"><ImageIcon size={21} /></div>
          <div className="min-w-0">
            <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">Image Studio</h1>
            <p className="hudby-muted text-xs sm:text-sm">Create, edit and refine images with leading AI models.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="image-studio__catalogue-count">{models.length} models</span>
          <button type="button" onClick={refreshAll} className="hudby-glass-btn inline-flex h-9 items-center gap-2 px-3 text-xs">
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </header>

      <div className="image-studio__layout grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden xl:grid-cols-[230px_minmax(0,1fr)_360px]">
        <aside className="image-studio__history hudby-glass-card flex min-h-0 flex-col overflow-hidden rounded-2xl p-3">
          <div className="flex items-center justify-between px-1 pb-3">
            <div>
              <div className="text-sm font-semibold hudby-text-bright">Your creations</div>
              <div className="hudby-muted mt-0.5 text-[10px]">{generations.length} saved generations</div>
            </div>
            <button type="button" title="New image" onClick={() => { setActiveId(null); setActiveImageIndex(0); }}
              className="image-studio__icon-button"><Plus size={15} /></button>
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
                  {item.images?.[0]?.url ? <img src={item.images[0].url} alt="" /> : <ImageIcon size={19} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-medium hudby-text-bright">{item.prompt || "Untitled image"}</span>
                  <span className="mt-1 block truncate text-[9px] hudby-muted">{item.actual_model || item.model}</span>
                  <span className="mt-1 block text-[9px] hudby-muted">{statusLabels[item.status] || item.status}</span>
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="image-studio__workspace hudby-glass-card flex min-h-0 flex-col overflow-hidden rounded-2xl p-3 sm:p-4">
          <div className="flex shrink-0 items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold hudby-text-bright"><Images size={15} /> Canvas</div>
            {activeGeneration && <span className="image-studio__status">{statusLabels[activeGeneration.status] || activeGeneration.status}</span>}
          </div>
          <div className="image-studio__canvas hudby-scroll min-h-0 flex-1 overflow-auto">
            {activeImages.length > 0 ? (
              <div className="image-studio__result-wrap">
                <div className="image-studio__main-image">
                  {activeImage?.url ? <img src={activeImage.url} alt={activeGeneration?.prompt || "Generated image"} /> : <Loader2 className="animate-spin" />}
                </div>
                {activeImages.length > 1 && (
                  <div className="image-studio__thumbnails">
                    {activeImages.map((image, index) => (
                      <button type="button" key={image.path} onClick={() => setActiveImageIndex(index)}
                        className={activeImageIndex === index ? "image-studio__thumbnail is-active" : "image-studio__thumbnail"}>
                        <img src={image.url} alt={`Generated variation ${index + 1}`} />
                      </button>
                    ))}
                  </div>
                )}
                <div className="image-studio__result-meta">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium hudby-text-bright">{activeGeneration?.actual_model || activeGeneration?.model}</div>
                    <p className="mt-1 line-clamp-2 text-[10px] hudby-muted">{activeGeneration?.prompt}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button type="button" onClick={() => useAsReference(activeImage)} disabled={!maxReferences || references.length >= maxReferences}
                      className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><ImagePlus size={12} /> Use as reference</button>
                    <button type="button" onClick={() => downloadImage(activeImage)} className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Download size={12} /> Download</button>
                    {activeGeneration && ["completed", "failed"].includes(activeGeneration.status) &&
                      <button type="button" onClick={() => deleteGeneration(activeGeneration)} className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[10px]"><Trash2 size={12} /> Remove</button>}
                  </div>
                </div>
                {activeGeneration?.status === "completed_settlement_pending" && (
                  <div className="image-studio__notice">
                    <AlertCircle size={14} />
                    <span className="flex-1">Your image is ready, but final billing reconciliation is pending. Reserved credits remain held.</span>
                    <button type="button" onClick={() => reconcileGeneration(activeGeneration)} className="underline">Check billing</button>
                  </div>
                )}
                {activeGeneration?.status === "failed" && activeGeneration.error_message && (
                  <div className="image-studio__error">{activeGeneration.error_message}</div>
                )}
              </div>
            ) : activeGeneration ? (
              <div className="image-studio__welcome">
                <div className="image-studio__welcome-mark">
                  {activeGeneration.status === "failed" ? <AlertCircle size={27} /> : <Loader2 size={27} className="animate-spin" />}
                </div>
                <div className="max-w-md text-center">
                  <h2 className="hudby-text-bright text-lg font-semibold">{statusLabels[activeGeneration.status] || "Image request"}</h2>
                  <p className="hudby-muted mt-2 text-xs leading-relaxed">{activeGeneration.error_message || "This image request has not returned a saved output yet."}</p>
                  <p className="hudby-muted mt-3 line-clamp-3 text-[10px]">{activeGeneration.prompt}</p>
                  {activeGeneration.status === "completed_settlement_pending" && (
                    <button type="button" onClick={() => reconcileGeneration(activeGeneration)} className="hudby-glass-btn mt-4 px-3 py-2 text-[10px]">Check billing</button>
                  )}
                  {activeGeneration.status === "failed" && (
                    <button type="button" onClick={() => deleteGeneration(activeGeneration)} className="hudby-glass-btn mt-4 px-3 py-2 text-[10px]">Remove from history</button>
                  )}
                </div>
              </div>
            ) : (
              <div className="image-studio__welcome">
                <div className="image-studio__welcome-mark"><WandSparkles size={29} /></div>
                <div className="max-w-md text-center">
                  <h2 className="hudby-text-bright text-lg font-semibold">Bring your ideas to life</h2>
                  <p className="hudby-muted mt-2 text-xs leading-relaxed">Choose an image model, describe what you want to create, and fine-tune the result with professional controls.</p>
                </div>
                <div className="image-studio__welcome-hints">
                  <span>Text to image</span><span>Image editing</span><span>High resolution</span><span>Multiple variations</span>
                </div>
              </div>
            )}
          </div>
        </section>

        <aside className="image-studio__composer hudby-glass-card flex min-h-0 flex-col overflow-y-auto rounded-2xl p-4">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold hudby-text-bright">Create image</div>
            <Sparkles size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </div>

          <label className="image-control-label">MODEL</label>
          <ImageModelSelect models={models} value={modelId} onChange={setModelId} disabled={loading} loading={loading} error={modelsError} onRetry={loadModels} />
          {selectedModel?.description && <p className="mt-2 line-clamp-2 text-[10px] leading-relaxed hudby-muted">{selectedModel.description}</p>}

          <label className="image-control-label mt-4">PROMPT</label>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000}
            placeholder="Describe the subject, composition, camera, lighting, materials, mood and visual style…"
            className="image-studio__prompt" />
          <div className="mt-1 flex justify-end text-[9px] hudby-muted">{prompt.length}/4000</div>

          <div className="mt-4">
            <button type="button" onClick={() => setShowReferences((value) => !value)} className="flex w-full items-center justify-between text-left">
              <span className="flex items-center gap-2 text-xs font-semibold hudby-text-bright"><ImagePlus size={14} /> Reference images <span className="hudby-muted font-normal">({references.length}/{maxReferences})</span></span>
              <ChevronDown size={14} className={showReferences ? "rotate-180 transition-transform" : "transition-transform"} />
            </button>
            {showReferences && (
              <div className="mt-2">
                {maxReferences > 0 ? (
                  <>
                    <button type="button" disabled={references.length >= maxReferences || loadingEndpoints} onClick={() => fileRef.current?.click()}
                      className="image-studio__upload">
                      <Upload size={16} /><span className="text-[11px] font-medium">Upload reference images</span>
                      <span className="text-[9px] hudby-muted">PNG, JPG or WebP · up to 10 MB each</span>
                    </button>
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={onSelectReferences} className="hidden" />
                    {references.length > 0 && <div className="image-studio__reference-grid">
                      {references.map((item) => (
                        <div key={item.path} className="image-studio__reference">
                          <img src={item.preview_url} alt={item.name} />
                          <button type="button" title="Remove reference" onClick={() => removeReference(item)}><X size={12} /></button>
                          <span>{item.name}</span>
                        </div>
                      ))}
                    </div>}
                    {supportsMarkup && (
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
                        <p className="text-[9px] hudby-muted">Overlay dimensions should match the first reference image. Supported by select image-editing models.</p>
                      </div>
                    )}
                    {markupReference && !supportsMarkup && (
                      <div className="image-studio__notice">
                        <AlertCircle size={13} /><span className="flex-1">The selected model does not support markup overlays.</span>
                        <button type="button" onClick={removeMarkup} className="underline">Remove</button>
                      </div>
                    )}
                    {minReferences > 0 && <p className="mt-2 text-[9px] hudby-muted">This model requires at least {minReferences} reference image(s).</p>}
                  </>
                ) : <p className="mt-2 rounded-lg bg-[rgba(var(--hudby-border-rgb),0.12)] p-3 text-[10px] hudby-muted">This model is text-to-image only and does not accept reference images.</p>}
              </div>
            )}
          </div>

          <div className="mt-4">
            <label className="image-control-label">OUTPUT SETTINGS</label>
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
          </div>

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
                  {endpoints.filter((item) => item.provider_tag).map((item) => <option key={item.provider_slug} value={item.provider_slug}>{providerName(item)}</option>)}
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
              <label className="image-control image-control--check">
                <input type="checkbox" checked={zdrOnly} onChange={(event) => setZdrOnly(event.target.checked)} />
                <span>Zero data retention providers only</span>
              </label>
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

          <div className="mt-auto pt-4">
            <div className="image-studio__estimate">
              <div className="flex items-center justify-between text-[10px] hudby-muted"><span>Estimated cost</span><span>Hudby Credits</span></div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-semibold tabular-nums hudby-text-bright">{estimated ? formatCredits(estimated.credits) : "Usage-based"}</span>
                {estimated && <span className="text-[10px] hudby-muted">credits</span>}
              </div>
              <p className="mt-1 text-[9px] hudby-muted">
                {estimated?.label || (priceLine ? `Provider price: $${Number(priceLine.cost_usd).toFixed(6)} per ${priceLine.unit}. Final charge uses reported usage.` : "Final charge is calculated from OpenRouter's reported usage after generation.")}
              </p>
            </div>
            <button type="button" onClick={createImage} disabled={loading || loadingEndpoints || submitting || !selectedModel || !selectedEndpoint || !prompt.trim() || references.length < minReferences || references.length > maxReferences || (markupReference && (!supportsMarkup || references.length === 0))}
              className="image-studio__generate mt-3">
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {submitting ? "Generating image…" : "Generate image"}
            </button>
            <p className="mt-2 text-center text-[9px] hudby-muted">Powered by OpenRouter · Final credit charge uses actual provider usage.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
