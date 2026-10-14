// ============================================================================
// Server-side rate limiting, queueing and monitoring for the DeepSeek API.
// ============================================================================
// Shared across ALL backend instances: every counter lives in the RateLimitState
// entity and is mutated with atomic $inc/$set, so there is no in-memory state and
// no single-instance bottleneck. Per the official DeepSeek rate-limit docs
// (https://api-docs.deepseek.com/quick_start/rate_limit/), account concurrency is
// 2500 for deepseek-flash and 500 for deepseek-v4-pro; our global caps sit well
// below those to leave headroom.
//
// Limits (hardcoded — tuning knobs, not credentials):
//   perUserConcurrency (2)   — max in-flight requests per user
//   perUserRpm         (10)  — max requests per minute per user
//   global.flash       (200) — global in-flight cap for flash
//   global.pro         (80)  — global in-flight cap for v4-pro
//   maxQueueSize       (50)  — max requests waiting globally per model
//   queueTimeoutMs     (30000) — how long a request waits before failing
// ============================================================================

import { DEFAULT_MODEL } from './billing.ts';

export const LIMITS = {
  perUserConcurrency: 2,
  perUserRpm: 10,
  global: {
    'deepseek-flash': 200,
    'deepseek-v4-pro': 80,
  } as Record<string, number>,
  maxQueueSize: 50,
  queueTimeoutMs: 30000,
};

const STALE_MS = 180000;     // reclaim a leaked slot after 3 min with no acquire
const RPM_WINDOW_MS = 60000; // 1-minute fixed window
const POLL_MS = 150;

export class RateLimitError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 429) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

function normModel(model: string): string {
  return LIMITS.global[model] ? model : DEFAULT_MODEL;
}

async function getState(base44: any, scope: string): Promise<any> {
  const page = await base44.asServiceRole.entities.RateLimitState.filter({ scope }, { limit: 1 });
  return page.items?.[0] || null;
}

// Ensures exactly one counter document exists for a scope. On the rare create
// race (two instances create the same scope at birth), duplicates are merged.
async function ensureState(base44: any, scope: string): Promise<any> {
  const page = await base44.asServiceRole.entities.RateLimitState.filter(
    { scope }, { sort: 'created_date', limit: 10 },
  );
  const items = page.items || [];
  if (items.length === 1) return items[0];
  if (items.length === 0) {
    try {
      return await base44.asServiceRole.entities.RateLimitState.create({
        scope, active: 0, waiting: 0, count: 0, window_start: nowIso(), updated_at: nowIso(),
      });
    } catch {
      // another instance created it — fall through to re-read
    }
    const p2 = await base44.asServiceRole.entities.RateLimitState.filter({ scope }, { sort: 'created_date', limit: 10 });
    return dedup(base44, p2.items || []);
  }
  return dedup(base44, items);
}

async function dedup(base44: any, items: any[]): Promise<any> {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0];
  const [keep, ...rest] = items;
  let active = keep.active || 0;
  let waiting = keep.waiting || 0;
  let count = keep.count || 0;
  for (const r of rest) { active += r.active || 0; waiting += r.waiting || 0; count += r.count || 0; }
  await base44.asServiceRole.entities.RateLimitState.update(keep.id, { active, waiting, count });
  await base44.asServiceRole.entities.RateLimitState.deleteMany({ id: { $in: rest.map((r) => r.id) } });
  return keep;
}

// Increments/decrements the active counter. Does NOT touch updated_at — that field
// tracks the last *successful* acquisition, so failed attempts don't keep stale
// counters alive (which would permanently block the stale-slot reclamation).
async function incActive(base44: any, scope: string, delta: number): Promise<void> {
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope }, { $inc: { active: delta } },
  );
}

// Attempts to claim one concurrency slot. Stale slots from crashed/timed-out
// requests are reclaimed BEFORE the increment (updated_at tracks the last
// successful acquire, not every attempt, so failed tries don't keep stale
// counters alive). Then increment-then-check; a brief race can over-count by one
// under heavy contention, which is conservative and self-corrects on the next
// poll. A safety valve force-resets a corrupted counter (active far above the
// limit) so a user is never permanently locked out by leaked slots.
async function tryAcquire(base44: any, scope: string, limit: number): Promise<boolean> {
  // Reclaim leaked slots before trying: if no slot was acquired in the last
  // STALE_MS, the active counter is leftover from crashed/timed-out requests.
  const staleCutoff = new Date(Date.now() - STALE_MS).toISOString();
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, updated_at: { $lt: staleCutoff } },
    { $set: { active: 0 } },
  );
  // Increment-then-check.
  await incActive(base44, scope, 1);
  const state = await getState(base44, scope);
  let active = state?.active ?? 0;
  if (active <= limit) {
    await base44.asServiceRole.entities.RateLimitState.updateMany({ scope }, { $set: { updated_at: nowIso() } });
    return true;
  }
  // Safety valve: counter is corrupted from leaked slots that stale reclamation
  // couldn't clear (e.g. successful acquisitions kept updated_at fresh). Reset
  // so the user isn't permanently locked out.
  if (active > limit * 2) {
    await base44.asServiceRole.entities.RateLimitState.updateMany(
      { scope }, { $set: { active: 1, updated_at: nowIso() } },
    );
    return true;
  }
  await incActive(base44, scope, -1);
  return false;
}

