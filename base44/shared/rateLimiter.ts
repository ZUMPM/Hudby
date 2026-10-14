// ============================================================================
// Server-side rate limiting for the DeepSeek API.
// ============================================================================
// Shared across ALL backend instances: every counter lives in the RateLimitState
// entity and is mutated with atomic $inc/$set. NO polling — each acquire is a
// single conditional updateMany (increment only if under the limit), so a
// typical request makes ~4 DB calls total instead of 60+ from polling.
//
// Per the official DeepSeek rate-limit docs, account concurrency is 2500 for
// deepseek-flash and 500 for deepseek-v4-pro; our global caps sit well below
// those to leave headroom.
//
// Limits (hardcoded — tuning knobs, not credentials):
//   perUserConcurrency (2)   — max in-flight requests per user
//   perUserRpm         (10) — max requests per minute per user
//   global.flash       (200) — global in-flight cap for flash
//   global.pro         (80)  — global in-flight cap for v4-pro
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

// Ensures exactly one counter document exists for a scope. On the rare create
// race (two instances create the same scope at birth), duplicates are merged.
async function ensureState(base44: any, scope: string): Promise<void> {
  const page = await base44.asServiceRole.entities.RateLimitState.filter({ scope }, { limit: 2 });
  const items = page.items || [];
  if (items.length >= 1) {
    if (items.length > 1) {
      const [keep, ...rest] = items;
      let active = keep.active || 0;
      for (const r of rest) active += r.active || 0;
      await base44.asServiceRole.entities.RateLimitState.update(keep.id, { active });
      await base44.asServiceRole.entities.RateLimitState.deleteMany({ id: { $in: rest.map((r: any) => r.id) } });
    }
    return;
  }
  try {
    await base44.asServiceRole.entities.RateLimitState.create({
      scope, active: 0, waiting: 0, count: 0, window_start: nowIso(), updated_at: nowIso(),
    });
  } catch { /* another instance created it — fine */ }
}

// Atomic conditional acquire: reclaims stale slots AND increments in one call.
// The conditional query (active < limit) ensures we never exceed the limit —
// if the slot is full, updateMany matches 0 records and we return false.
// This replaces the old poll-loop (3 DB calls × 200 polls = 600 calls) with
// 1-2 DB calls.
async function tryAcquireOnce(base44: any, scope: string, limit: number): Promise<boolean> {
  const staleCutoff = new Date(Date.now() - STALE_MS).toISOString();
  // Reclaim stale slots: if no slot was acquired in the last 3 min, active is
  // leftover from crashed/timed-out requests. One call.
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, updated_at: { $lt: staleCutoff } },
    { $set: { active: 0 } },
  );
  // Atomic conditional increment: only increments if active < limit. One call.
  const result = await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, active: { $lt: limit } },
    { $inc: { active: 1 }, $set: { updated_at: nowIso() } },
  );
  if (result.updated > 0) return true;
  // Document may not exist yet — create then retry once.
  await ensureState(base44, scope);
  const retry = await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, active: { $lt: limit } },
    { $inc: { active: 1 }, $set: { updated_at: nowIso() } },
  );
  return retry.updated > 0;
}

// ── Per-user request-rate gate. Call ONCE per user request at the entry point. ──
export async function checkRpm(base44: any, userId: string): Promise<void> {
  const scope = `rpm:${userId}`;
  const winStart = new Date(Date.now() - RPM_WINDOW_MS).toISOString();
  // Reset a stale window + increment count in two calls (no ensureState needed —
  // updateMany is a no-op if the document doesn't exist, and the increment
  // creates a matching filter only if the doc exists).
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, window_start: { $lt: winStart } },
    { $set: { count: 0, window_start: nowIso() } },
  );
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope },
    { $inc: { count: 1 } },
  );
  // Check if we exceeded the limit. If the document doesn't exist yet (first
  // request ever), the increment above was a no-op and count is 0 — so create
  // the document with count: 1 and we're done.
  const page = await base44.asServiceRole.entities.RateLimitState.filter({ scope }, { limit: 1, fields: ['count'] });
  const state = page.items?.[0];
  if (!state) {
    // Document didn't exist — create it with count: 1 (this request).
    await base44.asServiceRole.entities.RateLimitState.create({
      scope, active: 0, waiting: 0, count: 1, window_start: nowIso(), updated_at: nowIso(),
    }).catch(() => {});
    return;
  }
  if ((state.count ?? 0) > LIMITS.perUserRpm) {
    await base44.asServiceRole.entities.RateLimitState.updateMany({ scope }, { $inc: { count: -1 } });
    throw new RateLimitError(
      'rate_limit',
      `You've reached the limit of ${LIMITS.perUserRpm} requests per minute. Please wait a moment and try again.`,
    );
  }
}

// ── Concurrency wrapper around one DeepSeek HTTP request lifecycle. ──
// `fn` is the full retry loop for one logical request; the slot is held across
// all its retries so retries never create new concurrent connections.
// NO polling — if a slot isn't available immediately, the request fails fast
// with a clear message instead of making hundreds of DB calls.
export async function withConcurrency(base44: any, userId: string, model: string, fn: () => Promise<any>): Promise<any> {
  const modelKey = normModel(model);
  const globalLimit = LIMITS.global[modelKey];
  const uc = `uc:${userId}`;
  const mc = `mc:${modelKey}`;

  let acquiredUc = false;
  let acquiredMc = false;
  let result: any;
  let ok = false;
  try {
    acquiredUc = await tryAcquireOnce(base44, uc, LIMITS.perUserConcurrency);
    if (!acquiredUc) {
      throw new RateLimitError('concurrency', 'You already have a request in progress. Please wait for it to finish and try again.');
    }
    acquiredMc = await tryAcquireOnce(base44, mc, globalLimit);
    if (!acquiredMc) {
      throw new RateLimitError('queue_full', 'The AI service is at capacity right now. Please try again shortly.');
    }
    result = await fn();
    ok = !!(result && result.ok);
    return result;
  } finally {
    // Release slots and record monitoring counters. Two calls max.
    if (acquiredMc) {
      const mcInc: Record<string, number> = { active: -1, total: 1 };
      if (!ok) mcInc.errors = 1;
      await base44.asServiceRole.entities.RateLimitState.updateMany({ scope: mc }, { $inc: mcInc }).catch(() => {});
    }
    if (acquiredUc) {
      await base44.asServiceRole.entities.RateLimitState.updateMany({ scope: uc }, { $inc: { active: -1 } }).catch(() => {});
    }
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