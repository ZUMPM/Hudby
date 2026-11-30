import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle, ArrowDownToLine, AudioLines, BookOpen, Captions,
  Clock3, FileAudio, Headphones, Languages, Loader2, Mic, Music2,
  Podcast, RefreshCw, Sparkles, Trash2, Users, Wand2, X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
import ModelPicker from "@/components/hudby/ModelPicker";
import "./VoiceAudio.css";

const invokeAudio = async (body) => {
  const { data, error } = await supabase.functions.invoke("audioStudio", { body });
  if (error) throw new Error(error.message || "Voice & Audio service request failed.");
  if (data?.error) {
    const failure = new Error(data.error);
    failure.code = data.code;
    throw failure;
  }
  return data;
};

const categories = [
  {
    id: "voice",
    label: "Voice Generation",
    icon: Mic,
    tools: [
      { id: "text-to-speech", label: "Text to Speech", icon: AudioLines, ready: true, description: "Convert written text into natural speech." },
      { id: "voice-generator", label: "AI Voice Generator", icon: Wand2, ready: true, description: "Create a voice track from your writing." },
      { id: "voiceover", label: "Voiceover Generator", icon: Headphones, ready: true, description: "Create a polished voiceover for your content." },
      { id: "narrator", label: "AI Narrator", icon: BookOpen, ready: false, description: "Long-form narration with paragraph-aware generation." },
      { id: "audiobook", label: "AI Audiobook Maker", icon: BookOpen, ready: false, description: "Generate consistent chapter-by-chapter audiobooks." },
      { id: "podcast", label: "AI Podcast Generator", icon: Podcast, ready: false, description: "Turn a topic into a multi-speaker podcast." },
      { id: "conversation", label: "AI Conversation Generator", icon: Users, ready: false, description: "Create dialogue between multiple speakers." },
      { id: "voice-emotion", label: "Voice Emotion", icon: Sparkles, ready: true, description: "Use expressive delivery instructions when supported." },
      { id: "voice-cloning", label: "AI Voice Cloning", icon: Mic, ready: false, description: "Reference-voice generation with consent controls." },
    ],
  },
  {
    id: "processing",
    label: "Audio Processing",
    icon: FileAudio,
    tools: [
      { id: "speech-to-text", label: "Speech to Text", icon: FileAudio, ready: false, description: "Convert spoken audio into text." },
      { id: "transcription", label: "Audio Transcription", icon: Captions, ready: false, description: "Create timestamped transcripts." },
      { id: "translation", label: "Audio Translation", icon: Languages, ready: false, description: "Transcribe and translate spoken content." },
      { id: "speaker-identification", label: "Speaker Identification", icon: Users, ready: false, description: "Distinguish speakers within a recording." },
      { id: "diarization", label: "Speaker Diarization", icon: Users, ready: false, description: "Separate speech into timestamped speaker turns." },
      { id: "captioning", label: "Audio Captioning", icon: Captions, ready: false, description: "Create editable captions with SRT and VTT export." },
    ],
  },
  {
    id: "understanding",
    label: "Audio Understanding",
    icon: Headphones,
    tools: [
      { id: "audio-summary", label: "Audio Summarizer", icon: FileAudio, ready: false, description: "Summaries, key points and action items." },
      { id: "audio-understanding", label: "Audio Understanding", icon: Headphones, ready: false, description: "Ask questions about an audio recording." },
    ],
  },
  {
    id: "creation",
    label: "Audio Creation",
    icon: Music2,
    tools: [
      { id: "music-generation", label: "Music Generation", icon: Music2, ready: false, description: "Generate original music." },
      { id: "sound-effects", label: "Sound Effects", icon: AudioLines, ready: false, description: "Create custom sound effects." },
      { id: "background-music", label: "Background Music", icon: Music2, ready: false, description: "Generate music beds for your content." },
      { id: "audio-enhancement", label: "Audio Enhancement", icon: Sparkles, ready: false, description: "Improve and process existing audio." },
    ],
  },
];

const voicePresets = [
  { value: "calm", label: "Calm and reassuring" },
  { value: "friendly", label: "Friendly and conversational" },
  { value: "professional", label: "Professional and clear" },
  { value: "excited", label: "Energetic and excited" },
  { value: "dramatic", label: "Dramatic storytelling" },
  { value: "serious", label: "Serious and authoritative" },
];

