import test from "node:test";
import assert from "node:assert/strict";
import {
  estimateOpenRouterModelTestReservation,
  validateOpenRouterModelTestResponse,
  classifyOpenRouterModelTestFailure,
  getOpenRouterModelTestMaxPrice,
} from "./openRouterModelVerification.js";

test("reserves a conservative bounded amount from model token pricing", () => {
  const reservation = estimateOpenRouterModelTestReservation({
    pricing: { prompt: "0.000001", completion: "0.000002", request: "0" },
  });
  assert.equal(reservation, 0.000192);
  assert.deepEqual(getOpenRouterModelTestMaxPrice({ pricing: { prompt: "0.000001", completion: "0.000002", request: "0" } }), {
    prompt: 2, completion: 4, request: 0,
  });
  assert.equal(estimateOpenRouterModelTestReservation({ pricing: {} }), null);
  assert.equal(estimateOpenRouterModelTestReservation({
    pricing: { prompt: "1", completion: "1", request: "0" },
  }), null);
});

test("accepts only a non-empty response from the exact selected model", () => {
  assert.deepEqual(
    validateOpenRouterModelTestResponse("vendor/model-a", {
      model: "vendor/model-a",
      choices: [{ message: { content: "OK" } }],
    }),
    { ok: true, response_model: "vendor/model-a" },
  );
  assert.equal(validateOpenRouterModelTestResponse("vendor/model-a", {
    model: "vendor/model-b",
    choices: [{ message: { content: "OK" } }],
  }).error_code, "model_mismatch");
  assert.equal(validateOpenRouterModelTestResponse("vendor/model-a", {
    model: "vendor/model-a",
    choices: [{ message: { content: " " } }],
  }).error_code, "empty_completion");
});

test("classifies temporary account and provider failures separately", () => {
  assert.equal(classifyOpenRouterModelTestFailure(404, "No endpoints found"), "model_unavailable");
  assert.equal(classifyOpenRouterModelTestFailure(429, "Rate limit"), "rate_limited");
  assert.equal(classifyOpenRouterModelTestFailure(402, "Insufficient credits"), "account_billing");
  assert.equal(classifyOpenRouterModelTestFailure(503, "Upstream unavailable"), "provider_error");
});
