// Translates the app's static UI strings into the user's chosen language using
// DeepSeek (the app's existing provider). Returns a JSON map keyed identically
// to the input. Results are cached client-side per language, so each language
// is translated at most once per device.
import { secrets } from "base44:runtime";

const DEEPSEEK_API = "https://api.deepseek.com/chat/completions";

export default async function (req: Request): Promise<Response> {
  try {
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

    const prompt =
      `Translate the following software UI strings into ${language}. ` +
      `Return ONLY a valid JSON object mapping each input key to its translation. ` +
      `Keep translations concise and natural for a software UI. ` +
      `Do NOT translate brand names: "Hudby", "Echo AI", "Whop", "GitHub", "API". ` +
      `Preserve any {placeholders} and the characters "‹" exactly. ` +
      `Keep the same number of lines where a string has multiple lines.\n\n` +
      JSON.stringify(strings);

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
        max_tokens: 4096,
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) return Response.json({ error: "Translation failed" }, { status: 502 });
    const data: any = await res.json().catch(() => null);
    const content: string = data?.choices?.[0]?.message?.content || "{}";
    let parsed: any = {};
    try { parsed = JSON.parse(content); } catch {
      const m = content.match(/\{[\s\S]*\}/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch {} }
    }
    const out: Record<string, string> = {};
    for (const k of keys) out[k] = typeof parsed[k] === "string" ? parsed[k] : strings[k];
    return Response.json({ translations: out });
  } catch (e: any) {
    return Response.json({ error: e?.message || "Translation failed" }, { status: 500 });
  }
}