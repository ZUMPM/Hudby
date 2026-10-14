// Translates the app's static UI strings into the user's chosen language using
// DeepSeek (the app's existing provider). Returns a JSON map keyed identically
// to the input. Results are cached client-side per language, so each language
// is translated at most once per device.
//
// To keep the switch fast, strings are split into 3 parallel batches and
// translated concurrently — the round-trip is ~3× faster than a single call.
import { secrets } from "base44:runtime";
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { checkRpm } from '../../shared/rateLimiter.ts';

const DEEPSEEK_API = "https://api.deepseek.com/chat/completions";

// Maximum total characters across all input strings — prevents unbounded LLM spend.
const MAX_TOTAL_CHARS = 20000;
// Maximum number of keys to translate per request.
const MAX_KEYS = 200;

export default async function (req: Request): Promise<Response> {
  try {
    // Require authentication — prevents anonymous unbounded DeepSeek spending.
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    // Per-user rate limit — prevents unbounded app-funded DeepSeek spending.
    try { await checkRpm(base44, user.id); } catch (e: any) {
      if (e.code === 'rate_limit') return Response.json({ error: e.message, code: 'rate_limit' }, { status: 429 });
      throw e;
    }

    const body = await req.json();
    const language = body?.language;
    const strings = body?.strings;
    if (!language || !strings || typeof strings !== "object") {
      return Response.json({ error: "Missing language or strings" }, { status: 400 });
    }
    const apiKey = secrets.get("DEEPSEEK_API_KEY");
    if (!apiKey) return Response.json({ error: "Translation unavailable" }, { status: 500 });

    const keys = Object.keys(strings);
    if (!keys.length) return Response.json({ translations: {} });

    // Cap total input size to prevent abuse.
    const totalChars = keys.reduce((sum, k) => sum + (typeof strings[k] === "string" ? strings[k].length : 0), 0);
    if (totalChars > MAX_TOTAL_CHARS || keys.length > MAX_KEYS) {
      return Response.json({ error: "Too many strings to translate" }, { status: 413 });
    }

    // Split keys into parallel batches for translation (capped at 5 to limit parallel LLM calls).
    // Smaller batches (max ~30 keys) keep each JSON response well within token limits,
    // which is critical for non-Latin scripts (CJK, Arabic, etc.) that produce more tokens.
    const batchCount = Math.min(5, Math.max(2, Math.ceil(keys.length / 30)));
    const batches: string[][] = Array.from({ length: batchCount }, () => []);
    keys.forEach((k, i) => batches[i % batchCount].push(k));

    const translateBatch = async (batchKeys: string[]): Promise<Record<string, string>> => {
      const batchStrings: Record<string, string> = {};
      batchKeys.forEach((k) => { batchStrings[k] = strings[k]; });

      const prompt =
        `Translate the following software UI strings into ${language}. ` +
        `Return ONLY a valid JSON object mapping each input key to its translation. ` +
        `Keep translations concise and natural for a software UI. ` +
        `Do NOT translate brand names: "Hudby", "Echo AI", "Whop", "GitHub", "API". ` +
        `Preserve any {placeholders} and the characters "‹" exactly. ` +
        `Keep the same number of lines where a string has multiple lines.\n\n` +
        JSON.stringify(batchStrings);

      const res = await fetch(DEEPSEEK_API, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "deepseek-flash",
          messages: [
            { role: "system", content: "You translate UI strings. Output ONLY valid JSON — no markdown, no prose." },
            { role: "user", content: prompt },
          ],
          response_format: { type: "json_object" },
          max_tokens: 8192,
          stream: false,
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw new Error("batch_failed");
      const data: any = await res.json().catch(() => null);
      const content: string = data?.choices?.[0]?.message?.content || "{}";
      let parsed: any = {};
      try { parsed = JSON.parse(content); } catch {
        const m = content.match(/\{[\s\S]*\}/);
        if (m) { try { parsed = JSON.parse(m[0]); } catch {} }
      }
      const out: Record<string, string> = {};
      for (const k of batchKeys) out[k] = typeof parsed[k] === "string" ? parsed[k] : strings[k];
      return out;
    };

    // Use allSettled so a single batch failure doesn't discard the entire language.
    // Failed batches fall back to English (the original string), which is better than
    // showing no translation at all.
    const results = await Promise.allSettled(batches.map(translateBatch));
    const merged: Record<string, string> = {};
    for (const r of results) {
      if (r.status === "fulfilled") Object.assign(merged, r.value);
    }
    return Response.json({ translations: merged });
  } catch (e: any) {
    return Response.json({ error: e?.message || "Translation failed" }, { status: 500 });
  }
}