// ============================================================================
// Server-side rate limiting for the DeepSeek API.
// ============================================================================
// MINIMAL DB FOOTPRINT: the old version made 12-30+ updateMany calls per chat
// request (polling + stale reclaim + global model concurrency), which hit the
// platform's own entity-API rate limit and surfaced as "Rate limit exceeded"
// to the user. This version makes at most 3 updateMany calls per request:
//   1 for checkRpm (reset+increment combined), 1 to acquire, 1 to release.
// Global model concurrency is removed entirely — DeepSeek's own limits (2500
// concurrent for flash) are far above anything a single app would hit, and
// the per-user RPM cap (10/min) is sufficient to prevent abuse.
// ============================================================================

import { DEFAULT_MODEL } from './billing.ts';

export const LIMITS = {
  perUserConcurrency: 2,
  perUserRpm: 10,
  global: {
    'deepseek-flash': 200,
    'deepseek-v4-pro': 80,
  } as Record<string, number>,
};

const STALE_MS = 180000;     // reclaim a leaked slot after 3 min with no acquire
const RPM_WINDOW_MS = 60000; // 1-minute fixed window

export class RateLimitError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 429) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const nowIso = () => new Date().toISOString();

function normModel(model: string): string {
  return LIMITS.global[model] ? model : DEFAULT_MODEL;
}

// ── Per-user request-rate gate. Call ONCE per user request at the entry point. ──
// 2 DB calls in the common case: (1) conditional reset+increment, (2) read count.
// If the counter document doesn't exist yet, creates it (1 extra call).
export async function checkRpm(base44: any, userId: string): Promise<void> {
  const scope = `rpm:${userId}`;
  const winStart = new Date(Date.now() - RPM_WINDOW_MS).toISOString();

  // Conditional reset: if the window is stale, reset count to 0 and update
  // window_start. No-op if the window is still fresh or the document is missing.
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, window_start: { $lt: winStart } },
    { $set: { count: 0, window_start: nowIso() } },
  ).catch(() => {});

  // Increment the request count. No-op if the document doesn't exist yet.
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope },
    { $inc: { count: 1 } },
  ).catch(() => {});

  // Read the current count to check against the limit.
  const page = await base44.asServiceRole.entities.RateLimitState.filter(
    { scope }, { limit: 1, fields: ['count'] },
  ).catch(() => ({ items: [] }));
  const state = page.items?.[0];

  if (!state) {
    // Document didn't exist — create it with count: 1 (this request).
    await base44.asServiceRole.entities.RateLimitState.create({
      scope, active: 0, waiting: 0, count: 1, window_start: nowIso(), updated_at: nowIso(),
    }).catch(() => {});
    return;
  }

  if ((state.count ?? 0) > LIMITS.perUserRpm) {
    // Over the limit — undo the increment we just made.
    await base44.asServiceRole.entities.RateLimitState.updateMany(
      { scope }, { $inc: { count: -1 } },
    ).catch(() => {});
    throw new RateLimitError(
      'rate_limit',
      `You've reached the limit of ${LIMITS.perUserRpm} requests per minute. Please wait a moment and try again.`,
    );
  }
}

