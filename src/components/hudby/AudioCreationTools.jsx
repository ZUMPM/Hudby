import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, AudioLines, Loader2, Music2, RefreshCw, Sparkles, Upload, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabaseClient";
import ModelPicker from "@/components/hudby/ModelPicker";

const invokeAudio = async (body) => {
  const { data, error } = await supabase.functions.invoke("audioStudio", { body });
  if (error) throw new Error(error.message || "Voice & Audio service request failed.");
  if (data?.error) throw Object.assign(new Error(data.error), { code: data.code });
  return data;
};

const invokeAudioForm = async (formData) => {
  const { data, error } = await supabase.functions.invoke("audioStudio", { body: formData });
  if (error) throw new Error(error.message || "Audio processing request failed.");
  if (data?.error) throw Object.assign(new Error(data.error), { code: data.code });
  return data;
};

const labels = {
  "music-generation": "Music Generation",
  "sound-effects": "Sound Effects",
  "background-music": "Background Music",
  "audio-enhancement": "Audio Enhancement",
};

function encodeWav(buffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytesPerSample = 2;
  const dataSize = frames * channels * bytesPerSample;
  const output = new ArrayBuffer(44 + dataSize);
  const view = new DataView(output);
  const write = (offset, value) => {
    for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, dataSize, true);
  const channelData = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([output], { type: "audio/wav" });
}

async function enhanceSpeechLocally(file) {
  if (!file || file.size > 20 * 1024 * 1024) throw new Error("Choose an audio file smaller than 20 MB.");
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const OfflineContextClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!AudioContextClass || !OfflineContextClass) throw new Error("This browser does not support local audio enhancement.");
  const decoder = new AudioContextClass();
  try {
    const decoded = await decoder.decodeAudioData(await file.arrayBuffer());
    if (!Number.isFinite(decoded.duration) || decoded.duration <= 0 || decoded.duration > 360) {
      throw new Error("Speech cleanup supports recordings up to 6 minutes.");
    }
    const sampleRate = 24000;
    const frames = Math.ceil(decoded.duration * sampleRate);
    const offline = new OfflineContextClass(1, frames, sampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    const highPass = offline.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = 85;
    highPass.Q.value = 0.7;
    const presence = offline.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 2800;
    presence.Q.value = 0.9;
    presence.gain.value = 2.5;
    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -25;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.22;
    source.connect(highPass);
    highPass.connect(presence);
    presence.connect(compressor);
    compressor.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);
    let peak = 0;
    for (let index = 0; index < samples.length; index++) peak = Math.max(peak, Math.abs(samples[index]));
    const targetPeak = Math.pow(10, -1 / 20);
    if (peak > 0) {
      const gain = Math.min(8, targetPeak / peak);
      for (let index = 0; index < samples.length; index++) samples[index] *= gain;
    }
    const blob = encodeWav(rendered);
    if (blob.size > 20 * 1024 * 1024) throw new Error("The enhanced WAV would exceed the 20 MB storage limit. Use a shorter recording.");
    return blob;
  } finally {
    await decoder.close().catch(() => {});
  }
}