async function waitForSlot(base44: any, scope: string, limit: number): Promise<boolean> {
  await ensureState(base44, scope);
  const deadline = Date.now() + LIMITS.queueTimeoutMs;
  while (Date.now() < deadline) {
    if (await tryAcquire(base44, scope, limit)) return true;
    await sleep(POLL_MS);
  }
  return false;
}

// ── Per-user request-rate gate. Call ONCE per user request at the entry point. ──
export async function checkRpm(base44: any, userId: string): Promise<void> {
  const scope = `rpm:${userId}`;
  await ensureState(base44, scope);
  const winStart = new Date(Date.now() - RPM_WINDOW_MS).toISOString();
  // Reset a stale window (fixed-window). Does not touch window_start on a live window.
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, window_start: { $lt: winStart } },
    { $set: { count: 0, window_start: nowIso() } },
  );
  await base44.asServiceRole.entities.RateLimitState.updateMany({ scope }, { $inc: { count: 1 } });
  const state = await getState(base44, scope);
  if ((state?.count ?? 0) > LIMITS.perUserRpm) {
    await base44.asServiceRole.entities.RateLimitState.updateMany({ scope }, { $inc: { count: -1 } });
    throw new RateLimitError(
      'rate_limit',
      `You've reached the limit of ${LIMITS.perUserRpm} requests per minute. Please wait a moment and try again.`,
    );
  }
}

// ── Concurrency + queue wrapper around one DeepSeek HTTP request lifecycle. ──
// `fn` is the full retry loop for one logical request; the slot is held across
// all its retries so retries never create new concurrent connections.
export async function withConcurrency(base44: any, userId: string, model: string, fn: () => Promise<any>): Promise<any> {
  const modelKey = normModel(model);
  const globalLimit = LIMITS.global[modelKey];
  const uc = `uc:${userId}`;
  const mc = `mc:${modelKey}`;

  // Enter the queue (waiting counter on the model doc = queue depth).
  await ensureState(base44, mc);
  // Reclaim stale waiting counter from crashed/timed-out requests before incrementing.
  const staleCutoff = new Date(Date.now() - STALE_MS).toISOString();
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope: mc, updated_at: { $lt: staleCutoff } },
    { $set: { waiting: 0 } },
  );
  await base44.asServiceRole.entities.RateLimitState.updateMany({ scope: mc }, { $inc: { waiting: 1 } });
  const mcState = await getState(base44, mc);
  if ((mcState?.waiting ?? 0) > LIMITS.maxQueueSize) {
    await base44.asServiceRole.entities.RateLimitState.updateMany({ scope: mc }, { $inc: { waiting: -1 } });
    throw new RateLimitError('queue_full', 'The AI service is at capacity right now. Please try again shortly.');
  }

  let acquiredUc = false;
  let acquiredMc = false;
  let result: any;
  let ok = false;
  try {
    acquiredUc = await waitForSlot(base44, uc, LIMITS.perUserConcurrency);
    if (!acquiredUc) {
      throw new RateLimitError('timeout', 'Your request waited too long for a slot. Please try again.');
    }
    acquiredMc = await waitForSlot(base44, mc, globalLimit);
    if (!acquiredMc) {
      throw new RateLimitError('timeout', 'The AI service is busy. Please try again shortly.');
    }
    result = await fn();
    ok = !!(result && result.ok);
    return result;
  } finally {
    // Release slots and record monitoring counters on the model doc in one call.
    const mcInc: Record<string, number> = { waiting: -1, total: 1 };
    if (acquiredMc) mcInc.active = -1;
    if (!ok) mcInc.errors = 1;
    await base44.asServiceRole.entities.RateLimitState.updateMany({ scope: mc }, { $inc: mcInc });
    if (acquiredUc) await incActive(base44, uc, -1);
  }
}

// ── Monitoring snapshot (admin-only via the aiMetrics function). ──
export async function getMetrics(base44: any): Promise<any> {
  const models = Object.keys(LIMITS.global);
  const scopes = models.map((m) => `mc:${m}`);
  const page = await base44.asServiceRole.entities.RateLimitState.filter({ scope: { $in: scopes } }, { limit: 100 });
  const docs: Record<string, any> = {};
  for (const d of page.items || []) docs[d.scope] = d;

  // Cost + latency come from UsageRecord (one aggregate, all models).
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