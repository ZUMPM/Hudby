// Translates bounded static UI dictionaries using the app's existing provider.
import { secrets } from "hudby:runtime";
import { createClientFromRequest } from 'hudby:supabase-compat';
import { accountAccessErrorResponse, requireActiveUserForRequest } from '../../shared/mfa.ts';
import translateBatch from './translateBatch.ts';
import { checkRpm, withConcurrency } from '../../shared/rateLimiter.ts';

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
    await requireActiveUserForRequest(user.id, req);

    const body = await req.json();
    const language = body?.language;
    const strings = body?.strings;
    if (!LANGUAGES.has(language) || !strings || typeof strings !== "object" || Array.isArray(strings)) {
      return Response.json({ error: "Invalid language or strings" }, { status: 400 });
    }
    const apiKey = secrets.get("OPENROUTER_API_KEY");
    if (!apiKey) return Response.json({ error: "Translation unavailable" }, { status: 503 });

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

    // Share the existing per-user AI request budget with chat and Code Builder.
    // This endpoint can fan one request out to several paid provider calls.
    try {
      await checkRpm(base44, user.id);
    } catch (error: any) {
      if (Number(error?.status) === 429) {
        return Response.json({ error: error.message, code: error.code || "rate_limit" }, { status: 429 });
      }
      throw error;
    }

    // Hard-sized batches avoid truncation in token-heavy scripts. At most five
    // provider calls run together, including on the full-size dictionaries.
    // The shared per-user concurrency gate also limits simultaneous translation
    // requests alongside chat and Code Builder.
    const batches = [];
    for (let index = 0; index < keys.length; index += 30) batches.push(keys.slice(index, index + 30));
    let translations;
    try {
      translations = await withConcurrency(base44, user.id, "openrouter/auto", async () => {
        const output = Object.create(null);
        for (let index = 0; index < batches.length; index += 5) {
          const results = await Promise.allSettled(batches.slice(index, index + 5).map((batch) => translateBatch(apiKey, language, strings, batch)));
          for (const result of results) {
            if (result.status === "fulfilled") Object.assign(output, result.value);
          }
        }
        return output;
      });
    } catch (error: any) {
      if (Number(error?.status) === 429) {
        return Response.json({ error: error.message, code: error.code || "rate_limit" }, { status: 429 });
      }
      throw error;
    }
    const missingKeys = keys.filter((key) => !translations[key]);
    if (missingKeys.length === keys.length) {
      return Response.json({ error: "Translation is temporarily unavailable. Please try again." }, { status: 502 });
    }
    return Response.json({ translations, complete: missingKeys.length === 0, missing_keys: missingKeys });
  } catch (e: any) {
    const accountError = accountAccessErrorResponse(e);
    if (accountError) return accountError;
    return Response.json({ error: e?.message || "Translation failed" }, { status: 500 });
  }
}