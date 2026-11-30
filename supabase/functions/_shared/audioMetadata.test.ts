import { inspectAudioFile } from "./audioMetadata.ts";

function makeWav(seconds = 1) {
  const sampleRate = 8000;
  const channels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const dataSize = seconds * byteRate;
  const buffer = new ArrayBuffer(44 + dataSize);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, channels * bitsPerSample / 8, true);
  view.setUint16(34, bitsPerSample, true);
  write(36, "data");
  view.setUint32(40, dataSize, true);
  return new File([buffer], "sample.wav", { type: "audio/wav" });
}

Deno.test("audio metadata validates WAV signature and exact duration", async () => {
  const audio = await inspectAudioFile(makeWav(2));
  if (audio.format !== "wav") throw new Error("Expected WAV format.");
  if (Math.abs(audio.durationSeconds - 2) > 0.001) throw new Error("Expected a two-second WAV duration.");
});

Deno.test("audio metadata rejects unsupported or malformed files", async () => {
  let rejected = false;
  try {
    await inspectAudioFile(new File(["not audio"], "fake.mp3", { type: "audio/mpeg" }));
  } catch { rejected = true; }
  if (!rejected) throw new Error("Expected malformed audio to be rejected.");
});
