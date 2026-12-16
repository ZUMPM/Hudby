import test from "node:test";
import assert from "node:assert/strict";
import { getUnavailableOpenRouterModelIds, isConfirmedOpenRouterModelAvailabilityFailure } from "./openRouterModelHealth.js";
const now = Date.parse("2026-12-16T12:00:00.000Z");
const event = (user_id, request_id, status = "failed", error_type = "provider_unavailable", minutesAgo = 1) => ({ model: "vendor/model-a", provider: "openrouter", source: "chat", user_id, request_id, status, error_type, created_date: new Date(now - minutesAgo * 60_000).toISOString() });
test("only classifies explicit no-endpoint/provider-availability errors", () => {
  assert.equal(isConfirmedOpenRouterModelAvailabilityFailure(404, "No endpoints found for this model"), true);
  assert.equal(isConfirmedOpenRouterModelAvailabilityFailure(503, "No available providers"), true);
  assert.equal(isConfirmedOpenRouterModelAvailabilityFailure(429, "Rate limit exceeded"), false);
  assert.equal(isConfirmedOpenRouterModelAvailabilityFailure(503, "Temporary upstream error"), false);
  assert.equal(isConfirmedOpenRouterModelAvailabilityFailure(402, "Insufficient credits"), false);
});
test("requires three distinct failures across at least two users", () => {
  assert.deepEqual([...getUnavailableOpenRouterModelIds([event("u1", "r1"), event("u1", "r2"), event("u1", "r3")], now)], []);
  assert.deepEqual([...getUnavailableOpenRouterModelIds([event("u1", "r1"), event("u2", "r2"), event("u2", "r3")], now)], ["vendor/model-a"]);
});
test("a later successful real request immediately restores the model", () => {
  const events = [event("u1", "r1"), event("u2", "r2"), event("u2", "r3"), event("u3", "r4", "success", null, 0)];
  assert.deepEqual([...getUnavailableOpenRouterModelIds(events, now)], []);
});
test("old failures expire and empty completions never count as outages", () => {
  const old = [event("u1", "r1", "failed", "provider_unavailable", 20), event("u2", "r2", "failed", "provider_unavailable", 20), event("u2", "r3", "failed", "provider_unavailable", 20)];
  const empty = [event("u1", "r1", "failed", "empty_completion"), event("u2", "r2", "failed", "empty_completion"), event("u2", "r3", "failed", "empty_completion")];
  assert.deepEqual([...getUnavailableOpenRouterModelIds(old, now)], []);
  assert.deepEqual([...getUnavailableOpenRouterModelIds(empty, now)], []);
});

test("Code-source failures cannot hide a model from the Chat picker", () => {
  const codeFailures = [event("u1", "r1"), event("u2", "r2"), event("u2", "r3")].map((row) => ({ ...row, source: "code" }));
  assert.deepEqual([...getUnavailableOpenRouterModelIds(codeFailures, now)], []);
});