export default function AudioCreationTools({ toolId, onGeneration, settingsTarget }) {
  const [models, setModels] = useState([]);
  const [modelId, setModelId] = useState("");
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [estimate, setEstimate] = useState(null);
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [audioFile, setAudioFile] = useState(null);
  const [enhancing, setEnhancing] = useState(false);
  const modelRequestRef = useRef(0);

  const loadModels = useCallback(async () => {
    const requestId = ++modelRequestRef.current;
    setModelsLoading(true);
    setModelsError("");
    try {
      const data = await invokeAudio({ action: "models" });
      if (requestId !== modelRequestRef.current) return;
      const next = Array.isArray(data.models?.creation) ? data.models.creation : [];
      setModels(next);
      setModelId((current) => next.some((item) => item.id === current) ? current : next[0]?.id || "");
      if (!next.length) setModelsError("No supported music-generation models are currently available through OpenRouter.");
    } catch (error) {
      if (requestId === modelRequestRef.current) setModelsError(error.message || "Could not load audio creation models.");
    } finally {
      if (requestId === modelRequestRef.current) setModelsLoading(false);
    }
  }, []);

  const allowedModels = useMemo(() => {
    if (toolId === "music-generation") return models.filter((model) => ["google/lyria-3-pro-preview", "google/lyria-3-clip-preview"].includes(model.id));
    return models.filter((model) => model.id === "google/lyria-3-clip-preview");
  }, [models, toolId]);
  const selectedModel = allowedModels.find((model) => model.id === modelId) || null;

  useEffect(() => {
    if (allowedModels.length && !allowedModels.some((model) => model.id === modelId)) setModelId(allowedModels[0].id);
  }, [allowedModels, modelId]);

  useEffect(() => {
    loadModels();
    return () => { modelRequestRef.current += 1; };
  }, [loadModels]);

  useEffect(() => {
    setEstimate(null);
    if (toolId === "audio-enhancement" || !modelId || !prompt.trim()) {
      setEstimateLoading(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setEstimateLoading(true);
      invokeAudio({ action: "estimate_creation", tool: toolId, model: modelId })
        .then((data) => { if (!cancelled) setEstimate(data); })
        .catch(() => { if (!cancelled) setEstimate({ estimate_available: false }); })
        .finally(() => { if (!cancelled) setEstimateLoading(false); });
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [toolId, modelId, prompt]);

  const generate = async () => {
    if (!selectedModel || !prompt.trim() || !estimate?.estimate_available || submitting) return;
    setSubmitting(true);
    try {
      const data = await invokeAudio({
        action: "create_audio",
        request_id: crypto.randomUUID(),
        tool: toolId,
        model: modelId,
        prompt: prompt.trim(),
      });
      if (data.generation) onGeneration?.(data.generation);
      if (data.generation?.status === "completed") toast.success(labels[toolId] + " created.");
      else toast.message("Audio request submitted. Check its status in Recent audio.");
    } catch (error) {
      toast.error(error.message || "Could not create audio.");
    } finally {
      setSubmitting(false);
    }
  };

  const enhance = async () => {
    if (!audioFile || enhancing) return;
    setEnhancing(true);
    try {
      const output = await enhanceSpeechLocally(audioFile);
      const form = new FormData();
      form.set("action", "save_enhanced_audio");
      form.set("request_id", crypto.randomUUID());
      form.set("source_name", audioFile.name);
      form.set("file", new File([output], "hudby-speech-cleanup.wav", { type: "audio/wav" }));
      const data = await invokeAudioForm(form);
      if (data.generation) onGeneration?.(data.generation);
      toast.success("Speech cleanup complete. No credits were charged.");
    } catch (error) {
      toast.error(error.message || "Could not enhance this recording.");
    } finally {
      setEnhancing(false);
    }
  };

  if (toolId === "audio-enhancement") {
    return (
      <div className="voice-audio__processing">
        <div className="voice-audio__notice"><Sparkles size={14} /> Local speech cleanup runs in your browser. It applies a high-pass filter, presence EQ, compression and peak normalization. Your original file is not uploaded; only the processed WAV is saved to your private audio history.</div>
        <div className="voice-audio__field">
          <span>RECORDING <small>MP3, WAV, FLAC, M4A, OGG or WebM · up to 20 MB · 6 minutes</small></span>
          <label className="voice-audio__enhance-dropzone" htmlFor="voice-audio-enhance-file">
            <Upload size={20} />
            <strong>{audioFile ? "Replace source recording" : "Choose an audio recording"}</strong>
            <small>Supported audio formats · 20 MB maximum</small>
            <input id="voice-audio-enhance-file" type="file" accept=".wav,.mp3,.flac,.m4a,.ogg,.webm,.aac,audio/*" onChange={(event) => { setAudioFile(event.target.files?.[0] || null); event.target.value = ""; }} disabled={enhancing} />
          </label>
        </div>
        {audioFile && <div className="voice-audio__file-selected"><span className="voice-audio__file-icon"><Upload size={18} /></span><span><strong>{audioFile.name}</strong><small>{(audioFile.size / (1024 * 1024)).toFixed(2)} MB</small></span><button type="button" onClick={() => setAudioFile(null)} disabled={enhancing} aria-label="Remove selected audio file">Remove</button></div>}
        <div className="voice-audio__generate-row">
          <div className="voice-audio__estimate"><span>PROCESSING COST</span><strong>Free · 0 credits</strong><small>Processed audio is stored privately for 24 hours. This is speech clarity processing, not AI source separation or full background-noise removal.</small></div>
          <button type="button" className="voice-audio__generate" onClick={enhance} disabled={!audioFile || enhancing}>
            {enhancing ? <><Loader2 size={15} className="animate-spin" /> Cleaning…</> : <><Sparkles size={15} /> Enhance speech</>}
          </button>
        </div>
      </div>
    );
  }

  const title = labels[toolId] || "Audio Creation";
  const placeholder = toolId === "sound-effects"
    ? "Describe the sound effect, for example: a short cinematic metallic impact with a deep resonant tail, no speech."
    : toolId === "background-music"
      ? "Describe the background track, for example: warm ambient piano and soft strings, calm, minimal, no vocals, suitable under narration."
      : "Describe the music, genre, mood, instruments, tempo and whether vocals or lyrics should be included.";

  const settingsPortal = settingsTarget ? createPortal(
    <div className="voice-audio__creation-settings">
      {modelsLoading
        ? <div className="voice-audio__loading"><Loader2 className="animate-spin" size={16} /> Loading verified models…</div>
        : modelsError
          ? <div className="voice-audio__error"><AlertCircle size={14} /><span>{modelsError}</span><button type="button" onClick={loadModels} disabled={modelsLoading}><RefreshCw size={13} /> Retry</button></div>
          : <>
              <div className="sec" data-sec="model">
                <div className="lab">Model <span>{allowedModels.length} available</span></div>
                <ModelPicker kind="audio" models={allowedModels} value={modelId} onChange={setModelId} disabled={submitting || modelsLoading} loading={modelsLoading} error={modelsError} onRetry={loadModels} />
              </div>
              <div className="sec">
                <div className="lab">Output profile</div>
                <div className="voice-audio__processing-model-note">
                  <strong>{modelId.endsWith("clip-preview") ? "30-second audio clip" : "Full-length song"}</strong>
                  <small>Private WAV output · 24-hour retention</small>
                </div>
              </div>
            </>
      }
    </div>,
    settingsTarget
  ) : null;

  return (
    <>
      {settingsPortal}
      <div className="voice-audio__composer">
        <section className="voice-audio__creation-prompt">
          <div className="voice-audio__section-heading"><span>01</span><div><strong>{toolId === "sound-effects" ? "Design your sound effect" : toolId === "background-music" ? "Set the musical atmosphere" : "Describe your music"}</strong><small>{toolId === "sound-effects" ? "Focus on one clear sound, its texture and environment" : toolId === "background-music" ? "Describe mood, energy and how the track should sit under other content" : "Shape genre, mood, instruments, tempo and vocal direction"}</small></div></div>
          <label className="voice-audio__field voice-audio__script-field">
            <span>DESCRIBE YOUR AUDIO <small>{prompt.length.toLocaleString()} / 3,000</small></span>
            <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={3000} rows={7} disabled={submitting} placeholder={placeholder} />
          </label>
          <div className="voice-audio__inline-note"><AudioLines size={13} /> {toolId === "sound-effects" ? "Use a focused prompt for one distinct effect. The selected clip model may still introduce musical texture." : toolId === "background-music" ? "The clip model creates a short background bed; describe the mood and keep the arrangement unobtrusive." : "Lyria 3 generates original 48 kHz audio from your text prompt."}</div>
        </section>
        <div className="voice-audio__generate-row">
          <div className="voice-audio__estimate">
            <span>ESTIMATED COST</span>
            {estimateLoading ? <strong><Loader2 size={13} className="animate-spin" /> Calculating…</strong>
              : estimate?.estimate_available ? <strong>{(Number(estimate.customer_charge_cents) / 100).toFixed(2)} credits</strong>
                : <strong className="is-muted">Pricing unavailable</strong>}
            <small>{estimate?.estimate_available ? "Fixed published per-song or per-clip rate, multiplied by HUDBY's current pricing factor. No request is sent until credits are reserved." : "Generation stays disabled until a safe estimate is available."}</small>
          </div>
          <button type="button" className="voice-audio__generate" onClick={generate} disabled={!selectedModel || !prompt.trim() || !estimate?.estimate_available || estimateLoading || submitting}>
            {submitting ? <><Loader2 size={15} className="animate-spin" /> Generating…</> : <><Wand2 size={15} /> Generate {title.toLowerCase()}</>}
          </button>
        </div>
      </div>
    </>
  );
}
