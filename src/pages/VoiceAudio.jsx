import { useCallback, useEffect, useRef, useState } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import GradientASCIIBackground from "@/components/GradientASCIIBackground";
import DotGrid from "@/components/DotGrid";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle, ArrowDownToLine, AudioLines, BookOpen, Captions, Check, Film, Presentation,
  Clock3, FileAudio, Headphones, Languages, Loader2, Mic, Music2, Pause, Play,
  Podcast, RefreshCw, Search, Sparkles, Trash2, Upload, Users, Wand2, X,
} from "lucide-react";
import { toast } from "sonner";
import { providerLogo } from "@/components/hudby/ChatComposer";
import { supabase } from "@/lib/supabaseClient";
import ModelPicker from "@/components/hudby/ModelPicker";
import AudioCreationTools from "@/components/hudby/AudioCreationTools";
import StudioPromptBar from "@/components/hudby/StudioPromptBar";
import StudioSettingsSkeleton from "@/components/hudby/StudioSettingsSkeleton";
import TemporaryOutputNotice from "@/components/hudby/TemporaryOutputNotice";
import ExpiredOutputDialog from "@/components/hudby/ExpiredOutputDialog";
import "./VoiceAudio.css";
import "./StudioWorkspace.css";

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

async function convertAudioBlobToPcmWav(blob) {
  const AudioContextClass = window.AudioContext;
  if (!AudioContextClass) throw new Error("Audio conversion is not supported in this browser.");
  const context = new AudioContextClass();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const targetRate = 24000;
    const frameCount = Math.ceil(decoded.duration * targetRate);
    const dataBytes = frameCount * 2;
    const wav = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(wav);
    const writeText = (offset, value) => {
      for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
    };
    writeText(0, "RIFF");
    view.setUint32(4, 36 + dataBytes, true);
    writeText(8, "WAVE");
    writeText(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeText(36, "data");
    view.setUint32(40, dataBytes, true);
    const channels = Array.from({ length: decoded.numberOfChannels }, (_, channel) => decoded.getChannelData(channel));
    for (let frame = 0; frame < frameCount; frame++) {
      const sourcePosition = frame * decoded.sampleRate / targetRate;
      const sourceIndex = Math.floor(sourcePosition);
      const fraction = sourcePosition - sourceIndex;
      let sample = 0;
      for (const channel of channels) {
        const first = channel[Math.min(sourceIndex, channel.length - 1)] || 0;
        const second = channel[Math.min(sourceIndex + 1, channel.length - 1)] || 0;
        sample += first + (second - first) * fraction;
      }
      sample /= Math.max(1, channels.length);
      const clipped = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + frame * 2, clipped < 0 ? clipped * 0x8000 : clipped * 0x7fff, true);
    }
    return new File([wav], "hudby-narration.wav", { type: "audio/wav" });
  } finally {
    await context.close().catch(() => {});
  }
}

