// ============================================================================
// Direct DeepSeek API caller — replaces base44.integrations.Core.InvokeLLM
// so NO Base44 integration credits are spent. All AI calls go through our own
// DeepSeek API key (DEEPSEEK_API_KEY secret).
// ============================================================================
import { secrets } from 'base44:runtime';

const DEEPSEEK_API = 'https://api.deepseek.com/chat/completions';

/**
 * Call DeepSeek with a single prompt. Returns parsed JSON when jsonSchema is
 * given, or the raw text content otherwise. No Base44 integration credits used.
 */
export async function callDeepSeek(
  prompt: string,
  jsonSchema?: Record<string, any>,
  model: string = 'deepseek-flash',
): Promise<any> {
  const apiKey = secrets.get('DEEPSEEK_API_KEY');
  if (!apiKey) throw new Error('DeepSeek API key not configured');

  // The prompts already describe the expected JSON structure in natural language.
  // Do NOT append the raw schema to the prompt — the model echoes it back verbatim.
  // Just use response_format to force valid JSON output when a schema is expected.
  const body: any = {
    model,
    messages: [{ role: 'user', content: prompt }],
    stream: false,
    ...(jsonSchema ? { response_format: { type: 'json_object' } } : {}),
  };

  const res = await fetch(DEEPSEEK_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`DeepSeek API error (${res.status}): ${errText.slice(0, 500)}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';

  if (!jsonSchema) return text;

  // Parse JSON — strip markdown fences if the model added them despite instructions
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`DeepSeek returned invalid JSON: ${cleaned.slice(0, 300)}`);
  }
}