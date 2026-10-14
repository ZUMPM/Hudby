import { base44 } from "@/api/base44Client";

// Languages the AI can respond in. "Auto" means no preference (let the model decide).
// `flag` is the emoji flag shown in language pickers.
export const LANGUAGES = [
  { code: "auto", label: "Auto", flag: "🌐" },
  { code: "en", label: "English", flag: "🇺🇸" },
  { code: "es", label: "Spanish", flag: "🇪🇸" },
  { code: "fr", label: "French", flag: "🇫🇷" },
  { code: "de", label: "German", flag: "🇩🇪" },
  { code: "pt", label: "Portuguese", flag: "🇵🇹" },
  { code: "it", label: "Italian", flag: "🇮🇹" },
  { code: "nl", label: "Dutch", flag: "🇳🇱" },
  { code: "ru", label: "Russian", flag: "🇷🇺" },
  { code: "uk", label: "Ukrainian", flag: "🇺🇦" },
  { code: "pl", label: "Polish", flag: "🇵🇱" },
  { code: "cs", label: "Czech", flag: "🇨🇿" },
  { code: "ro", label: "Romanian", flag: "🇷🇴" },
  { code: "tr", label: "Turkish", flag: "🇹🇷" },
  { code: "ar", label: "Arabic", flag: "🇸🇦" },
  { code: "he", label: "Hebrew", flag: "🇮🇱" },
  { code: "fa", label: "Persian", flag: "🇮🇷" },
  { code: "hi", label: "Hindi", flag: "🇮🇳" },
  { code: "bn", label: "Bengali", flag: "🇧🇩" },
  { code: "ur", label: "Urdu", flag: "🇵🇰" },
  { code: "zh", label: "Chinese", flag: "🇨🇳" },
  { code: "ja", label: "Japanese", flag: "🇯🇵" },
  { code: "ko", label: "Korean", flag: "🇰🇷" },
  { code: "vi", label: "Vietnamese", flag: "🇻🇳" },
  { code: "th", label: "Thai", flag: "🇹🇭" },
  { code: "id", label: "Indonesian", flag: "🇮🇩" },
  { code: "ms", label: "Malay", flag: "🇲🇾" },
  { code: "sv", label: "Swedish", flag: "🇸🇪" },
  { code: "da", label: "Danish", flag: "🇩🇰" },
  { code: "fi", label: "Finnish", flag: "🇫🇮" },
  { code: "no", label: "Norwegian", flag: "🇳🇴" },
  { code: "el", label: "Greek", flag: "🇬🇷" },
  { code: "hu", label: "Hungarian", flag: "🇭🇺" },
];

const KEY = "hudby_language";
let current = "";
let loaded = false;
let selectionRevision = 0;
let saving = Promise.resolve();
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
  const revision = selectionRevision;
  try {
    const page = await base44.entities.UserSettings.filter({}, { limit: 1 });
    const s = page.items?.[0];
    if (revision === selectionRevision && typeof s?.language === "string") {
      current = s.language;
      try { localStorage.setItem(KEY, current); } catch {}
      listeners.forEach((l) => l(current));
    }
  } catch {}
}

// Sets the language everywhere: in-memory, localStorage, and persisted to UserSettings.
export function setLanguage(lang) {
  const selected = lang || "";
  selectionRevision++;
  current = selected;
  try { localStorage.setItem(KEY, current); } catch {}
  listeners.forEach((l) => l(current));
  // Serialize saves so rapid switches cannot persist an older selection last.
  saving = saving.then(async () => {
    const page = await base44.entities.UserSettings.filter({}, { limit: 1 });
    const settings = page.items?.[0];
    if (settings) await base44.entities.UserSettings.update(settings.id, { language: selected });
    else await base44.entities.UserSettings.create({ language: selected });
  }).catch(() => {});
}