export const MAX_AUDIO_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_AUDIO_DURATION_SECONDS = 60 * 60;

export type AudioFormat = "wav" | "mp3" | "flac" | "m4a" | "ogg" | "webm" | "aac";
export type InspectedAudio = {
  bytes: Uint8Array;
  format: AudioFormat;
  mimeType: string;
  durationSeconds: number;
};

const MIME_TYPES: Record<AudioFormat, string> = {
  wav: "audio/wav",
  mp3: "audio/mpeg",
  flac: "audio/flac",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  webm: "audio/webm",
  aac: "audio/aac",
};

function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.subarray(start, end));
}
function u32le(view: DataView, offset: number) { return view.getUint32(offset, true); }
function u32be(view: DataView, offset: number) { return view.getUint32(offset, false); }

function detectFormat(bytes: Uint8Array): AudioFormat | null {
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WAVE") return "wav";
  if (bytes.length >= 4 && ascii(bytes, 0, 4) === "fLaC") return "flac";
  if (bytes.length >= 4 && ascii(bytes, 0, 4) === "OggS") return "ogg";
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "webm";
  if (bytes.length >= 8 && ascii(bytes, 4, 8) === "ftyp") return "m4a";
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return "aac";
  if (bytes.length >= 4 && (ascii(bytes, 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))) return "mp3";
  return null;
}

function wavDuration(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let byteRate = 0;
  let dataBytes = 0;
  while (offset + 8 <= bytes.length) {
    const id = ascii(bytes, offset, offset + 4);
    const size = u32le(view, offset + 4);
    const start = offset + 8;
    if (start + size > bytes.length) break;
    if (id === "fmt " && size >= 16) byteRate = u32le(view, start + 8);
    if (id === "data") { dataBytes = size; break; }
    offset = start + size + (size % 2);
  }
  return byteRate > 0 && dataBytes > 0 ? dataBytes / byteRate : Number.NaN;
}

function mp3Duration(bytes: Uint8Array) {
  let offset = 0;
  if (ascii(bytes, 0, 3) === "ID3" && bytes.length >= 10) {
    const size = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
    offset = 10 + size + ((bytes[5] & 0x10) ? 10 : 0);
  }
  const mpeg1Layer3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const mpeg2Layer3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
  const sampleRates = [44100, 48000, 32000];
  let duration = 0;
  let frames = 0;
  let scanned = 0;
  while (offset + 4 <= bytes.length && scanned < bytes.length) {
    if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) { offset++; scanned++; continue; }
    const version = (bytes[offset + 1] >> 3) & 0x03;
    const layer = (bytes[offset + 1] >> 1) & 0x03;
    const bitrateIndex = (bytes[offset + 2] >> 4) & 0x0f;
    const sampleIndex = (bytes[offset + 2] >> 2) & 0x03;
    const padding = (bytes[offset + 2] >> 1) & 0x01;
    if (version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || sampleIndex === 3) {
      offset++; scanned++; continue;
    }
    const bitrate = (version === 3 ? mpeg1Layer3 : mpeg2Layer3)[bitrateIndex] * 1000;
    const sampleRate = sampleRates[sampleIndex] / (version === 3 ? 1 : version === 2 ? 2 : 4);
    const frameLength = Math.floor((version === 3 ? 144 : 72) * bitrate / sampleRate) + padding;
    if (frameLength < 24 || offset + frameLength > bytes.length) { offset++; scanned++; continue; }
    duration += (version === 3 ? 1152 : 576) / sampleRate;
    frames++;
    offset += frameLength;
    scanned += frameLength;
  }
  return frames >= 5 ? duration : Number.NaN;
}

