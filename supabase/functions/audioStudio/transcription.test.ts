import { buildTranscriptionResult } from "./transcription.ts";

function assertEquals(actual: unknown, expected: unknown, message = "values differ") {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(message + ": expected " + JSON.stringify(expected) + ", received " + JSON.stringify(actual));
  }
}

Deno.test("transcription results retain timestamped segments and speaker labels", () => {
  const result = buildTranscriptionResult({
    text: "Hello there.",
    language: "en",
    duration: 2.4,
    segments: [{ start: 0.1, end: 2.2, text: "Hello there.", speaker_label: "speaker_0" }],
    words: [{ start: 0.1, end: 0.7, word: "Hello", speaker_id: 0 }],
  }, null, 2);
  assertEquals(result, {
    transcript: "Hello there.",
    segments: [{ start: 0.1, end: 2.2, text: "Hello there.", speaker: "speaker_0" }],
    words: [{ start: 0.1, end: 0.7, word: "Hello", speaker: "0" }],
    language: "en",
    duration: 2.4,
  });
});

Deno.test("transcription results can recover readable text from segments", () => {
  const result = buildTranscriptionResult({
    segments: [
      { start: 0, end: 1, text: "First line" },
      { start: 1, end: 2, text: "Second line" },
    ],
  }, "fr", 2);
  assertEquals(result.transcript, "First line Second line");
  assertEquals(result.language, "fr");
  assertEquals(result.duration, 2);
});

Deno.test("transcription results discard malformed empty rows", () => {
  const result = buildTranscriptionResult({
    text: "",
    segments: [{ start: "bad", end: -2, text: "" }, { start: 1, end: 2, text: "Kept" }],
    words: [{ start: "bad", word: " " }, { start: 1, end: 1.2, word: "Okay" }],
  }, null, 1);
  assertEquals(result.segments, [{ start: 1, end: 2, text: "Kept" }]);
  assertEquals(result.words, [{ start: 1, end: 1.2, word: "Okay" }]);
});
