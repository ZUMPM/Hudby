import { base44 } from "@/api/base44Client";

// One store per static dictionary. Requests and caches stay tied to their language.
export default function createTranslationStore(strings, cacheKey) {
  const keys = Object.keys(strings);
  const source = JSON.stringify(strings);
  const valid = (dict) => Object.fromEntries(keys.filter((key) => typeof dict?.[key] === "string" && dict[key].trim()).map((key) => [key, dict[key]]));
  let cache = {};
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (saved?.source === source && saved.languages) cache = saved.languages;
    // Retain working translations from the previous format, but not its
    // English fallbacks. Those missing entries are translated again.
    const legacy = JSON.parse(localStorage.getItem(cacheKey.replace(/_v2$/, "")) || "{}");
    for (const [language, dictionary] of Object.entries(legacy)) {
      if (!cache[language]) cache[language] = Object.fromEntries(Object.entries(valid(dictionary)).filter(([key, text]) => text !== strings[key]));
    }
  } catch { /* Storage may be unavailable; in-memory switching still works. */ }
  const pending = new Map();
  const listeners = new Set();
  let selection = 0;
  let snapshot = { language: "", dictionary: {}, loading: false, error: "" };
  const publish = (next) => { snapshot = next; listeners.forEach((notify) => notify()); };

  async function fetchMissing(language, dictionary, missing) {
    const queue = [];
    for (let index = 0; index < missing.length; index += 30) queue.push(missing.slice(index, index + 30));
    let translated = dictionary;
    let lastError;
    // Small requests return visible labels without waiting for every page.
    await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length) {
        const batch = queue.shift();
        try {
          const response = await base44.functions.invoke("translateUi", {
            language, strings: Object.fromEntries(batch.map((key) => [key, strings[key]])),
          });
          if (response.data?.error) throw new Error(response.data.error);
          const received = valid(response.data?.translations);
          if (!Object.keys(received).length) throw new Error("No translations returned");
          translated = { ...translated, ...received };
          cache[language] = translated;
          try { localStorage.setItem(cacheKey, JSON.stringify({ source, languages: cache })); } catch { /* Keep the in-memory cache. */ }
          if (snapshot.language === language) publish({ ...snapshot, dictionary: translated });
        } catch (error) {
          lastError = error;
          console.warn("Language translation request failed", { language, status: error?.response?.status || error?.status });
        }
      }
    }));
    if (!Object.keys(translated).length) throw lastError || new Error("No translations returned");
    return translated;
  }

  function select(language) {
    const target = !language || language === "Auto" || language === "English" ? "" : language;
    if (snapshot.language === target && snapshot.loading && pending.has(target)) return;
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