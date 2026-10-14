import { base44 } from "@/api/base44Client";

// One store per static dictionary. Requests and caches stay tied to their language.
export default function createTranslationStore(strings, cacheKey) {
  const keys = Object.keys(strings);
  const source = JSON.stringify(strings);
  let cache = {};
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (saved?.source === source && saved.languages) cache = saved.languages;
  } catch { /* Storage may be unavailable; in-memory switching still works. */ }
  const valid = (dict) => Object.fromEntries(keys.filter((key) => typeof dict?.[key] === "string" && dict[key].trim()).map((key) => [key, dict[key]]));
  const pending = new Map();
  const listeners = new Set();
  let selection = 0;
  let snapshot = { language: "", dictionary: {}, loading: false, error: "" };
  const publish = (next) => { snapshot = next; listeners.forEach((notify) => notify()); };

  async function fetchMissing(language, dictionary, missing) {
    const response = await base44.functions.invoke("translateUi", {
      language, strings: Object.fromEntries(missing.map((key) => [key, strings[key]])),
    });
    if (response.data?.error) throw new Error(response.data.error);
    const received = valid(response.data?.translations);
    if (!Object.keys(received).length) throw new Error("No translations returned");
    cache[language] = { ...dictionary, ...received };
    try { localStorage.setItem(cacheKey, JSON.stringify({ source, languages: cache })); } catch { /* Keep the in-memory cache. */ }
    return cache[language];
  }

  function select(language) {
    const target = !language || language === "Auto" || language === "English" ? "" : language;
    const request = ++selection;
    const dictionary = target ? valid(cache[target]) : {};
    const missing = target ? keys.filter((key) => !dictionary[key]) : [];
    publish({ language: target, dictionary, loading: missing.length > 0, error: "" });
    if (!missing.length) return;
    if (!pending.has(target)) {
      const promise = fetchMissing(target, dictionary, missing);
      pending.set(target, promise);
      promise.then(() => pending.delete(target), () => pending.delete(target));
    }
    pending.get(target).then((translated) => {
      if (selection !== request) return;
      const complete = keys.every((key) => translated[key]);
      publish({ language: target, dictionary: translated, loading: false,
        error: complete ? "" : "Some text could not be translated. Try again." });
    }, () => {
      if (selection === request) publish({ language: target, dictionary, loading: false,
        error: "Could not load this language. Try again." });
    });
  }

  return {
    select,
    getSnapshot: () => snapshot,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
  };
}