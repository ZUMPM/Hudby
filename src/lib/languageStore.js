import { base44 } from "@/api/base44Client";

// Languages the AI can respond in. "Auto" means no preference (let the model decide).
export const LANGUAGES = [
  { code: "auto", label: "Auto" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "it", label: "Italian" },
  { code: "nl", label: "Dutch" },
  { code: "ru", label: "Russian" },
  { code: "uk", label: "Ukrainian" },
  { code: "pl", label: "Polish" },
  { code: "cs", label: "Czech" },
  { code: "ro", label: "Romanian" },
  { code: "tr", label: "Turkish" },
  { code: "ar", label: "Arabic" },
  { code: "he", label: "Hebrew" },
  { code: "fa", label: "Persian" },
  { code: "hi", label: "Hindi" },
  { code: "bn", label: "Bengali" },
  { code: "ur", label: "Urdu" },
  { code: "zh", label: "Chinese" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "vi", label: "Vietnamese" },
  { code: "th", label: "Thai" },
  { code: "id", label: "Indonesian" },
  { code: "ms", label: "Malay" },
  { code: "sv", label: "Swedish" },
  { code: "da", label: "Danish" },
  { code: "fi", label: "Finnish" },
  { code: "no", label: "Norwegian" },
  { code: "el", label: "Greek" },
  { code: "hu", label: "Hungarian" },
];

const KEY = "hudby_language";
let current = "";
let loaded = false;
const listeners = new Set();

try { current = localStorage.getItem(KEY) || ""; } catch {}

export function getLanguage() {
  return current;
}

export function subscribeLanguage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Loads the saved language from the user's settings (one-time, idempotent).
export async function loadLanguage() {
  if (loaded) return;
  loaded = true;
  try {
    const page = await base44.entities.UserSettings.filter({}, { limit: 1 });
    const s = page.items?.[0];
    if (s?.language) {
      current = s.language;
      try { localStorage.setItem(KEY, current); } catch {}
      listeners.forEach((l) => l(current));
    }
  } catch {}
}

// Sets the language everywhere: in-memory, localStorage, and persisted to UserSettings.
export function setLanguage(lang) {
  current = lang || "";
  try { localStorage.setItem(KEY, current); } catch {}
  listeners.forEach((l) => l(current));
  base44.entities.UserSettings.filter({}, { limit: 1 })
    .then(async (page) => {
      const s = page.items?.[0];
      if (s) await base44.entities.UserSettings.update(s.id, { language: current });
      else await base44.entities.UserSettings.create({ language: current });
    })
    .catch(() => {});
}