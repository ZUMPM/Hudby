import { chromium } from "playwright";
import fs from "node:fs/promises";

const source = await fs.readFile("src/lib/videoAudioExtraction.js", "utf8");
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
try {
  await page.setContent("<button id='run'>Run extraction test</button><pre id='result'></pre>");
  const executable = source.replace(/^export\s+/gm, "") + "\nwindow.extractAudioFromVideo = extractAudioFromVideo;";
  await page.addScriptTag({ content: executable });
  await page.evaluate(() => {
    document.querySelector("#run").addEventListener("click", async () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 90;
        const context = canvas.getContext("2d");
        let frame = 0;
        const draw = () => {
          context.fillStyle = frame++ % 2 ? "#315b83" : "#8a4f75";
          context.fillRect(0, 0, canvas.width, canvas.height);
          requestAnimationFrame(draw);
        };
        draw();
        const videoStream = canvas.captureStream(24);
        const audioContext = new AudioContext();
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const audioDestination = audioContext.createMediaStreamDestination();
        gain.gain.value = 0.12;
        oscillator.frequency.value = 440;
        oscillator.connect(gain);
        gain.connect(audioDestination);
        const stream = new MediaStream([
          ...videoStream.getVideoTracks(),
          ...audioDestination.stream.getAudioTracks(),
        ]);
        await audioContext.resume();
        oscillator.start();
        const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8,opus" });
        const chunks = [];
        recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
        const recorded = new Promise((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType })); });
        recorder.start(100);
        await new Promise((resolve) => setTimeout(resolve, 1400));
        recorder.stop();
        const videoBlob = await recorded;
        oscillator.stop();
        stream.getTracks().forEach((track) => track.stop());
        await audioContext.close();
        const videoUrl = URL.createObjectURL(videoBlob);
        const extracted = await window.extractAudioFromVideo(videoUrl, "hudby-caption-smoke");
        URL.revokeObjectURL(videoUrl);
        window.__extractionResult = {
          bytes: extracted.file.size,
          mimeType: extracted.file.type,
          durationSeconds: extracted.durationSeconds,
          name: extracted.file.name,
          data: Array.from(new Uint8Array(await extracted.file.arrayBuffer())),
        };
      } catch (error) {
        window.__extractionError = error?.message || String(error);
      }
    });
  });
  await page.click("#run");
  await page.waitForFunction(() => window.__extractionResult || window.__extractionError, { timeout: 30000 });
  const result = await page.evaluate(() => ({ result: window.__extractionResult, error: window.__extractionError }));
  if (result.error) throw new Error(result.error);
  if (!result.result || result.result.bytes <= 0 || !result.result.mimeType.startsWith("audio/") || result.result.durationSeconds <= 0) {
    throw new Error("Video audio extraction returned invalid output: " + JSON.stringify(result));
  }
  const outputPath = "/tmp/hudby-video-caption-audio.bin";
  const metadataPath = "/tmp/hudby-video-caption-audio.json";
  await fs.writeFile(outputPath, Buffer.from(result.result.data));
  await fs.writeFile(metadataPath, JSON.stringify({
    mimeType: result.result.mimeType,
    name: result.result.name,
    durationSeconds: result.result.durationSeconds,
  }));
  console.log(JSON.stringify({ ...result.result, data: undefined, outputPath, metadataPath }));
} finally {
  await browser.close();
}
