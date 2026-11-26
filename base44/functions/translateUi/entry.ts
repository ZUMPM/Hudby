// Translates bounded static UI dictionaries using the app's existing provider.
import { secrets } from "base44:runtime";
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import translateBatch from './translateBatch.ts';

// The UI has 243 strings and the connector catalog has 267 descriptions.
const MAX_TOTAL_CHARS = 40000;
const MAX_KEYS = 400;
const LANGUAGES = new Set([
  "English", "Spanish", "French", "German", "Portuguese", "Italian", "Dutch",
  "Russian", "Ukrainian", "Polish", "Czech", "Romanian", "Turkish", "Arabic",
  "Hebrew", "Persian", "Hindi", "Bengali", "Urdu", "Chinese", "Japanese",
  "Korean", "Vietnamese", "Thai", "Indonesian", "Malay", "Swedish", "Danish",
  "Finnish", "Norwegian", "Greek", "Hungarian",
]);

export default async function (req: Request): Promise<Response> {
  try {
    // Require authentication — prevents anonymous unbounded OpenRouter spending.
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const language = body?.language;
    const strings = body?.strings;
    if (!LANGUAGES.has(language) || !strings || typeof strings !== "object" || Array.isArray(strings)) {
      return Response.json({ error: "Invalid language or strings" }, { status: 400 });
    }
    const apiKey = secrets.get("OPENROUTER_API_KEY");
    if (!apiKey) return Response.json({ error: "Translation unavailable" }, { status: 500 });

    const keys = Object.keys(strings);
    if (!keys.length) return Response.json({ translations: {} });

    if (keys.some((key) => typeof strings[key] !== "string" || !strings[key].trim() || strings[key].length > 2000 || key.length > 2000)) {
      return Response.json({ error: "Invalid translation text" }, { status: 400 });
    }
    const totalChars = keys.reduce((sum, key) => sum + strings[key].length + key.length, 0);
    if (totalChars > MAX_TOTAL_CHARS || keys.length > MAX_KEYS) {
      return Response.json({ error: "Too many strings to translate" }, { status: 413 });
    }
    if (language === "English") return Response.json({ translations: strings, complete: true, missing_keys: [] });

    // Hard-sized batches avoid truncation in token-heavy scripts. At most five
    // provider calls run together, including on the full-size dictionaries.
    const batches = [];
    for (let index = 0; index < keys.length; index += 30) batches.push(keys.slice(index, index + 30));
    const translations = Object.create(null);
    for (let index = 0; index < batches.length; index += 5) {
      const results = await Promise.allSettled(batches.slice(index, index + 5).map((batch) => translateBatch(apiKey, language, strings, batch)));
      for (const result of results) {
        if (result.status === "fulfilled") Object.assign(translations, result.value);
      }
    }
    const missingKeys = keys.filter((key) => !translations[key]);
    if (missingKeys.length === keys.length) {
      return Response.json({ error: "Translation is temporarily unavailable. Please try again." }, { status: 502 });
    }
    return Response.json({ translations, complete: missingKeys.length === 0, missing_keys: missingKeys });
  } catch (e: any) {
    return Response.json({ error: e?.message || "Translation failed" }, { status: 500 });
  }
}