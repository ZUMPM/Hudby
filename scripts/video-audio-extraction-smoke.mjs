import { chromium } from "playwright";
import fs from "node:fs/promises";

const fixture = await fs.readFile("/tmp/hudby-video-caption-fixture.webm");
const fixtureBase64 = fixture.toString("base64");
const source = await fs.readFile("src/lib/videoAudioExtraction.js", "utf8");
const browser = await chromium.launch({ headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
try {
  await page.setContent("<button id='run'>Run extraction test</button><pre id='result'></pre>");
  const executable = source.replace(/^export\s+/gm, "") + "\nwindow.extractAudioFromVideo = extractAudioFromVideo;";
  await page.addScriptTag({ content: executable });
  await page.evaluate((base64) => {
    document.querySelector("#run").addEventListener("click", async () => {
      const videoBytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const videoBlob = new Blob([videoBytes], { type: "video/webm" });
      const videoUrl = URL.createObjectURL(videoBlob);
      try {
        const extracted = await window.extractAudioFromVideo(videoUrl, "hudby-caption-smoke");
        window.__extractionResult = {
          bytes: extracted.file.size,
          mimeType: extracted.file.type,
          durationSeconds: extracted.durationSeconds,
          name: extracted.file.name,
          data: Array.from(new Uint8Array(await extracted.file.arrayBuffer())),
        };
      } catch (error) {
        window.__extractionError = error?.message || String(error);
      } finally {
        URL.revokeObjectURL(videoUrl);
      }
    });
  }, fixtureBase64);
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