// Per-user concurrency is enforced per account. Only the shared Free-model queue
// uses an app-wide semaphore; paid OpenRouter traffic relies on provider routing/failover.
const FREE_MODEL_SLOT_INTERVAL_MS = 3100;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("The request was cancelled.", "AbortError");
}
function sleepWithSignal(ms: number, signal?: AbortSignal) {
  if (!signal) return sleep(ms);
  throwIfAborted(signal);
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("The request was cancelled.", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
export async function withConcurrency(base44: any, userId: string, model: string, fn: () => Promise<any>, options: { queueWaitMs?: number; userQueueWaitMs?: number; signal?: AbortSignal } = {}): Promise<any> {
  const uc = `uc:${userId}`;
  const isFreeModel = String(model || '') === 'openrouter/free';
  const globalScope = 'global:openrouter';
  const queueWaitMs = Math.max(0, Math.min(60000, Number(options.queueWaitMs ?? 60000)));
  const queueDeadline = Date.now() + queueWaitMs;
  let providerAcquired = false;
  let userAcquired = false;
  try {
    // Paid OpenRouter requests rely on OpenRouter provider routing and failover.
    // Only the shared Free router uses an account-wide semaphore and paced queue.
    if (isFreeModel) {
      do {
        throwIfAborted(options.signal);
        providerAcquired = await tryAcquire(base44, globalScope, 4);
        if (providerAcquired || Date.now() >= queueDeadline) break;
        await sleepWithSignal(Math.min(500, 200 + Math.floor(Math.random() * 200)), options.signal);
      } while (Date.now() < queueDeadline);
      if (!providerAcquired) throw new RateLimitError('openrouter_free_queue_timeout', 'Hudby Free is still processing earlier requests. Your request waited in the shared queue but timed out. Please try again shortly.');
    }
    // Briefly queue a same-account request instead of failing instantly when
    // two legitimate requests overlap (e.g. a build checkpoint and preview repair).
    // The hard concurrency cap remains unchanged; this only waits for a slot.
    const userQueueWaitMs = Math.max(0, Math.min(30000, Number(options.userQueueWaitMs ?? 0)));
    const userQueueDeadline = Date.now() + userQueueWaitMs;
    do {
      throwIfAborted(options.signal);
      userAcquired = await tryAcquire(base44, uc, LIMITS.perUserConcurrency);
      if (userAcquired || Date.now() >= userQueueDeadline) break;
      await sleepWithSignal(Math.min(500, 200 + Math.floor(Math.random() * 200)), options.signal);
    } while (Date.now() < userQueueDeadline);
    if (!userAcquired) throw new RateLimitError('user_concurrency', 'Another AI request is still running on this account. HUDBY waited briefly for a safe slot, but it is still occupied. Your new request was not started; try Continue again shortly.');
    throwIfAborted(options.signal);
    if (isFreeModel) await reserveOpenRouterFreeSlot(base44, globalScope, queueDeadline, options.signal);
    throwIfAborted(options.signal);
    return await fn();
  } finally {
    if (userAcquired) await base44.asServiceRole.entities.RateLimitState.updateMany({ scope: uc }, { $inc: { active: -1 }, $set: { updated_at: nowIso() } }).catch(() => {});
    if (providerAcquired) await base44.asServiceRole.entities.RateLimitState.updateMany({ scope: globalScope }, { $inc: { active: -1 }, $set: { updated_at: nowIso() } }).catch(() => {});
  }
}

async function reserveOpenRouterFreeSlot(base44: any, scope: string, deadline: number, signal?: AbortSignal): Promise<void> {
  while (Date.now() < deadline) {
    throwIfAborted(signal);
    const now = new Date().toISOString();
    const nextSlot = new Date(Date.now() + FREE_MODEL_SLOT_INTERVAL_MS).toISOString();
    const claim = await base44.asServiceRole.entities.RateLimitState.updateMany({ scope, window_start: { $lt: now } }, { $set: { window_start: nextSlot, updated_at: now } }).catch(() => ({ updated: 0 }));
    if (claim.updated > 0) return;
    const page = await base44.asServiceRole.entities.RateLimitState.filter({ scope }, { limit: 1, fields: ['window_start'] }).catch(() => ({ items: [] }));
    const scheduled = new Date(page.items?.[0]?.window_start || 0).getTime();
    if (!page.items?.length) {
      await base44.asServiceRole.entities.RateLimitState.create({ scope, active: 0, waiting: 0, count: 0, window_start: now, updated_at: now }).catch(() => {});
      continue;
    }
    await sleepWithSignal(Number.isFinite(scheduled) ? Math.max(100, Math.min(1000, scheduled - Date.now())) : 250, signal);
  }
  throw new RateLimitError('openrouter_free_queue_timeout', 'Hudby Free is still processing earlier requests. Your request waited in the shared queue but timed out. Please try again shortly.');
}
// Atomic conditional acquire: 1 DB call in the common case (slot available).
// Only if the first attempt fails (slot full or document missing) do we
// reclaim stale slots (1 call) and retry (1 call) — 3 total in the rare case.
async function tryAcquire(base44: any, scope: string, limit: number): Promise<boolean> {
  // Fast path: increment only if active < limit. 1 call.
  const result = await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, active: { $lt: limit } },
    { $inc: { active: 1 }, $set: { updated_at: nowIso() } },
  ).catch(() => ({ updated: 0 }));
  if (result.updated > 0) return true;

  // Slow path: the slot might be full OR the document might not exist OR
  // stale slots might be blocking. Reclaim stale, then retry. 2 more calls.
  const staleCutoff = new Date(Date.now() - STALE_MS).toISOString();
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, updated_at: { $lt: staleCutoff } },
    { $set: { active: 0 } },
  ).catch(() => {});

  const retry = await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, active: { $lt: limit } },
    { $inc: { active: 1 }, $set: { updated_at: nowIso() } },
  ).catch(() => ({ updated: 0 }));
  if (retry.updated > 0) return true;

  // Document might not exist — create it, then retry one last time.
  await base44.asServiceRole.entities.RateLimitState.create({
    scope, active: 0, waiting: 0, count: 0, window_start: nowIso(), updated_at: nowIso(),
  }).catch(() => {});
  const last = await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, active: { $lt: limit } },
    { $inc: { active: 1 }, $set: { updated_at: nowIso() } },
  ).catch(() => ({ updated: 0 }));
  return last.updated > 0;
}

// ── Monitoring snapshot (admin-only via the aiMetrics function). ──
export async function getMetrics(base44: any): Promise<any> {
  const models = Object.keys(LIMITS.global);
  const scopes = models.map((m) => `mc:${m}`);
  const page = await base44.asServiceRole.entities.RateLimitState.filter(
    { scope: { $in: scopes } }, { limit: 100 },
  ).catch(() => ({ items: [] }));
  const docs: Record<string, any> = {};
  for (const d of page.items || []) docs[d.scope] = d;

  let aggRows: any[] = [];
  try {
    const agg = await base44.asServiceRole.entities.UsageRecord.aggregate({
      groupBy: 'model',
      sum: ['provider_cost_cents'],
      avg: ['latency_ms'],
      sort: '-count',
      limit: 20,
    });
    aggRows = agg.rows || [];
  } catch { /* aggregate unavailable → fall back to counters only */ }
  const aggMap: Record<string, any> = {};
  for (const r of aggRows) aggMap[r.model] = r;

  return {
    limits: LIMITS,
    models: models.map((m) => {
      const d = docs[`mc:${m}`];
      return {
        model: m,
        active: d?.active ?? 0,
        queue_size: d?.waiting ?? 0,
        total_requests: d?.total ?? 0,
        errors: d?.errors ?? 0,
        avg_latency_ms: Math.round(aggMap[m]?.avg_latency_ms ?? 0),
        provider_cost_usd: Number(((aggMap[m]?.sum_provider_cost_cents ?? 0) / 100).toFixed(4)),
        global_limit: LIMITS.global[m],
      };
    }),
  };
}