function flacDuration(bytes: Uint8Array) {
  if (bytes.length < 26) return Number.NaN;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const blockType = bytes[4] & 0x7f;
  const blockLength = (bytes[5] << 16) | (bytes[6] << 8) | bytes[7];
  if (blockType !== 0 || blockLength < 34 || bytes.length < 8 + 18) return Number.NaN;
  const sampleRate = (bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4);
  const totalSamples = (BigInt(bytes[21] & 0x0f) << 32n) |
    (BigInt(bytes[22]) << 24n) | (BigInt(bytes[23]) << 16n) |
    (BigInt(bytes[24]) << 8n) | BigInt(bytes[25]);
  return sampleRate > 0 ? Number(totalSamples) / sampleRate : Number.NaN;
}

function oggDuration(bytes: Uint8Array) {
  let offset = 0;
  let sampleRate = 0;
  let preSkip = 0;
  let lastGranule = 0n;
  let firstPacket: number[] = [];
  let packetComplete = false;
  while (offset + 27 <= bytes.length) {
    if (ascii(bytes, offset, offset + 4) !== "OggS") { offset++; continue; }
    const segmentCount = bytes[offset + 26];
    const tableStart = offset + 27;
    if (tableStart + segmentCount > bytes.length) break;
    let dataLength = 0;
    for (let i = 0; i < segmentCount; i++) dataLength += bytes[tableStart + i];
    const dataStart = tableStart + segmentCount;
    if (dataStart + dataLength > bytes.length) break;
    const granule = new DataView(bytes.buffer, bytes.byteOffset + offset + 6, 8).getBigUint64(0, true);
    if (granule !== 0xffffffffffffffffn && granule > lastGranule) lastGranule = granule;
    if (!packetComplete) {
      let cursor = dataStart;
      for (let i = 0; i < segmentCount; i++) {
        const length = bytes[tableStart + i];
        firstPacket.push(...bytes.subarray(cursor, cursor + Math.min(length, 64 - firstPacket.length)));
        cursor += length;
        if (length < 255 || firstPacket.length >= 64) { packetComplete = true; break; }
      }
      const packet = new Uint8Array(firstPacket);
      if (ascii(packet, 0, 8) === "OpusHead") {
        sampleRate = 48000;
        preSkip = packet.length >= 12 ? packet[10] | (packet[11] << 8) : 0;
      } else if (packet.length >= 16 && packet[0] === 1 && ascii(packet, 1, 7) === "vorbis") {
        sampleRate = new DataView(packet.buffer, packet.byteOffset, packet.byteLength).getUint32(12, true);
      }
    }
    offset = dataStart + dataLength;
  }
  const samples = Number(lastGranule) - preSkip;
  return sampleRate > 0 && samples > 0 ? samples / sampleRate : Number.NaN;
}

function aacDuration(bytes: Uint8Array) {
  const sampleRates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  let offset = 0;
  let samples = 0;
  let frames = 0;
  while (offset + 7 <= bytes.length) {
    if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xf6) !== 0xf0) { offset++; continue; }
    const sampleIndex = (bytes[offset + 2] >> 2) & 0x0f;
    const sampleRate = sampleRates[sampleIndex];
    const frameLength = ((bytes[offset + 3] & 0x03) << 11) | (bytes[offset + 4] << 3) | (bytes[offset + 5] >> 5);
    const rawBlocks = bytes[offset + 6] & 0x03;
    if (!sampleRate || frameLength < 7 || offset + frameLength > bytes.length) break;
    samples += 1024 * (rawBlocks + 1);
    frames++;
    offset += frameLength;
  }
  return frames >= 2 ? samples / (sampleRates.find((rate) => rate > 0) || 44100) : Number.NaN;
}

