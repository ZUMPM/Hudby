// Direct DeepSeek API caller for the Code builder — uses our own DEEPSEEK_API_KEY, no Base44 credits.
import { secrets } from 'base44:runtime';

const DEEPSEEK_API = 'https://api.deepseek.com/chat/completions';
export const CODE_MODELS = ['deepseek-flash', 'deepseek-v4-pro'];

// Thinking is always off: hidden reasoning made every request slow, expensive, and prone to cut-offs.
// Returns parsed JSON when `json` is set, otherwise the raw text.
export async function callDeepSeek(
  prompt: string,
  opts: { json?: boolean; model?: string; maxTokens?: number } = {},
): Promise<{ result: any; usage: { input_tokens: number; output_tokens: number } }> {
  const apiKey = secrets.get('DEEPSEEK_API_KEY');
  if (!apiKey) throw new Error('DeepSeek API key not configured');

  const res = await fetch(DEEPSEEK_API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: CODE_MODELS.includes(opts.model || '') ? opts.model : 'deepseek-flash',
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      max_tokens: opts.maxTokens || 16384,
      thinking: { type: 'disabled' },
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal: AbortSignal.timeout(240000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`DeepSeek API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const choice = data.choices?.[0];
  const text = choice?.message?.content || '';
  if (choice?.finish_reason === 'length') throw new Error('The AI response was too long and got cut off. Try asking for a smaller piece.');
  const usage = { input_tokens: data.usage?.prompt_tokens || 0, output_tokens: data.usage?.completion_tokens || 0 };
  if (!opts.json) return { result: text, usage };

  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return { result: JSON.parse(cleaned), usage };
  } catch {
    throw new Error('The AI returned an unreadable response. Please try again.');
  }
}