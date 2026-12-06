import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle, ArrowDownToLine, AudioLines, BookOpen, Captions, Check,
  Clock3, FileAudio, Headphones, Languages, Loader2, Mic, Music2,
  Podcast, RefreshCw, Search, ShieldCheck, Sparkles, Trash2, Upload, Users, Wand2, X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
import ModelPicker from "@/components/hudby/ModelPicker";
import AudioCreationTools from "@/components/hudby/AudioCreationTools";
import TemporaryOutputNotice from "@/components/hudby/TemporaryOutputNotice";
import "./VoiceAudio.css";

const invokeAudio = async (body) => {
  const { data, error } = await supabase.functions.invoke("audioStudio", { body });
  if (error) throw new Error(error.message || "Voice & Audio service request failed.");
  if (data?.error) {
    const failure = Object.assign(new Error(data.error), { code: data.code });
    throw failure;
  }
  return data;
};


const invokeAudioForm = async (formData) => {
  const { data, error } = await supabase.functions.invoke("audioStudio", { body: formData });
  if (error) throw new Error(error.message || "Audio processing request failed.");
  if (data?.error) {
    const failure = Object.assign(new Error(data.error), { code: data.code });
    throw failure;
  }
  return data;
};


function canReconcileGeneration(generation) {
  if (!generation?.openrouter_generation_id) {
    return ["music-generation", "sound-effects", "background-music"].includes(generation?.tool) &&
      Number.isFinite(Number(generation?.settings?.fixed_provider_cost_usd)) && Number(generation.settings.fixed_provider_cost_usd) > 0;
  }
  try {
    const refs = JSON.parse(generation.openrouter_generation_id);
    if (generation.tool === "translation") {
      const pending = Array.isArray(generation.settings?.pending_provider_stages) ? generation.settings.pending_provider_stages : [];
      const known = generation.settings?.known_provider_costs || {};
      if (pending.length) return pending.every((stage) => typeof refs?.[stage] === "string" && Boolean(refs[stage]));
      return ["transcription", "translation"].every((stage) => known[stage] != null && Number.isFinite(Number(known[stage])) && Number(known[stage]) >= 0);
    }
    if (["narrator", "audiobook"].includes(generation.tool) && generation.settings?.long_form === true) {
      const pending = Array.isArray(generation.settings?.pending_provider_indexes) ? generation.settings.pending_provider_indexes : [];
      const known = generation.settings?.known_provider_costs?.chunks || [];
      const providerRefs = Array.isArray(refs?.refs) ? refs.refs : [];
      const expectedChunks = Number(generation.settings?.chunk_count || 0);
      if (pending.length) return pending.every((index) => typeof providerRefs[index] === "string" && Boolean(providerRefs[index]));
      return expectedChunks > 0 && known.length === expectedChunks &&
        known.every((value) => value != null && Number.isFinite(Number(value)) && Number(value) >= 0);
    }
    if (["podcast", "conversation"].includes(generation.tool)) {
      const pending = Array.isArray(generation.settings?.pending_provider_stages) ? generation.settings.pending_provider_stages : [];
      const known = generation.settings?.known_provider_costs || {};
      const scriptOnly = pending.length === 1 && pending[0] === "script" ||
        (pending.length === 0 && generation.settings?.workflow_stage === "scripted_incomplete" && known.speech == null);
      const requiredStages = scriptOnly ? ["script"] : ["script", "speech"];
      if (pending.length) return pending.every((stage) => typeof refs?.[stage] === "string" && Boolean(refs[stage]));
      return requiredStages.every((stage) => known[stage] != null && Number.isFinite(Number(known[stage])) && Number(known[stage]) >= 0);
    }
    return true;
  } catch {
    return generation.tool !== "translation" && !["narrator", "audiobook", "podcast", "conversation"].includes(generation.tool);
  }
}

async function fileToBase64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