const statusLabels = {
  submitting: "Submitting",
  processing: "Processing",
  submission_unknown: "Checking submission",
  completed: "Ready",
  completed_settlement_pending: "Ready · billing check",
  completed_output_unavailable: "Output unavailable",
  failed: "Failed",
  expired: "Expired",
};

function formatCredits(cents) {
  const value = Number(cents);
  return Number.isFinite(value) ? (value / 100).toFixed(2) : "—";
}

function formatRemaining(expiresAt, now) {
  if (!expiresAt) return "No expiry set";
  const remaining = Date.parse(expiresAt) - now;
  if (remaining <= 0) return "Expired";
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return hours > 0 ? `Expires in ${hours}h ${minutes}m` : `Expires in ${minutes}m`;
}

function toolName(toolId) {
  for (const category of categories) {
    const found = category.tools.find((tool) => tool.id === toolId);
    if (found) return found.label;
  }
  return "Voice generation";
}

export default function VoiceAudio() {
  const [categoryId, setCategoryId] = useState("voice");
  const [toolId, setToolId] = useState("text-to-speech");
  const [models, setModels] = useState([]);
  const [modelId, setModelId] = useState("");
  const [capabilities, setCapabilities] = useState(null);
  const [capabilityLoading, setCapabilityLoading] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [voice, setVoice] = useState("");
  const [language, setLanguage] = useState("");
  const [format, setFormat] = useState("mp3");
  const [speed, setSpeed] = useState(1);
  const [emotion, setEmotion] = useState("friendly");
  const [instructions, setInstructions] = useState("");
  const [estimate, setEstimate] = useState(null);
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [generations, setGenerations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [now, setNow] = useState(Date.now());
  const previewRequestRef = useRef(0);

  const activeCategory = categories.find((item) => item.id === categoryId) || categories[0];
  const activeTool = activeCategory.tools.find((item) => item.id === toolId) || activeCategory.tools[0];
  const selectedModel = models.find((item) => item.id === modelId) || null;
  const activeGeneration = generations.find((item) => item.id === activeId) || null;
  const voiceReady = activeCategory.id === "voice" && activeTool.ready;
  const emotionSupported = toolId !== "voice-emotion" || capabilities?.supports_instructions === true;
  const canGenerate = voiceReady && Boolean(selectedModel) && Boolean(voice) && Boolean(format) &&
    Boolean(prompt.trim()) && estimate?.estimate_available === true && !submitting && !capabilityLoading && emotionSupported;

  const loadHistory = useCallback(async () => {
    const data = await invokeAudio({ action: "list" });
    setGenerations(data.generations || []);
    return data.generations || [];
  }, []);

  const loadModels = useCallback(async () => {
    const data = await invokeAudio({ action: "models" });
    const speechModels = Array.isArray(data.models?.speech) ? data.models.speech : [];
    setModels(speechModels);
    setModelId((current) => current && speechModels.some((item) => item.id === current)
      ? current
      : speechModels.find((item) => Array.isArray(item.supported_voices) && item.supported_voices.length)?.id || speechModels[0]?.id || "");
    setCatalogError("");
    return speechModels;
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([loadModels(), loadHistory()])
      .catch((error) => {
        if (!mounted) return;
        setCatalogError(error.message || "Could not load audio models.");
        toast.error(error.message || "Could not load Voice & Audio.");
      })
      .finally(() => { if (mounted) setCatalogLoading(false); });
    return () => { mounted = false; };
  }, [loadModels, loadHistory]);

  useEffect(() => {
    if (!modelId) {
      setCapabilities(null);
      return;
    }
    let cancelled = false;
    setCapabilityLoading(true);
    invokeAudio({ action: "capabilities", kind: "speech", model: modelId })
      .then((data) => {
        if (cancelled) return;
        setCapabilities(data);
        const nextVoices = Array.isArray(data.voices) ? data.voices : [];
        const nextFormats = Array.isArray(data.supported_formats) ? data.supported_formats : [];
        setVoice((current) => nextVoices.includes(current) ? current : nextVoices[0] || "");
        const nextLanguages = Array.isArray(data.languages) ? data.languages : [];
        setLanguage((current) => nextLanguages.includes(current) ? current : nextLanguages[0] || "");
        setFormat((current) => nextFormats.includes(current) ? current : nextFormats.includes("mp3") ? "mp3" : nextFormats[0] || "");
        if (data.supports_speed && data.speed_range) {
          setSpeed((current) => Math.min(data.speed_range.max, Math.max(data.speed_range.min, current)));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCapabilities(null);
          toast.error(error.message || "Could not load this model's capabilities.");
        }
      })
      .finally(() => { if (!cancelled) setCapabilityLoading(false); });
    return () => { cancelled = true; };
  }, [modelId]);

  useEffect(() => {
    setEstimate(null);
    if (!modelId || !prompt.trim() || !voiceReady) {
      setEstimateLoading(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setEstimateLoading(true);
      invokeAudio({ action: "estimate", model: modelId, text: prompt })
        .then((data) => { if (!cancelled) setEstimate(data); })
        .catch(() => { if (!cancelled) setEstimate({ estimate_available: false }); })
        .finally(() => { if (!cancelled) setEstimateLoading(false); });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [modelId, prompt, voiceReady]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadPreview = useCallback(async (generation) => {
    if (!generation?.output_bytes || !["completed", "completed_settlement_pending"].includes(generation.status)) {
      setPreviewUrl("");
      return;
    }
    const request = ++previewRequestRef.current;
    setPreviewLoading(true);
    setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error("Please sign in again to play this audio.");
      const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/audioStudio?action=content&id=${encodeURIComponent(generation.id)}`;
      const response = await fetch(endpoint, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "This audio output is no longer available.");
      }
      const blob = await response.blob();
      const nextUrl = URL.createObjectURL(blob);
      if (request !== previewRequestRef.current) {
        URL.revokeObjectURL(nextUrl);
        return;
      }
      setPreviewUrl(nextUrl);
    } catch (error) {
      if (request === previewRequestRef.current) toast.error(error.message || "Could not load the audio preview.");
    } finally {
      if (request === previewRequestRef.current) setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeGeneration) loadPreview(activeGeneration);
    else {
      previewRequestRef.current += 1;
      setPreviewLoading(false);
      setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
    }
  }, [activeGeneration?.id, activeGeneration?.status, activeGeneration?.output_bytes, loadPreview]);

  useEffect(() => () => {
    previewRequestRef.current += 1;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const chooseCategory = (nextCategory) => {
    const category = categories.find((item) => item.id === nextCategory);
    if (!category) return;
    setCategoryId(nextCategory);
    setToolId(category.tools[0].id);
    setEstimate(null);
  };

  const generate = async () => {
    if (!canGenerate) {
      if (toolId === "voice-emotion" && !emotionSupported) toast.error("This model does not support expressive voice instructions.");
      else if (!estimate?.estimate_available) toast.error("A verified price estimate is required before generation.");
      return;
    }
    setSubmitting(true);
    try {
      const data = await invokeAudio({
        action: "generate",
        request_id: crypto.randomUUID(),
        tool: toolId,
        model: modelId,
        text: prompt.trim(),
        voice,
        response_format: format,
        ...(capabilities?.supports_language && language ? { language } : {}),
        ...(capabilities?.supports_speed ? { speed } : {}),
        ...(capabilities?.supports_instructions ? {
          instructions: toolId === "voice-emotion" ? voicePresets.find((item) => item.value === emotion)?.label || emotion : instructions,
        } : {}),
      });
      const created = data.generation;
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      if (created.status === "completed_settlement_pending") {
        toast.message("Audio is ready. Credit settlement is being reconciled.");
      } else if (created.status === "completed_output_unavailable") {
        toast.error(created.error_message || "The provider completed the request, but the audio file could not be stored.");
      } else {
        toast.success("Audio generated successfully.");
      }
    } catch (error) {
      toast.error(error.message || "Could not generate audio.");
      if (error.code === "insufficient_credits") await loadHistory().catch(() => {});
    } finally {
      setSubmitting(false);
    }
  };

  const reconcile = async (generation) => {
    try {
      const data = await invokeAudio({ action: "reconcile", id: generation.id });
      setGenerations((current) => current.map((item) => item.id === generation.id ? data.generation : item));
      toast.success("Audio billing has been reconciled.");
    } catch (error) {
      toast.error(error.message || "Billing reconciliation is still pending.");
    }
  };

  const removeGeneration = async (generation) => {
    try {
      await invokeAudio({ action: "delete", id: generation.id });
      setGenerations((current) => current.filter((item) => item.id !== generation.id));
      if (activeId === generation.id) setActiveId(null);
      toast.success("Audio removed. Billing records remain protected.");
    } catch (error) {
      toast.error(error.message || "Could not remove this audio.");
    }
  };

  const downloadAudio = () => {
    if (!previewUrl || !activeGeneration) return;
    const extension = String(activeGeneration.output_mime_type || "audio/mpeg").split("/")[1] || "mp3";
    const anchor = document.createElement("a");
    anchor.href = previewUrl;
    anchor.download = `hudby-audio-${activeGeneration.id}.${extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const selectedCategoryTools = activeCategory.tools;
  const currentToolIsReady = activeTool.ready;

  return (
    <div className="voice-audio h-full min-h-0 flex flex-col overflow-hidden">
      <header className="voice-audio__header">
        <div className="voice-audio__brand">
          <span className="voice-audio__brand-icon"><AudioLines size={21} /></span>
          <div className="min-w-0">
            <h1>Voice &amp; Audio Studio</h1>
            <p>Generate natural voice tracks now. Audio processing and understanding are being verified.</p>
          </div>
        </div>
        <div className="voice-audio__header-meta">
          <span><span className="voice-audio__live-dot" /> OpenRouter models</span>
          <span>Private temporary outputs · 24-hour retention</span>
        </div>
      </header>

      <nav className="voice-audio__categories" aria-label="Audio tool categories">
        {categories.map((category) => {
          const Icon = category.icon;
          return (
            <button key={category.id} type="button" role="tab" aria-selected={categoryId === category.id}
              className={categoryId === category.id ? "voice-audio__category is-active" : "voice-audio__category"}
              onClick={() => chooseCategory(category.id)}>
              <Icon size={15} />
              <span>{category.label}</span>
              <small>{category.tools.length}</small>
            </button>
          );
        })}
      </nav>

      <div className="voice-audio__layout">
        <aside className="voice-audio__tools hudby-glass-card">
          <div className="voice-audio__panel-heading">
            <span>WORKFLOWS</span>
            <span>{selectedCategoryTools.length.toString().padStart(2, "0")}</span>
          </div>
          <div className="voice-audio__tool-list">
            {selectedCategoryTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button key={tool.id} type="button" className={toolId === tool.id ? "voice-audio__tool is-active" : "voice-audio__tool"}
                  onClick={() => { setToolId(tool.id); setEstimate(null); }}>
                  <span className="voice-audio__tool-icon"><Icon size={15} /></span>
                  <span className="voice-audio__tool-copy">
                    <span>{tool.label}</span>
                    {!tool.ready && <small>Coming soon</small>}
                  </span>
                  {tool.ready ? <span className="voice-audio__tool-dot" /> : <span className="voice-audio__soon">SOON</span>}
                </button>
              );
            })}
          </div>
          <div className="voice-audio__tool-footer">
            <span className="voice-audio__live-dot" />
            <span>Capabilities verified from live model metadata</span>
          </div>
        </aside>

        <main className="voice-audio__workspace hudby-glass-card">
          {currentToolIsReady ? (
            <>
              <div className="voice-audio__workspace-top">
                <div>
                  <div className="voice-audio__eyebrow">{activeCategory.label}</div>
                  <h2>{activeTool.label}</h2>
                  <p>{activeTool.description}</p>
                </div>
                <span className="voice-audio__status"><span className="voice-audio__live-dot" /> READY</span>
              </div>

              {catalogLoading ? (
                <div className="voice-audio__loading"><Loader2 className="animate-spin" size={18} /> Loading live speech models…</div>
              ) : catalogError ? (
                <div className="voice-audio__error"><AlertCircle size={16} /> {catalogError}<button type="button" onClick={() => { setCatalogLoading(true); Promise.all([loadModels(), loadHistory()]).finally(() => setCatalogLoading(false)); }}><RefreshCw size={13} /> Retry</button></div>
              ) : !models.length ? (
                <div className="voice-audio__empty"><AudioLines size={28} /><strong>No speech models are currently available</strong><span>Refresh the model catalogue and try again.</span></div>
              ) : (
                <div className="voice-audio__composer">
                  <div className="voice-audio__control-grid">
                    <label className="voice-audio__field voice-audio__field--model">
                      <span>MODEL</span>
                      <ModelPicker kind="audio" models={models} value={modelId} onChange={setModelId} disabled={submitting} loading={capabilityLoading} />
                    </label>
                    <label className="voice-audio__field">
                      <span>VOICE</span>
                      <select className="voice-audio__select" value={voice} onChange={(event) => setVoice(event.target.value)} disabled={!capabilities?.voices?.length || submitting}>
                        {(capabilities?.voices || []).map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </label>
                    <label className="voice-audio__field">
                      <span>OUTPUT FORMAT</span>
                      <select className="voice-audio__select" value={format} onChange={(event) => setFormat(event.target.value)} disabled={!capabilities?.supported_formats?.length || submitting}>
                        {(capabilities?.supported_formats || []).map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}
                      </select>
                    </label>
                  </div>

                  {capabilities?.supports_language && capabilities.languages?.length > 0 && (
                    <label className="voice-audio__field">
                      <span>LANGUAGE</span>
                      <select className="voice-audio__select" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={submitting}>
                        {capabilities.languages.map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </label>
                  )}

                  {capabilityLoading && <div className="voice-audio__inline-note"><Loader2 size={13} className="animate-spin" /> Checking model-specific voice and format support…</div>}
                  {!capabilityLoading && capabilities && !capabilities.voices?.length && (
                    <div className="voice-audio__notice"><AlertCircle size={14} /> This model does not publish a verified voice list. Select another model.</div>
                  )}

                  <label className="voice-audio__field voice-audio__script-field">
                    <span>YOUR SCRIPT <small>{prompt.length.toLocaleString()} / {(selectedModel?.max_input_characters || 200000).toLocaleString()}</small></span>
                    <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={selectedModel?.max_input_characters || 200000}
                      placeholder="Write or paste the text you want to turn into speech…" rows={9} disabled={submitting} />
                  </label>

                  {toolId === "voice-emotion" && capabilities?.supports_instructions && (
                    <label className="voice-audio__field">
                      <span>DELIVERY STYLE</span>
                      <select className="voice-audio__select" value={emotion} onChange={(event) => setEmotion(event.target.value)}>
                        {voicePresets.map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
                      </select>
                      <small className="voice-audio__hint">Presets are translated into provider instructions. Actual expression depends on the selected model.</small>
                    </label>
                  )}

                  {toolId !== "voice-emotion" && capabilities?.supports_instructions && (
                    <label className="voice-audio__field">
                      <span>VOICE INSTRUCTIONS <small>OPTIONAL</small></span>
                      <textarea className="voice-audio__instructions" value={instructions} onChange={(event) => setInstructions(event.target.value)}
                        maxLength={2000} rows={2} placeholder="Describe tone, pacing and delivery…" disabled={submitting} />
                    </label>
                  )}

                  {capabilities?.supports_speed && capabilities.speed_range && (
                    <div className="voice-audio__speed-row">
                      <div><span>Speaking speed</span><small>{Number(speed).toFixed(2)}×</small></div>
                      <input type="range" min={capabilities.speed_range.min} max={capabilities.speed_range.max} step="0.05"
                        value={speed} onChange={(event) => setSpeed(Number(event.target.value))} disabled={submitting} />
                      <div className="voice-audio__range-labels"><span>{capabilities.speed_range.min}×</span><span>{capabilities.speed_range.max}×</span></div>
                    </div>
                  )}

                  {toolId === "voice-emotion" && !capabilities?.supports_instructions && (
                    <div className="voice-audio__notice"><AlertCircle size={14} /> This model does not expose expressive instructions. Choose a compatible model to use Voice Emotion.</div>
                  )}

                  <div className="voice-audio__generate-row">
                    <div className="voice-audio__estimate">
                      <span>ESTIMATED COST</span>
                      {estimateLoading ? <strong><Loader2 size={13} className="animate-spin" /> Calculating…</strong>
                        : estimate?.estimate_available ? <strong>{formatCredits(estimate.customer_charge_cents)} credits</strong>
                        : <strong className="is-muted">Pricing unavailable</strong>}
                      <small>{estimate?.estimate_available ? "Final charge is reconciled against OpenRouter usage." : "Generation stays disabled until a safe estimate is available."}</small>
                    </div>
                    <button type="button" className="voice-audio__generate" onClick={generate} disabled={!canGenerate}>
                      {submitting ? <><Loader2 size={15} className="animate-spin" /> Generating…</> : <><Sparkles size={15} /> Generate audio</>}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="voice-audio__coming-soon">
              <span className="voice-audio__coming-icon"><activeTool.icon size={25} /></span>
              <span className="voice-audio__eyebrow">{activeCategory.label}</span>
              <h2>{activeTool.label}</h2>
              <p>{activeTool.description}</p>
              <span className="voice-audio__coming-badge">COMING SOON</span>
              <small>This workflow will appear here when its provider support, billing and output handling have been verified. It will not charge credits while unavailable.</small>
            </div>
          )}
        </main>

        <aside className="voice-audio__history hudby-glass-card">
          <div className="voice-audio__history-heading">
            <div><span className="voice-audio__eyebrow">YOUR WORKSPACE</span><h2>Recent audio</h2></div>
            <button type="button" title="Refresh history" onClick={() => loadHistory().catch((error) => toast.error(error.message))}><RefreshCw size={14} /></button>
          </div>
          <div className="voice-audio__history-list">
            {!generations.length ? (
              <div className="voice-audio__history-empty"><AudioLines size={23} /><strong>No audio yet</strong><span>Your generated audio will appear here.</span></div>
            ) : generations.map((item) => (
              <button type="button" key={item.id} onClick={() => setActiveId(item.id)}
                className={activeId === item.id ? "voice-audio__history-item is-active" : "voice-audio__history-item"}>
                <span className="voice-audio__history-icon"><AudioLines size={16} /></span>
                <span className="voice-audio__history-copy">
                  <strong>{toolName(item.tool)}</strong>
                  <small>{item.actual_model || item.model}</small>
                  <small>{statusLabels[item.status] || item.status} · {new Date(item.created_at).toLocaleDateString()}</small>
                  {item.expires_at && <small>{formatRemaining(item.expires_at, now)}</small>}
                </span>
                <span className={item.status === "completed" ? "voice-audio__history-dot is-ready" : "voice-audio__history-dot"} />
              </button>
            ))}
          </div>
        </aside>
      </div>

      {activeGeneration && (
        <section className="voice-audio__output hudby-glass-card">
          <div className="voice-audio__output-heading">
            <div><span className="voice-audio__eyebrow">GENERATION OUTPUT</span><strong>{toolName(activeGeneration.tool)}</strong></div>
            <div className="voice-audio__output-actions">
              {activeGeneration.status === "completed_settlement_pending" && activeGeneration.openrouter_generation_id && <button type="button" onClick={() => reconcile(activeGeneration)} className="voice-audio__secondary"><RefreshCw size={13} /> Reconcile billing</button>}
              {previewUrl && <button type="button" onClick={downloadAudio} className="voice-audio__secondary"><ArrowDownToLine size={13} /> Download</button>}
              <button type="button" onClick={() => removeGeneration(activeGeneration)} className="voice-audio__icon-button" aria-label="Remove audio"><Trash2 size={14} /></button>
              <button type="button" onClick={() => setActiveId(null)} className="voice-audio__icon-button" aria-label="Close output"><X size={14} /></button>
            </div>
          </div>
          {previewLoading ? <div className="voice-audio__player-loading"><Loader2 size={16} className="animate-spin" /> Loading secure audio preview…</div>
            : previewUrl ? <audio className="voice-audio__player" controls src={previewUrl} />
            : <div className="voice-audio__output-empty"><AlertCircle size={15} /> {activeGeneration.error_message || "This output is unavailable or has expired."}</div>}
          <div className="voice-audio__output-meta">
            <span><Clock3 size={12} /> {formatRemaining(activeGeneration.expires_at, now)}</span>
            <span>Actual charge: {activeGeneration.customer_charge_cents == null ? "Pending" : formatCredits(activeGeneration.customer_charge_cents) + " credits"}</span>
            <span>{statusLabels[activeGeneration.status] || activeGeneration.status}</span>
          </div>
        </section>
      )}
    </div>
  );
}
