// ============================================================================
// Hudby — Model ID mapping
// ============================================================================
// Public Hudby-branded model IDs are what users see and send (UI, API, docs).
// Internal provider model IDs are never exposed to users — they only live inside
// backend calls to the AI provider. This module is the single boundary that
// translates between the two, so the rest of the codebase never references
// the provider's names directly.
// ============================================================================

// Public model list returned by /v1/models and shown in every UI picker.
export const PUBLIC_MODELS = [
  { id: 'hudby-flash', object: 'model', created: 1700000000, owned_by: 'hudby' },
  { id: 'hudby-pro', object: 'model', created: 1700000000, owned_by: 'hudby' },
] as const;

export const DEFAULT_PUBLIC_MODEL = 'hudby-flash';

// Public ID -> internal provider model ID.
const PUBLIC_TO_INTERNAL: Record<string, string> = {
  'hudby-flash': 'deepseek-flash',
  'hudby-pro': 'deepseek-v4-pro',
  // Backward compat: keys created before the rebrand stored legacy IDs.
  // Accept them on input so existing keys keep working.
  'deepseek-flash': 'deepseek-flash',
  'deepseek-v4-pro': 'deepseek-v4-pro',
};

// Internal provider model ID -> public Hudby ID.
const INTERNAL_TO_PUBLIC: Record<string, string> = {
  'deepseek-flash': 'hudby-flash',
  'deepseek-v4-pro': 'hudby-pro',
};

// Map a user-facing model ID (from UI, API request, or stored key) to the
// internal provider model ID used for pricing and the actual API call.
export function toInternalModel(publicId: string | undefined | null): string {
  if (!publicId) return 'deepseek-flash';
  if (PUBLIC_TO_INTERNAL[publicId]) return PUBLIC_TO_INTERNAL[publicId];
  if (/^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(publicId)) return publicId;
  return 'deepseek-flash';
}

// Map an internal provider model ID back to the public Hudby ID for display
// in API responses and UI. Unknown values fall back to the default.
export function toPublicModel(internalId: string | undefined | null): string {
  if (!internalId) return DEFAULT_PUBLIC_MODEL;
  return INTERNAL_TO_PUBLIC[internalId] || (internalId.includes('/') ? internalId : DEFAULT_PUBLIC_MODEL);
}

// Coding workspaces use OpenRouter's Pareto router exclusively.
export const PARETO_CODE_MODEL = 'openrouter/pareto-code';
export function getZeroUsageCodeFallbackModel(model: string): string | null {
  const selected = String(model || '').trim();
  // Auto Code is already the recovery route. A stale retired Free selection
  // must be rejected at the provider boundary, never silently upgraded to paid.
  if (selected === 'openrouter/free' || selected === 'hudby-free' || selected === 'openrouter/auto-code') return null;
  return 'openrouter/auto-code';
}
export type ParetoCodingTier = 'low' | 'medium' | 'high';
export function normalizeParetoCodingTier(value: unknown): ParetoCodingTier { return value === 'low' || value === 'medium' || value === 'high' ? value : 'high'; }
export function resolveParetoCodingTier(value: unknown, explicitlySelected: boolean): ParetoCodingTier {
  return explicitlySelected ? normalizeParetoCodingTier(value) : 'high';
}
export function getParetoCodingScore(tier: unknown): number {
  switch (normalizeParetoCodingTier(tier)) { case 'high': return 0.66; case 'medium': return 0.33; default: return 0; }
}


// Conservative maximum standard-endpoint prices for the current Pareto Code tiers.
// Low/Medium include Kimi K3 as their most expensive current candidate ($3/$15 per 1M);
// High uses Claude Fable 5.2 ($8/$40 per 1M). Actual billing always uses provider-reported cost.
export function getParetoCodePricingCeiling(tier: unknown): { prompt: number; completion: number } {
  return normalizeParetoCodingTier(tier) === 'high'
    ? { prompt: 0.000008, completion: 0.00004 }
    : { prompt: 0.000003, completion: 0.000015 };
}
