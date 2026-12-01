import { inspectAudioFile } from "../supabase/functions/_shared/audioMetadata.ts";

const [audioPath, metadataPath] = Deno.args;
if (!audioPath || !metadataPath) throw new Error("Audio artifact and metadata paths are required.");
const bytes = await Deno.readFile(audioPath);
const metadata = JSON.parse(await Deno.readTextFile(metadataPath));
const file = new File([bytes], String(metadata.name || "video-audio"), {
  type: String(metadata.mimeType || "application/octet-stream"),
});
const inspected = await inspectAudioFile(file);
if (!Number.isFinite(inspected.durationSeconds) || inspected.durationSeconds <= 0) {
  throw new Error("HUDBY could not verify the extracted audio duration.");
}
console.log(JSON.stringify({
  format: inspected.format,
  mimeType: inspected.mimeType,
  bytes: inspected.bytes.byteLength,
  durationSeconds: inspected.durationSeconds,
}));
