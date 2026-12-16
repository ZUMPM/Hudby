export const OPENROUTER_MODEL_TEST_BUDGET_USD = 0.25;
export const OPENROUTER_MODEL_TEST_MAX_OUTPUT_TOKENS = 16;
export const OPENROUTER_MODEL_TEST_INPUT_TOKEN_CEILING = 64;
export const OPENROUTER_MODEL_TEST_MAX_RESERVATION_USD = 0.01;

// Pricing is USD per token in OpenRouter's model catalogue. Reserve a
// conservative amount before every request; never test models with unknown
// pricing or a request-level fee that cannot be bounded by token limits.
export function estimateOpenRouterModelTestReservation(model) {
  const prompt = Number(model?.pricing?.prompt);
  const completion = Number(model?.pricing?.completion);
  const request = Number(model?.pricing?.request ?? 0);
  if (![prompt, completion, request].every((value) => Number.isFinite(value) && value >= 0)) return null;
  const estimated = (OPENROUTER_MODEL_TEST_INPUT_TOKEN_CEILING * prompt)
    + (OPENROUTER_MODEL_TEST_MAX_OUTPUT_TOKENS * completion) + request;
  const reservation = Math.max(0.000001, estimated * 2);
  if (!Number.isFinite(reservation) || reservation > OPENROUTER_MODEL_TEST_MAX_RESERVATION_USD) return null;
  return Number(reservation.toFixed(8));
}

export function getOpenRouterModelTestMaxPrice(model) {
  const prompt = Number(model?.pricing?.prompt);
  const completion = Number(model?.pricing?.completion);
  const request = Number(model?.pricing?.request ?? 0);
  if (![prompt, completion, request].every((value) => Number.isFinite(value) && value >= 0)) return null;
  // OpenRouter max_price prompt/completion values are USD per million tokens.
  // The 2x ceiling exactly matches the conservative database reservation.
  return {
    prompt: prompt * 2 * 1_000_000,
    completion: completion * 2 * 1_000_000,
    request: request * 2,
  };
}

export function validateOpenRouterModelTestResponse(selectedModel, payload) {
  const returnedModel = String(payload?.model || "");
  const content = String(payload?.choices?.[0]?.message?.content || "").trim();
  const normalize = (value) => String(value || "").toLowerCase().split(":")[0];
  if (!returnedModel || normalize(returnedModel) !== normalize(selectedModel)) {
    return { ok: false, error_code: "model_mismatch", error: "OpenRouter returned a different model than the one requested." };
  }
  if (!content) return { ok: false, error_code: "empty_completion", error: "The model returned an empty completion." };
  return { ok: true, response_model: returnedModel };
}

export function classifyOpenRouterModelTestFailure(status, detail) {
  const text = String(detail || "").toLowerCase();
  if (status === 404 || /no endpoints|model not found|does not exist/.test(text)) return "model_unavailable";
  if (status === 429) return "rate_limited";
  if (status === 402 || /insufficient credits|payment required/.test(text)) return "account_billing";
  if (status >= 500) return "provider_error";
  if (/timeout|timed out|aborted/.test(text)) return "timeout";
  return "request_failed";
}