const categories = [
  {
    id: "voice",
    label: "Audio Generation",
    icon: Mic,
    tools: [
      { id: "text-to-speech", label: "Text to Speech", icon: AudioLines, ready: true, description: "Turn text into natural speech." },
      { id: "voice-generator", label: "Voice Generator", icon: Wand2, ready: true, description: "Generate speech from your script." },
      { id: "voiceover", label: "Voiceover Generator", icon: Headphones, ready: true, description: "Make voiceovers for your content." },
      { id: "narrator", label: "Narrator", icon: BookOpen, ready: true, description: "Generate long-form narration." },
      { id: "audiobook", label: "Audiobook Maker", icon: BookOpen, ready: true, description: "Create consistent audiobook chapters." },
      { id: "podcast", label: "Podcast Generator", icon: Podcast, ready: true, description: "Build a podcast with multiple speakers." },
      { id: "conversation", label: "Conversation Generator", icon: Users, ready: true, description: "Generate multi-speaker dialogue." },
      { id: "voice-emotion", label: "Voice Emotion", icon: Sparkles, ready: true, description: "Add supported emotion and delivery cues." },
      { id: "voice-cloning", label: "Voice Cloning", icon: Mic, ready: true, description: "Generate from a voice reference with consent." },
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
  const [settingsTab, setSettingsTab] = useState("set");
  const [creationSettingsTarget, setCreationSettingsTarget] = useState(null);
  const [toolGuideOpen, setToolGuideOpen] = useState(false);
  const [toolId, setToolId] = useState("text-to-speech");
  const [models, setModels] = useState([]);
  const [multiSpeakerModels, setMultiSpeakerModels] = useState([]);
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
  const [composerExpanded, setComposerExpanded] = useState(true);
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
  const [expiredOutput, setExpiredOutput] = useState(null);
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
  const [libraryAudioUrl, setLibraryAudioUrl] = useState("");
  const [libraryPlayingId, setLibraryPlayingId] = useState(null);
  const [libraryIsPlaying, setLibraryIsPlaying] = useState(false);
  const [libraryLoadingId, setLibraryLoadingId] = useState(null);
  const [libraryDownloadingId, setLibraryDownloadingId] = useState(null);
  const libraryAudioRef = useRef(null);
  const libraryPlayRequestRef = useRef(0);
  const [now, setNow] = useState(Date.now());
  const previewRequestRef = useRef(0);
  const handoffHandledRef = useRef(false);
  // Session-only context; do not store character information in audio generation requests.
  const presenterContextRef=useRef(null);
  const fileInputRef = useRef(null);

  const activeCategory = categories.find((item) => item.id === categoryId) || categories[0];
  const activeTool = activeCategory.tools.find((item) => item.id === toolId) || activeCategory.tools[0];
  const selectedModel = models.find((item) => item.id === modelId) || null;
  const selectedTranscriptionModel = transcriptionModels.find((item) => item.id === transcriptionModelId) || null;
  const selectedUnderstandingModel = understandingModels.find((item) => item.id === understandingModelId) || null;
  const selectedTranslationModel = translationModels.find((item) => item.id === translationModelId) || null;
  const activeGeneration = generations.find((item) => item.id === activeId) || null;
  const audioResultModelId = activeGeneration?.actual_model || activeGeneration?.model || "";
  const audioResultModelRecord = [...models, ...transcriptionModels, ...understandingModels, ...translationModels].find((item) => item.id === audioResultModelId) || null;
  const audioResultProvider = String(audioResultModelRecord?.provider || activeGeneration?.provider || audioResultModelId.split("/")[0] || "AI").toLowerCase();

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
    presenterContextRef.current=handoff.source==="video-presenter-script"&&handoff.toolId==="voiceover"&&typeof handoff.characterId==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(handoff.characterId)?{characterId:handoff.characterId,motionPrompt:String(handoff.motionPrompt||"").slice(0,1000),generationIds:new Set()}:null;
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
  const scriptedModelOptions = multiSpeakerModels.map((item) => item.model).filter((item) => item?.id);
  const outputFormats = (isCloningTool ? capabilities?.voice_cloning_formats || [] : isScriptedTool ? capabilities?.multi_speaker_formats || [] : capabilities?.supported_formats || [])
    .filter((item) => !isLongFormTool || ["mp3", "wav"].includes(item));
  const outputFormatLabel = (item) => isScriptedTool && item === "pcm" ? "WAV" : String(item).toUpperCase();
  const selectedMultiSpeakerProvider = (capabilities?.multi_speaker_providers_by_format?.[format] || []).find((provider) => capabilities?.multi_speaker_voices_by_provider?.[provider]?.length > 0) || "";
  // Prefer the selected provider's endpoint-specific voice list. When OpenRouter
  // publishes voices at the model level instead, use the same verified voice list
  // exposed to the other Voice & Audio tools.
  const scriptedVoiceChoices = capabilities?.multi_speaker_voices_by_provider?.[selectedMultiSpeakerProvider]?.length
    ? capabilities.multi_speaker_voices_by_provider[selectedMultiSpeakerProvider]
    : (capabilities?.voices || []);
  const scriptedVoiceChoiceKey = scriptedVoiceChoices.join("|");
  useEffect(() => {
    if (!isLongFormTool && !isCloningTool && !isScriptedTool) return;
    if (!outputFormats.length) return;
    if (!outputFormats.includes(format)) setFormat(outputFormats[0]);
  }, [isLongFormTool, isCloningTool, isScriptedTool, capabilities, format]);

  useEffect(() => {
    if (!isScriptedTool || !scriptedVoiceChoices.length) return;
    setSpeakerConfigs((current) => current.map((speaker, index) => ({
      ...speaker,
      voice: scriptedVoiceChoices.includes(speaker.voice) ? speaker.voice : scriptedVoiceChoices[index % scriptedVoiceChoices.length],
    })));
  }, [isScriptedTool, scriptedVoiceChoiceKey]);

  const activeSpeakers = speakerConfigs.slice(0, speakerCount);
  const cloneReady = !isCloningTool || (capabilities?.supports_voice_cloning === true && Boolean(voiceReferenceFile) && voiceCloneConsent && outputFormats.includes(format));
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
    const [data, scriptedData] = await Promise.all([
      invokeAudio({ action: "models" }),
      invokeAudio({ action: "multi_speaker_models" }).catch(() => ({ models: [] })),
    ]);
    const speechModels = Array.isArray(data.models?.speech) ? data.models.speech : [];
    const compatibleScriptedModels = Array.isArray(scriptedData.models) ? scriptedData.models : [];
    setMultiSpeakerModels(compatibleScriptedModels);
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

  useEffect(() => {
    if (!isScriptedTool || !scriptedModelOptions.length) return;
    setModelId((current) => scriptedModelOptions.some((item) => item.id === current)
      ? current
      : scriptedModelOptions[0].id);
  }, [isScriptedTool, multiSpeakerModels]);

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
      setCapabilityLoading(false);
      return;
    }
    let cancelled = false;
    setCapabilityLoading(true);
    invokeAudio({ action: "capabilities", kind: "speech", model: modelId })
      .then((data) => {
        if (cancelled) return;
        setCapabilities(data);
        const nextVoices = Array.isArray(data.voices) ? data.voices : [];
        const nextFormats = isScriptedTool
          ? (Array.isArray(data.multi_speaker_formats) ? data.multi_speaker_formats : [])
          : (Array.isArray(data.supported_formats) ? data.supported_formats : []);
        setVoice((current) => nextVoices.includes(current) ? current : nextVoices[0] || "");
        const nextLanguages = Array.isArray(data.languages) ? data.languages : [];
        setLanguage((current) => nextLanguages.includes(current) ? current : nextLanguages[0] || "");
        setFormat((current) => nextFormats.includes(current) ? current : nextFormats.includes("mp3") ? "mp3" : nextFormats[0] || "");
        if (isScriptedTool) {
          const choicesByProvider = data.multi_speaker_voices_by_provider || {};
          const provider = (data.multi_speaker_providers_by_format?.[nextFormats.includes(format) ? format : nextFormats[0]] || [])
            .find((item) => Array.isArray(choicesByProvider[item]) && choicesByProvider[item].length) || "";
          const providerChoices = Array.isArray(choicesByProvider[provider]) ? choicesByProvider[provider] : [];
          const choices = providerChoices.length ? providerChoices : (Array.isArray(data.voices) ? data.voices : []);
          setSpeakerConfigs((current) => current.map((speaker) => ({
            ...speaker,
            voice: choices.includes(speaker.voice) ? speaker.voice : choices[0] || "",
          })));
        }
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
  }, [modelId, isScriptedTool]);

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

  const fetchLibraryAudioUrl = useCallback(async (generation) => {
    if (!generation?.output_bytes || !["completed", "completed_settlement_pending"].includes(generation.status)) {
      throw new Error("This audio output is unavailable or has expired.");
    }
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) throw new Error("Please sign in again to access this audio.");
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
    if (!audioResponse.ok) throw new Error("The secure audio link expired. Refresh the library and try again.");
    return URL.createObjectURL(await audioResponse.blob());
  }, []);

  const playLibraryGeneration = async (generation) => {
    const player = libraryAudioRef.current;
    if (libraryPlayingId === generation.id && player?.src) {
      if (player.paused) player.play().catch(() => toast.error("Could not play this audio."));
      else player.pause();
      return;
    }
    const request = ++libraryPlayRequestRef.current;
    setLibraryLoadingId(generation.id);
    try {
      const nextUrl = await fetchLibraryAudioUrl(generation);
      if (request !== libraryPlayRequestRef.current) {
        URL.revokeObjectURL(nextUrl);
        return;
      }
      setLibraryPlayingId(generation.id);
      setLibraryAudioUrl(nextUrl);
    } catch (error) {
      if (request === libraryPlayRequestRef.current) toast.error(error.message || "Could not load this audio.");
    } finally {
      if (request === libraryPlayRequestRef.current) setLibraryLoadingId(null);
    }
  };

  const downloadLibraryGeneration = async (generation) => {
    setLibraryDownloadingId(generation.id);
    let objectUrl = "";
    try {
      objectUrl = await fetchLibraryAudioUrl(generation);
      const extension = String(generation.output_mime_type || "audio/mpeg").split("/")[1] || "mp3";
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `hudby-audio-${generation.id}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (error) {
      toast.error(error.message || "Could not download this audio.");
    } finally {
      if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      setLibraryDownloadingId(null);
    }
  };

  useEffect(() => {
    const player = libraryAudioRef.current;
    if (!libraryAudioUrl || !player) return;
    player.src = libraryAudioUrl;
    player.play().catch(() => toast.error("Could not start audio playback."));
    return () => {
      player.pause();
      player.removeAttribute("src");
      player.load();
      URL.revokeObjectURL(libraryAudioUrl);
    };
  }, [libraryAudioUrl]);

  const chooseCategory = (nextCategory) => {
    const category = categories.find((item) => item.id === nextCategory);
    if (!category) return;
    presenterContextRef.current=null;
    setCategoryId(nextCategory);
    setToolId(category.tools[0].id);
    setActiveId(null);
    setTranscriptResult(null);
    setUnderstandingResult(null);
    setGeneratedScript("");
    setGeneratedScriptTitle("");
    setGeneratedScriptGenerationId(null);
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
      if(toolId==="voiceover"&&presenterContextRef.current)presenterContextRef.current.generationIds.add(created.id);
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

  const sendAudioToVideo = async (toolId) => {
    if (!previewUrl || !activeGeneration || !isAudioOutput || !["talking-photo", "video-presenter"].includes(toolId)) return;
    try {
      const response = await fetch(previewUrl);
      if (!response.ok) throw new Error("The generated narration could not be read.");
      const wavFile = await convertAudioBlobToPcmWav(await response.blob());
      if (wavFile.size > 20 * 1024 * 1024) throw new Error("This narration is too large to use in Video Studio. Shorten the script and generate it again.");
      navigate("/video", {
        state: {
          hudbyHandoff: {
            target: "video",
            kind: "audio",
            toolId,
            file: wavFile,
            script: String(activeGeneration.prompt || prompt || "").slice(0, 5000),
            ...(presenterContextRef.current?.generationIds.has(activeGeneration.id)?{characterId:presenterContextRef.current.characterId,motionPrompt:presenterContextRef.current.motionPrompt}:{}),
          },
        },
      });
    } catch (error) {
      toast.error(error?.message || "Could not prepare this narration for Video Studio.");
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

  const currentToolIsReady = activeTool.ready;
  const ActiveToolIcon = activeTool.icon;
  const modelCount = models.length + transcriptionModels.length + understandingModels.length + translationModels.length;
  const audioOutputTools = ["text-to-speech","voice-generator","voiceover","voice-emotion","narrator","audiobook","voice-cloning","podcast","conversation","music-generation","sound-effects","background-music","audio-enhancement"];
  const isAudioOutput = audioOutputTools.includes(activeGeneration?.tool);
  const costEstimate = categoryId === "voice" ? estimate : categoryId === "processing" ? transcriptionEstimate : understandingCapabilities;
  const estimatedCredits = costEstimate?.estimate_available ? formatCredits(costEstimate.customer_charge_cents) : "—";


  return (
    <div className="voice-audio-scope">
      <div className="studio" data-category-id={categoryId} data-tool-id={toolId}>
        <header className="top">
          <div className="ttl"><span className="tmark"><AudioLines size={22} /></span><div><AnimatedPageTitle text="Voice &amp; Audio Studio" fontSize={20} /><p className="sub">Natural speech, transcription, music and sound design with live OpenRouter models.</p></div></div>
          <div className="live"><span className="dot" /><span>{modelCount} models live · OpenRouter</span></div>
        </header>
        {handoffNotice && <div className="voice-audio__handoff-note"><div className="voice-audio__handoff-copy"><strong>Context imported from Video Studio</strong><span>{handoffNotice}</span></div><button type="button" onClick={() => setHandoffNotice("")} aria-label="Dismiss notice"><X size={14} /></button></div>}
        <div className="body">
          <nav className="card tools" aria-label="Tools">
            <label className="srch"><Search size={15} /><input id="tq" type="search" value={toolSearch} onChange={(event) => setToolSearch(event.target.value)} placeholder="Search workflows…" aria-label="Search workflows" /></label>
            <div className="tl" id="tl">
              {categories.map((category) => {
                const matches = category.tools.filter((tool) => !toolSearch.trim() || (tool.label + " " + tool.description).toLowerCase().includes(toolSearch.trim().toLowerCase()));
                if (!matches.length) return null;
                return <div key={category.id}><button type="button" className="tgh" onClick={() => chooseCategory(category.id)}><span>{category.label}</span></button>{matches.map((tool) => { const Icon=tool.icon; return <button key={tool.id} type="button" className={tool.id===toolId?"ti on":"ti"} aria-pressed={tool.id===toolId} data-tooltip={tool.description} onMouseEnter={(event) => { const rect = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty("--tool-tooltip-x", `${rect.right + 9}px`); event.currentTarget.style.setProperty("--tool-tooltip-y", `${rect.top + rect.height / 2}px`); }} onFocus={(event) => { const rect = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty("--tool-tooltip-x", `${rect.right + 9}px`); event.currentTarget.style.setProperty("--tool-tooltip-y", `${rect.top + rect.height / 2}px`); }} onClick={() => {setCategoryId(category.id);setToolId(tool.id);setActiveId(null);setTranscriptResult(null);setUnderstandingResult(null);setGeneratedScript("");setGeneratedScriptTitle("");setGeneratedScriptGenerationId(null);setEstimate(null);setToolSearch("");}}><span className="ic"><Icon size={16}/></span><span className="n">{tool.label}</span>{tool.id==="text-to-speech"?<em>Popular</em>:tool.id==="music-generation"?<em>New</em>:tool.id==="voice-cloning"?<em>Consent</em>:null}</button>;})}</div>;
              })}
              {categories.every((category) => !category.tools.some((tool) => !toolSearch.trim() || (tool.label+" "+tool.description).toLowerCase().includes(toolSearch.trim().toLowerCase()))) && <div className="none">No tools match your search.</div>}
            </div>
          </nav>

          <section className="card canvas" data-component="Canvas">
            <div className="chead" id="ch"><span className="hic"><ActiveToolIcon size={18}/></span><div className="studio-canvas-title">
                <h2>{activeTool.label}</h2>
                {activeGeneration && isAudioOutput ? <div className="studio-result-meta">
                  <span className="image-studio__model-mark" aria-hidden="true">
                    <img src={providerLogo(audioResultProvider)} alt="" loading="lazy" onError={(event) => {
                      event.currentTarget.style.display = "none";
                      if (event.currentTarget.nextElementSibling instanceof HTMLElement) event.currentTarget.nextElementSibling.style.display = "grid";
                    }} />
                    <span className="image-studio__model-mark-fallback">{audioResultProvider.split(/[-_.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AI"}</span>
                  </span>
                  <span className="studio-result-meta__model" title={audioResultModelRecord?.name || audioResultModelId}>
                    {audioResultModelRecord?.name || String(audioResultModelId || "Audio model").split("/").pop().replace(/[-_]/g, " ")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={activeGeneration.created_at || undefined}>{activeGeneration.created_at ? new Date(activeGeneration.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "Time unavailable"}</time>
                </div> : <p>{activeTool.description}</p>}
              </div><span className="sp"/><span className="need"><span className="dot"/>{currentToolIsReady?"READY":"UNAVAILABLE"}</span><button type="button" className="ab" onClick={() => setToolGuideOpen((value)=>!value)} aria-expanded={toolGuideOpen}><Sparkles size={14}/>Tool guide</button></div>
            <div className="stage" id="stage">
              {(activeGeneration || transcriptResult || understandingResult) && <DotGrid className="studio-dot-grid" baseColor="#350068" activeColor="#ffffff" shape="circle" dotSize={4} gap={12} proximity={220} strength={0.5} swell={0.15} glow={0.25} fade={0.5} intro mouseInteraction />}
              <div id="intro" className={!activeGeneration && !transcriptResult && !understandingResult ? "studio-empty-state" : ""}>
                {!activeGeneration && !transcriptResult && !understandingResult && <>
                  <GradientASCIIBackground />
                  
                  <div className="studio-empty-state__content">
                    <span className="studio-empty-state__eyebrow">VOICE &amp; AUDIO STUDIO</span>
                    <h3>{categoryId === "voice" ? "Give your words a voice" : categoryId === "processing" ? "Make more of your audio" : "Understand what you hear"}</h3>
                    <p>{categoryId === "voice" ? "Write or paste your script, choose a voice and style, then create natural-sounding audio." : categoryId === "processing" ? "Upload a recording to transcribe, translate or create accurate captions." : "Upload a recording and ask a question to summarize its content and uncover key details."}</p>
                  </div>
                </>}
                {toolGuideOpen && <div className="guide"><div className="exh">How this workflow works</div><p>HUDBY loads live model information, verifies provider capabilities and checks a safe credit estimate before enabling generation.</p><p>Your generated outputs are saved to your private history where supported. Temporary audio expires after 24 hours.</p></div>}
              </div>
              {expiredOutput && <ExpiredOutputDialog generation={expiredOutput} mediaType="audio" modelName={audioResultModelRecord?.name} providerName={audioResultProvider} onClose={() => setExpiredOutput(null)} />}
              <div id="feed" aria-live="polite">
                {catalogError && categoryId==="voice" && <div className="none"><AlertCircle size={15}/>{catalogError}<button type="button" className="ab" onClick={()=>{setCatalogLoading(true);Promise.all([loadModels(),loadHistory()]).finally(()=>setCatalogLoading(false));}}><RefreshCw size={13}/>Retry</button></div>}
                {catalogLoading && categoryId!=="creation" && <div className="none"><Loader2 size={16} className="spin"/>Loading live {categoryId==="voice"?"speech":categoryId==="processing"?"transcription":"audio-input"} models…</div>}
                {!catalogLoading && categoryId==="voice" && !models.length && <div className="none">No speech models are currently available.</div>}
                {!catalogLoading && categoryId==="processing" && !transcriptionModels.length && <div className="none">No supported transcription models are currently available.</div>}
                {!catalogLoading && categoryId==="understanding" && !understandingModels.length && <div className="none">No audio-input models are currently available.</div>}

                {transcriptResult?.generationId===activeId && <article className="gcard fresh"><div className="gb"><div className="gh"><div className="gm"><b>{transcriptResult.tool==="translation"?"Translated text":"Transcript"}</b><small>{transcriptResult.language||"Language not detected"} · {formatDuration(transcriptResult.duration)}</small></div><span className="exp">{statusLabels[transcriptResult.status]||transcriptResult.status}</span></div><div className="gf"><button type="button" className="ab" onClick={copyTranscript} disabled={!transcriptResult.transcript}><Check size={13}/>Copy</button><button type="button" className="ab" onClick={()=>downloadTranscript("txt")} disabled={!transcriptResult.transcript}><ArrowDownToLine size={13}/>TXT</button>{transcriptResult.originalTranscript&&<button type="button" className="ab" onClick={()=>downloadTranscript("original")}>Original TXT</button>}{transcriptResult.tool!=="translation"&&captionRows(transcriptResult).length>0&&<><button type="button" className="ab" onClick={()=>downloadTranscript("srt")}>SRT</button><button type="button" className="ab" onClick={()=>downloadTranscript("vtt")}>VTT</button></>}</div>{transcriptResult.transcript?<div className="tx">{transcriptResult.tool!=="translation"&&captionRows(transcriptResult).length?captionRows(transcriptResult).map((segment,index)=><p key={index}><time>{formatDuration(segment.start)}</time><span>{segment.speaker!=null&&<b>Speaker {String(segment.speaker).replace(/^speaker[_ -]?/i,"")}: </b>}{segment.text}</span></p>):<p><span>{transcriptResult.transcript}</span></p>}</div>:<div className="none">{transcriptResult.error||"No transcript text was returned."}</div>}{transcriptResult.originalTranscript&&<details className="adv"><summary>View original transcript</summary><p>{transcriptResult.originalTranscript}</p></details>}<small className="hint">Transcripts and captions are saved to your private HUDBY history. Uploaded source audio is not retained.</small></div></article>}

                {understandingResult?.generationId===activeId && <article className="gcard fresh"><div className="gb"><div className="gh"><div className="gm"><b>{toolId==="audio-summary"?"Audio summary":"Audio analysis"}</b><small>{statusLabels[understandingResult.status]||understandingResult.status}</small></div></div><div className="gf"><button type="button" className="ab" onClick={copyUnderstanding} disabled={!understandingResult.result}><Check size={13}/>Copy</button><button type="button" className="ab" onClick={downloadUnderstanding} disabled={!understandingResult.result}><ArrowDownToLine size={13}/>TXT</button></div>{understandingResult.result?<div className="tx"><p><span>{understandingResult.result}</span></p></div>:<div className="none">{understandingResult.error||"No analysis text was returned."}</div>}<small className="hint">Audio and analysis text remain in this session only and are not stored in HUDBY history.</small></div></article>}

                {activeGeneration && isAudioOutput && <article className="gcard fresh"><div className="gmed">{(activeGeneration.settings?.long_form||activeGeneration.settings?.scripted_background)&&["processing","finalizing"].includes(activeGeneration.status)?<div className="voice-audio__long-form-progress"><div className="voice-audio__progress-track"><span style={{width:Math.min(100,Number(activeGeneration.settings.completed_chunks||0)/Math.max(1,Number(activeGeneration.settings.chunk_count||1))*100)+"%"}}/></div><small>{Number(activeGeneration.settings.completed_chunks||0)} of {Number(activeGeneration.settings.chunk_count||0)} audio segments completed. HUDBY assembles the final file automatically.</small></div>:previewLoading?<div className="none"><Loader2 size={16} className="spin"/>Loading secure audio preview…</div>:previewUrl?<audio className="voice-audio__player" controls src={previewUrl}/>:<div className="none"><AlertCircle size={15}/>{activeGeneration.error_message||"This output is unavailable or has expired."}</div>}</div><div className="gb"><div className="gh"><div className="gm"><b>{toolName(activeGeneration.tool)}</b><small>{statusLabels[activeGeneration.status]||activeGeneration.status}</small></div><span className="exp">{activeGeneration.expires_at?formatRemaining(activeGeneration.expires_at,now):"Temporary output"}</span></div>{activeGeneration.expires_at&&<TemporaryOutputNotice expiresAt={activeGeneration.expires_at} isBillingPending={activeGeneration.status==="completed_settlement_pending"} onExpired={()=>{previewRequestRef.current+=1;setPreviewLoading(false);setPreviewUrl((current)=>{if(current)URL.revokeObjectURL(current);return "";});setGenerations((current)=>current.map((row)=>row.id===activeGeneration.id?{...row,status:row.status==="completed_settlement_pending"?row.status:"expired",error_message:"This temporary audio has expired and cannot be recovered."}:row));}}/>}{["podcast","conversation"].includes(activeGeneration.tool)&&generatedScriptGenerationId===activeGeneration.id&&generatedScript&&<div className="script"><div className="gh"><b>{generatedScriptTitle||"Generated dialogue"}</b><button type="button" className="ab" onClick={async()=>{try{await navigator.clipboard.writeText(generatedScript);toast.success("Script copied.");}catch{toast.error("Clipboard access is unavailable in this browser.");}}}><Check size={13}/>Copy script</button></div><pre>{generatedScript}</pre></div>}<div className="gf">{activeGeneration.status==="completed_settlement_pending"&&activeGeneration.openrouter_generation_id&&<button type="button" className="ab" onClick={()=>reconcile(activeGeneration)}><RefreshCw size={13}/>Reconcile billing</button>}{previewUrl&&<button type="button" className="ab" onClick={downloadAudio}><ArrowDownToLine size={13}/>Download</button>}{previewUrl && ["text-to-speech","voice-generator","voiceover","voice-emotion","narrator"].includes(activeGeneration.tool) && <><button type="button" className="ab" onClick={() => sendAudioToVideo("talking-photo")}><Film size={13}/>Use in Talking Photo</button><button type="button" className="ab" onClick={() => sendAudioToVideo("video-presenter")}><Presentation size={13}/>Use in Presenter</button></>}{!["submitting","processing","finalizing","submission_unknown","completed_settlement_pending"].includes(activeGeneration.status)&&<button type="button" className="ab" onClick={()=>removeGeneration(activeGeneration)}><Trash2 size={13}/>Delete</button>}<button type="button" className="ab" onClick={()=>setActiveId(null)}><X size={13}/>Close</button></div><div className="output-meta"><span>Actual charge: {activeGeneration.customer_charge_cents==null?"Pending":formatCredits(activeGeneration.customer_charge_cents)+" credits"}</span><span>{statusLabels[activeGeneration.status]||activeGeneration.status}</span></div></div></article>}
              </div>
            </div>

            {categoryId==="creation" && currentToolIsReady && <AudioCreationTools toolId={toolId} settingsTarget={creationSettingsTarget} onGeneration={(generation)=>{setGenerations((current)=>[generation,...current.filter((item)=>item.id!==generation.id)]);setActiveId(generation.id);}}/>}
            {categoryId!=="creation" && <StudioPromptBar id="voice-audio-prompt-content" expanded={composerExpanded} onToggle={() => setComposerExpanded((value) => !value)}>
            <div className="composer" id="cbot">
              <div className="composer__body" id="voice-audio-composer-body">
              {categoryId==="understanding"&&toolId==="audio-understanding"&&<div className="pre"><span className="prel">Try asking</span>{["Summarize this recording","List the action items","Who is speaking, and when?","What is the overall tone?"].map((value)=><button key={value} type="button" className="pp" onClick={()=>setUnderstandingQuestion(value)}>{value}</button>)}</div>}
              <div className={"cbox"+(draggingFile?" dz":"")} onDragOver={(event)=>{if(categoryId!=="voice"){event.preventDefault();setDraggingFile(true);}}} onDragLeave={()=>setDraggingFile(false)} onDrop={(event)=>{if(categoryId!=="voice"){event.preventDefault();setDraggingFile(false);chooseAudioFile(event.dataTransfer.files?.[0]);}}}>
                {(categoryId==="processing"||categoryId==="understanding")&&<div className="slots"><div className={audioFile?"slot has":"slot"}>{audioFile?<><FileAudio size={19}/><span className="nm" title={audioFile.name}>{audioFile.name}</span><button type="button" className="sx" aria-label="Remove audio file" title="Remove audio file" onClick={()=>{setAudioFile(null);setSourceVideoGenerationId(null);setTranscriptResult(null);setUnderstandingResult(null);}}><X size={13}/></button></>:<button type="button" className="slot__add" onClick={()=>fileInputRef.current?.click()}><FileAudio size={19}/><span>Choose audio file</span><i>Required</i></button>}</div><input ref={fileInputRef} type="file" accept=".wav,.mp3,.flac,.m4a,.ogg,.webm,.aac,audio/*" hidden onChange={(event)=>{chooseAudioFile(event.target.files?.[0]);event.target.value="";}}/></div>}
                {categoryId==="voice"&&<textarea className="pr" id="pr" rows={3} value={prompt} onChange={(event)=>setPrompt(event.target.value)} maxLength={isLongFormTool?200000:isScriptedTool?2000:selectedModel?.max_input_characters||2000} placeholder={isScriptedTool?"Describe the topic, key points and direction for the episode or conversation…":toolId==="audiobook"?"Paste your manuscript. Chapter headings are detected automatically…":toolId==="narrator"?"Paste the long-form text you want narrated…":"Write or paste the text you want to turn into speech…"} disabled={submitting}/>}
                {categoryId==="understanding"&&toolId==="audio-understanding"&&<textarea className="pr" id="pr" rows={3} value={understandingQuestion} onChange={(event)=>setUnderstandingQuestion(event.target.value)} maxLength={3000} placeholder="Ask something about the recording…" disabled={understandingSubmitting}/>}
                <div className="crow"><div className="sum">{categoryId==="voice"?<><span className="sc">{prompt.length.toLocaleString()} / {(isLongFormTool?200000:isScriptedTool?2000:selectedModel?.max_input_characters||2000).toLocaleString()} characters</span>{isLongFormTool&&<span className="sc">{prompt.trim()?prompt.trim().split(/\s+/).filter(Boolean).length.toLocaleString():0} words</span>}</>:categoryId==="processing"?<span className="sc">{audioFile?formatDuration(audioDuration):"WAV · MP3 · FLAC · M4A · OGG · WebM · AAC"}</span>:<span className="sc">{audioFile?"Recording attached":"Upload up to 5 MB"}</span>}</div><span className="cnt">{categoryId==="voice"?prompt.length.toLocaleString()+" chars":""}</span>
                  {categoryId==="voice"?<button className="gen" id="gen" type="button" onClick={generate} disabled={!canGenerate}>{submitting?"Generating…":toolId==="audiobook"?"Create audiobook":toolId==="narrator"?"Generate narration":toolId==="podcast"?"Generate podcast":toolId==="conversation"?"Generate conversation":"Generate audio"}<span className="gc2"><Sparkles size={13}/>{estimatedCredits}</span></button>:categoryId==="processing"?<button className="gen" id="gen" type="button" onClick={processAudio} disabled={!canTranscribe}>{transcriptionSubmitting?"Processing…":toolId==="captioning"?"Generate captions":toolId==="translation"?"Translate audio":"Transcribe audio"}<span className="gc2"><Sparkles size={13}/>{estimatedCredits}</span></button>:<button className="gen" id="gen" type="button" onClick={processUnderstanding} disabled={!canUnderstand}>{understandingSubmitting?"Analyzing…":toolId==="audio-summary"?"Summarize audio":"Analyze recording"}<span className="gc2"><Sparkles size={13}/>{estimatedCredits}</span></button>}
                </div>
              </div>
              </div>
            </div>
            </StudioPromptBar>}
          </section>

          <aside className="card side" id="settings-panel" data-component="SettingsPanel">
            <div className="tabs" role="tablist"><button type="button" role="tab" aria-selected={settingsTab==="set"} className={settingsTab==="set"?"on":""} onClick={()=>setSettingsTab("set")}>Settings</button><button type="button" role="tab" aria-selected={settingsTab==="lib"} className={settingsTab==="lib"?"on":""} onClick={()=>setSettingsTab("lib")}>Library</button></div>
            <div className="sb" id="sb">
              {settingsTab==="set"&&catalogLoading&&categoryId!=="creation"?<StudioSettingsSkeleton/>:settingsTab==="set"?<>
                {categoryId==="voice"&&<>
                  <div className="sec" data-sec="model"><div className="lab">Model <span>{isScriptedTool ? `${scriptedModelOptions.length} compatible` : `${models.length} via OpenRouter`}</span></div><ModelPicker kind="audio" models={isScriptedTool ? scriptedModelOptions : models} value={modelId} onChange={setModelId} disabled={submitting || (isScriptedTool && !scriptedModelOptions.length)} onRetry={retryModelCatalog}/>{isScriptedTool && !scriptedModelOptions.length && <p className="hint">No verified multi-speaker speech models are currently available. Refresh the model catalog and try again.</p>}</div>
                  {!isCloningTool&&!isScriptedTool&&<div className="sec"><div className="lab">Voice</div>{capabilities?.voices?.length?<select className="fi" value={voice} onChange={(event)=>setVoice(event.target.value)} disabled={submitting}>{capabilities.voices.map((item)=><option key={item} value={item}>{item}</option>)}</select>:<p className="hint">{capabilityLoading?"Checking voice support…":"No verified voice list for this model."}</p>}</div>}
                  <div className="sec"><div className="lab">Output format</div>{outputFormats.length===1&&(isCloningTool||isScriptedTool)?<div className="voice-audio__format-single" aria-label={`Output format: ${outputFormatLabel(outputFormats[0])}`}>{outputFormatLabel(outputFormats[0])}</div>:outputFormats.length>0?<div className={`seg voice-audio__format-options${isCloningTool||isScriptedTool?" voice-audio__format-options--special":""}`}>{outputFormats.map((item)=><button key={item} type="button" className={format===item?"on":""} onClick={()=>setFormat(item)} disabled={submitting}>{outputFormatLabel(item)}</button>)}</div>:<p className="hint">{capabilityLoading?"Checking supported formats…":"No verified output format is available for this model and workflow."}</p>}</div>
                  {!isCloningTool&&!isScriptedTool&&capabilities?.supports_language&&capabilities.languages?.length>0&&<div className="sec"><div className="lab">Language</div><select className="fi" value={language} onChange={(event)=>setLanguage(event.target.value)} disabled={submitting}>{capabilities.languages.map((item)=><option key={item} value={item}>{item}</option>)}</select></div>}
                  {!isCloningTool&&!isScriptedTool&&capabilities?.supports_speed&&capabilities.speed_range&&<div className="sec"><div className="lab">Speaking speed <b>{Number(speed).toFixed(2)}×</b></div><input type="range" min={capabilities.speed_range.min} max={capabilities.speed_range.max} step="0.05" value={speed} onChange={(event)=>setSpeed(Number(event.target.value))} disabled={submitting}/><div className="rngl"><span>{capabilities.speed_range.min}×</span><span>{capabilities.speed_range.max}×</span></div></div>}
                  {toolId==="voice-emotion"&&capabilities?.supports_instructions&&<div className="sec"><div className="lab">Delivery style</div><select className="fi" value={emotion} onChange={(event)=>setEmotion(event.target.value)}>{voicePresets.map((preset)=><option key={preset.value} value={preset.value}>{preset.label}</option>)}</select></div>}
                  {toolId!=="voice-emotion"&&!isScriptedTool&&capabilities?.supports_instructions&&<div className="sec"><div className="lab">Voice instructions <span>Optional</span></div><textarea className="fi" rows={3} value={instructions} onChange={(event)=>setInstructions(event.target.value)} maxLength={2000} placeholder="Tone, pacing, accent and delivery notes…" disabled={submitting}/></div>}
                  {isScriptedTool&&<><div className="sec"><div className="lab">Script model <span>{translationModels.length} available</span></div><ModelPicker kind="text" models={translationModels} value={scriptModelId} onChange={setScriptModelId} disabled={!translationModels.length||submitting} onRetry={retryModelCatalog}/></div><div className="sec"><div className="lab">Speakers</div><div className="seg">{[2,3,4].map((count)=><button key={count} type="button" className={speakerCount===count?"on":""} onClick={()=>setSpeakerCount(count)}>{count}</button>)}</div></div><div className="sec"><div className="lab">Show style</div><select className="fi" value={scriptStyle} onChange={(event)=>setScriptStyle(event.target.value)}>{["Conversational","Educational","Interview","Storytelling","Professional","Debate"].map((style)=><option key={style} value={style}>{style}</option>)}</select></div>{!scriptedVoiceChoices.length && <p className="hint">{capabilityLoading ? "Loading available speaker voices…" : "No voice list is available for this model. Select a speech model with multi-speaker support."}</p>}{activeSpeakers.map((speaker,index)=><div className="sec speaker-setting" key={index}><div className="lab">Speaker {index+1}</div><input className="fi" value={speaker.name} maxLength={32} onChange={(event)=>setSpeakerConfigs((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,name:event.target.value}:item))}/><div className="speaker-voice-select"><select className="fi" value={scriptedVoiceChoices.includes(speaker.voice) ? speaker.voice : scriptedVoiceChoices[0] || ""} onChange={(event)=>setSpeakerConfigs((current)=>current.map((item,itemIndex)=>itemIndex===index?{...item,voice:event.target.value}:item))} disabled={!scriptedVoiceChoices.length||capabilityLoading||submitting}><option value="" disabled>{capabilityLoading ? "Loading voices…" : "Select a voice"}</option>{scriptedVoiceChoices.map((item)=><option key={item} value={item}>{item}</option>)}</select></div></div>)}</>}
                  {isCloningTool&&<div className="sec"><div className="lab">Voice reference <span>MP3/WAV · 5 MB max</span></div><label className="drop clone-drop"><Upload size={18}/><b>{voiceReferenceFile?voiceReferenceFile.name:"Choose reference recording"}</b><small>Use a recording you own or have permission to use.</small><input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav" hidden disabled={submitting} onChange={(event)=>{const file=event.target.files?.[0]||null;if(file&&file.size>5*1024*1024){toast.error("Voice reference recordings are limited to 5 MB.");event.target.value="";return;}setVoiceReferenceFile(file);setVoiceCloneConsent(false);event.target.value="";}}/></label>{voiceReferenceFile&&<button type="button" className="ab" onClick={()=>{setVoiceReferenceFile(null);setVoiceCloneConsent(false);}}>Remove recording</button>}<label className="cons"><input type="checkbox" checked={voiceCloneConsent} onChange={(event)=>setVoiceCloneConsent(event.target.checked)} disabled={submitting}/>I own this voice or have explicit permission to use this recording. I will not use generated speech to impersonate, deceive, defraud, or misrepresent another person.</label><p className="hint">The reference recording is processed in memory and is not saved to HUDBY storage or generation history.</p></div>}
                </>}
                {categoryId==="processing"&&<>
                  <div className="sec" data-sec="model"><div className="lab">Transcription model <span>{transcriptionModels.length} live</span></div><ModelPicker kind="audio" models={transcriptionModels} value={transcriptionModelId} onChange={setTranscriptionModelId} disabled={transcriptionSubmitting} loading={transcriptionCapabilityLoading} onRetry={retryModelCatalog}/></div>
                  {toolId==="translation"&&<><div className="sec"><div className="lab">Translation model</div><ModelPicker kind="audio" models={translationModels} value={translationModelId} onChange={setTranslationModelId} disabled={transcriptionSubmitting} onRetry={retryModelCatalog}/></div><div className="sec"><div className="lab">Translate into</div><input className="fi" value={translationTargetLanguage} onChange={(event)=>setTranslationTargetLanguage(event.target.value)} maxLength={50} placeholder="Spanish or Chinese (Traditional)"/></div></>}
                  {transcriptionCapabilities?.supports_language&&<div className="sec"><div className="lab">Language hint <span>Optional · ISO-639-1</span></div><input className="fi" value={processingLanguage} onChange={(event)=>setProcessingLanguage(event.target.value.toLowerCase())} maxLength={2} placeholder="en"/></div>}
                  {toolId!=="translation"&&transcriptionCapabilities?.supports_prompt&&<div className="sec"><div className="lab">Transcription hint <span>Optional</span></div><textarea className="fi" rows={3} value={processingPrompt} onChange={(event)=>setProcessingPrompt(event.target.value)} maxLength={1000} placeholder="Names, jargon or vocabulary…"/></div>}
                  {toolId!=="translation"&&transcriptionCapabilities?.supports_timestamps&&!["speaker-identification","diarization"].includes(toolId)&&<div className="sec"><div className="sw"><div><b>Timestamps</b><small>Add start times to each segment.</small></div><button type="button" className={"tg "+(includeTimestamps||["transcription","captioning"].includes(toolId)?"on":"")} role="switch" aria-checked={includeTimestamps||["transcription","captioning"].includes(toolId)} onClick={()=>setIncludeTimestamps((value)=>!value)} disabled={["transcription","captioning"].includes(toolId)}/></div>{(includeTimestamps||["transcription","captioning"].includes(toolId))&&<select className="fi" value={timestampGranularity} onChange={(event)=>setTimestampGranularity(event.target.value)}><option value="segment">Segment timestamps</option>{transcriptionCapabilities.supports_word_timestamps&&<option value="word">Word timestamps</option>}</select>}</div>}
                  {toolId!=="translation"&&transcriptionCapabilities?.supports_diarization&&<div className="sec"><div className="sw"><div><b>Separate speakers</b><small>Label who is talking.</small></div><button type="button" className={"tg "+(diarize||["speaker-identification","diarization"].includes(toolId)?"on":"")} role="switch" aria-checked={diarize||["speaker-identification","diarization"].includes(toolId)} onClick={()=>setDiarize((value)=>!value)} disabled={["speaker-identification","diarization"].includes(toolId)}/></div>{processingDiarizationRequired&&<label className="lab">Speaker count<input className="fi" type="number" min="2" max="10" value={numSpeakers} onChange={(event)=>setNumSpeakers(Number(event.target.value))}/></label>}</div>}
                  {transcriptionCapabilityLoading&&<p className="hint"><Loader2 size={13} className="spin"/>Verifying provider capabilities…</p>}
                  {["speaker-identification","diarization"].includes(toolId)&&!transcriptionCapabilities?.supports_diarization&&<p className="hint">This model does not have verified diarization support.</p>}
                  {toolId==="captioning"&&!transcriptionCapabilities?.supports_timestamps&&<p className="hint">This model does not have verified timestamp support for captions.</p>}
                </>}
                {categoryId==="understanding"&&<div className="sec" data-sec="model"><div className="lab">Audio-input model <span>{understandingModels.length} live</span></div><ModelPicker kind="audio" models={understandingModels} value={understandingModelId} onChange={setUnderstandingModelId} disabled={understandingSubmitting} loading={understandingCapabilityLoading} onRetry={retryModelCatalog}/><p className="hint">Native audio understanding through OpenRouter Chat Completions, not a text-only model.</p></div>}
                {categoryId==="creation"&&toolId!=="audio-enhancement"&&<div ref={setCreationSettingsTarget} className="voice-audio__creation-settings-target"/>}{categoryId==="creation"&&toolId==="audio-enhancement"&&<div className="empty2"><b>No additional settings</b>Speech cleanup runs locally in your workspace.</div>}
              </>:<>
                <div className="lh"><b>Your creations</b><span>{generations.length} · private history</span></div>
                {generations.length?<div className="history-grid">{generations.map((item)=>{
                  const itemIsAudio = audioOutputTools.includes(item.tool);
                  const itemCanPlay = itemIsAudio && Number(item.output_bytes)>0 && ["completed","completed_settlement_pending"].includes(item.status);
                  return <div key={item.id} className={activeId===item.id?"history-card on":"history-card"}>
                    <button type="button" className="history-select" onClick={()=>{setActiveId(item.id);setExpiredOutput(item.status==="expired"||item.settings?.output_expired===true||(item.expires_at&&Date.parse(item.expires_at)<=Date.now())?item:null);}} aria-label={`Open ${toolName(item.tool)} generation`}>
                      <span className="history-thumb"><AudioLines size={17}/></span>
                      <span className="history-copy"><b>{toolName(item.tool)}</b><small>{item.actual_model||item.model}</small><small>{statusLabels[item.status]||item.status} · {new Date(item.created_at).toLocaleDateString()}</small></span>
                    </button>
                    {itemCanPlay&&<div className="history-actions">
                      <button type="button" className="history-action" title={libraryPlayingId===item.id&&libraryIsPlaying?"Pause audio":"Play audio"} aria-label={libraryPlayingId===item.id&&libraryIsPlaying?"Pause audio":"Play audio"} disabled={libraryLoadingId===item.id} onClick={()=>playLibraryGeneration(item)}>
                        {libraryLoadingId===item.id?<Loader2 size={14} className="spin"/>:libraryPlayingId===item.id&&libraryIsPlaying?<Pause size={14}/>:<Play size={14}/>}
                      </button>
                      <button type="button" className="history-action" title="Download audio" aria-label="Download audio" disabled={libraryDownloadingId===item.id} onClick={()=>downloadLibraryGeneration(item)}>
                        {libraryDownloadingId===item.id?<Loader2 size={14} className="spin"/>:<ArrowDownToLine size={14}/>}
                      </button>
                    </div>}
                  </div>;
                })}</div>:<div className="empty2"><b>Nothing here yet</b>Everything you create appears here in your private HUDBY library.</div>}
                <audio ref={libraryAudioRef} className="library-audio-hidden" onPlay={()=>setLibraryIsPlaying(true)} onPause={()=>setLibraryIsPlaying(false)} onEnded={()=>setLibraryIsPlaying(false)}/>
                <button type="button" className="ab" onClick={()=>loadHistory().catch((error)=>toast.error(error.message))}><RefreshCw size={13}/>Refresh library</button>
              </>}
            </div>
            <div className="costbox"><div><small>{categoryId==="voice"?(estimate?.estimate_kind?.includes("maximum")?"Maximum credits":"Estimated credits"):categoryId==="processing"?(transcriptionEstimate?.estimate_kind==="token_maximum"?"Maximum credits":"Estimated credits"):categoryId==="understanding"?"Maximum credits":"Credit estimate"}</small><b><Sparkles size={14}/>{estimatedCredits}<em>credits</em></b></div><span>{costEstimate?.estimate_available?"Final charge reconciles to provider usage.":"Verified estimate required before generation."}</span></div>
            <div className="note"><Clock3 size={14}/>Generated audio is private and temporary, with 24-hour retention.</div>
          </aside>
        </div>
      </div>

    </div>
  );

}
