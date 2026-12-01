const MAX_AUDIO_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_CAPTION_SECONDS = 15 * 60;

function waitForMediaEvent(video, eventName) {
  return new Promise((resolve, reject) => {
    const onEvent = () => {
      video.removeEventListener("error", onError);
      resolve();
    };
    const onError = () => {
      video.removeEventListener(eventName, onEvent);
      reject(new Error("The video audio track could not be decoded in this browser."));
    };
    video.addEventListener(eventName, onEvent, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

export async function extractAudioFromVideo(videoUrl, fileName = "hudby-video-audio") {
  if (typeof videoUrl !== "string" || !videoUrl) throw new Error("The video preview is no longer available. Reload it and try again.");
  const AudioContextConstructor = window.AudioContext || Reflect.get(window, "webkitAudioContext");
  if (!AudioContextConstructor || typeof window.MediaRecorder !== "function") {
    throw new Error("This browser does not support local video-audio extraction. Try a current version of Chrome, Edge, Firefox or Safari.");
  }

  const mimeCandidates = ["audio/mp4", "audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm"];
  const mimeType = typeof MediaRecorder.isTypeSupported === "function"
    ? mimeCandidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) || ""
    : "";
  const video = document.createElement("video");
  video.preload = "auto";
  video.playsInline = true;
  video.muted = false;
  video.volume = 1;
  video.crossOrigin = "anonymous";
  Object.assign(video.style, {
    position: "fixed",
    width: "1px",
    height: "1px",
    left: "-10000px",
    top: "0",
    opacity: "0",
    pointerEvents: "none",
  });
  document.body.appendChild(video);

  let audioContext;
  let source;
  let destination;
  let recorder;
  let sampleTimer = null;
  let timeoutTimer = null;
  let peakRms = 0;
  let stoppedPromise = null;
  const chunks = [];

  try {
    audioContext = new AudioContextConstructor();
    source = audioContext.createMediaElementSource(video);
    destination = audioContext.createMediaStreamDestination();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(destination);
    source.connect(analyser);

    // Keep extraction silent while routing the original audio into the recorder.
    const silentOutput = audioContext.createGain();
    silentOutput.gain.value = 0;
    source.connect(silentOutput);
    silentOutput.connect(audioContext.destination);

    const stream = destination.stream;
    if (!stream.getAudioTracks().length) throw new Error("This video does not expose an audio track for captioning.");
    recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: 96_000,
    });
    recorder.ondataavailable = (event) => {
      if (event.data?.size) chunks.push(event.data);
    };
    stoppedPromise = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
      recorder.onerror = (event) => reject(event.error || new Error("The browser could not record the video audio track."));
    });

    const metadataPromise = waitForMediaEvent(video, "loadedmetadata");
    const endedPromise = waitForMediaEvent(video, "ended");
    video.src = videoUrl;
    video.load();

    // Start both while still inside the user's button interaction.
    const resumePromise = audioContext.resume();
    const playPromise = video.play();
    recorder.start();
    await Promise.all([metadataPromise, resumePromise, playPromise]);

    const durationSeconds = Number(video.duration);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error("The video duration could not be verified.");
    }
    if (durationSeconds > MAX_VIDEO_CAPTION_SECONDS) {
      throw new Error("Video caption extraction is limited to 15 minutes per video.");
    }

    const samples = new Float32Array(analyser.fftSize);
    sampleTimer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (let index = 0; index < samples.length; index += 1) sum += samples[index] * samples[index];
      peakRms = Math.max(peakRms, Math.sqrt(sum / samples.length));
    }, 80);

    const playbackTimeout = new Promise((_, reject) => {
      timeoutTimer = window.setTimeout(
        () => reject(new Error("Audio extraction took too long. Try the video again.")),
        Math.min(16 * 60 * 1000, durationSeconds * 1000 + 30_000),
      );
    });
    await Promise.race([endedPromise, playbackTimeout]);
    if (recorder.state !== "inactive") recorder.stop();
    const blob = await stoppedPromise;

    if (peakRms < 0.000001) {
      throw new Error("No audible audio was detected in this video. Enable generated audio or add a soundtrack before creating captions.");
    }
    if (!blob.size) throw new Error("The video did not produce a usable audio track.");
    if (blob.size > MAX_AUDIO_UPLOAD_BYTES) {
      throw new Error("The extracted audio exceeds HUDBY's 20 MB transcription limit.");
    }

    const outputMime = String(blob.type || recorder.mimeType || mimeType || "audio/webm").split(";")[0].toLowerCase();
    const extension = outputMime === "audio/mp4" ? "m4a"
      : outputMime === "audio/ogg" ? "ogg"
      : outputMime === "audio/mpeg" ? "mp3"
      : "webm";
    const file = new File([blob], fileName + "." + extension, { type: outputMime });
    return { file, durationSeconds };
  } catch (error) {
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch { /* already stopped */ }
    }
    throw error;
  } finally {
    if (sampleTimer !== null) window.clearInterval(sampleTimer);
    if (timeoutTimer !== null) window.clearTimeout(timeoutTimer);
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    destination?.stream.getTracks().forEach((track) => track.stop());
    try { source?.disconnect(); } catch { /* already disconnected */ }
    try { await audioContext?.close(); } catch { /* context already closed */ }
  }
}
