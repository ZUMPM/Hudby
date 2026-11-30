-- HUDBY Voice & Audio: enable persisted music, sound-effect and enhancement outputs.
-- Additive only; existing audio workflows, reservations and ownership policies remain unchanged.

alter table public.audio_generations
  drop constraint if exists audio_generations_tool_check;

alter table public.audio_generations
  add constraint audio_generations_tool_check
  check (tool in (
    'text-to-speech','voice-generator','voiceover','narrator','audiobook',
    'podcast','conversation','voice-emotion','voice-cloning',
    'speech-to-text','transcription','translation','speaker-identification',
    'diarization','captioning','audio-summary','audio-understanding',
    'music-generation','sound-effects','background-music','audio-enhancement'
  ));

notify pgrst, 'reload schema';