function mp4Duration(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const containers = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "udta"]);
  const scan = (start: number, end: number, depth: number): number => {
    if (depth > 8) return Number.NaN;
    let offset = start;
    while (offset + 8 <= end) {
      let size = u32be(view, offset);
      const type = ascii(bytes, offset + 4, offset + 8);
      let header = 8;
      if (size === 1) {
        if (offset + 16 > end) break;
        const wide = view.getBigUint64(offset + 8, false);
        if (wide > BigInt(Number.MAX_SAFE_INTEGER)) break;
        size = Number(wide);
        header = 16;
      } else if (size === 0) size = end - offset;
      if (size < header || offset + size > end) break;
      const body = offset + header;
      if (type === "mvhd" && size >= header + 20) {
        const version = bytes[body];
        if (version === 0 && size >= header + 20) {
          const timescale = u32be(view, body + 12);
          const duration = u32be(view, body + 16);
          if (timescale > 0 && duration > 0) return duration / timescale;
        }
        if (version === 1 && size >= header + 32) {
          const timescale = u32be(view, body + 20);
          const duration = view.getBigUint64(body + 24, false);
          if (timescale > 0 && duration > 0n) return Number(duration) / timescale;
        }
      }
      if (containers.has(type)) {
        const nested = scan(body, offset + size, depth + 1);
        if (Number.isFinite(nested)) return nested;
      }
      offset += size;
    }
    return Number.NaN;
  };
  return scan(0, bytes.length, 0);
}

function readVint(bytes: Uint8Array, offset: number, stripMarker: boolean) {
  if (offset >= bytes.length || bytes[offset] === 0) return null;
  let mask = 0x80;
  let length = 1;
  while (length <= 8 && (bytes[offset] & mask) === 0) { mask >>= 1; length++; }
  if (length > 8 || offset + length > bytes.length) return null;
  let value = BigInt(stripMarker ? bytes[offset] & (mask - 1) : bytes[offset]);
  for (let i = 1; i < length; i++) value = (value << 8n) | BigInt(bytes[offset + i]);
  const unknown = stripMarker && value === (1n << BigInt(7 * length)) - 1n;
  return { value: Number(value), length, unknown };
}

function webmDuration(bytes: Uint8Array) {
  let timecodeScale = 1_000_000;
  let durationTicks = Number.NaN;
  const parse = (start: number, end: number, depth: number) => {
    if (depth > 8) return;
    let offset = start;
    while (offset < end) {
      const id = readVint(bytes, offset, false);
      if (!id) return;
      const size = readVint(bytes, offset + id.length, true);
      if (!size) return;
      const dataStart = offset + id.length + size.length;
      const dataEnd = size.unknown ? end : dataStart + size.value;
      if (dataEnd > end || dataEnd < dataStart) return;
      if (id.value === 0x2ad7b1 && dataEnd > dataStart) {
        let value = 0;
        for (let i = dataStart; i < dataEnd; i++) value = value * 256 + bytes[i];
        if (value > 0) timecodeScale = value;
      } else if (id.value === 0x4489) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const length = dataEnd - dataStart;
        if (length === 4) durationTicks = view.getFloat32(dataStart, false);
        if (length === 8) durationTicks = view.getFloat64(dataStart, false);
      } else if (id.value === 0x18538067 || id.value === 0x1549a966) {
        parse(dataStart, dataEnd, depth + 1);
      }
      offset = dataEnd;
      if (size.unknown) return;
    }
  };
  parse(0, bytes.length, 0);
  return Number.isFinite(durationTicks) && durationTicks > 0
    ? durationTicks * timecodeScale / 1_000_000_000
    : Number.NaN;
}

export async function inspectAudioFile(file: File): Promise<InspectedAudio> {
  if (!(file instanceof File) || file.size <= 0) throw new Error("Choose a non-empty audio file.");
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) throw new Error("Audio uploads are limited to 20 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = detectFormat(bytes);
  if (!format) throw new Error("The uploaded file is not a supported WAV, MP3, FLAC, M4A, OGG, WebM or AAC audio file.");
  const durationSeconds = ({
    wav: wavDuration,
    mp3: mp3Duration,
    flac: flacDuration,
    m4a: mp4Duration,
    ogg: oggDuration,
    webm: webmDuration,
    aac: aacDuration,
  } as const)[format](bytes);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error("HUDBY could not verify this audio file's duration. Try exporting it as WAV or MP3.");
  }
  if (durationSeconds > MAX_AUDIO_DURATION_SECONDS) throw new Error("Audio uploads are limited to 60 minutes per request.");
  const mimeType = MIME_TYPES[format];
  return { bytes, format, mimeType, durationSeconds };
}
