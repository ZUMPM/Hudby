import test from "node:test";
import assert from "node:assert/strict";
import { createStaticHtmlPreviewDocument, isPreviewableHtml } from "./safeHtmlPreview.js";

test("HTML preview is offered only for HTML language or explicit HTML documents", () => {
  assert.equal(isPreviewableHtml("<h1>Hello</h1>", "html"), true);
  assert.equal(isPreviewableHtml("<!doctype html><html></html>"), true);
  assert.equal(isPreviewableHtml("const x = 1;", "javascript"), false);
  assert.equal(isPreviewableHtml("<div>Hello</div>", "jsx"), false);
  assert.equal(isPreviewableHtml("print('hello')", "python"), false);
});

test("HTML preview is sandboxed by a restrictive CSP and does not enable scripts or network", () => {
  const document = createStaticHtmlPreviewDocument("<!doctype html><html><head></head><body><h1>Hello</h1></body></html>");
  assert.match(document, /Content-Security-Policy/);
  assert.match(document, /script-src &#39;none&#39;|script-src 'none'/);
  assert.match(document, /connect-src &#39;none&#39;|connect-src 'none'/);
  assert.match(document, /form-action &#39;none&#39;|form-action 'none'/);
  assert.match(document, /<h1>Hello<\/h1>/);
});

test("HTML fragments are wrapped in a complete document", () => {
  const document = createStaticHtmlPreviewDocument("<main>Preview</main>");
  assert.match(document, /<html><head>/);
  assert.match(document, /<body><main>Preview<\/main><\/body>/);
});
