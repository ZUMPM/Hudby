import test from "node:test";
import assert from "node:assert/strict";
import { buildAttachmentContext } from "./chatAttachmentContext.js";

test("includes only the latest user message attachment context", () => {
  const result = buildAttachmentContext([
    { role: "user", attachments: [{ name: "old.txt", text_content: "old context", path: "old" }] },
    { role: "assistant", text: "response" },
    { role: "user", attachments: [{ name: "new.txt", text_content: "new context", path: "new" }] },
  ]);
  assert.match(result, /new context/);
  assert.doesNotMatch(result, /old context/);
});

test("deduplicates repeated attachments and respects the 60k context budget", () => {
  const repeated = { name: "notes.txt", text_content: "important notes", path: "same-file" };
  const result = buildAttachmentContext([
    { role: "user", attachments: [repeated, repeated, { name: "large.txt", text_content: "x".repeat(70000), path: "large" }] },
  ]);
  assert.equal((result.match(/important notes/g) || []).length, 1);
  assert.ok(result.length <= 60200);
});
