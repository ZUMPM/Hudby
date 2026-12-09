import test from "node:test";
import assert from "node:assert/strict";
import { createSafeAssistantStreamFilter, extractMarkdownText, resolveStructuredResponse, sanitizeAssistantResponse } from "./hudbyResponseFormat.js";

test("extracts nested ReactMarkdown children without stringifying objects", () => {
  const node = { props: { children: ["{", { props: { children: ["\"title\"", ": \"Hi\""] } }, "}"] } };
  assert.equal(extractMarkdownText(node), '{"title": "Hi"}');
});

test("converts a generic JSON questionnaire only when it matches the HUDBY schema", () => {
  const payload = { title: "A few details", questions: [{ id: "goal", label: "What do you need?", type: "single", required: true, options: [{ label: "Build", value: "build" }] }] };
  assert.deepEqual(resolveStructuredResponse("json", JSON.stringify(payload)), { type: "questionnaire", payload });
});

test("preserves ordinary JSON as code", () => {
  assert.equal(resolveStructuredResponse("json", JSON.stringify({ name: "Ada", enabled: true })), null);
  assert.equal(resolveStructuredResponse("json", JSON.stringify({ questions: [{ id: "x", label: "Pick", type: "single", options: [{ label: "A", value: "a" }] }], internal: true })), null);
});

test("keeps generic source-list JSON as an ordinary code block", () => {
  const payload = { sources: [{ title: "Docs", url: "https://example.com/docs" }] };
  assert.equal(resolveStructuredResponse("json", JSON.stringify(payload)), null);
  assert.equal(resolveStructuredResponse("hudby-sources", JSON.stringify(payload))?.type, "sources");
});

test("validates explicit HUDBY tags and rejects malformed payloads", () => {
  const valid = JSON.stringify({ suggestions: [{ label: "Summarize", prompt: "Summarize this" }] });
  assert.equal(resolveStructuredResponse("hudby-suggestion", valid)?.type, "suggestion");
  assert.equal(resolveStructuredResponse("hudby-questionnaire", valid), null);
  assert.equal(resolveStructuredResponse("hudby-plan", "{broken"), null);
  assert.equal(resolveStructuredResponse("python", valid), null);
});

test("accepts source metadata only with safe HTTP(S) URLs", () => {
  assert.equal(resolveStructuredResponse("hudby-sources", JSON.stringify({ sources: [{ title: "Docs", url: "https://example.com/docs" }] }))?.type, "sources");
  assert.equal(resolveStructuredResponse("hudby-sources", JSON.stringify({ sources: [{ title: "Bad", url: "javascript:alert(1)" }] })), null);
});

test("removes explicit reasoning sections while retaining the final answer", () => {
  const leaked = "Thinking Process:\n1. Private notes and deliberation.\n\n<think>more private text</think>\n\nHi there! How can I help?";
  assert.equal(sanitizeAssistantResponse(leaked), "Hi there! How can I help?");
});

test("fails closed for a reasoning-only response with no final answer boundary", () => {
  assert.equal(sanitizeAssistantResponse("Thinking Process:\nLet me consider the options carefully."), "");
  assert.equal(sanitizeAssistantResponse("<think>private reasoning</think>"), "");
});

test("preserves ordinary prose and removes embedded private tags", () => {
  assert.equal(sanitizeAssistantResponse("The result is 42. <think>private</think>"), "The result is 42.");
  assert.equal(sanitizeAssistantResponse("A normal explanation of analysis is useful."), "A normal explanation of analysis is useful.");
});

test("preserves reasoning-like markup inside fenced code examples", () => {
  const code = "Example:\\n```xml\\n<think>literal XML example</think>\\n```";
  assert.equal(sanitizeAssistantResponse(code), code);
});

test("does not stream a leading reasoning section, then resumes at the final answer", () => {
  const deltas = [];
  const filter = createSafeAssistantStreamFilter((delta) => deltas.push(delta));
  for (const chunk of ["Thinking ", "Process:", "\nprivate notes ", "<think>hidden</think>", "\nHello!"]) filter.push(chunk);
  filter.finish();
  assert.equal(deltas.join(""), "\nHello!");
});

test("streams normal answers after checking the initial prefix", () => {
  const deltas = [];
  const filter = createSafeAssistantStreamFilter((delta) => deltas.push(delta));
  filter.push("Hello ");
  filter.push("there.");
  filter.finish();
  assert.equal(deltas.join(""), "Hello there.");
});