function formatDuration(seconds) {
  if (!Number.isFinite(Number(seconds)) || Number(seconds) < 0) return "—";
  const total = Math.floor(Number(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function captionTimestamp(seconds, separator = ",") {
  const safe = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const whole = Math.floor(safe % 60);
  const millis = Math.floor((safe - Math.floor(safe)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(whole).padStart(2, "0")}${separator}${String(millis).padStart(3, "0")}`;
}

function captionRows(result) {
  const segments = Array.isArray(result?.segments) ? result.segments : [];
  const words = Array.isArray(result?.words) ? result.words : [];
  const hasWordSpeakers = words.some((item) => item.speaker_label != null || item.speaker_id != null || item.speaker != null);
  if (segments.length && !hasWordSpeakers) return segments.map((item) => ({
    start: Number(item.start || 0),
    end: Number(item.end || 0),
    text: String(item.text || item.transcript || ""),
    speaker: item.speaker_label ?? item.speaker_id ?? item.speaker ?? null,
  })).filter((item) => item.text.trim());
  if (words.length) {
    const grouped = [];
    for (const item of words) {
      const text = String(item.word || item.text || "").trim();
      if (!text) continue;
      const speaker = item.speaker_label ?? item.speaker_id ?? item.speaker ?? null;
      const start = Number(item.start || 0);
      const end = Number(item.end || start);
      const previous = grouped[grouped.length - 1];
      if (previous && previous.speaker === speaker && start - previous.end < 0.8 && previous.text.length < 88) {
        previous.text += (previous.text.endsWith(" ") ? "" : " ") + text;
        previous.end = end;
      } else {
        grouped.push({ start, end, text, speaker });
      }
    }
    return grouped;
  }
  return segments.map((item) => ({
    start: Number(item.start || 0),
    end: Number(item.end || 0),
    text: String(item.text || item.transcript || ""),
    speaker: item.speaker_label ?? item.speaker_id ?? item.speaker ?? null,
  })).filter((item) => item.text.trim());
}

const categories = [
  {
    id: "voice",
    label: "Voice Generation",
    icon: Mic,
    tools: [
      { id: "text-to-speech", label: "Text to Speech", icon: AudioLines, ready: true, description: "Turn text into natural speech." },
      { id: "voice-generator", label: "AI Voice Generator", icon: Wand2, ready: true, description: "Generate speech from your script." },
      { id: "voiceover", label: "Voiceover Generator", icon: Headphones, ready: true, description: "Make voiceovers for your content." },
      { id: "narrator", label: "AI Narrator", icon: BookOpen, ready: true, description: "Generate long-form narration." },
      { id: "audiobook", label: "AI Audiobook Maker", icon: BookOpen, ready: true, description: "Create consistent audiobook chapters." },
      { id: "podcast", label: "AI Podcast Generator", icon: Podcast, ready: true, description: "Build a podcast with multiple speakers." },
      { id: "conversation", label: "AI Conversation Generator", icon: Users, ready: true, description: "Generate multi-speaker dialogue." },
      { id: "voice-emotion", label: "Voice Emotion", icon: Sparkles, ready: true, description: "Add supported emotion and delivery cues." },
      { id: "voice-cloning", label: "AI Voice Cloning", icon: Mic, ready: true, description: "Generate from a voice reference with consent." },
    ],
  },
  {
    id: "processing",
    label: "Audio Processing",
    icon: FileAudio,
    tools: [
      { id: "speech-to-text", label: "Speech to Text", icon: FileAudio, ready: true, description: "Turn speech into text." },
      { id: "transcription", label: "Audio Transcription", icon: Captions, ready: true, description: "Transcribe with timestamps." },
      { id: "translation", label: "Audio Translation", icon: Languages, ready: true, description: "Transcribe and translate audio." },
      { id: "speaker-identification", label: "Speaker Identification", icon: Users, ready: true, description: "Identify speakers in a recording." },
      { id: "diarization", label: "Speaker Diarization", icon: Users, ready: true, description: "Separate speech into speaker turns." },
      { id: "captioning", label: "Audio Captioning", icon: Captions, ready: true, description: "Create captions with SRT and VTT export." },
    ],
  },
  {
    id: "understanding",
    label: "Audio Understanding",
    icon: Headphones,
    tools: [
      { id: "audio-summary", label: "Audio Summarizer", icon: FileAudio, ready: true, description: "Summarize key points and actions." },
      { id: "audio-understanding", label: "Audio Understanding", icon: Headphones, ready: true, description: "Ask questions about audio." },
    ],
  },
  {
    id: "creation",
    label: "Audio Creation",
    icon: Music2,
    tools: [
      { id: "music-generation", label: "Music Generation", icon: Music2, ready: true, description: "Generate original music and short clips." },
      { id: "sound-effects", label: "Sound Effects", icon: AudioLines, ready: true, description: "Create custom sound effects." },
      { id: "background-music", label: "Background Music", icon: Music2, ready: true, description: "Create short background music beds." },
      { id: "audio-enhancement", label: "Audio Enhancement", icon: Sparkles, ready: true, description: "Clean speech locally in your browser." },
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
  finalizing: "Assembling audio",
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
  const location = useLocation();
  const navigate = useNavigate();
  const [categoryId, setCategoryId] = useState("voice");
  const [toolSearch, setToolSearch] = useState("");
  const [toolId, setToolId] = useState("text-to-speech");
  const [models, setModels] = useState([]);
  const [transcriptionModels, setTranscriptionModels] = useState([]);
  const [transcriptionModelId, setTranscriptionModelId] = useState("");
  const [understandingModels, setUnderstandingModels] = useState([]);
  const [understandingModelId, setUnderstandingModelId] = useState("");
  const [translationModels, setTranslationModels] = useState([]);
  const [translationModelId, setTranslationModelId] = useState("");
  const [scriptModelId, setScriptModelId] = useState("");
  const [translationTargetLanguage, setTranslationTargetLanguage] = useState("Spanish");
  const [modelId, setModelId] = useState("");
  const [capabilities, setCapabilities] = useState(null);
  const [transcriptionCapabilities, setTranscriptionCapabilities] = useState(null);
  const [transcriptionCapabilityLoading, setTranscriptionCapabilityLoading] = useState(false);
  const [understandingCapabilities, setUnderstandingCapabilities] = useState(null);
  const [understandingCapabilityLoading, setUnderstandingCapabilityLoading] = useState(false);
  const [capabilityLoading, setCapabilityLoading] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [handoffNotice, setHandoffNotice] = useState("");
  const [voice, setVoice] = useState("");
  const [voiceReferenceFile, setVoiceReferenceFile] = useState(null);
  const [voiceCloneConsent, setVoiceCloneConsent] = useState(false);
  const [speakerCount, setSpeakerCount] = useState(2);
  const [speakerConfigs, setSpeakerConfigs] = useState([{ name: "Host", voice: "" }, { name: "Guest", voice: "" }, { name: "Speaker 3", voice: "" }, { name: "Speaker 4", voice: "" }]);
  const [scriptStyle, setScriptStyle] = useState("Conversational");
  const [generatedScript, setGeneratedScript] = useState("");
  const [generatedScriptTitle, setGeneratedScriptTitle] = useState("");
  const [generatedScriptGenerationId, setGeneratedScriptGenerationId] = useState(null);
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
  const [audioFile, setAudioFile] = useState(null);
  const [sourceVideoGenerationId, setSourceVideoGenerationId] = useState(null);
  const [audioDuration, setAudioDuration] = useState(null);
  const [transcriptionEstimate, setTranscriptionEstimate] = useState(null);
  const [transcriptionEstimateLoading, setTranscriptionEstimateLoading] = useState(false);
  const [transcriptionSubmitting, setTranscriptionSubmitting] = useState(false);
  const [processingLanguage, setProcessingLanguage] = useState("");
  const [processingPrompt, setProcessingPrompt] = useState("");
  const [includeTimestamps, setIncludeTimestamps] = useState(false);
  const [timestampGranularity, setTimestampGranularity] = useState("segment");
  const [diarize, setDiarize] = useState(false);
  const [numSpeakers, setNumSpeakers] = useState(2);
  const [transcriptResult, setTranscriptResult] = useState(null);
  const [understandingQuestion, setUnderstandingQuestion] = useState("");
  const [understandingSubmitting, setUnderstandingSubmitting] = useState(false);
  const [understandingResult, setUnderstandingResult] = useState(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [now, setNow] = useState(Date.now());
  const previewRequestRef = useRef(0);
  const handoffHandledRef = useRef(false);
  const fileInputRef = useRef(null);

  const activeCategory = categories.find((item) => item.id === categoryId) || categories[0];
  const activeTool = activeCategory.tools.find((item) => item.id === toolId) || activeCategory.tools[0];
  const selectedModel = models.find((item) => item.id === modelId) || null;
  const selectedTranscriptionModel = transcriptionModels.find((item) => item.id === transcriptionModelId) || null;
  const selectedUnderstandingModel = understandingModels.find((item) => item.id === understandingModelId) || null;
  const selectedTranslationModel = translationModels.find((item) => item.id === translationModelId) || null;
  const activeGeneration = generations.find((item) => item.id === activeId) || null;

  useEffect(() => {
    const handoff = location.state?.hudbyHandoff;
    if (!handoff || handoff.target !== "voice-audio") {
      handoffHandledRef.current = false;
      return;
    }
    if (handoffHandledRef.current) return;
    const category = categories.find((item) => item.tools.some((tool) => tool.id === handoff.toolId));
    if (!category) {
      handoffHandledRef.current = true;
      toast.error("This audio handoff is not supported.");
      navigate(location.pathname, { replace: true, state: null });
      return;
    }
    handoffHandledRef.current = true;
    setCategoryId(category.id);
    setToolId(handoff.toolId);
    setPrompt(String(handoff.prompt || "").slice(0, 2000));
    setActiveId(null);
    setVoiceReferenceFile(null);
    setVoiceCloneConsent(false);
    setPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
    if (handoff.toolId === "captioning" && handoff.file instanceof File) {
      setAudioFile(handoff.file);
      setAudioDuration(Number(handoff.durationSeconds) > 0 ? Number(handoff.durationSeconds) : null);
      setSourceVideoGenerationId(String(handoff.sourceVideoGenerationId || ""));
      setTranscriptResult(null);
      setUnderstandingResult(null);
      setProcessingLanguage("");
      setProcessingPrompt("");
      setIncludeTimestamps(true);
      setTimestampGranularity("segment");
      setHandoffNotice("The video's audio track was extracted locally. Only the audio file is sent to the existing captioning workflow; the original video stays in your private Video Studio library.");
      toast.info("Video audio is ready. Choose a transcription model and review its credit estimate before generating captions.");
    } else {
      setSourceVideoGenerationId(null);
      setHandoffNotice(handoff.toolId === "voiceover"
        ? "The video's original prompt is loaded as a starting script. Review and edit the spoken text before generating."
        : "The video's creative brief is loaded as a text prompt. The original video file is not attached to audio generation.");
      toast.info(handoff.toolId === "voiceover"
        ? "The video's prompt was imported as a starting voiceover script. Review and edit it before generating."
        : "The video's creative brief was imported. Adjust the audio prompt before generating; the video file itself is not attached.");
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    const saved = activeGeneration?.settings?.transcript_result;
    if (saved && typeof saved === "object") {
      setTranscriptResult({
        ...saved,
        generationId: activeGeneration.id,
        tool: activeGeneration.tool,
        status: activeGeneration.status,
        error: activeGeneration.error_message || null,
        sourceVideoGenerationId: activeGeneration.settings?.source_video_generation_id || null,
      });
    } else {
      setTranscriptResult((current) => current?.generationId === activeGeneration?.id ? null : current);
    }
  }, [activeGeneration?.id, activeGeneration?.settings?.transcript_result, activeGeneration?.status, activeGeneration?.error_message]);

  useEffect(() => {
    if (activeGeneration?.script_content) {
      setGeneratedScript(activeGeneration.script_content);
      setGeneratedScriptTitle(activeGeneration.settings?.script_title || "");
      setGeneratedScriptGenerationId(activeGeneration.id);
    } else {
      setGeneratedScript("");
      setGeneratedScriptTitle("");
      setGeneratedScriptGenerationId(null);
    }
  }, [activeGeneration?.id, activeGeneration?.script_content]);


  const voiceReady = activeCategory.id === "voice" && activeTool.ready;
  const emotionSupported = toolId !== "voice-emotion" || capabilities?.supports_instructions === true;
  const isLongFormTool = ["narrator", "audiobook"].includes(toolId);
  const isCloningTool = toolId === "voice-cloning";
  const isScriptedTool = ["podcast", "conversation"].includes(toolId);
  const selectedMultiSpeakerProvider = (capabilities?.multi_speaker_providers_by_format?.[format] || []).find((provider) => capabilities?.multi_speaker_voices_by_provider?.[provider]?.length > 0) || "";
  const scriptedVoiceChoices = capabilities?.multi_speaker_voices_by_provider?.[selectedMultiSpeakerProvider] || [];
  const scriptedVoiceChoiceKey = scriptedVoiceChoices.join("|");
  useEffect(() => {
    if (!isLongFormTool && !isCloningTool && !isScriptedTool) return;
    const source = isCloningTool ? capabilities?.voice_cloning_formats : isScriptedTool ? capabilities?.multi_speaker_formats : capabilities?.supported_formats;
    if (!source?.length) return;
    const available = source.filter((item) => ["mp3", "wav"].includes(item));
    if (available.length && !available.includes(format)) setFormat(available[0]);
  }, [isLongFormTool, isCloningTool, isScriptedTool, capabilities, format]);

  useEffect(() => {
    if (!isScriptedTool || !scriptedVoiceChoices.length) return;
    setSpeakerConfigs((current) => current.map((speaker, index) => ({
      ...speaker,
      voice: scriptedVoiceChoices.includes(speaker.voice) ? speaker.voice : scriptedVoiceChoices[index % scriptedVoiceChoices.length],
    })));
  }, [isScriptedTool, scriptedVoiceChoiceKey]);

  const activeSpeakers = speakerConfigs.slice(0, speakerCount);
  const cloneReady = !isCloningTool || (capabilities?.supports_voice_cloning === true && Boolean(voiceReferenceFile) && voiceCloneConsent && ["mp3", "wav"].includes(format));
  const scriptedReady = !isScriptedTool || (
    Boolean(selectedMultiSpeakerProvider) && capabilities?.supports_multi_speaker === true &&
    capabilities?.multi_speaker_formats?.includes(format) &&
    translationModels.some((item) => item.id === scriptModelId) &&
    activeSpeakers.every((speaker) => speaker.name.trim() && speaker.voice && scriptedVoiceChoices.includes(speaker.voice)) &&
    new Set(activeSpeakers.map((speaker) => speaker.name.trim().toLowerCase())).size === speakerCount &&
    new Set(activeSpeakers.map((speaker) => speaker.voice)).size >= 2
  );
  const canGenerate = voiceReady && Boolean(selectedModel) && (isCloningTool || isScriptedTool || Boolean(voice)) && Boolean(format) &&
    Boolean(prompt.trim()) && estimate?.estimate_available === true && !submitting && !capabilityLoading && emotionSupported && cloneReady && scriptedReady &&
    (!isLongFormTool || (capabilities?.supports_long_form === true && ["mp3", "wav"].includes(format)));
  const processingDiarizationRequired = categoryId === "processing" && toolId !== "translation" &&
    (["speaker-identification", "diarization"].includes(toolId) || diarize);
  const processingTimestampsRequired = categoryId === "processing" && toolId !== "translation" &&
    (["transcription", "captioning"].includes(toolId) || includeTimestamps);
  const canTranscribe = categoryId === "processing" &&
    Boolean(audioFile && audioFile.size <= 20 * 1024 * 1024 && Number(audioDuration) > 0 && selectedTranscriptionModel) &&
    Boolean(transcriptionCapabilities) && transcriptionEstimate?.estimate_available === true &&
    !catalogLoading && !transcriptionCapabilityLoading && !transcriptionEstimateLoading && !transcriptionSubmitting &&
    (!processingDiarizationRequired || transcriptionCapabilities?.supports_diarization === true) &&
    (!processingTimestampsRequired || transcriptionCapabilities?.supports_timestamps === true) &&
    (!transcriptionCapabilities?.max_audio_seconds || Number(audioDuration) <= Number(transcriptionCapabilities.max_audio_seconds)) &&
    (toolId !== "translation" || Boolean(selectedTranslationModel && translationTargetLanguage.trim()));
  const canUnderstand = categoryId === "understanding" &&
    Boolean(audioFile && audioFile.size <= 5 * 1024 * 1024 && selectedUnderstandingModel) &&
    understandingCapabilities?.estimate_available === true && !catalogLoading &&
    !understandingCapabilityLoading && !understandingSubmitting &&
    (toolId !== "audio-understanding" || Boolean(understandingQuestion.trim()));

  const loadHistory = useCallback(async () => {
    const data = await invokeAudio({ action: "list" });
    setGenerations(data.generations || []);
    return data.generations || [];
  }, []);

  const hasLongFormInProgress = generations.some((item) => (item.settings?.long_form === true || item.settings?.scripted_background === true) && ["processing", "finalizing"].includes(item.status));
  useEffect(() => {
    if (!hasLongFormInProgress) return;
    const timer = window.setInterval(() => { loadHistory().catch(() => {}); }, 5000);
    return () => window.clearInterval(timer);
  }, [hasLongFormInProgress, loadHistory]);

  const loadModels = useCallback(async () => {
    const data = await invokeAudio({ action: "models" });
    const speechModels = Array.isArray(data.models?.speech) ? data.models.speech : [];
    const durationModels = (Array.isArray(data.models?.transcription) ? data.models.transcription : [])
      .filter((item) => ["duration", "token"].includes(item.pricing_basis));
    const audioInputModels = Array.isArray(data.models?.understanding) ? data.models.understanding : [];
    const textModels = Array.isArray(data.models?.translation) ? data.models.translation : [];
    setModels(speechModels);
    setTranscriptionModels(durationModels);
    setUnderstandingModels(audioInputModels);
    setTranslationModels(textModels);
    setModelId((current) => current && speechModels.some((item) => item.id === current)
      ? current
      : speechModels[0]?.id || "");
    setTranscriptionModelId((current) => current && durationModels.some((item) => item.id === current)
      ? current
      : durationModels[0]?.id || "");
    setUnderstandingModelId((current) => current && audioInputModels.some((item) => item.id === current)
      ? current
      : audioInputModels[0]?.id || "");
    setTranslationModelId((current) => current && textModels.some((item) => item.id === current)
      ? current
      : textModels[0]?.id || "");
    setScriptModelId((current) => current && textModels.some((item) => item.id === current)
      ? current
      : textModels[0]?.id || "");
    setCatalogError("");
    return speechModels;
  }, []);

  const retryModelCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError("");
    try {
      await loadModels();
    } catch (error) {
      setCatalogError(error.message || "Could not load audio models.");
    } finally {
      setCatalogLoading(false);
    }
  }, [loadModels]);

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
      invokeAudio({ action: "estimate", model: modelId, text: prompt, tool: toolId, ...(isScriptedTool ? { script_model: scriptModelId } : {}) })
        .then((data) => { if (!cancelled) setEstimate(data); })
        .catch(() => { if (!cancelled) setEstimate({ estimate_available: false }); })
        .finally(() => { if (!cancelled) setEstimateLoading(false); });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [modelId, prompt, voiceReady, toolId, scriptModelId]);


  useEffect(() => {
    if (categoryId !== "processing" || !transcriptionModelId) {
      setTranscriptionCapabilities(null);
      return;
    }
    let cancelled = false;
    setTranscriptionCapabilityLoading(true);
    invokeAudio({ action: "capabilities", kind: "transcription", model: transcriptionModelId })
      .then((data) => {
        if (cancelled) return;
        setTranscriptionCapabilities(data);
        setProcessingLanguage("");
        setProcessingPrompt("");
        setDiarize(false);
        setIncludeTimestamps(false);
        setTimestampGranularity("segment");
      })
      .catch((error) => {
        if (!cancelled) {
          setTranscriptionCapabilities(null);
          toast.error(error.message || "Could not load transcription capabilities.");
        }
      })
      .finally(() => { if (!cancelled) setTranscriptionCapabilityLoading(false); });
    return () => { cancelled = true; };
  }, [categoryId, transcriptionModelId]);

  useEffect(() => {
    setTranscriptionEstimate(null);
    setAudioDuration(null);
    if (!audioFile || !transcriptionModelId || categoryId !== "processing" ||
        (toolId === "translation" && (!translationModelId || !translationTargetLanguage.trim()))) {
      setTranscriptionEstimateLoading(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setTranscriptionEstimateLoading(true);
      const form = new FormData();
      form.set("action", toolId === "translation" ? "inspect_translation" : "inspect");
      form.set("model", transcriptionModelId);
      form.set("transcription_model", transcriptionModelId);
      form.set("file", audioFile);
      if (toolId === "translation") {
        form.set("translation_model", translationModelId);
        form.set("target_language", translationTargetLanguage.trim());
        if (processingLanguage) form.set("language", processingLanguage);
      }
      invokeAudioForm(form)
        .then((data) => {
          if (cancelled) return;
          setAudioDuration(Number(data.duration_seconds));
          setTranscriptionEstimate(data);
        })
        .catch((error) => {
          if (!cancelled) {
            setAudioDuration(null);
            setTranscriptionEstimate({ estimate_available: false });
            toast.error(error.message || "This audio file could not be inspected.");
          }
        })
        .finally(() => { if (!cancelled) setTranscriptionEstimateLoading(false); });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [audioFile, transcriptionModelId, categoryId, toolId, translationModelId, translationTargetLanguage]);


  useEffect(() => {
    if (categoryId !== "understanding" || !understandingModelId) {
      setUnderstandingCapabilities(null);
      return;
    }
    let cancelled = false;
    setUnderstandingCapabilityLoading(true);
    invokeAudio({ action: "capabilities", kind: "understanding", model: understandingModelId })
      .then((data) => { if (!cancelled) setUnderstandingCapabilities(data); })
      .catch((error) => {
        if (!cancelled) {
          setUnderstandingCapabilities(null);
          toast.error(error.message || "Could not load audio-input model capabilities.");
        }
      })
      .finally(() => { if (!cancelled) setUnderstandingCapabilityLoading(false); });
    return () => { cancelled = true; };
  }, [categoryId, understandingModelId]);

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
      const signedPayload = await response.json().catch(() => ({}));
      if (!response.ok || !signedPayload.signed_url) {
        throw new Error(signedPayload.error || "This audio output is no longer available.");
      }
      const audioResponse = await fetch(signedPayload.signed_url, { cache: "no-store" });
      if (!audioResponse.ok) throw new Error("The secure audio link expired. Select the output again to refresh it.");
      const blob = await audioResponse.blob();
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
      else if (isCloningTool && !cloneReady) toast.error("Choose a verified cloning model, upload an MP3 or WAV reference, and confirm voice permissions.");
      else if (isScriptedTool && !scriptedReady) toast.error("Choose a compatible multi-speaker route, script model, and distinct voices for every speaker.");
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
        ...(!isCloningTool && !isScriptedTool ? { voice } : {}),
        response_format: format,
        ...(!isCloningTool && !isScriptedTool && capabilities?.supports_language && language ? { language } : {}),
        ...(!isCloningTool && !isScriptedTool && capabilities?.supports_speed ? { speed } : {}),
        ...(capabilities?.supports_instructions && !isScriptedTool ? {
          instructions: toolId === "voice-emotion" ? voicePresets.find((item) => item.value === emotion)?.label || emotion : instructions,
        } : {}),
        ...(isCloningTool ? {
          reference_audio: { data: await fileToBase64(voiceReferenceFile), mime_type: voiceReferenceFile.type || (voiceReferenceFile.name.toLowerCase().endsWith(".wav") ? "audio/wav" : "audio/mpeg") },
          consent_confirmed: voiceCloneConsent,
        } : {}),
        ...(isScriptedTool ? {
          script_model: scriptModelId,
          speaker_count: speakerCount,
          speakers: activeSpeakers,
          style: scriptStyle,
        } : {}),
      });
      const created = data.generation;
      if (isScriptedTool) {
        setGeneratedScript(data.script || "");
        setGeneratedScriptTitle(data.script_title || "");
        setGeneratedScriptGenerationId(created.id);
      } else {
        setGeneratedScript("");
        setGeneratedScriptTitle("");
        setGeneratedScriptGenerationId(null);
      }
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      if (created.status === "processing" && (created.settings?.long_form || created.settings?.scripted_background)) {
        toast.message("Audio queued. Progress will update automatically.");
      } else if (created.status === "completed_settlement_pending") {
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


  const chooseAudioFile = (file) => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Audio uploads are limited to 20 MB.");
      return;
    }
    setAudioFile(file);
    setSourceVideoGenerationId(null);
    setTranscriptResult(null);
    setUnderstandingResult(null);
    setTranscriptionEstimate(null);
  };

  const processAudio = async () => {
    if (!canTranscribe) {
      if (processingDiarizationRequired && !transcriptionCapabilities?.supports_diarization) toast.error("This model does not have verified diarization support.");
      else if (processingTimestampsRequired && !transcriptionCapabilities?.supports_timestamps) toast.error("This model does not have verified timestamp support.");
      else toast.error("Choose a supported audio file and model with a verified cost estimate.");
      return;
    }
    setTranscriptionSubmitting(true);
    try {
      const form = new FormData();
      const isTranslation = toolId === "translation";
      form.set("action", isTranslation ? "translate" : "transcribe");
      form.set("request_id", crypto.randomUUID());
      form.set("file", audioFile);
      if (sourceVideoGenerationId) form.set("source_video_generation_id", sourceVideoGenerationId);
      if (isTranslation) {
        form.set("transcription_model", transcriptionModelId);
        form.set("translation_model", translationModelId);
        form.set("target_language", translationTargetLanguage.trim());
      } else {
        form.set("tool", toolId);
        form.set("model", transcriptionModelId);
        if (processingLanguage) form.set("language", processingLanguage);
        if (processingPrompt) form.set("prompt", processingPrompt);
        if (processingDiarizationRequired) {
          form.set("diarize", "true");
          if (numSpeakers) form.set("num_speakers", String(numSpeakers));
        }
        if (processingTimestampsRequired) form.append("timestamp_granularities[]", toolId === "captioning" ? timestampGranularity : "segment");
      }
      const data = await invokeAudioForm(form);
      const created = data.generation;
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      setTranscriptResult({
        generationId: created.id,
        tool: toolId,
        transcript: isTranslation ? data.translation : data.transcript,
        originalTranscript: isTranslation ? data.transcript : null,
        segments: data.segments || [],
        words: data.words || [],
        language: isTranslation ? translationTargetLanguage.trim() : data.language || null,
        duration: data.duration || audioDuration,
        status: created.status,
        error: data.translation_error || created.error_message,
      });
      if (created.status === "processing" && created.settings?.long_form) {
        toast.message("Narration queued. Progress will update automatically.");
      } else if (created.status === "completed_settlement_pending") {
        toast.message(isTranslation ? "Translation received. Credit settlement is being reconciled." : "Transcript received. Credit settlement is being reconciled.");
      } else if (created.status === "completed_output_unavailable") {
        toast.error(created.error_message || "The provider did not return a usable transcript.");
      } else {
        toast.success(isTranslation ? "Audio translated successfully." : "Audio processed successfully.");
      }
    } catch (error) {
      toast.error(error.message || "Could not process this audio.");
      if (error.code === "insufficient_credits") await loadHistory().catch(() => {});
    } finally {
      setTranscriptionSubmitting(false);
    }
  };

  const downloadTranscript = (formatName = "txt") => {
    if (!transcriptResult) return;
    const original = formatName === "original";
    const exportFormat = original ? "txt" : formatName;
    const rows = captionRows(transcriptResult);
    let content = original ? (transcriptResult.originalTranscript || "") : (transcriptResult.transcript || "");
    if (exportFormat === "srt" || exportFormat === "vtt") {
      if (!rows.length) {
        toast.error("This model did not return timestamped segments.");
        return;
      }
      const blocks = rows.map((row, index) => {
        const speaker = row.speaker != null ? `Speaker ${String(row.speaker).replace(/^speaker[_ -]?/i, "")}: ` : "";
        const text = speaker + row.text.trim();
        const start = captionTimestamp(row.start, exportFormat === "srt" ? "," : ".");
        const end = captionTimestamp(row.end, exportFormat === "srt" ? "," : ".");
        return exportFormat === "srt" ? `${index + 1}\n${start} --> ${end}\n${text}` : `${start} --> ${end}\n${text}`;
      });
      content = (exportFormat === "vtt" ? "WEBVTT\n\n" : "") + blocks.join("\n\n");
    }
    const blob = new Blob([content], { type: exportFormat === "vtt" ? "text/vtt;charset=utf-8" : "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `hudby-transcript-${transcriptResult.generationId}.${exportFormat}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const copyTranscript = async () => {
    if (!transcriptResult?.transcript) return;
    try {
      await navigator.clipboard.writeText(transcriptResult.transcript);
      toast.success("Transcript copied.");
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };


  const processUnderstanding = async () => {
    if (!canUnderstand) {
      if (audioFile && audioFile.size > 5 * 1024 * 1024) toast.error("Audio understanding uploads are limited to 5 MB.");
      else toast.error("Choose an audio file, an audio-input model and a valid maximum credit reservation.");
      return;
    }
    setUnderstandingSubmitting(true);
    try {
      const dataBase64 = await fileToBase64(audioFile);
      const data = await invokeAudio({
        action: "understand",
        request_id: crypto.randomUUID(),
        tool: toolId,
        model: understandingModelId,
        question: understandingQuestion.trim(),
        input_audio: { data: dataBase64 },
      });
      const created = data.generation;
      setGenerations((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setActiveId(created.id);
      setUnderstandingResult({
        generationId: created.id,
        result: data.result || "",
        status: created.status,
        error: created.error_message,
      });
      if (created.status === "completed_settlement_pending") {
        toast.message("Audio analysis received. Credit settlement is being reconciled.");
      } else if (created.status === "completed_output_unavailable") {
        toast.error(created.error_message || "The model did not return an analysis.");
      } else {
        toast.success("Audio analysis completed.");
      }
    } catch (error) {
      toast.error(error.message || "Could not analyze this audio.");
      if (error.code === "insufficient_credits") await loadHistory().catch(() => {});
    } finally {
      setUnderstandingSubmitting(false);
    }
  };

  const copyUnderstanding = async () => {
    if (!understandingResult?.result) return;
    try {
      await navigator.clipboard.writeText(understandingResult.result);
      toast.success("Analysis copied.");
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };

  const downloadUnderstanding = () => {
    if (!understandingResult?.result) return;
    const blob = new Blob([understandingResult.result], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `hudby-audio-analysis-${understandingResult.generationId}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const reconcile = async (generation) => {
    try {
      const data = await invokeAudio({ action: "reconcile", id: generation.id });
      setGenerations((current) => current.map((item) => item.id === generation.id ? data.generation : item));
      setTranscriptResult((current) => current?.generationId === generation.id ? { ...current, status: data.generation.status, error: data.generation.error_message } : current);
      setUnderstandingResult((current) => current?.generationId === generation.id ? { ...current, status: data.generation.status, error: data.generation.error_message } : current);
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
      if (transcriptResult?.generationId === generation.id) setTranscriptResult(null);
      if (understandingResult?.generationId === generation.id) setUnderstandingResult(null);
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
  const normalizedToolSearch = toolSearch.trim().toLowerCase();
  const visibleCategoryTools = normalizedToolSearch
    ? selectedCategoryTools.filter((tool) => `${tool.label} ${tool.description}`.toLowerCase().includes(normalizedToolSearch))
    : selectedCategoryTools;
  const currentToolIsReady = activeTool.ready;
  const ActiveToolIcon = activeTool.icon;

  return (
    <div className="voice-audio h-full min-h-0 flex flex-col overflow-hidden" data-category-id={categoryId} data-tool-id={toolId}>
      <header className="voice-audio__header">
        <div className="voice-audio__brand">
          <span className="voice-audio__brand-icon"><AudioLines size={21} /></span>
          <div className="min-w-0">
            <h1>Voice &amp; Audio Studio</h1>
            <p>Generate speech, process recordings and understand audio with live OpenRouter models.</p>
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

      {handoffNotice && (
        <div className="voice-audio__handoff-note">
          <div className="voice-audio__handoff-copy">
            <strong>Context imported from Video Studio</strong>
            <span>{handoffNotice}</span>
          </div>
          <button type="button" onClick={() => setHandoffNotice("")} aria-label="Dismiss video context notice" className="voice-audio__handoff-dismiss"><X size={14} /></button>
        </div>
      )}
      <div className="voice-audio__layout">
        <aside className="voice-audio__tools hudby-glass-card">
          <div className="voice-audio__panel-heading">
            <span>WORKFLOWS</span>
            <span>{selectedCategoryTools.length.toString().padStart(2, "0")}</span>
          </div>
          <label className="voice-audio__tool-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" value={toolSearch} onChange={(event) => setToolSearch(event.target.value)} placeholder={`Search ${selectedCategoryTools.length} workflows…`} aria-label="Search audio workflows" />
          </label>
          <div className="voice-audio__tool-list">
            {visibleCategoryTools.length ? visibleCategoryTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button key={tool.id} type="button" aria-pressed={toolId === tool.id} className={toolId === tool.id ? "voice-audio__tool is-active" : "voice-audio__tool"}
                  onClick={() => { setToolId(tool.id); setEstimate(null); }}>
                  <span className="voice-audio__tool-icon"><Icon size={15} /></span>
                  <span className="voice-audio__tool-copy">
                    <span>{tool.label}</span>
                    <small>{tool.description}</small>
                  </span>
                  {tool.ready ? <span className="voice-audio__tool-dot" /> : <span className="voice-audio__soon">SOON</span>}
                </button>
              );
            }) : <div className="voice-audio__tool-empty">No workflows match your search.</div>}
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

              {categoryId === "voice" ? (
                catalogLoading ? (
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
                      <ModelPicker kind="audio" models={models} value={modelId} onChange={setModelId} disabled={submitting} loading={capabilityLoading} onRetry={retryModelCatalog} />
                    </label>
                    {!isCloningTool && !isScriptedTool && <label className="voice-audio__field">
                      <span>VOICE</span>
                      <select className="voice-audio__select" value={voice} onChange={(event) => setVoice(event.target.value)} disabled={!capabilities?.voices?.length || submitting}>
                        {(capabilities?.voices || []).map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </label>}
                    <label className="voice-audio__field">
                      <span>OUTPUT FORMAT</span>
                      <select className="voice-audio__select" value={format} onChange={(event) => setFormat(event.target.value)} disabled={!(isCloningTool ? capabilities?.voice_cloning_formats : isScriptedTool ? capabilities?.multi_speaker_formats : capabilities?.supported_formats)?.length || submitting}>
                        {(isCloningTool ? (capabilities?.voice_cloning_formats || []) : isScriptedTool ? (capabilities?.multi_speaker_formats || []) : (capabilities?.supported_formats || [])).filter((item) => (!isLongFormTool && !isCloningTool && !isScriptedTool) || ["mp3", "wav"].includes(item)).map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}
                      </select>
                    </label>
                  </div>

                  {!isCloningTool && !isScriptedTool && capabilities?.supports_language && capabilities.languages?.length > 0 && (
                    <label className="voice-audio__field">
                      <span>LANGUAGE</span>
                      <select className="voice-audio__select" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={submitting}>
                        {capabilities.languages.map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </label>
                  )}

                  {capabilityLoading && <div className="voice-audio__inline-note"><Loader2 size={13} className="animate-spin" /> Checking model-specific voice and format support…</div>}
                  {!capabilityLoading && capabilities && !isCloningTool && !isScriptedTool && !capabilities.voices?.length && (
                    <div className="voice-audio__notice"><AlertCircle size={14} /> This model does not publish a verified voice list. Select another model.</div>
                  )}

                  {isScriptedTool && (
                    <section className="voice-audio__scripted-panel">
                      <div className="voice-audio__section-heading"><span>01</span><div><strong>Build your cast</strong><small>Choose the script direction, speaker count and a distinct supported voice for each participant</small></div></div>
                      <div className="voice-audio__control-grid">
                        <label className="voice-audio__field">
                          <span>SCRIPT MODEL</span>
                          <select className="voice-audio__select" value={scriptModelId} onChange={(event) => setScriptModelId(event.target.value)} disabled={!translationModels.length || submitting}>
                            {translationModels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                          </select>
                        </label>
                        <label className="voice-audio__field">
                          <span>NUMBER OF SPEAKERS</span>
                          <select className="voice-audio__select" value={speakerCount} onChange={(event) => setSpeakerCount(Number(event.target.value))} disabled={submitting}>
                            {[2, 3, 4].map((count) => <option key={count} value={count}>{count} speakers</option>)}
                          </select>
                        </label>
                        <label className="voice-audio__field">
                          <span>SHOW STYLE</span>
                          <select className="voice-audio__select" value={scriptStyle} onChange={(event) => setScriptStyle(event.target.value)} disabled={submitting}>
                            {["Conversational", "Educational", "Interview", "Storytelling", "Professional", "Debate"].map((style) => <option key={style} value={style}>{style}</option>)}
                          </select>
                        </label>
                      </div>
                      <div className="voice-audio__speaker-grid">
                        {activeSpeakers.map((speaker, index) => (
                          <div className="voice-audio__speaker-card" key={index}>
                            <div className="voice-audio__speaker-card-heading"><span>{String(index + 1).padStart(2, "0")}</span><strong>{speaker.name.trim() || `Speaker ${index + 1}`}</strong><small>VOICE ASSIGNMENT</small></div>
                            <div className="voice-audio__speaker-row">
                            <label className="voice-audio__field">
                              <span>SPEAKER NAME</span>
                              <input className="voice-audio__select" value={speaker.name} maxLength={32} onChange={(event) => setSpeakerConfigs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} disabled={submitting} />
                            </label>
                            <label className="voice-audio__field">
                              <span>ASSIGNED VOICE</span>
                              <select className="voice-audio__select" value={speaker.voice} onChange={(event) => setSpeakerConfigs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, voice: event.target.value } : item))} disabled={!scriptedVoiceChoices.length || submitting}>
                                {scriptedVoiceChoices.map((item) => <option key={item} value={item}>{item}</option>)}
                              </select>
                            </label>
                            </div>
                          </div>
                        ))}
                      </div>
                      {!capabilityLoading && !capabilities?.supports_multi_speaker && <div className="voice-audio__notice"><AlertCircle size={14} /> This model has no verified multi-speaker provider route. Select a compatible TTS model.</div>}
                      <small className="voice-audio__hint">HUDBY generates the dialogue with your selected text model, then sends speaker-labelled turns to a provider-verified multi-speaker TTS route. The script is returned in this session and is not saved to history.</small>
                    </section>
                  )}

                  {isCloningTool && (
                    <div className="voice-audio__clone-panel">
                      <div className="voice-audio__section-heading"><span>01</span><div><strong>Voice reference</strong><small>Use a recording you own or have permission to use · MP3 or WAV · 5 MB maximum</small></div></div>
                      <label className="voice-audio__clone-upload" htmlFor="voice-clone-reference-file">
                        <Upload size={18} />
                        <strong>{voiceReferenceFile ? "Replace reference recording" : "Choose reference recording"}</strong>
                        <small>{voiceReferenceFile ? `${voiceReferenceFile.name} · ${(voiceReferenceFile.size / (1024 * 1024)).toFixed(2)} MB` : "A clean, short recording works best"}</small>
                        <input id="voice-clone-reference-file" type="file" accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav" disabled={submitting}
                          onChange={(event) => { const file = event.target.files?.[0] || null; if (file && file.size > 5 * 1024 * 1024) { toast.error("Voice reference recordings are limited to 5 MB."); event.target.value = ""; return; } setVoiceReferenceFile(file); setVoiceCloneConsent(false); event.target.value = ""; }} />
                      </label>
                      {voiceReferenceFile && <button type="button" className="voice-audio__clone-remove" onClick={() => { setVoiceReferenceFile(null); setVoiceCloneConsent(false); }}>Remove reference recording</button> }
                      <label className="voice-audio__consent">
                        <input type="checkbox" checked={voiceCloneConsent} onChange={(event) => setVoiceCloneConsent(event.target.checked)} disabled={submitting} />
                        <span>I own this voice or have explicit permission to use this recording. I will not use generated speech to impersonate, deceive, defraud, or misrepresent another person.</span>
                      </label>
                      <div className="voice-audio__notice"><ShieldCheck size={14} /> The reference recording is processed in memory for this request and is not saved to HUDBY storage or generation history.</div>
                      {!capabilityLoading && !capabilities?.supports_voice_cloning && <div className="voice-audio__notice"><AlertCircle size={14} /> This model has no provider endpoint with verified voice-cloning support. Select a compatible model.</div>}
                    </div>
                  )}

                  <section className="voice-audio__script-stage">
                  <div className="voice-audio__section-heading"><span>02</span><div><strong>{isScriptedTool ? "Set the conversation direction" : toolId === "audiobook" ? "Prepare your manuscript" : toolId === "narrator" ? "Write your narration" : "Write your script"}</strong><small>{isLongFormTool ? "Long-form text is split at paragraph boundaries and assembled into one audio output" : isScriptedTool ? "Describe the episode or exchange; HUDBY creates the speaker-labelled dialogue" : "Enter the words you want spoken"}</small></div></div>
                  <label className="voice-audio__field voice-audio__script-field">
                    <span>{isScriptedTool ? (toolId === "podcast" ? "PODCAST TOPIC" : "CONVERSATION PROMPT") : toolId === "audiobook" ? "YOUR MANUSCRIPT" : toolId === "narrator" ? "NARRATION TEXT" : "YOUR SCRIPT"} <small>{prompt.length.toLocaleString()} / {(isLongFormTool ? 200000 : isScriptedTool ? 2000 : selectedModel?.max_input_characters || 2000).toLocaleString()}</small></span>
                    <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={isLongFormTool ? 200000 : isScriptedTool ? 2000 : selectedModel?.max_input_characters || 2000}
                      placeholder={isScriptedTool ? "Describe the topic, key points, and direction for the episode or conversation…" : toolId === "audiobook" ? "Paste your manuscript. Markdown headings or Chapter 1, Chapter 2 labels are detected as chapter boundaries…" : toolId === "narrator" ? "Paste the long-form text you want narrated…" : "Write or paste the text you want to turn into speech…"} rows={9} disabled={submitting} />
                    {isScriptedTool && <small className="voice-audio__hint">The topic is used to generate a spoken dialogue. The script model and TTS model are billed together using a conservative maximum reservation.</small>}
                    {isLongFormTool && <small className="voice-audio__hint">{capabilities?.supports_long_form ? "Text is split at paragraph boundaries into model-sized segments and combined into one audio file. Audiobooks also detect Markdown or Chapter headings." : "Select a speech model with a published input limit and MP3 or WAV support to enable long-form generation."}</small>}
                  </label>
                  {isLongFormTool && (
                    <div className="voice-audio__manuscript-metrics" aria-live="polite">
                      <div className="voice-audio__manuscript-metric"><strong>{prompt.trim() ? prompt.trim().split(/\s+/).filter(Boolean).length.toLocaleString() : "0"}</strong><span>Words</span></div>
                      <div className="voice-audio__manuscript-metric"><strong>{prompt.split(/\n/).filter((line) => /^(?:#{1,6}\s+|chapter\s+\d+\b)/i.test(line.trim())).length.toLocaleString()}</strong><span>Chapter headings</span></div>
                      <div className="voice-audio__manuscript-metric"><strong>{prompt.length.toLocaleString()}</strong><span>Characters</span></div>
                    </div>
                  )}
                  </section>

                  {toolId === "voice-emotion" && capabilities?.supports_instructions && (
                    <label className="voice-audio__field">
                      <span>DELIVERY STYLE</span>
                      <select className="voice-audio__select" value={emotion} onChange={(event) => setEmotion(event.target.value)}>
                        {voicePresets.map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
                      </select>
                      <small className="voice-audio__hint">Presets are translated into provider instructions. Actual expression depends on the selected model.</small>
                    </label>
                  )}

                  {toolId !== "voice-emotion" && !isScriptedTool && capabilities?.supports_instructions && (
                    <label className="voice-audio__field">
                      <span>VOICE INSTRUCTIONS <small>OPTIONAL</small></span>
                      <textarea className="voice-audio__instructions" value={instructions} onChange={(event) => setInstructions(event.target.value)}
                        maxLength={2000} rows={2} placeholder="Describe tone, pacing and delivery…" disabled={submitting} />
                    </label>
                  )}

                  {!isCloningTool && !isScriptedTool && capabilities?.supports_speed && capabilities.speed_range && (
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
                      <span>{toolId === "translation" || ["token_maximum", "long_form_maximum", "script_and_audio_maximum"].includes(estimate?.estimate_kind) ? "MAXIMUM RESERVATION" : "ESTIMATED COST"}</span>
                      {estimateLoading ? <strong><Loader2 size={13} className="animate-spin" /> Calculating…</strong>
                        : estimate?.estimate_available ? <strong>{formatCredits(estimate.customer_charge_cents)} credits</strong>
                        : <strong className="is-muted">Pricing unavailable</strong>}
                      <small>{estimate?.estimate_available ? ["token_maximum", "long_form_maximum"].includes(estimate.estimate_kind) ? "Conservative maximum uses the model context and output limit; final billing uses actual provider usage." : estimate.estimate_kind === "script_and_audio_maximum" ? "Maximum reservation covers both script generation and multi-speaker audio. Final billing uses actual provider usage." : "Final charge is reconciled against OpenRouter usage." : "Generation stays disabled until a safe estimate is available."}</small>
                    </div>
                    <button type="button" className="voice-audio__generate" onClick={generate} disabled={!canGenerate}>
                      {submitting ? <><Loader2 size={15} className="animate-spin" /> Generating…</> : <><Sparkles size={15} /> {toolId === "audiobook" ? "Create audiobook" : toolId === "narrator" ? "Generate narration" : toolId === "podcast" ? "Generate podcast" : toolId === "conversation" ? "Generate conversation" : "Generate audio"}</>}
                    </button>
                  </div>
                </div>
                )
              ) : categoryId === "processing" ? (
                catalogLoading ? (
                  <div className="voice-audio__loading"><Loader2 className="animate-spin" size={18} /> Loading transcription models…</div>
                ) : !transcriptionModels.length ? (
                  <div className="voice-audio__empty"><FileAudio size={28} /><strong>No supported transcription models are currently available</strong><span>Refresh the live model catalogue and try again.</span></div>
                ) : (
                  <div className="voice-audio__processing">
                    <div className="voice-audio__control-grid voice-audio__processing-model">
                      <label className="voice-audio__field voice-audio__field--model">
                        <span>TRANSCRIPTION MODEL</span>
                        <ModelPicker kind="audio" models={transcriptionModels} value={transcriptionModelId} onChange={setTranscriptionModelId} disabled={transcriptionSubmitting} loading={transcriptionCapabilityLoading} onRetry={retryModelCatalog} />
                      </label>
                      <div className="voice-audio__processing-model-note">
                        <span>TRANSCRIPTION PRICING</span>
                        <strong>{toolId === "translation" ? "Audio + language model" : "Per audio second"}</strong>
                        <small>{toolId === "translation" ? "A maximum reservation covers both provider stages." : "Token-priced transcription routes are withheld until safe estimates are available."}</small>
                      </div>
                    </div>

                    {toolId === "translation" && (
                      <div className="voice-audio__translation-controls">
                        <label className="voice-audio__field">
                          <span>TRANSLATION MODEL</span>
                          <ModelPicker kind="audio" models={translationModels} value={translationModelId} onChange={setTranslationModelId} disabled={transcriptionSubmitting} onRetry={retryModelCatalog} />
                        </label>
                        <label className="voice-audio__field">
                          <span>TRANSLATE INTO</span>
                          <input className="voice-audio__text-input" value={translationTargetLanguage} onChange={(event) => setTranslationTargetLanguage(event.target.value)} maxLength={50} placeholder="e.g. Spanish or Chinese (Traditional)" />
                        </label>
                      </div>
                    )}

                    <div className={draggingFile ? "voice-audio__dropzone is-dragging" : "voice-audio__dropzone"}
                      onDragOver={(event) => { event.preventDefault(); setDraggingFile(true); }}
                      onDragLeave={(event) => { event.preventDefault(); setDraggingFile(false); }}
                      onDrop={(event) => { event.preventDefault(); setDraggingFile(false); chooseAudioFile(event.dataTransfer.files?.[0]); }}>
                      <input ref={fileInputRef} type="file" accept=".wav,.mp3,.flac,.m4a,.ogg,.webm,.aac,audio/*" hidden
                        onChange={(event) => chooseAudioFile(event.target.files?.[0])} />
                      {audioFile ? (
                        <div className="voice-audio__file-selected">
                          <span className="voice-audio__file-icon"><FileAudio size={19} /></span>
                          <span><strong>{audioFile.name}</strong><small>{(audioFile.size / (1024 * 1024)).toFixed(2)} MB · {formatDuration(audioDuration)} · {audioFile.type || "Audio file"}</small></span>
                          <button type="button" onClick={() => { setAudioFile(null); setSourceVideoGenerationId(null); setTranscriptResult(null); setUnderstandingResult(null); }} aria-label="Remove selected file"><X size={15} /></button>
                        </div>
                      ) : (
                        <>
                          <span className="voice-audio__drop-icon"><FileAudio size={22} /></span>
                          <strong>Drop an audio file here</strong>
                          <span>or <button type="button" onClick={() => fileInputRef.current?.click()}>browse files</button></span>
                          <small>WAV · MP3 · FLAC · M4A · OGG · WebM · AAC · Up to 20 MB</small>
                        </>
                      )}
                    </div>

                    {audioFile && (
                      <>
                        <div className="voice-audio__processing-controls">
                          {transcriptionCapabilities?.supports_language && (
                            <label className="voice-audio__field">
                              <span>LANGUAGE HINT <small>OPTIONAL · ISO-639-1</small></span>
                              <input className="voice-audio__text-input" value={processingLanguage} onChange={(event) => setProcessingLanguage(event.target.value.toLowerCase())} maxLength={2} placeholder="e.g. en" />
                            </label>
                          )}
                          {toolId !== "translation" && transcriptionCapabilities?.supports_prompt && (
                            <label className="voice-audio__field voice-audio__field--wide">
                              <span>TRANSCRIPTION HINT <small>OPTIONAL</small></span>
                              <input className="voice-audio__text-input" value={processingPrompt} onChange={(event) => setProcessingPrompt(event.target.value)} maxLength={1000} placeholder="Names, technical terms or vocabulary to recognize…" />
                            </label>
                          )}
                        </div>

                        {toolId !== "translation" && transcriptionCapabilities?.supports_timestamps && !["speaker-identification", "diarization"].includes(toolId) && (
                          <div className="voice-audio__option-row">
                            <label className="voice-audio__check"><input type="checkbox" checked={includeTimestamps || ["transcription", "captioning"].includes(toolId)} onChange={(event) => setIncludeTimestamps(event.target.checked)} disabled={["transcription", "captioning"].includes(toolId)} /><span>Include timestamps</span></label>
                            {(includeTimestamps || ["transcription", "captioning"].includes(toolId)) && (
                              <select className="voice-audio__select voice-audio__granularity" value={timestampGranularity} onChange={(event) => setTimestampGranularity(event.target.value)}>
                                <option value="segment">Segment timestamps</option>
                                {transcriptionCapabilities.supports_word_timestamps && <option value="word">Word timestamps</option>}
                              </select>
                            )}
                          </div>
                        )}

                        {toolId !== "translation" && transcriptionCapabilities?.supports_diarization && (
                          <div className="voice-audio__option-row">
                            <label className="voice-audio__check">
                              <input type="checkbox" checked={diarize || ["speaker-identification", "diarization"].includes(toolId)}
                                onChange={(event) => setDiarize(event.target.checked)} disabled={["speaker-identification", "diarization"].includes(toolId)} />
                              <span>Separate speakers</span>
                            </label>
                            {processingDiarizationRequired && (
                              <label className="voice-audio__speaker-count"><span>Speakers</span><input type="number" min="2" max="10" value={numSpeakers} onChange={(event) => setNumSpeakers(Number(event.target.value))} /></label>
                            )}
                          </div>
                        )}

                        {transcriptionCapabilityLoading && <div className="voice-audio__inline-note"><Loader2 size={13} className="animate-spin" /> Verifying provider capabilities…</div>}
                        {["speaker-identification", "diarization"].includes(toolId) && !transcriptionCapabilities?.supports_diarization && (
                          <div className="voice-audio__notice"><AlertCircle size={14} /> This model does not have verified diarization support across its provider routes. Choose a compatible model.</div>
                        )}
                        {toolId === "captioning" && !transcriptionCapabilities?.supports_timestamps && (
                          <div className="voice-audio__notice"><AlertCircle size={14} /> This model does not have verified timestamp support. Choose a compatible model for caption export.</div>
                        )}
                        {audioDuration && transcriptionCapabilities?.max_audio_seconds && audioDuration > transcriptionCapabilities.max_audio_seconds && (
                          <div className="voice-audio__notice"><AlertCircle size={14} /> This model accepts up to {Math.floor(transcriptionCapabilities.max_audio_seconds / 60)} minutes per request.</div>
                        )}

                        <div className="voice-audio__generate-row">
                          <div className="voice-audio__estimate">
                            <span>{transcriptionEstimate?.estimate_kind === "token_maximum" ? "MAXIMUM RESERVATION" : "ESTIMATED COST"}</span>
                            {transcriptionEstimateLoading ? <strong><Loader2 size={13} className="animate-spin" /> Calculating…</strong>
                              : transcriptionEstimate?.estimate_available ? <strong>{formatCredits(transcriptionEstimate.customer_charge_cents)} credits</strong>
                              : <strong className="is-muted">Pricing unavailable</strong>}
                            <small>{toolId === "translation" ? "Maximum reservation covers transcription and translation; final billing uses actual provider usage." : transcriptionEstimate?.estimate_kind === "token_maximum" ? "Conservative maximum uses the model context and output limit; final billing uses actual provider usage." : "Estimate uses detected audio duration. Final billing uses provider-reported usage."}</small>
                          </div>
                          <button type="button" className="voice-audio__generate" onClick={processAudio} disabled={!canTranscribe}>
                            {transcriptionSubmitting ? <><Loader2 size={15} className="animate-spin" /> Processing…</> : <><Sparkles size={15} /> {toolId === "captioning" ? "Generate captions" : toolId === "translation" ? "Translate audio" : "Transcribe audio"}</>}
                          </button>
                        </div>
                      </>
                    )}

                    {transcriptResult?.generationId === activeId && (
                      <div className="voice-audio__transcript">
                        <div className="voice-audio__transcript-heading">
                          <div><span className="voice-audio__eyebrow">RESULT</span><strong>{transcriptResult.tool === "translation" ? "Translated text" : "Transcript"}</strong><small>{transcriptResult.language || "Language not detected"} · {formatDuration(transcriptResult.duration)}</small></div>
                          <div className="voice-audio__transcript-actions">
                            <button type="button" onClick={copyTranscript} disabled={!transcriptResult.transcript}><Check size={13} /> Copy</button>
                            <button type="button" onClick={() => downloadTranscript("txt")} disabled={!transcriptResult.transcript}><ArrowDownToLine size={13} /> TXT</button>
                            {transcriptResult.originalTranscript && <button type="button" onClick={() => downloadTranscript("original")}><ArrowDownToLine size={13} /> Original TXT</button>}
                            {transcriptResult.tool !== "translation" && captionRows(transcriptResult).length > 0 && <button type="button" onClick={() => downloadTranscript("srt")}><Captions size={13} /> SRT</button>}
                            {transcriptResult.tool !== "translation" && captionRows(transcriptResult).length > 0 && <button type="button" onClick={() => downloadTranscript("vtt")}><Captions size={13} /> VTT</button>}
                            {transcriptResult.status === "completed_settlement_pending" && canReconcileGeneration(activeGeneration) && <button type="button" onClick={() => reconcile(activeGeneration)}><RefreshCw size={13} /> Reconcile</button>}
                          </div>
                        </div>
                        {transcriptResult.transcript ? (
                          <div className="voice-audio__transcript-body">
                            {transcriptResult.tool !== "translation" && captionRows(transcriptResult).length > 0 ? captionRows(transcriptResult).map((segment, index) => (
                              <div className="voice-audio__transcript-segment" key={index}>
                                <span>{formatDuration(segment.start)}</span>
                                <p>{segment.speaker != null && <b>Speaker {String(segment.speaker).replace(/^speaker[_ -]?/i, "")}: </b>}{segment.text}</p>
                              </div>
                            )) : <p className="voice-audio__transcript-plain">{transcriptResult.transcript || "No speech was detected in this recording."}</p>}
                          </div>
                        ) : <div className="voice-audio__output-empty"><AlertCircle size={15} /> {transcriptResult.error || "The provider did not return transcript text."}</div>}
                        {transcriptResult.originalTranscript && <details className="voice-audio__original-transcript"><summary>View original transcript</summary><p>{transcriptResult.originalTranscript}</p></details>}
                        {transcriptResult.error && <div className="voice-audio__notice"><AlertCircle size={14} /> {transcriptResult.error}</div>}
                        <small className="voice-audio__retention-note">Transcripts and timestamped captions are saved to your private HUDBY history. Uploaded and extracted source audio is not retained.</small>
                      </div>
                    )}
                  </div>
                )
              ) : categoryId === "understanding" ? (
catalogLoading ? (
                  <div className="voice-audio__loading"><Loader2 className="animate-spin" size={18} /> Loading audio-input models…</div>
                ) : !understandingModels.length ? (
                  <div className="voice-audio__empty"><Headphones size={28} /><strong>No audio-input models are currently available</strong><span>Choose another audio workflow or refresh the model catalogue.</span></div>
                ) : (
                  <div className="voice-audio__processing">
                    <div className="voice-audio__control-grid voice-audio__processing-model">
                      <label className="voice-audio__field voice-audio__field--model">
                        <span>AUDIO-INPUT MODEL</span>
                        <ModelPicker kind="audio" models={understandingModels} value={understandingModelId} onChange={setUnderstandingModelId} disabled={understandingSubmitting} loading={understandingCapabilityLoading} onRetry={retryModelCatalog} />
                      </label>
                      <div className="voice-audio__processing-model-note">
                        <span>INPUT MODE</span>
                        <strong>Native audio understanding</strong>
                        <small>Uses an audio-input model through OpenRouter Chat Completions, not a text-only model.</small>
                      </div>
                    </div>

                    <div className={draggingFile ? "voice-audio__dropzone is-dragging" : "voice-audio__dropzone"}
                      onDragOver={(event) => { event.preventDefault(); setDraggingFile(true); }}
                      onDragLeave={(event) => { event.preventDefault(); setDraggingFile(false); }}
                      onDrop={(event) => { event.preventDefault(); setDraggingFile(false); chooseAudioFile(event.dataTransfer.files?.[0]); }}>
                      <input ref={fileInputRef} type="file" accept=".wav,.mp3,.flac,.m4a,.ogg,.webm,.aac,audio/*" hidden
                        onChange={(event) => chooseAudioFile(event.target.files?.[0])} />
                      {audioFile ? (
                        <div className="voice-audio__file-selected">
                          <span className="voice-audio__file-icon"><FileAudio size={19} /></span>
                          <span><strong>{audioFile.name}</strong><small>{(audioFile.size / (1024 * 1024)).toFixed(2)} MB · {audioFile.type || "Audio file"}</small></span>
                          <button type="button" onClick={() => { setAudioFile(null); setSourceVideoGenerationId(null); setUnderstandingResult(null); setTranscriptResult(null); }} aria-label="Remove selected file"><X size={15} /></button>
                        </div>
                      ) : (
                        <>
                          <span className="voice-audio__drop-icon"><Headphones size={22} /></span>
                          <strong>Drop a recording to analyze</strong>
                          <span>or <button type="button" onClick={() => fileInputRef.current?.click()}>browse files</button></span>
                          <small>WAV · MP3 · FLAC · M4A · OGG · WebM · AAC · Up to 5 MB</small>
                        </>
                      )}
                    </div>

                    {toolId === "audio-understanding" && (
                      <label className="voice-audio__field">
                        <span>YOUR QUESTION</span>
                        <textarea className="voice-audio__instructions" rows={3} value={understandingQuestion} onChange={(event) => setUnderstandingQuestion(event.target.value)}
                          maxLength={3000} placeholder="Ask something about the recording…" />
                      </label>
                    )}
                    {toolId === "audio-summary" && (
                      <div className="voice-audio__inline-note"><Sparkles size={13} /> The model will produce an overview, main topics, key points, decisions and action items where relevant.</div>
                    )}

                    {audioFile && audioFile.size > 5 * 1024 * 1024 && (
                      <div className="voice-audio__notice"><AlertCircle size={14} /> Audio understanding is limited to 5 MB per request to keep in-memory processing bounded.</div>
                    )}
                    {!understandingCapabilities?.estimate_available && !understandingCapabilityLoading && understandingModelId && (
                      <div className="voice-audio__notice"><AlertCircle size={14} /> HUDBY cannot verify a safe maximum reservation for this model. Choose another audio-input model.</div>
                    )}

                    <div className="voice-audio__generate-row">
                      <div className="voice-audio__estimate">
                        <span>MAXIMUM RESERVATION</span>
                        <strong>{understandingCapabilities?.estimate_available ? `${formatCredits(understandingCapabilities.customer_charge_cents)} credits` : "Unavailable"}</strong>
                        <small>Actual charge is reconciled from provider-reported usage.</small>
                      </div>
                      <button type="button" className="voice-audio__generate" onClick={processUnderstanding} disabled={!canUnderstand}>
                        {understandingSubmitting ? <><Loader2 size={15} className="animate-spin" /> Analyzing…</> : <><Sparkles size={15} /> {toolId === "audio-summary" ? "Summarize audio" : "Analyze recording"}</>}
                      </button>
                    </div>

                    {understandingResult?.generationId === activeId && (
                      <div className="voice-audio__transcript">
                        <div className="voice-audio__transcript-heading">
                          <div><span className="voice-audio__eyebrow">RESULT</span><strong>{toolId === "audio-summary" ? "Audio summary" : "Audio analysis"}</strong><small>{statusLabels[understandingResult.status] || understandingResult.status}</small></div>
                          <div className="voice-audio__transcript-actions">
                            <button type="button" onClick={copyUnderstanding} disabled={!understandingResult.result}><Check size={13} /> Copy</button>
                            <button type="button" onClick={downloadUnderstanding} disabled={!understandingResult.result}><ArrowDownToLine size={13} /> TXT</button>
                            {understandingResult.status === "completed_settlement_pending" && activeGeneration?.openrouter_generation_id && <button type="button" onClick={() => reconcile(activeGeneration)}><RefreshCw size={13} /> Reconcile</button>}
                          </div>
                        </div>
                        {understandingResult.result ? <div className="voice-audio__transcript-body"><p className="voice-audio__transcript-plain">{understandingResult.result}</p></div>
                          : <div className="voice-audio__output-empty"><AlertCircle size={15} /> {understandingResult.error || "No analysis text was returned."}</div>}
                        <small className="voice-audio__retention-note">Audio and analysis text are not stored in HUDBY history. The result remains in this session only.</small>
                      </div>
                    )}
                  </div>
                )
              ) : categoryId === "creation" ? (
                <AudioCreationTools
                  toolId={toolId}
                  onGeneration={(generation) => {
                    setGenerations((current) => [generation, ...current.filter((item) => item.id !== generation.id)]);
                    setActiveId(generation.id);
                  }}
                />
              ) : null}
            </>
          ) : (
            <div className="voice-audio__coming-soon">
              <span className="voice-audio__coming-icon"><ActiveToolIcon size={25} /></span>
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
                  <small>{item.expires_at && Date.parse(item.expires_at) <= now ? (item.status === "completed_settlement_pending" ? "Output expired · billing check" : "Output expired") : statusLabels[item.status] || item.status} · {new Date(item.created_at).toLocaleDateString()}</small>
                  {item.expires_at && <small>{formatRemaining(item.expires_at, now)}</small>}
                </span>
                <span className={item.expires_at && Date.parse(item.expires_at) <= now ? "voice-audio__history-dot is-expired" : item.status === "completed" ? "voice-audio__history-dot is-ready" : "voice-audio__history-dot"} />
              </button>
            ))}
          </div>
        </aside>
      </div>

      {activeGeneration && ["text-to-speech", "voice-generator", "voiceover", "voice-emotion", "narrator", "audiobook", "voice-cloning", "podcast", "conversation", "music-generation", "sound-effects", "background-music", "audio-enhancement"].includes(activeGeneration.tool) && (
        <section className="voice-audio__output hudby-glass-card">
          <div className="voice-audio__output-heading">
            <div><span className="voice-audio__eyebrow">GENERATION OUTPUT</span><strong>{toolName(activeGeneration.tool)}</strong></div>
            <div className="voice-audio__output-actions">
              {activeGeneration.status === "completed_settlement_pending" && activeGeneration.openrouter_generation_id && <button type="button" onClick={() => reconcile(activeGeneration)} className="voice-audio__secondary"><RefreshCw size={13} /> Reconcile billing</button>}
              {previewUrl && <button type="button" onClick={downloadAudio} className="voice-audio__secondary"><ArrowDownToLine size={13} /> Download</button>}
              {!["submitting", "processing", "finalizing", "submission_unknown", "completed_settlement_pending"].includes(activeGeneration.status) && <button type="button" onClick={() => removeGeneration(activeGeneration)} className="voice-audio__icon-button" aria-label="Remove audio"><Trash2 size={14} /></button>}
              <button type="button" onClick={() => setActiveId(null)} className="voice-audio__icon-button" aria-label="Close output"><X size={14} /></button>
            </div>
          </div>
          {activeGeneration.expires_at && (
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
                      status: row.status === "completed_settlement_pending" ? row.status : "expired",
                      error_message: "This temporary audio has expired and cannot be recovered.",
                    }
                  : row));
              }}
            />
          )}
          {(activeGeneration.settings?.long_form || activeGeneration.settings?.scripted_background) && ["processing", "finalizing"].includes(activeGeneration.status) ? (
            <div className="voice-audio__long-form-progress">
              <div className="voice-audio__progress-track"><span style={{ width: Math.min(100, Number(activeGeneration.settings.completed_chunks || 0) / Math.max(1, Number(activeGeneration.settings.chunk_count || 1)) * 100) + "%" }} /></div>
              <small>{Number(activeGeneration.settings.completed_chunks || 0)} of {Number(activeGeneration.settings.chunk_count || 0)} audio segments completed. HUDBY will assemble the final file automatically.</small>
            </div>
          ) : previewLoading ? <div className="voice-audio__player-loading"><Loader2 size={16} className="animate-spin" /> Loading secure audio preview…</div>
            : previewUrl ? <audio className="voice-audio__player" controls src={previewUrl} />
            : <div className="voice-audio__output-empty"><AlertCircle size={15} /> {activeGeneration.error_message || "This output is unavailable or has expired."}</div>}
          {["podcast", "conversation"].includes(activeGeneration.tool) && generatedScriptGenerationId === activeGeneration.id && generatedScript && (
            <div className="voice-audio__script-output">
              <div className="voice-audio__script-output-heading">
                <strong>{generatedScriptTitle || "Generated dialogue"}</strong>
                <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(generatedScript); toast.success("Script copied."); } catch { toast.error("Clipboard access is unavailable in this browser."); } }}><Check size={13} /> Copy script</button>
              </div>
              <pre>{generatedScript}</pre>
            </div>
          )}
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
