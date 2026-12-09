import test from "node:test";
import assert from "node:assert/strict";
import { extractMarkdownText, resolveStructuredResponse } from "./hudbyResponseFormat.js";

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
