type TranscriptRecord = Record<string, unknown>;

function finiteSeconds(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

function speakerValue(item: TranscriptRecord) {
  return item.speaker_label ?? item.speaker_id ?? item.speaker ?? null;
}

export function buildTranscriptionResult(
  payload: TranscriptRecord,
  fallbackLanguage: string | null,
  fallbackDuration: number,
) {
  const segments = (Array.isArray(payload.segments) ? payload.segments : [])
    .slice(0, 20_000)
    .map((item: TranscriptRecord) => ({
      start: finiteSeconds(item.start),
      end: finiteSeconds(item.end),
      text: String(item.text ?? item.transcript ?? "").slice(0, 20_000),
      ...(speakerValue(item) != null ? { speaker: String(speakerValue(item)).slice(0, 80) } : {}),
    }))
    .filter((item) => item.text.trim());

  const words = (Array.isArray(payload.words) ? payload.words : [])
    .slice(0, 50_000)
    .map((item: TranscriptRecord) => ({
      start: finiteSeconds(item.start),
      end: finiteSeconds(item.end, finiteSeconds(item.start)),
      word: String(item.word ?? item.text ?? "").slice(0, 500),
      ...(speakerValue(item) != null ? { speaker: String(speakerValue(item)).slice(0, 80) } : {}),
    }))
    .filter((item) => item.word.trim());

  const transcript = typeof payload.text === "string"
    ? payload.text.slice(0, 500_000)
    : segments.map((item) => item.text).join(" ").slice(0, 500_000);
  const payloadDuration = Number(payload.duration);
  const duration = Number.isFinite(payloadDuration) && payloadDuration > 0
    ? payloadDuration
    : finiteSeconds(fallbackDuration);

  return {
    transcript,
    segments,
    words,
    language: typeof payload.language === "string" && payload.language.trim()
      ? payload.language
      : fallbackLanguage,
    duration,
  };
}
