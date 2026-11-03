// Resilient DeepSeek chat-completions calls shared by the chat, code, and builder flows.
// Per https://api-docs.deepseek.com/quick_start/error_codes:
//  - 429 / 500 / 503 (and network timeouts) are temporary → retried with exponential
//    backoff + full jitter, max 3 attempts, honoring Retry-After when DeepSeek sends it.
//  - 400 / 422 mean the request was rejected → the history is repaired up front, then
//    we fall back to no tools, then to a minimal history, so a normal chat always gets
//    an answer.
// Concurrency + queueing is enforced server-side across all instances via
// rateLimiter.ts (atomic counters in the RateLimitState entity — no in-memory state).
import { secrets } from 'base44:runtime';
import { withConcurrency, checkRpm } from './rateLimiter.ts';

const DEEPSEEK_API = 'https://api.deepseek.com/chat/completions';
const TRANSIENT = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
export const AI_BUSY_MESSAGE = 'The AI service is busy right now. Please try again in a moment.';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toText = (v: any) => (typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v));
const safeName = (n: any) => String(n || 'tool').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'tool';
const safeUserId = (u: string) => String(u || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'u';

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

export type DSResult = {
  ok: boolean;
  data?: any;
  status?: number;
  error?: string;
  toolsUsed?: boolean;
  rateLimited?: boolean;
  retryAfterMs?: number;
};

// Exponential backoff with full jitter, capped at 8s. Honors Retry-After when present.
function backoffDelay(attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs && retryAfterMs > 0) return Math.min(retryAfterMs, 8000);
  const base = Math.min(8000, 400 * 2 ** attempt); // 400, 800, 1600 …
  return Math.floor(base * (0.5 + Math.random() * 0.5));
}

// One request, retried on temporary failures within a time budget.
// opts.base44 + opts.userId enable shared concurrency/queue limiting; without them
// the call still works but is not rate-limited (kept for any legacy caller).
export async function deepseekRequest(payload: any, opts: any = {}): Promise<DSResult> {
  // Supabase Edge Functions have a hard wall-clock ceiling. Never let an upstream AI
  // request consume the entire function lifetime; reserve time for checkpoints and cleanup.
  const requestedBudgetMs = typeof opts === 'number' ? opts : (opts.budgetMs ?? 170000);
  const budgetMs = Math.max(0, Math.min(95000, Number.isFinite(Number(requestedBudgetMs)) ? Number(requestedBudgetMs) : 95000));
  const base44 = typeof opts === 'number' ? undefined : opts.base44;
  const userId = typeof opts === 'number' ? undefined : opts.userId;

  const run = async (): Promise<DSResult> => {
    const apiKey = secrets.get('DEEPSEEK_API_KEY');
    if (!apiKey) return { ok: false, status: 0, error: 'AI service key not configured' };
    const deadline = Date.now() + budgetMs;
    let last: DSResult = { ok: false, status: 0, error: 'No response' };
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await sleep(backoffDelay(attempt - 1, last.retryAfterMs));
      const remaining = deadline - Date.now();
      if (remaining < 5000) break;
      try {
        const body = { ...payload, ...(userId ? { user_id: safeUserId(userId) } : {}) };
        const res = await fetch(DEEPSEEK_API, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(remaining),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.choices?.length) return { ok: true, data };
          last = { ok: false, status: 502, error: 'Empty response from AI service' };
          continue;
        }
        const retryAfter = res.headers.get('retry-after');
        last = {
          ok: false,
          status: res.status,
          error: (await res.text().catch(() => '')).slice(0, 300),
          retryAfterMs: retryAfter ? parseFloat(retryAfter) * 1000 : undefined,
        };
        if (!TRANSIENT.has(res.status)) return last;
      } catch (e: any) {
        last = { ok: false, status: 0, error: e?.message || 'Network error' };
      }
    }
    return last;
  };

  if (base44 && userId) {
    try {
      return await withConcurrency(base44, userId, payload?.model || DEFAULT_MODEL_FALLBACK, run);
    } catch (e: any) {
      // Rate-limit / queue errors surface as a DSResult so every caller handles them uniformly.
      return { ok: false, status: e.status || 429, error: e.message || 'Rate limited', rateLimited: true };
    }
  }
  return run();
}

const DEFAULT_MODEL_FALLBACK = 'deepseek-flash';

export { checkRpm };

// Chat completion that always tries to produce an answer:
// repaired history → (if rejected) without tools → (if rejected) system prompt + latest user message.
export async function chatCompletion(
  messages: any[],
  opts: { model: string; tools?: any[]; maxTokens?: number; thinking?: any; json?: boolean; budgetMs?: number; base44?: any; userId?: string },
): Promise<DSResult> {
  const msgs = normalizeMessages(messages);
  const base: any = { model: opts.model, stream: false, max_tokens: opts.maxTokens || 8192, ...(opts.thinking ? { thinking: opts.thinking } : {}) };
  const jsonFmt = opts.json ? { response_format: { type: 'json_object' } } : {};
  const rejected = (r: DSResult) => !r.ok && (r.status === 400 || r.status === 422);
  const withTools = !!opts.tools?.length;
  const reqOpts = { budgetMs: opts.budgetMs, base44: opts.base44, userId: opts.userId };

  let r = await deepseekRequest({ ...base, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) }, reqOpts);
  if (r.ok) return { ...r, toolsUsed: withTools };
  if (r.rateLimited) return r;
  // DeepSeek 429 with tools: the tool definitions add thousands of input tokens that can
  // blow past the TPM limit. Retry without tools so the user still gets a text answer.
  if (withTools && (rejected(r) || r.status === 429)) {
    console.warn('[deepseek] tools rejected or rate-limited, retrying without tools:', r.error);
    r = await deepseekRequest({ ...base, messages: msgs, ...jsonFmt }, reqOpts);
    if (r.ok) return { ...r, toolsUsed: false };
    if (r.rateLimited) return r;
  }
  if (rejected(r)) {
    console.warn('[deepseek] history rejected, retrying with the latest message only:', r.error);
    const minimal = [...msgs.filter((m) => m.role === 'system').slice(0, 1), ...msgs.filter((m) => m.role === 'user').slice(-1)];
    r = await deepseekRequest({ ...base, messages: minimal, ...jsonFmt }, reqOpts);
    if (r.ok) return { ...r, toolsUsed: false };
  }
  return { ...r, toolsUsed: false };
}