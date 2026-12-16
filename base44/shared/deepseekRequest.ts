// @ts-nocheck
// OpenRouter chat-completions requests shared by the chat, code, and builder flows.
// Provider usage is reconciled before a successful response is returned. Ambiguous
// network outcomes are not automatically replayed, preventing duplicate paid requests.
// Concurrency + queueing is enforced server-side across all instances via
// rateLimiter.ts (atomic counters in the RateLimitState entity — no in-memory state).
import { secrets } from './runtime.ts';
import { withConcurrency, checkRpm } from './rateLimiter.ts';
import { extractUsage, hasTokens, hasBillableUsage, getMultiplier, hasVerifiedPaidPricing } from './billing.ts';
import { getWallet, settleOpenRouterUsage, reserveCredits, refundReservation } from './usageBilling.ts';
import { fitOpenRouterMessagesToContext, getOpenRouterOutputBudget, getReasoningRetryMaxTokens } from "./openRouterContext.ts";
import { PARETO_CODE_MODEL, getParetoCodingScore, getParetoCodePricingCeiling } from "./modelMapping.ts";
import { buildOpenRouterModelInfoUrl } from "./openRouterModelInfo.ts";
import { readOpenRouterStream } from "../../src/lib/openRouterStream.js";
import { shouldAllowCrossModelFallback, selectedModelMatchesResponse } from "../../src/lib/chatModelCapabilities.js";
import { isConfirmedOpenRouterModelAvailabilityFailure } from "../../src/lib/openRouterModelHealth.js";

