// Resilient DeepSeek chat-completions calls shared by the chat, code, and builder flows.
// Per https://api-docs.deepseek.com/quick_start/error_codes:
//  - 429 / 500 / 503 (and network timeouts) are temporary → retried with backoff.
//  - 400 / 422 mean the request was rejected → the history is repaired up front, then we fall back
//    to no tools, then to a minimal history, so a normal chat always gets an answer.
import { secrets } from 'base44:runtime';

const DEEPSEEK_API = 'https://api.deepseek.com/chat/completions';
const TRANSIENT = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
export const AI_BUSY_MESSAGE = 'The AI service is busy right now. Please try again in a moment.';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toText = (v: any) => (typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v));
const safeName = (n: any) => String(n || 'tool').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'tool';

// Makes any stored chat history acceptable to DeepSeek:
// every assistant tool call gets exactly one reply, stray tool replies are dropped,
// null/empty contents are removed, and tool names are made valid.
export function normalizeMessages(messages: any[]): any[] {
  const src = Array.isArray(messages) ? messages : [];
  const out: any[] = [];
  for (let i = 0; i < src.length; i++) {
    const m = src[i];
    if (!m || !['system', 'user', 'assistant'].includes(m.role)) continue;
    const content = Array.isArray(m.content) ? m.content : toText(m.content ?? m.text);
    const extra = m.role === 'assistant' && m.reasoning_content ? { reasoning_content: m.reasoning_content } : {};
    const calls = m.role === 'assistant' && Array.isArray(m.tool_calls)
      ? m.tool_calls.filter((tc: any) => tc?.id).map((tc: any) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: safeName(tc.function?.name ?? tc.name),
            arguments: typeof tc.function?.arguments === 'string' ? tc.function.arguments : JSON.stringify(tc.function?.arguments ?? tc.arguments ?? {}),
          },
        }))
      : [];
    if (calls.length) {
      const replies = new Map<string, any>();
      while (src[i + 1]?.role === 'tool') { i++; replies.set(src[i].tool_call_id, src[i]); }
      out.push({ role: 'assistant', content: typeof content === 'string' ? content : '', tool_calls: calls, ...extra });
      for (const c of calls) {
        const r = replies.get(c.id);
        out.push({ role: 'tool', tool_call_id: c.id, content: toText(r?.content ?? r?.text) || 'This action was not completed.' });
      }
      continue;
    }
    if (typeof content === 'string' && !content.trim()) continue;
    out.push({ role: m.role, content, ...extra });
  }
  return out;
}

export type DSResult = { ok: boolean; data?: any; status?: number; error?: string; toolsUsed?: boolean };

// One request, retried on temporary failures within a time budget.
export async function deepseekRequest(payload: any, budgetMs = 170000): Promise<DSResult> {
  const apiKey = secrets.get('DEEPSEEK_API_KEY');
  if (!apiKey) return { ok: false, status: 0, error: 'DeepSeek API key not configured' };
  const deadline = Date.now() + budgetMs;
  let last: DSResult = { ok: false, status: 0, error: 'No response' };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(attempt * 1500);
    const remaining = deadline - Date.now();
    if (remaining < 5000) break;
    try {
      const res = await fetch(DEEPSEEK_API, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(remaining),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.choices?.length) return { ok: true, data };
        last = { ok: false, status: 502, error: 'Empty response from DeepSeek' };
        continue;
      }
      last = { ok: false, status: res.status, error: (await res.text().catch(() => '')).slice(0, 300) };
      if (!TRANSIENT.has(res.status)) return last;
    } catch (e: any) {
      last = { ok: false, status: 0, error: e?.message || 'Network error' };
    }
  }
  return last;
}

// Chat completion that always tries to produce an answer:
// repaired history → (if rejected) without tools → (if rejected) system prompt + latest user message.
export async function chatCompletion(
  messages: any[],
  opts: { model: string; tools?: any[]; maxTokens?: number; thinking?: any; json?: boolean; budgetMs?: number },
): Promise<DSResult> {
  const msgs = normalizeMessages(messages);
  const base: any = { model: opts.model, stream: false, max_tokens: opts.maxTokens || 8192, ...(opts.thinking ? { thinking: opts.thinking } : {}) };
  const jsonFmt = opts.json ? { response_format: { type: 'json_object' } } : {};
  const rejected = (r: DSResult) => !r.ok && (r.status === 400 || r.status === 422);
  const withTools = !!opts.tools?.length;

  let r = await deepseekRequest({ ...base, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) }, opts.budgetMs);
  if (r.ok) return { ...r, toolsUsed: withTools };
  if (withTools && rejected(r)) {
    console.warn('[deepseek] tools rejected, retrying without tools:', r.error);
    r = await deepseekRequest({ ...base, messages: msgs, ...jsonFmt }, opts.budgetMs);
    if (r.ok) return { ...r, toolsUsed: false };
  }
  if (rejected(r)) {
    console.warn('[deepseek] history rejected, retrying with the latest message only:', r.error);
    const minimal = [...msgs.filter((m) => m.role === 'system').slice(0, 1), ...msgs.filter((m) => m.role === 'user').slice(-1)];
    r = await deepseekRequest({ ...base, messages: minimal, ...jsonFmt }, opts.budgetMs);
    if (r.ok) return { ...r, toolsUsed: false };
  }
  return { ...r, toolsUsed: false };
}