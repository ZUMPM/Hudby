// ============================================================================
// Direct DeepSeek API caller — replaces base44.integrations.Core.InvokeLLM
// so NO Base44 integration credits are spent. All AI calls go through our own
// DeepSeek API key (DEEPSEEK_API_KEY secret).
// ============================================================================
import { secrets } from 'base44:runtime';
import { DEEPSEEK_PRICING } from './billing.ts';

const DEEPSEEK_API = 'https://api.deepseek.com/chat/completions';

/**
 * Call DeepSeek with a single prompt. Returns parsed JSON when jsonSchema is
 * given, or the raw text content otherwise. No Base44 integration credits used.
 */
export async function callDeepSeek(
  prompt: string,
  jsonSchema?: Record<string, any>,
  model: string = 'deepseek-flash',
  maxTokens?: number,
): Promise<any> {
  const apiKey = secrets.get('DEEPSEEK_API_KEY');
  if (!apiKey) throw new Error('DeepSeek API key not configured');

  const cfg = (DEEPSEEK_PRICING as any)[model] || (DEEPSEEK_PRICING as any)['deepseek-flash'];

  // The prompts already describe the expected JSON structure in natural language.
  // Do NOT append the raw schema to the prompt — the model echoes it back verbatim.
  // Just use response_format to force valid JSON output when a schema is expected.
  const body: any = {
    model,
    messages: [{ role: 'user', content: prompt }],
    stream: false,
    max_tokens: maxTokens || cfg.max_output_tokens,
    // Same setting as the chat page. With thinking left on, DeepSeek writes long hidden
    // reasoning before every answer, which is what pushed Code requests past the time limit.
    thinking: cfg.thinking,
    ...(jsonSchema ? { response_format: { type: 'json_object' } } : {}),
  };

  const res = await fetch(DEEPSEEK_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(240000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`DeepSeek API error (${res.status}): ${errText.slice(0, 500)}`);
  }

  const data = await res.json();
  const choice = data.choices?.[0];
  const text = choice?.message?.content || '';
  if (choice?.finish_reason === 'length') {
    throw new Error('The AI response was too long and got cut off.');
  }

  if (!jsonSchema) return text;

  // Parse JSON — strip markdown fences if the model added them despite instructions
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`DeepSeek returned invalid JSON: ${cleaned.slice(0, 300)}`);
  }
}