export const AI_BUSY_MESSAGE = 'The AI service is busy right now. Please try again in a moment.';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toText = (v: any) => (typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v));
const safeName = (n: any) => String(n || 'tool').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'tool';
const safeUserId = (u: string) => String(u || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'u';
// Wallet balances are stored as high-precision numeric cents. Round full-balance
// reservations down to the database precision we support so JS float serialization
// can never reserve a fraction of a cent more than the wallet actually contains.
const safeAvailableBalanceCents = (value: unknown): number =>
  Math.floor(Math.max(0, Number(value) || 0) * 1_000_000) / 1_000_000;
const safeProviderError = (value: any) => String(value || '')
  .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi, 'Bearer [REDACTED]')
  .replace(/((?:api[_-]?key|secret|token|password|authorization)\s*[:=]\s*)[^\s"',;]+/gi, '$1[REDACTED]')
  .replace(/\s+/g, ' ').slice(0, 300);



 
// Availability telemetry is operational metadata, not billable usage. Never store prompts or responses.
async function recordOpenRouterModelAvailabilityFailure(base44: any, userId: string, source: string, model: string, requestId: string, status: number, latencyMs: number) {
  if (!base44 || !userId || !requestId || source !== "chat") return;
  const deno = (globalThis as any).Deno;
  const supabaseUrl = deno?.env?.get?.("SUPABASE_URL");
  const serviceRoleKey = deno?.env?.get?.("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return;
  try {
    const supabaseRoot = String(supabaseUrl).endsWith("/") ? String(supabaseUrl).slice(0, -1) : String(supabaseUrl);
    const url = supabaseRoot + "/rest/v1/usage_records";
    const headers = { apikey: serviceRoleKey, Authorization: "Bearer " + serviceRoleKey, "Content-Type": "application/json", Prefer: "return=representation" };
    const query = new URLSearchParams({ provider: "eq.openrouter", request_id: "eq." + requestId });
    const update = await fetch(url + "?" + query.toString(), {
      method: "PATCH",
      headers,
      body: JSON.stringify({ status: "failed", error_type: "provider_unavailable", latency_ms: Math.max(0, latencyMs) }),
      signal: AbortSignal.timeout(4000),
    });
    if (!update.ok) throw new Error("Health event update failed (HTTP " + update.status + ").");
    const updatedRows = await update.json().catch(() => []);
    if (Array.isArray(updatedRows) && updatedRows.length) return;
    const insert = await fetch(url, {
      method: "POST",
      headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: String(userId), source, provider: "openrouter", model, status: "failed", error_type: "provider_unavailable", request_id: requestId, latency_ms: Math.max(0, latencyMs), input_tokens: 0, output_tokens: 0, total_tokens: 0, customer_charge_cents: 0, provider_cost_cents: 0 }),
      signal: AbortSignal.timeout(4000),
    });
    if (!insert.ok) console.warn("[aiProvider] model availability telemetry write failed", { model, httpStatus: insert.status, providerStatus: status });
  } catch (error: any) {
    console.warn("[aiProvider] model availability telemetry write failed", { model, error: error?.message || error });
  }
}

// Combine cancellation and deadline signals without relying on AbortSignal.any,
// which may not be exposed consistently by every Supabase Edge runtime build.
function combineAbortSignals(signals: Array<AbortSignal | null | undefined>): AbortSignal | undefined {
  const active = signals.filter((signal): signal is AbortSignal => Boolean(signal));
  if (!active.length) return undefined;
  if (active.length === 1) return active[0];

  const controller = new AbortController();
  const abortFrom = (signal: AbortSignal) => {
    if (!controller.signal.aborted) controller.abort(signal.reason);
  };

  for (const signal of active) {
    if (signal.aborted) {
      abortFrom(signal);
      break;
    }
    signal.addEventListener("abort", () => abortFrom(signal), { once: true });
  }
  return controller.signal;
}

let providerSettingsCache: { value: { provider: string; openrouterDefaultModel: string }; at: number } | null = null;
let providerSettingsInFlight: Promise<{ provider: string; openrouterDefaultModel: string }> | null = null;
export async function getAIProviderSettings(base44: any): Promise<{ provider: string; openrouterDefaultModel: string }> {
  if (providerSettingsCache && Date.now() - providerSettingsCache.at < 15000) return providerSettingsCache.value;
  // Coalesce cold-start reads of the same global setting across concurrent chat
  // requests in a warm Edge isolate. This is read-only and never caches user data.
  if (providerSettingsInFlight) return await providerSettingsInFlight;
  const request = (async () => {
    let value = { provider: 'openrouter', openrouterDefaultModel: 'openrouter/auto' };
    if (base44) {
      try {
        const page = await base44.asServiceRole.entities.PlatformSettings.filter({}, { limit: 1 });
        const settings = page.items?.[0] || {};
        value = {
          provider: 'openrouter',
          openrouterDefaultModel: typeof settings.openrouter_default_model === 'string' && settings.openrouter_default_model.trim()
            ? settings.openrouter_default_model.trim() : 'openrouter/auto',
        };
      } catch (error: any) {
        console.warn('[aiProvider] settings read failed; retaining OpenRouter as the only configured provider:', error?.message || error);
      }
    }
    providerSettingsCache = { value, at: Date.now() };
    return value;
  })();
  providerSettingsInFlight = request;
  try {
    return await request;
  } finally {
    if (providerSettingsInFlight === request) providerSettingsInFlight = null;
  }
}
function isLegacyDeepSeekModel(model: string): boolean {
  return ['hudby-flash', 'hudby-pro', 'deepseek-flash', 'deepseek-v4-pro'].includes(model);
}

// Makes stored chat history acceptable to OpenRouter:
// every assistant tool call gets exactly one reply, stray tool replies are dropped,
// null/empty contents are removed, and tool names are made valid.
export function normalizeMessages(messages: any[]): any[] {
  const src = Array.isArray(messages) ? messages : [];
  const out: any[] = [];
  for (let i = 0; i < src.length; i++) {
    const m = src[i];
    if (!m || !['system', 'user', 'assistant'].includes(m.role)) continue;
    const content = Array.isArray(m.content) ? m.content : toText(m.content ?? m.text);
    const extra = {
      ...(m.role === 'assistant' && m.reasoning_content ? { reasoning_content: m.reasoning_content } : {}),
      ...(m.role === 'assistant' && Array.isArray(m.annotations) ? { annotations: m.annotations.filter((annotation: any) => annotation?.type === 'file' && annotation?.file?.hash) } : {}),
    };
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
  code?: string;
  retryAfterMs?: number;
  retryableZeroUsage?: boolean;
};

// Exponential backoff with full jitter, capped at 8s. Honors Retry-After when present.
function backoffDelay(attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs && retryAfterMs > 0) return retryAfterMs;
  const base = Math.min(8000, 400 * 2 ** attempt); // 400, 800, 1600 …
  return Math.floor(base * (0.5 + Math.random() * 0.5));
}

// One request, retried on temporary failures within a time budget.
// opts.base44 + opts.userId enable shared concurrency/queue limiting; without them
// the call still works but is not rate-limited (kept for any legacy caller).
let openRouterModelInfoCache = new Map();
const openRouterModelInfoInFlight = new Map();
async function getOpenRouterModelInfo(apiKey, modelId) {
  if (!modelId) return null;
  const cached = openRouterModelInfoCache.get(modelId);
  if (cached && Date.now() - cached.at < 6e5) return cached.value;
  // Coalesce simultaneous cold lookups for the same model within a warm Edge
  // isolate. This avoids duplicate metadata requests when users start chats
  // against the same model at the same time.
  const pending = openRouterModelInfoInFlight.get(modelId);
  if (pending) return await pending;
  const url = buildOpenRouterModelInfoUrl(modelId);
  if (!url) return null;
  const request = (async () => {
    try {
      const response = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}`, "HTTP-Referer": "https://hudby.io", "X-OpenRouter-Title": "Hudby" }, signal: AbortSignal.timeout(6e3) });
      if (!response.ok) return null;
      const payload = await response.json(), value = payload?.data || null;
      if (value) openRouterModelInfoCache.set(modelId, { value, at: Date.now() });
      return value;
    } catch { return null; }
    finally { openRouterModelInfoInFlight.delete(modelId); }
  })();
  openRouterModelInfoInFlight.set(modelId, request);
  return await request;
}
export async function supportsOpenRouterTools(modelId: string) {
  const normalized = String(modelId || "").toLowerCase();
  if (normalized === "openrouter/auto" || normalized === "openrouter/auto-beta" || normalized === "openrouter/auto-code") return true;
  if (!normalized || normalized.startsWith("openrouter/")) return false;
  const apiKey = secrets.get("OPENROUTER_API_KEY");
  if (!apiKey) return false;
  const info = await getOpenRouterModelInfo(apiKey, String(modelId));
  return Array.isArray(info?.supported_parameters) && info.supported_parameters.includes("tools");
}
async function getOpenRouterGeneration(apiKey, generationId) {
  if (!generationId) return null;
  try {
    const response = await fetch(`https://openrouter.ai/api/v1/generation?id=${encodeURIComponent(generationId)}`, { headers: { Authorization: `Bearer ${apiKey}`, "HTTP-Referer": "https://hudby.io", "X-OpenRouter-Title": "Hudby" }, signal: AbortSignal.timeout(6e3) });
    if (!response.ok) return null;
    const payload = await response.json();
    return payload?.data || null;
  } catch { return null; }
}
export async function generateOpenRouterImage(prompt: string, opts: { base44: any; userId: string; source?: string; inputReferences?: string[] }) {
  const { base44, userId } = opts;
  const source = opts.source || "chat";
  const inputReferences = (Array.isArray(opts.inputReferences) ? opts.inputReferences : [])
    .filter((value) => typeof value === "string" && (/^https:\/\//i.test(value) || /^data:image\//i.test(value)))
    .slice(0, 16)
    .map((url) => ({ type: "image_url", image_url: { url } }));
  if (!base44 || !userId) throw new Error("Image generation requires an authenticated Hudby account.");
  const providerSettings = await getAIProviderSettings(base44);
  if (providerSettings.provider !== "openrouter") throw new Error("Image generation requires the OpenRouter provider.");
  const apiKey = secrets.get("OPENROUTER_API_KEY");
  if (!apiKey) throw new Error("OpenRouter API key is not configured.");
  const wallet = await getWallet(base44, userId);
  const spendableBalanceCents = safeAvailableBalanceCents(wallet?.balance);
  const reservedCents = Math.min(spendableBalanceCents, Math.max(1, Math.ceil(spendableBalanceCents * 0.25)));
  if (!wallet || reservedCents <= 0) throw new Error("You need Hudby credits to generate an image.");
  const settlementRequestId = crypto.randomUUID();
  const reserved = await reserveCredits(base44, userId, reservedCents, settlementRequestId);
  if (!reserved) throw new Error("Your available Hudby balance is too low to reserve an image-generation request.");

  const model = "openai/gpt-image-2.6-flare";
  let response: Response;
  try {
    response = await fetch("https://openrouter.ai/api/v1/images", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://hudby.io",
        "X-OpenRouter-Title": "Hudby",
      },
      body: JSON.stringify({
        model,
        prompt: String(prompt || "").slice(0, 4_000),
        quality: "low",
        aspect_ratio: "1:1",
        output_format: "webp",
        n: 1,
        ...(inputReferences.length ? { input_references: inputReferences } : {}),
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (error) {
    // A network timeout may occur after the provider accepted the request.
    // Keep the hold rather than risk releasing credits for an unobserved charge.
    throw new Error(`Image generation timed out before Hudby could verify the provider charge. Your credits remain reserved for reconciliation. ${error?.message || ""}`.trim());
  }
  if (!response.ok) {
    let detail = "";
    try {
      const errorPayload = await response.json();
      detail = String(errorPayload?.error?.message || errorPayload?.error || "").replace(/\s+/g, " ").slice(0, 400);
    } catch {}
    await refundReservation(base44, userId, reservedCents, settlementRequestId);
    throw new Error(detail || `OpenRouter image generation failed (HTTP ${response.status}). No image was generated.`);
  }

  let imagePayload: any;
  try { imagePayload = await response.json(); } catch {
    throw new Error("OpenRouter accepted the image request but returned unreadable usage data. Your credits remain reserved for reconciliation.");
  }
  const generationId = String(imagePayload?.id || imagePayload?.generation_id || "");
  let providerCost = Number(imagePayload?.usage?.cost ?? imagePayload?.usage?.total_cost);
  if ((!Number.isFinite(providerCost) || providerCost <= 0) && generationId) {
    const generation = await getOpenRouterGeneration(apiKey, generationId);
    providerCost = Number(generation?.total_cost ?? generation?.usage?.cost);
  }
  const imageBase64 = imagePayload?.data?.[0]?.b64_json || imagePayload?.data?.[0]?.b64Json;
  const mediaType = String(imagePayload?.data?.[0]?.media_type || "image/webp");
  if (!Number.isFinite(providerCost) || providerCost <= 0) {
    throw new Error("OpenRouter accepted the image request but did not return a verified positive cost. Your credits remain reserved for reconciliation.");
  }

  const actualModel = String(imagePayload?.model || model);
  const usage: TokenUsage = {
    cache_miss_tokens: 0,
    cache_hit_tokens: 0,
    completion_tokens: 0,
    provider: "openrouter",
    actual_model: actualModel,
    provider_cost_usd: providerCost,
  };
  const settlement = await settleOpenRouterUsage(base44, userId, model, usage, source, {
    requestId: settlementRequestId,
    generationId: generationId || undefined,
    description: `Image generation — ${actualModel}`,
    reservedCents,
  });

  const latestWallet = settlement ? null : await getWallet(base44, userId);
  const balanceCents = settlement?.balance_cents ?? latestWallet?.balance ?? wallet.balance;
  const customerChargeCents = settlement?.customer_charge_cents ?? 0;
  const settledProviderCostUsd = settlement?.provider_cost_usd ?? 0;
  if (!imageBase64) {
    return {
      image: null,
      error: providerCost > 0
        ? "OpenRouter charged for the image request but returned no image data. The actual provider charge has been settled."
        : "OpenRouter returned no generated image data.",
      balance_cents: balanceCents,
      customer_charge_cents: customerChargeCents,
      provider_cost_usd: settledProviderCostUsd,
    };
  }
  return {
    image: `data:${mediaType};base64,${imageBase64}`,
    balance_cents: balanceCents,
    customer_charge_cents: customerChargeCents,
    provider_cost_usd: settledProviderCostUsd,
  };
}

export async function deepseekRequest(payload, opts = {}) {
  const base44 = typeof opts === "number" ? void 0 : opts.base44, userId = typeof opts === "number" ? void 0 : opts.userId;
  const source = typeof opts === "number" ? "chat" : String(opts.source || "chat");
  // Keep chat's full reasoning retry + compatibility fallback comfortably below
  // Supabase Edge's wall-clock ceiling. Code generation keeps its longer budget.
  const maxBudgetMs = source === "code" ? 95e3 : 100e3;
  const requestedBudgetMs = typeof opts === "number" ? opts : opts.budgetMs ?? 17e4;
  const budgetMs = Math.max(0, Math.min(maxBudgetMs, Number.isFinite(Number(requestedBudgetMs)) ? Number(requestedBudgetMs) : maxBudgetMs));
  const costTier = typeof opts === "object" && ["low", "medium", "high"].includes(opts.costTier) ? opts.costTier : source === "code" ? "high" : null;
  const requestedServerToolTypes = new Set((Array.isArray(payload?.tools) ? payload.tools : []).map((tool) => String(tool?.type || '')).filter((type) => type.startsWith('openrouter:')));
  const requestHasPdfInput = (Array.isArray(payload?.messages) ? payload.messages : []).some((message) => Array.isArray(message?.content) && message.content.some((part) => part?.type === 'file'));
  const requestHasImageInput = (Array.isArray(payload?.messages) ? payload.messages : []).some((message) => Array.isArray(message?.content) && message.content.some((part) => part?.type === 'image_url'));
  const providerSettings = await getAIProviderSettings(base44);
  // OpenRouter is the only supported AI provider. Missing settings never trigger
  // a fallback to a retired provider.
  const providerName = "OpenRouter";
  const requestedModel = String(payload?.model || DEFAULT_MODEL_FALLBACK);
  const resolvedModel = isLegacyDeepSeekModel(requestedModel) ? providerSettings.openrouterDefaultModel : requestedModel;
  const isRouterModel = ["openrouter/auto", "openrouter/auto-beta", "openrouter/auto-code", PARETO_CODE_MODEL].includes(resolvedModel);
  if (["openrouter/free", "hudby-free"].includes(resolvedModel.toLowerCase())) {
    return { ok: false, status: 400, code: "free_model_retired", error: "Free AI models are no longer available on HUDBY. Please select a paid model and add credits to continue." };
  }
  const run = async () => {
    const apiKey = secrets.get("OPENROUTER_API_KEY");
    if (!apiKey) return { ok: false, status: 0, error: "OpenRouter API key not configured" };
    const endpoint = "https://openrouter.ai/api/v1/chat/completions", deadline = Date.now() + budgetMs;
    let wallet = null, modelInfo = null, reservedCents = 0, zeroUsageReservationReleased = false;
    let providerRequestStartedAt = Date.now();
    // Fixed model requests must not carry OpenRouter's cross-model fallback list.
    // A deliberate Auto model performs its own routing inside OpenRouter.
    const settlementRequestId = base44 && userId ? `${source === "code" ? "code-" : ""}${crypto.randomUUID()}` : "";
    if (base44 && userId) {
      try {
        // These preflight reads are independent. Run them together so a cold
        // OpenRouter model-metadata lookup does not add a full network round trip
        // after the wallet read (or before the multiplier lookup).
        const [walletResult, modelInfoResult, multiplierResult] = await Promise.all([
          getWallet(base44, userId),
          getOpenRouterModelInfo(apiKey, resolvedModel),
          getMultiplier(base44),
        ]);
        wallet = walletResult;
        modelInfo = modelInfoResult;
        const multiplier = multiplierResult;
        if (!wallet || safeAvailableBalanceCents(wallet.balance) <= 0) return { ok: false, status: 402, error: "Your available Hudby credit balance is too low to reserve this OpenRouter request. Add credits and try again; no provider request was sent." };
        const modelPromptPrice = Number(modelInfo?.pricing?.prompt);
        const modelCompletionPrice = Number(modelInfo?.pricing?.completion);
        const modelRequestPrice = Number(modelInfo?.pricing?.request ?? 0);
        if (!isRouterModel && Number.isFinite(modelPromptPrice) && modelPromptPrice === 0 &&
            Number.isFinite(modelCompletionPrice) && modelCompletionPrice === 0 &&
            Number.isFinite(modelRequestPrice) && modelRequestPrice === 0) {
          return { ok: false, status: 400, code: "free_model_retired", error: "Zero-priced AI models are no longer available on HUDBY. Please select a paid model." };
        }
        const requestsTools = Array.isArray(payload?.tools) && payload.tools.length > 0;
        const inputModalities = modelInfo?.architecture?.input_modalities;
        if (requestHasImageInput && Array.isArray(inputModalities) && !inputModalities.includes('image')) {
          return { ok: false, status: 422, code: "unsupported_image_input", error: "This model does not support image input. Choose a vision-capable model or HUDBY Auto to analyse images." };
        }
        if (requestsTools && Array.isArray(modelInfo?.supported_parameters) && !modelInfo.supported_parameters.includes("tools")) {
          return { ok: false, status: 422, code: "unsupported_tools", error: "This model does not support tool calling. Turn off Web search/connected services or choose HUDBY Auto." };
        }
        // Router models do not expose a single underlying model context window.
        // Use the shared conservative unknown-model budget rather than inventing
        // a 2M-token context that an Auto-selected candidate may not actually have.
        const contextFit = source === "code"
          ? { messages: Array.isArray(payload?.messages) ? payload.messages : [], droppedTurns: 0, budget: getOpenRouterOutputBudget(payload, modelInfo) }
          : fitOpenRouterMessagesToContext(payload, modelInfo);
        if (contextFit.droppedTurns > 0) {
          console.info("[aiProvider] conversation context trimmed to fit model", {
            requestId: settlementRequestId || null,
            model: resolvedModel,
            droppedTurns: contextFit.droppedTurns,
            estimatedInputTokens: contextFit.budget.estimatedInputTokens,
          });
        }
        payload = { ...payload, messages: contextFit.messages };
        const budget = contextFit.budget;
        if (!budget.ok) {
          return {
            ok: false,
            status: 413,
            error: `${budget.reason || "This prompt exceeds the selected model's safe context window."} The latest request and system instructions could not fit safely. Reduce the attached source material or choose a model with a larger context window. No AI request was sent.`,
          };
        }
        payload = { ...payload, max_tokens: budget.maxTokens };

        // Reserve a bounded safety hold before the provider call. Known fixed-model
        // pricing uses the estimated worst-case charge plus margin. For routers, PDFs,
        // or unknown pricing, hold at most 25% of the spendable wallet; atomic settlement
        // can collect any remaining charge from the unreserved balance, and will fail
        // closed rather than overdraw if concurrent spending makes that impossible.
        const pricing = modelInfo?.pricing || null;
        // Pareto has no fixed router price. Reserve against the maximum current
        // candidate price for the selected tier, not the user's entire wallet.
        const paretoCeiling = source === "code" && resolvedModel === PARETO_CODE_MODEL
          ? getParetoCodePricingCeiling(costTier)
          : null;
        const promptRate = paretoCeiling ? paretoCeiling.prompt : Number(pricing?.prompt);
        const completionRate = paretoCeiling ? paretoCeiling.completion : Number(pricing?.completion);
        // There is no cross-model fallback list: reserve against the selected
        // model's own verified pricing (or the bounded router safety hold).
        const hasVerifiedPricing = paretoCeiling !== null || hasVerifiedPaidPricing(promptRate, completionRate);
        const estimatedInputTokens = budget.estimatedInputTokens;
        const estimatedProviderCostUsd = hasVerifiedPricing
          ? estimatedInputTokens * promptRate + Number(budget.maxTokens || 0) * completionRate
          : 0;
        const hasWebSearch = requestedServerToolTypes.has('openrouter:web_search');
        // Parallel Turbo is $0.001 per configured search use; direct OpenRouter fetch is free.
        const searchTool = (Array.isArray(payload?.tools) ? payload.tools : []).find((tool) => tool?.type === 'openrouter:web_search');
        const configuredSearchUses = Number(searchTool?.parameters?.max_uses);
        const serverToolReserveUsd = hasWebSearch ? Math.max(1, Math.min(10, Number.isFinite(configuredSearchUses) ? configuredSearchUses : 3)) * 0.001 : 0;
        const spendableBalanceCents = safeAvailableBalanceCents(wallet.balance);
        const boundedSafetyHoldCents = Math.min(
          spendableBalanceCents,
          Math.max(1, Math.ceil(spendableBalanceCents * 0.25)),
        );
        const estimatedKnownReserveCents = Math.max(
          serverToolReserveUsd > 0 ? 1 : 0,
          Math.ceil((estimatedProviderCostUsd + serverToolReserveUsd) * multiplier * 100 * 1.5),
        );
        reservedCents = requestHasPdfInput
          ? Math.max(boundedSafetyHoldCents, estimatedKnownReserveCents)
          : hasVerifiedPricing
            ? Math.max(1, estimatedKnownReserveCents)
            : Math.max(boundedSafetyHoldCents, estimatedKnownReserveCents);
        if (!Number.isFinite(reservedCents) || reservedCents <= 0) {
          return { ok: false, status: 402, error: "Hudby could not calculate a safe positive credit reservation for this request. No OpenRouter request was sent." };
        }
        const reserved = await reserveCredits(base44, userId, reservedCents, settlementRequestId);
        if (!reserved) {
          reservedCents = 0;
          return { ok: false, status: 402, error: "Your available Hudby credit balance is too low to safely reserve this OpenRouter request. Add credits or choose a lower-cost model. No OpenRouter request was sent." };
        }
        console.info("[aiProvider] OpenRouter credits reserved", { requestId: settlementRequestId, source, model: resolvedModel, costTier: source === "code" ? costTier : null, reservedCents });
      } catch (error) {
        console.error("[aiProvider] OpenRouter preflight failed:", error?.message || error);
        return { ok: false, status: 503, error: "Hudby could not verify your credit balance before contacting OpenRouter. Please retry shortly." };
      }
    }
    const settleUsage = async (data, response, settlementOptions = {}) => {
      const rawUsage = data?.usage && typeof data.usage === "object" ? { ...data.usage } : {}, generationId = String(response.headers.get("x-generation-id") || data?.id || "");
      let generation = null, actualModel = String(data?.model || resolvedModel), providerCost = Number(rawUsage.provider_cost_usd ?? rawUsage.cost ?? rawUsage.total_cost), estimated = false;
      const costDetails = rawUsage.cost_details || {};
      const readCost = (value: unknown) => value == null ? Number.NaN : Number(value);
      const upstreamCost = readCost(costDetails.upstream_inference_cost);
      const promptCost = readCost(costDetails.upstream_inference_prompt_cost);
      const completionCost = readCost(costDetails.upstream_inference_completions_cost);
      const serverToolCost = readCost(costDetails.server_tool_cost);
      const modelCostFromDetails = Number.isFinite(upstreamCost) && upstreamCost >= 0
        ? upstreamCost
        : Number.isFinite(promptCost) && promptCost >= 0 && Number.isFinite(completionCost) && completionCost >= 0
          ? promptCost + completionCost : null;
      if (modelCostFromDetails !== null && Number.isFinite(serverToolCost) && serverToolCost >= 0) {
        const detailedTotal = modelCostFromDetails + serverToolCost;
        if (!Number.isFinite(providerCost) || providerCost < detailedTotal) providerCost = detailedTotal;
      }
      const reportedTokenCount = Number(rawUsage.total_tokens || 0) ||
        (Number(rawUsage.prompt_tokens || rawUsage.input_tokens || 0) + Number(rawUsage.completion_tokens || rawUsage.output_tokens || 0));
      if (!Number.isFinite(providerCost) || providerCost < 0 || (providerCost === 0 && reportedTokenCount > 0)) {
        generation = await getOpenRouterGeneration(apiKey, generationId);
        if (generation) {
          actualModel = String(generation.model || actualModel);
          if (!Number(rawUsage.prompt_tokens)) rawUsage.prompt_tokens = Number(generation.tokens_prompt ?? generation.prompt_tokens ?? 0);
          if (!Number(rawUsage.completion_tokens)) rawUsage.completion_tokens = Number(generation.tokens_completion ?? generation.completion_tokens ?? 0);
          providerCost = Number(generation.total_cost ?? generation.usage?.cost);
        }
      }
      const serverToolUsage = rawUsage.server_tool_use_details || rawUsage.server_tool_use || {};
      const serverToolsExecuted = Object.entries(serverToolUsage).some(([key, value]) => /requests|executed/i.test(key) && Number(value) > 0);
      const webSearchRequests = Math.max(0, Number(serverToolUsage.web_search_requests || 0));
      // Parallel Turbo is $0.001 per search (up to 10 results, capped above).
      // If the response exposes inference cost details but omits the separate tool fee,
      // apply the known search tariff without double-counting a fee already in usage.cost.
      if (webSearchRequests > 0) {
        const baseCost = modelCostFromDetails !== null
          ? modelCostFromDetails
          : Number.isFinite(providerCost) && providerCost >= 0 ? providerCost : null;
        if (baseCost !== null) {
          // Search fees are additional to model inference. Parallel Turbo is
          // $0.001/search; use the greater of its known tariff or a reported tool fee.
          const searchToolCost = Math.max(Number.isFinite(serverToolCost) ? serverToolCost : 0, webSearchRequests * 0.001);
          providerCost = Math.max(Number.isFinite(providerCost) && providerCost >= 0 ? providerCost : 0, baseCost + searchToolCost);
        }
      }
      // Never substitute a token-only estimate when server tools were requested or executed:
      // that would silently omit search/fetch/image charges from the customer's bill.
      if ((requestedServerToolTypes.size > 0 || serverToolsExecuted || requestHasPdfInput) && (!Number.isFinite(providerCost) || providerCost < 0)) {
        throw new Error(`OpenRouter server-tool cost could not be verified (generation ${generationId || "id unavailable"}; model ${actualModel}).`);
      }
      if (!Number.isFinite(providerCost) || providerCost < 0) {
        const info = actualModel === resolvedModel ? modelInfo : await getOpenRouterModelInfo(apiKey, actualModel);
        const inputRate = Number(info?.pricing?.prompt), outputRate = Number(info?.pricing?.completion), inputTokens = Number(rawUsage.prompt_tokens ?? 0), outputTokens = Number(rawUsage.completion_tokens ?? 0);
        if (Number.isFinite(inputRate) && Number.isFinite(outputRate) && (inputTokens > 0 || outputTokens > 0 || (inputRate === 0 && outputRate === 0))) { providerCost = inputTokens * inputRate + outputTokens * outputRate; estimated = true; }
      }
      const normalized = extractUsage({ ...rawUsage, provider: "openrouter", actual_model: actualModel, ...Number.isFinite(providerCost) && providerCost >= 0 ? { provider_cost_usd: providerCost } : {}, ...estimated ? { provider_cost_estimated: true } : {} });
      const firstChoice = Array.isArray(data?.choices) ? data.choices[0] : null;
      const firstMessage = firstChoice?.message || {};
      const hasUsableCompletion = Boolean(
        String(firstMessage.content || "").trim() ||
        (Array.isArray(firstMessage.tool_calls) && firstMessage.tool_calls.length > 0)
      );
      if (response.ok && hasUsableCompletion && !settlementOptions.outcomeStatus && !hasBillableUsage(normalized)) {
        throw new Error(`OpenRouter returned a usable completion without verifiable billable usage (generation ${generationId || "id unavailable"}; model ${actualModel}). Refusing to deliver an uncharged AI response.`);
      }
      if (response.ok && hasTokens(normalized) && providerCost === 0) {
        throw new Error(`OpenRouter returned token usage at zero provider cost (generation ${generationId || "id unavailable"}; model ${actualModel}). Refusing to deliver an uncharged AI response.`);
      }
      if (!Number.isFinite(providerCost) || providerCost < 0) {
        if (!hasBillableUsage(normalized) && !serverToolsExecuted) providerCost = 0;
        else throw new Error(`OpenRouter usage cost could not be verified (generation ${generationId || "id unavailable"}; model ${actualModel}).`);
      }
      normalized.provider_cost_usd = providerCost;
      if (base44 && userId && wallet && hasBillableUsage(normalized)) {
        try {
          const settlement = await settleOpenRouterUsage(base44, userId, resolvedModel, normalized, source, {
            description: `OpenRouter ${actualModel} — ${normalized.completion_tokens} output tokens`,
            reservedCents,
            requestId: settlementRequestId,
            generationId,
            latencyMs: Math.max(0, Date.now() - providerRequestStartedAt),

            ...(settlementOptions.outcomeStatus ? { outcomeStatus: settlementOptions.outcomeStatus } : {}),
            ...(settlementOptions.errorType ? { errorType: settlementOptions.errorType } : {}),
          });
          normalized.settled_balance_cents = settlement.balance_cents;
          normalized.settled_customer_charge_cents = settlement.customer_charge_cents;
          reservedCents = 0;
          normalized.billing_settled = true;
          normalized.settled_cache_miss_tokens = normalized.cache_miss_tokens;
          normalized.settled_cache_hit_tokens = normalized.cache_hit_tokens;
          normalized.settled_completion_tokens = normalized.completion_tokens;
          normalized.settled_provider_cost_usd = providerCost;
        } catch (error) {
          console.error("[aiProvider] OpenRouter usage billing failed:", { model: actualModel, generationId, settlementRequestId, providerCost, reservedCents, error: error?.message || error });
          (normalized as any).billing_settlement_pending = true;
          throw new Error("OpenRouter returned usage, but Hudby could not confirm the atomic credit settlement. The paid generation was not repeated; check wallet activity before retrying.");
        }
      } else if (base44 && userId && wallet && reservedCents > 0) {
        // Release a hold only when OpenRouter has conclusively returned no billable
        // generation. Ambiguous 5xx/network outcomes remain reserved for reconciliation.
        const confirmsNoGeneration = response.ok ||
          [400, 401, 402, 403, 404, 422, 429].includes(response.status) ||
          (response.status === 503 && Boolean(response.headers.get("retry-after")));
        if (
          confirmsNoGeneration &&
          providerCost === 0 &&
          !hasBillableUsage(normalized) &&
          !serverToolsExecuted
        ) {
          await refundReservation(base44, userId, reservedCents, settlementRequestId);
          reservedCents = 0;
          zeroUsageReservationReleased = true;
          console.info("[aiProvider] Released reservation after confirmed zero-usage OpenRouter response", {
            requestId: settlementRequestId,
            generationId,
            source,
            status: response.status,
          });
        }
      }
      data.usage = { ...rawUsage, provider: "openrouter", actual_model: actualModel, provider_cost_usd: providerCost, ...estimated ? { provider_cost_estimated: true } : {}, ...(normalized.billing_settled ? { billing_settled: true, settled_cache_miss_tokens: normalized.settled_cache_miss_tokens, settled_cache_hit_tokens: normalized.settled_cache_hit_tokens, settled_completion_tokens: normalized.settled_completion_tokens, settled_provider_cost_usd: normalized.settled_provider_cost_usd, settled_balance_cents: normalized.settled_balance_cents, settled_customer_charge_cents: normalized.settled_customer_charge_cents } : {}), ...((normalized as any).billing_settlement_pending ? { billing_settlement_pending: true } : {}) };
      return { usage: normalized, generationId, actualModel };
    };
    let last = { ok: false, status: 0, error: "No response" };
    let observedGenerationId: string | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) {
        const delayMs = backoffDelay(attempt - 1, last.retryAfterMs);
        if (delayMs >= deadline - Date.now()) break;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      if (opts.signal?.aborted) {
        if (reservedCents > 0) {
          try { await refundReservation(base44, userId, reservedCents, settlementRequestId); reservedCents = 0; }
          catch (error) { console.error("[aiProvider] cancelled preflight reservation release failed:", error?.message || error); }
        }
        return { ok: false, status: 499, code: "request_cancelled", error: "The request was cancelled before a provider generation started." };
      }
      const remaining = deadline - Date.now(); if (remaining < 5e3) break;
      try {
        const body = { ...payload, model: resolvedModel, ...userId ? { user_id: safeUserId(userId) } : {} };
        {
          const hasServerTools = (Array.isArray(body.tools) ? body.tools : []).some((tool) => String(tool?.type || '').startsWith('openrouter:'));
          if (hasServerTools) body.stop_server_tools_when = [{ type: 'step_count_is', step_count: 10 }];
          // Let OpenRouter select native PDF input when supported, otherwise its
          // default Mistral OCR parser. The page fee is included in usage.cost; PDF
          // requests use the bounded safety hold above and settle against the remaining
          // available balance without reserving the user's entire wallet.
          delete body.thinking; delete body.user_id;
          // OpenRouter supports excluding reasoning fields from Chat Completions
          // while still allowing the model to reason internally. Apply only when
          // the selected model advertises reasoning support; don't constrain auto-router.
          if (Array.isArray(modelInfo?.supported_parameters) && modelInfo.supported_parameters.includes("reasoning")) {
            body.reasoning = { ...(body.reasoning && typeof body.reasoning === "object" ? body.reasoning : {}), exclude: true };
          }
          // Pareto may route to reasoning-first models. Chat Completions uses
          // OpenRouter's unified reasoning field, not the Messages-style thinking field.
          // Keep Pareto Code reasoning at minimal effort so visible source output has room
          // within max_tokens. OpenRouter counts reasoning tokens against that same limit.
          if (source === "code" && resolvedModel === PARETO_CODE_MODEL && !body.reasoning?.effort) body.reasoning = { ...(body.reasoning && typeof body.reasoning === "object" ? body.reasoning : {}), effort: "minimal" };
          body.usage = { include: true };
          if ((Array.isArray(body.tools) && body.tools.length > 0) || body.response_format || body.reasoning) {
            // Keep dynamic router candidates limited to providers that support the
            // request's tool/JSON response parameters instead of accepting empty output.
            body.provider = { ...(body.provider && typeof body.provider === 'object' ? body.provider : {}), require_parameters: true };
          }
          // Do not pass a models[] fallback list for any selected model. This
          // keeps OpenRouter from silently substituting another model on errors.
          delete body.models;
          if (isRouterModel && Array.isArray(body.plugins)) body.plugins = body.plugins.filter((plugin) => !["auto-router", "jev-router", "decisions-router"].includes(plugin?.id));
          const routerPlugin = ["openrouter/auto", "openrouter/auto-beta"].includes(resolvedModel) ? "auto-router" : null;
          if (routerPlugin && costTier) {
            const existingPlugins = Array.isArray(body.plugins) ? body.plugins.filter((plugin) => plugin?.id !== routerPlugin) : [];
            body.plugins = [...existingPlugins, { id: routerPlugin, cost_tier: costTier }];
          }
          if (resolvedModel === PARETO_CODE_MODEL) {
            const existingPlugins = Array.isArray(body.plugins) ? body.plugins.filter((plugin) => plugin?.id !== "pareto-router") : [];
            body.plugins = [...existingPlugins, { id: "pareto-router", min_coding_score: getParetoCodingScore(costTier) }];
          }
        }
        // Some providers expose only the newer max_completion_tokens parameter.
        // Match the model's published capabilities rather than assuming every model
        // accepts the same output-budget field.
        const supportedParameters = Array.isArray(modelInfo?.supported_parameters) ? modelInfo.supported_parameters : [];
        if (supportedParameters.includes("max_completion_tokens") && !supportedParameters.includes("max_tokens")) {
          body.max_completion_tokens = body.max_tokens;
          delete body.max_tokens;
        }
        const streamResponse = opts.stream === true;
        if (streamResponse) {
          body.stream = true;
          body.stream_options = { ...(body.stream_options || {}), include_usage: true };
        }
        if (opts.signal?.aborted) {
          if (reservedCents > 0) {
            try { await refundReservation(base44, userId, reservedCents, settlementRequestId); reservedCents = 0; }
            catch (error) { console.error("[aiProvider] cancelled preflight reservation release failed:", error?.message || error); }
          }
          return { ok: false, status: 499, code: "request_cancelled", error: "The request was cancelled before OpenRouter received it." };
        }
        const requestSignal = combineAbortSignals([
          AbortSignal.timeout(remaining),
          opts.signal,
        ]) || AbortSignal.timeout(remaining);
        providerRequestStartedAt = Date.now();
        const res = await fetch(endpoint, { method: "POST", headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "HTTP-Referer": "https://hudby.io", "X-OpenRouter-Title": "Hudby" }, body: JSON.stringify(body), signal: requestSignal });
        observedGenerationId = res.headers.get("x-generation-id") || observedGenerationId;
        if (res.ok) {
          const isEventStreamResponse = streamResponse && (res.headers.get("content-type") || "").includes("text/event-stream");
          let streamModelMismatch = false;
          let streamModelUnverified = isEventStreamResponse && source !== "code" && !isRouterModel;
          let bufferedStreamDeltas: string[] = [];
          let firstContentTokenAt: number | null = null;
          const onStreamModel = (actualModel: string) => {
            if (source === "code" || isRouterModel) {
              streamModelUnverified = false;
              return;
            }
            if (!selectedModelMatchesResponse(resolvedModel, actualModel)) {
              streamModelMismatch = true;
              bufferedStreamDeltas = [];
              return;
            }
            streamModelUnverified = false;
            for (const delta of bufferedStreamDeltas) opts.onDelta?.(delta);
            bufferedStreamDeltas = [];
          };
          const onStreamDelta = (delta: string) => {
            if (streamModelMismatch) return;
            if (delta && firstContentTokenAt === null) firstContentTokenAt = Date.now();
            if (streamModelUnverified) {
              bufferedStreamDeltas.push(delta);
              return;
            }
            opts.onDelta?.(delta);
          };
          const data = isEventStreamResponse
            ? await readOpenRouterStream(res, onStreamDelta, onStreamModel)
            : await res.json().catch(() => null);
          {
            const choice = data?.choices?.[0];
            const content = String(choice?.message?.content || "");
            const toolCalls = Array.isArray(choice?.message?.tool_calls) ? choice.message.tool_calls : [];
            const responseError = data?.error || choice?.error || (choice?.finish_reason === "error" ? "The model ended this generation with an error." : "");
            const streamIncomplete = data?.stream_complete === false;
            const unusableCompletion = !data?.choices?.length || (!content.trim() && !toolCalls.length);
            const failedCompletion = Boolean(responseError || streamIncomplete || unusableCompletion);
            let record;
            try {
              record = await settleUsage(data || {}, res, failedCompletion ? {
                outcomeStatus: "failed",
                errorType: responseError ? "provider_error" : streamIncomplete ? "stream_incomplete" : "empty_completion",
              } : {});
            } catch (error) {
              console.error("[aiProvider] OpenRouter usage reconciliation failed:", { model: data?.model || resolvedModel, generationId: res.headers.get("x-generation-id") || data?.id || null, error: error?.message || error });
              return { ok: false, status: 502, error: "OpenRouter returned a response, but Hudby could not verify its provider usage. The generation was not repeated to avoid duplicate provider charges. Please retry only after checking OpenRouter activity." };
            }
            if (streamModelMismatch || streamModelUnverified) {
              console.error("[aiProvider] OpenRouter stream model could not be verified against the selected model:", {
                requestedModel: resolvedModel,
                actualModel: String(data?.model || ""),
                mismatch: streamModelMismatch,
              });
              return {
                ok: false,
                status: 409,
                code: streamModelMismatch ? "model_mismatch" : "model_unverified",
                error: streamModelMismatch
                  ? "OpenRouter returned a response from a different model than the one selected. HUDBY withheld the response to respect your model selection."
                  : "OpenRouter did not identify the model used for this response. HUDBY withheld the response because it could not verify your model selection.",
              };
            }
            if (streamIncomplete) {
              const detail = safeProviderError(responseError?.message || responseError || "The stream ended before a confirmed completion.");
              return { ok: false, status: 502, code: "stream_incomplete", retryableAutoFallback: !content.trim() && !toolCalls.length, error: `OpenRouter did not finish the response cleanly: ${detail}. Any billable provider usage reported for this incomplete answer has been charged.` };
            }
            if (responseError) {
              const detail = safeProviderError(typeof responseError === "string" ? responseError : responseError?.message || JSON.stringify(responseError));
              console.warn("[aiProvider] OpenRouter completion error", { model: record.actualModel, generationId: record.generationId, finishReason: choice?.finish_reason || null, completionTokens: record.usage.completion_tokens, detail });
              return {
                ok: false,
                status: 502,
                retryableZeroUsage: source === "code" && zeroUsageReservationReleased,
                code: "provider_completion_error",
                retryableAutoFallback: !content.trim() && !toolCalls.length,
                error: `OpenRouter could not complete this request: ${detail || "provider returned an error"}. Any billable provider usage reported for this failed generation has been charged.`,
              };
            }
            if (!data?.choices?.length || (!content.trim() && !toolCalls.length)) {
              const detail = safeProviderError(data?.message || "");
              const reasoningTokens = Number(data?.usage?.completion_tokens_details?.reasoning_tokens ?? data?.usage?.reasoning_tokens ?? 0);
              const visibleCompletionTokens = Math.max(0, record.usage.completion_tokens - (Number.isFinite(reasoningTokens) ? reasoningTokens : 0));
              console.warn("[aiProvider] OpenRouter returned no usable completion", { requestId: settlementRequestId || null, model: record.actualModel, generationId: record.generationId, finishReason: choice?.finish_reason || null, completionTokens: record.usage.completion_tokens, reasoningTokens: Number.isFinite(reasoningTokens) ? reasoningTokens : null, visibleCompletionTokens, requestedMaxTokens: body.max_tokens || body.max_completion_tokens || null, reasoningConfig: body.reasoning || null, reasoningDetailsPresent: Boolean(choice?.message?.reasoning || choice?.message?.reasoning_details), messageKeys: Object.keys(choice?.message || {}).slice(0, 12), contentType: typeof choice?.message?.content, detail });
              const hasReasoningOutput = (Number.isFinite(reasoningTokens) && reasoningTokens > 0) ||
                Boolean(choice?.message?.reasoning || choice?.message?.reasoning_details);
              const outputBudgetExhausted = choice?.finish_reason === "length" && !content.trim() && hasReasoningOutput;
              const supportsReasoningFallback = ["openrouter/auto", "openrouter/auto-beta", "openrouter/auto-code", PARETO_CODE_MODEL].includes(resolvedModel) ||
                (Array.isArray(modelInfo?.supported_parameters) && modelInfo.supported_parameters.includes("reasoning"));
              return {
                ok: false,
                status: 502,
                code: outputBudgetExhausted ? "empty_reasoning_completion" : "empty_completion",
                retryableReasoningFallback: outputBudgetExhausted && supportsReasoningFallback,
                retryableAutoFallback: true,
                retryableZeroUsage: source === "code" && zeroUsageReservationReleased,
                error: outputBudgetExhausted
                  ? "The model used its full output budget for reasoning and returned no visible answer. Any billable provider usage reported for this attempt has been charged; HUDBY will retry once with lower reasoning effort."
                  : `OpenRouter returned no usable completion${detail ? `: ${detail}` : ""}. Any billable provider usage reported for this attempt has been charged.`,
              };
            }
            console.info("[aiProvider] OpenRouter completion", { requestId: settlementRequestId || null, model: record.actualModel, generationId: record.generationId, completionTokens: record.usage.completion_tokens, finishReason: choice?.finish_reason || null, requestedMaxTokens: payload?.max_tokens || payload?.max_completion_tokens || null, reasoningConfig: body.reasoning || null, providerCostUsd: record.usage.provider_cost_usd, estimatedCost: record.usage.provider_cost_estimated === true, providerLatencyMs: Math.max(0, Date.now() - providerRequestStartedAt), firstContentTokenMs: firstContentTokenAt === null ? null : Math.max(0, firstContentTokenAt - providerRequestStartedAt) });
            return { ok: true, data };
          }
          last = { ok: false, status: 502, error: "Empty response from OpenRouter" }; continue;
        }
        const retryAfter = res.headers.get("retry-after"), rawBody = await res.text().catch(() => "");
        let errorPayload = null; try { errorPayload = JSON.parse(rawBody); } catch {}
        let failedRecord = null;
        try {
          failedRecord = await settleUsage(errorPayload || {}, res, {
            outcomeStatus: "failed",
            errorType: "provider_http_error",
          });
        }
        catch (error) {
          console.error("[aiProvider] OpenRouter failed-response usage reconciliation failed:", error?.message || error);
          return { ok: false, status: 502, error: "OpenRouter returned an error response, but HUDBY could not safely reconcile its usage. The credit reservation has been retained and no automatic repeat was attempted." };
        }
        const detail = safeProviderError(errorPayload?.error?.message || errorPayload?.error || rawBody), lower = detail.toLowerCase();
        const friendly = res.status === 402 && /in.?flight|budget exhausted/.test(lower) ? "OpenRouter has reached its shared in-flight request budget. Please retry shortly." : res.status === 402 ? "OpenRouter has insufficient provider credits. Please top up the OpenRouter account and retry." : res.status === 429 ? "The selected OpenRouter model/provider is rate-limited. Please wait a moment and try again." : detail || `${providerName} returned HTTP ${res.status}`;
        const unsupportedImageParameter = [400, 422].includes(res.status) && requestHasImageInput && /image|vision|modality|input.*type/i.test(detail);
        const unsupportedToolParameter = [400, 422].includes(res.status) && Array.isArray(payload?.tools) && payload.tools.length > 0 && /tool|function call|function calling/i.test(detail);
        const unsupportedPdfParameter = [400, 422].includes(res.status) && requestHasPdfInput && /pdf|file|document|modality|input.*type/i.test(detail);
        const canUseRequestForGlobalAvailabilityHealth = source === "chat" &&
          !requestHasImageInput && !requestHasPdfInput &&
          !(Array.isArray(payload?.tools) && payload.tools.length > 0) &&
          !payload?.response_format && !payload?.reasoning && !payload?.provider &&
          !(Array.isArray(payload?.plugins) && payload.plugins.length > 0) &&
          !modelInfo?.supported_parameters?.includes("reasoning");
        const confirmedModelAvailabilityFailure = canUseRequestForGlobalAvailabilityHealth &&
          isConfirmedOpenRouterModelAvailabilityFailure(res.status, detail);
        last = {
          ok: false,
          status: res.status,
          error: friendly,
          ...(confirmedModelAvailabilityFailure ? { modelAvailabilityFailure: true } : {}),
          ...(unsupportedImageParameter ? { code: "unsupported_image_input" } : unsupportedToolParameter ? { code: "unsupported_tools" } : unsupportedPdfParameter ? { code: "unsupported_pdf_input" } : {}),
          retryAfterMs: retryAfter ? parseFloat(retryAfter) * 1e3 : void 0,
        };
        console.warn(`[aiProvider] ${providerName} request failed`, { model: resolvedModel, status: res.status, generationId: res.headers.get("x-generation-id") || null, detail });
        // OpenRouter documents 429 and Retry-After-backed 503/in-flight 402 as pre-generation retry cases.
        // Do not replay 408/5xx or other errors: provider acceptance/billing may be ambiguous.
        const openRouterRetryable = res.status === 429 ||
          (res.status === 503 && !!retryAfter) ||
          (res.status === 402 && !!retryAfter && errorPayload?.error?.metadata?.limit_source === "openrouter_in_flight_budget");
        const confirmedNoGeneration = [400, 401, 402, 403, 404, 422].includes(res.status) ||
          res.status === 429 || (res.status === 503 && !!retryAfter);
        if (confirmedNoGeneration && !hasBillableUsage(failedRecord?.usage)) {
          last = { ...last, noGeneration: true };
        }
        if (confirmedNoGeneration && !hasBillableUsage(failedRecord?.usage) && (!openRouterRetryable || attempt === 2) && reservedCents > 0) {
          try { await refundReservation(base44, userId, reservedCents, settlementRequestId); reservedCents = 0; }
          catch (error) {
            console.error("[aiProvider] OpenRouter rejected request but reservation release failed:", error?.message || error);
            return { ok: false, status: 502, error: "OpenRouter did not generate a billable response, but Hudby could not release the credit reservation automatically. Please contact support before retrying." };
          }
        }
        if (!openRouterRetryable || hasBillableUsage(failedRecord?.usage)) { if (last.modelAvailabilityFailure) await recordOpenRouterModelAvailabilityFailure(base44, userId, source, resolvedModel, settlementRequestId, res.status, Date.now() - providerRequestStartedAt); return last; }
      } catch (error) {
        const detail = safeProviderError(error?.message || "Network error");
        if (opts.signal?.aborted) {
          if (observedGenerationId && reservedCents > 0) {
            try {
              const generation = await getOpenRouterGeneration(apiKey, observedGenerationId);
              const generationCost = Number(generation?.total_cost ?? generation?.usage?.cost);
              if (generation && Number.isFinite(generationCost) && generationCost >= 0) {
                const generationUsage = {
                  ...(generation.usage && typeof generation.usage === "object" ? generation.usage : {}),
                  prompt_tokens: Number(generation.tokens_prompt ?? generation.prompt_tokens ?? generation.usage?.prompt_tokens ?? 0),
                  completion_tokens: Number(generation.tokens_completion ?? generation.completion_tokens ?? generation.usage?.completion_tokens ?? 0),
                  provider_cost_usd: generationCost,
                  provider: "openrouter",
                  actual_model: String(generation.model || resolvedModel),
                };
                await settleUsage(
                  { id: observedGenerationId, model: generationUsage.actual_model, usage: generationUsage },
                  new Response(null, { status: 200, headers: { "x-generation-id": observedGenerationId } }),
                  { outcomeStatus: "failed", errorType: "cancelled_generation" },
                );
                if (reservedCents === 0) {
                  console.info("[aiProvider] cancelled OpenRouter generation usage reconciled and charged:", { model: generationUsage.actual_model, generationId: observedGenerationId });
                  return { ok: false, status: 499, code: "request_cancelled_reconciled", error: "The response was stopped. Any billable provider usage was reconciled and charged to your HUDBY balance." };
                }
              }
            } catch (reconcileError) {
              console.warn("[aiProvider] cancelled generation could not be reconciled immediately; reservation retained:", reconcileError?.message || reconcileError);
            }
          }
          console.warn("[aiProvider] OpenRouter request was cancelled after dispatch; its provider outcome is uncertain and the reservation was retained:", { model: resolvedModel, generationId: observedGenerationId, detail });
          return { ok: false, status: 499, code: "request_cancelled_uncertain", error: "The response was stopped. OpenRouter may already have processed the request, so its reservation is being retained until usage can be reconciled." };
        }
        console.warn("[aiProvider] OpenRouter request outcome is uncertain; automatic retry suppressed:", { model: resolvedModel, detail });
        return { ok: false, status: 504, error: "OpenRouter did not return a confirmed response. The request may still have been processed, so Hudby did not automatically resubmit it. Check OpenRouter activity before retrying." };
      }
    }
    if (last.modelAvailabilityFailure) await recordOpenRouterModelAvailabilityFailure(base44, userId, source, resolvedModel, settlementRequestId, Number(last.status || 0), Date.now() - providerRequestStartedAt);
    return last;
  };
  if (base44 && userId) {
    try {
      const queueWaitMs = Math.min(60000, Math.max(0, budgetMs - 5000));
      return await withConcurrency(base44, userId, resolvedModel, run, { queueWaitMs, userQueueWaitMs: source === 'code' ? 15000 : 0, signal: opts.signal });
    } catch (error) {
      if (opts.signal?.aborted || error?.name === "AbortError") return { ok: false, status: 499, code: "request_cancelled", error: "The request was cancelled while waiting for an AI slot." };
      return { ok: false, status: error.status || 429, error: error.message || "Rate limited", rateLimited: true, code: error.code || "rate_limited" };
    }
  }
  return run();
}
const DEFAULT_MODEL_FALLBACK = 'hudby-flash';

export { checkRpm };

// Chat completion that always tries to produce an answer:
// repaired history → (if rejected) without tools → (if rejected) system prompt + latest user message.
export async function chatCompletion(
  messages: any[],
  opts: { model: string; tools?: any[]; maxTokens?: number; thinking?: any; reasoning?: any; json?: boolean; budgetMs?: number; base44?: any; userId?: string; sessionId?: string; source?: string; costTier?: string; stream?: boolean; onDelta?: (delta: string) => void; signal?: AbortSignal },
): Promise<DSResult> {
  const msgs = normalizeMessages(messages);
  const withTools = !!opts.tools?.length;
  const shouldStream = opts.stream === true && !opts.json;
  const base: any = { model: opts.model, stream: shouldStream, max_tokens: opts.maxTokens || 8192, ...(opts.thinking ? { thinking: opts.thinking } : {}), ...(opts.reasoning ? { reasoning: opts.reasoning } : {}), ...(opts.sessionId ? { session_id: String(opts.sessionId).slice(0, 128) } : {}) };
  const jsonFmt = opts.json ? { response_format: { type: 'json_object' } } : {};
  const rejected = (r: DSResult) => !r.ok && (r.status === 400 || r.status === 422);
  // Keep the entire Chat/API request (including retries and compatibility routes)
  // below the Supabase Edge wall-clock limit. Code Builder retains its own workflow budget.
  const requestTimeout = opts.source === "code" ? null : AbortSignal.timeout(110_000);
  const requestSignal = combineAbortSignals([opts.signal, requestTimeout]);
  const reqOpts = { budgetMs: opts.budgetMs, base44: opts.base44, userId: opts.userId, source: opts.source || 'chat', costTier: opts.costTier, stream: shouldStream, onDelta: opts.onDelta, signal: requestSignal };
  const autoFallbackModel = reqOpts.source === "code" ? "openrouter/auto-code" : "openrouter/auto";
  const selectedModel = String(opts.model || "");
  const selectedModelIsRouter = ["openrouter/auto", "openrouter/auto-beta", "openrouter/auto-code", PARETO_CODE_MODEL].includes(selectedModel);
  // Only Code Builder and an explicitly selected Auto beta router may cross model routes.
  // Ordinary manually selected Chat models remain locked to their exact OpenRouter model ID.
  const allowCrossModelFallback = shouldAllowCrossModelFallback(reqOpts.source, selectedModel);
  const clarificationOnly = withTools && opts.tools.every((tool) => tool?.function?.name === "hudby_ask_clarification");

  let r = await deepseekRequest({ ...base, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) }, reqOpts);
  const toolCapabilityFailure = !r.ok && withTools && (
    r.code === "unsupported_tools" ||
    ([400, 404, 422].includes(Number(r.status)) && /no endpoints found|tool compatibility|function calling|function calls? (?:are )?not supported|does not support (?:tools|function)/i.test(String(r.error || "")))
  );
  if (toolCapabilityFailure && clarificationOnly && !requestSignal?.aborted) {
    // The native questionnaire is optional UI, not a reason to fail an otherwise valid chat.
    const withoutClarification = await deepseekRequest({ ...base, messages: msgs, ...jsonFmt }, reqOpts);
    if (withoutClarification.ok) return { ...withoutClarification, toolsUsed: false };
    r = withoutClarification;
  } else if (toolCapabilityFailure && !allowCrossModelFallback) {
    return {
      ...r,
      status: 422,
      code: "model_tool_compatibility",
      error: "This selected model cannot currently run the requested tools. Turn off Web search/connected services or choose HUDBY Auto.",
    };
  }
  if (!r.ok && ["unsupported_image_input", "unsupported_tools", "unsupported_pdf_input"].includes(String(r.code || "")) &&
      allowCrossModelFallback &&
      String(opts.model || "") !== autoFallbackModel &&
      !requestSignal?.aborted) {
    const capability = r.code === "unsupported_image_input" ? "image understanding" : r.code === "unsupported_pdf_input" ? "PDF/file understanding" : "tool execution";
    console.info(`[aiProvider] selected model lacks ${capability}; using OpenRouter Auto for this request only.`);
    const autoPayload = { ...base, model: autoFallbackModel, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) };
    const autoResult = await deepseekRequest(autoPayload, reqOpts);
    if (autoResult.ok) return {
      ...autoResult,
      data: { ...autoResult.data, hudby_model_fallback: { from: opts.model, to: autoFallbackModel, capability } },
      toolsUsed: withTools,
    };
    return {
      ...autoResult,
      error: `The selected model does not support ${capability}, and the automatic compatibility route could not complete the request: ${String(autoResult.error || "OpenRouter Auto was unavailable.")}`,
    };
  }
  const modelUnavailable = [404, 429].includes(Number(r.status)) ||
    (Number(r.status) === 503 && Number(r.retryAfterMs) > 0);
  if (!r.ok && modelUnavailable && !r.rateLimited &&
      allowCrossModelFallback &&
      String(opts.model || "") !== autoFallbackModel &&
      !requestSignal?.aborted) {
    console.info("[aiProvider] selected model was unavailable before generation; trying OpenRouter Auto once.");
    const autoPayload = { ...base, model: autoFallbackModel, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) };
    const autoResult = await deepseekRequest(autoPayload, reqOpts);
    if (autoResult.ok) return {
      ...autoResult,
      data: { ...autoResult.data, hudby_model_fallback: { from: opts.model, to: autoFallbackModel, capability: "availability" } },
      toolsUsed: withTools,
    };
    return {
      ...autoResult,
      error: `The selected model was unavailable before generation, and the automatic compatibility route could not complete the request: ${String(autoResult.error || "OpenRouter Auto was unavailable.")}`,
    };
  }
  if (!r.ok && r.retryableReasoningFallback && !requestSignal?.aborted) {
    console.warn('[aiProvider] reasoning consumed the full visible output budget; retrying once with low reasoning effort.');
    const fallbackBase = { ...base, max_tokens: getReasoningRetryMaxTokens(base.max_tokens), reasoning: { ...(base.reasoning || {}), effort: 'low' } };
    r = await deepseekRequest({ ...fallbackBase, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) }, reqOpts);
  }
  const emptyResponseNeedsAuto = !r.ok &&
    (["empty_completion", "empty_reasoning_completion"].includes(String(r.code || "")) || r.retryableAutoFallback === true);
  if (emptyResponseNeedsAuto && !allowCrossModelFallback && !requestSignal?.aborted) {
    return {
      ...r,
      status: 503,
      code: "model_empty_response",
      error: "The selected model did not return a usable answer after a same-model recovery attempt. HUDBY kept your model selection. Please retry or choose HUDBY Auto.",
    };
  }
  if (!r.ok && r.code === "unsupported_pdf_input" && !allowCrossModelFallback) {
    return {
      ...r,
      status: 422,
      error: "The selected model or provider cannot process this PDF. Choose a model with PDF/file support or HUDBY Auto; your model selection will not be changed.",
    };
  }
  if (emptyResponseNeedsAuto &&
      allowCrossModelFallback &&
      String(opts.model || "") !== autoFallbackModel &&
      !requestSignal?.aborted) {
    // Preserve the previous bounded fallback behavior: a fixed model may fall back
    // to Auto once, but a selected Auto router is never sent through another router.
    console.warn("[aiProvider] selected model returned no usable answer; trying OpenRouter Auto once.");
    const autoPayload = { ...base, model: autoFallbackModel, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) };
    const autoResult = await deepseekRequest(autoPayload, reqOpts);
    if (autoResult.ok) return {
      ...autoResult,
      data: { ...autoResult.data, hudby_model_fallback: { from: opts.model, to: autoFallbackModel, capability: "empty_response" } },
      toolsUsed: withTools,
    };
    return {
      ...autoResult,
      error: `The selected model returned no usable answer, and the automatic compatibility route could not complete the request: ${String(autoResult.error || "OpenRouter Auto was unavailable.")}`,
    };
  }
  if (shouldStream && r.noGeneration && (rejected(r) || /stream/i.test(String(r.error || '')))) {
    console.warn('[aiProvider] streaming was rejected before generation; retrying once without streaming.');
    const fallbackBase = { ...base, stream: false };
    const fallbackOpts = { ...reqOpts, stream: false, onDelta: undefined };
    r = await deepseekRequest({ ...fallbackBase, messages: msgs, ...(withTools ? { tools: opts.tools } : jsonFmt) }, fallbackOpts);
  }
  if (r.ok) {
    if (!selectedModelIsRouter) {
      const actualModel = String(r.data?.model || "");
      if (!selectedModelMatchesResponse(selectedModel, actualModel)) {
        console.error("[aiProvider] selected model routing mismatch; withholding response:", {
          requestedModel: selectedModel,
          actualModel,
        });
        return {
          ...r,
          ok: false,
          status: 409,
          code: actualModel ? "model_mismatch" : "model_unverified",
          error: actualModel
            ? "OpenRouter returned a response from a different model than the one selected. HUDBY withheld the response to respect your selection."
            : "OpenRouter did not identify the model used for this response. HUDBY withheld it because it could not verify your selection.",
        };
      }
    }
    return { ...r, toolsUsed: withTools };
  }
  if (r.rateLimited) return r;
  if (withTools && rejected(r) &&
      allowCrossModelFallback &&
      String(opts.model || "") !== autoFallbackModel &&
      !requestSignal?.aborted) {
    console.warn("[aiProvider] tool-enabled request was rejected by the selected model; routing the complete tool request through Auto.");
    const autoResult = await deepseekRequest({ ...base, model: autoFallbackModel, messages: msgs, tools: opts.tools }, reqOpts);
    if (autoResult.ok) return {
      ...autoResult,
      data: { ...autoResult.data, hudby_model_fallback: { from: opts.model, to: autoFallbackModel, capability: "tool execution" } },
      toolsUsed: true,
    };
    return {
      ...autoResult,
      error: `The selected model rejected the tool-enabled request, and the automatic compatibility route could not complete it: ${String(autoResult.error || "OpenRouter Auto was unavailable.")}`,
    };
  }
  // For fixed-model Chat, only the optional questionnaire may be dropped. Never
  // silently discard requested search/connector tools and then imply they ran.
  if (withTools && rejected(r)) {
    if (clarificationOnly) {
      console.warn('[aiProvider] selected model rejected the optional questionnaire; retrying the same model without it.');
      r = await deepseekRequest({ ...base, messages: msgs, ...jsonFmt }, reqOpts);
      if (r.ok) return { ...r, toolsUsed: false };
      if (r.rateLimited) return r;
    } else if (!allowCrossModelFallback) {
      return {
        ...r,
        status: 422,
        code: "model_tool_compatibility",
        error: "This selected model rejected the requested tools. Turn off Web search/connected services or choose HUDBY Auto.",
      };
    }
  }
  // OpenRouter models differ in support for structured-output parameters. JSON-only
  // instructions remain in the caller's prompt, so retry without response_format.
  if (rejected(r) && opts.json) {
    console.warn('[aiProvider] structured JSON response_format unsupported; retrying in prompt-only JSON mode:', r.error);
    r = await deepseekRequest({ ...base, messages: msgs }, reqOpts);
    if (r.ok) return { ...r, toolsUsed: false };
    if (r.rateLimited) return r;
  }
  if (rejected(r)) {
    console.warn('[aiProvider] request history rejected; retrying with the latest message only:', r.error);
    const minimal = [...msgs.filter((m) => m.role === 'system').slice(0, 1), ...msgs.filter((m) => m.role === 'user').slice(-1)];
    r = await deepseekRequest({ ...base, messages: minimal, ...jsonFmt }, reqOpts);
    if (!r.ok && rejected(r) && opts.json) {
      r = await deepseekRequest({ ...base, messages: minimal }, reqOpts);
    }
    if (r.ok) return { ...r, toolsUsed: false };
  }
  return { ...r, toolsUsed: false };
}