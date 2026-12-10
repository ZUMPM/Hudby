import test from "node:test";
import assert from "node:assert/strict";
import { readOpenRouterStream, readHudbyChatStream, readSseEvents } from "./openRouterStream.js";

function streamFrom(chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

test("parses SSE frames split across arbitrary chunks and forwards only visible text", async () => {
  const frames = [
    'data: {"id":"gen-1","model":"openrouter/test","choices":[{"index":0,"delta":{"role":"assistant","content":"Hel"},"finish_reason":null}]}\n\n',
    'data: {"choices":[{"index":0,"delta":{"content":"lo"},"finish_reason":null}]}\n\n',
    'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":3,"completion_tokens":2}}\n\n',
    "data: [DONE]\n\n",
  ].join("");
  const chunks = [frames.slice(0, 19), frames.slice(19, 91), frames.slice(91)];
  const deltas = [];
  const modelEvents = [];
  const eventOrder = [];
  const result = await readOpenRouterStream(
    { body: streamFrom(chunks) },
    (delta) => { deltas.push(delta); eventOrder.push("delta"); },
    (model) => { modelEvents.push(model); eventOrder.push("model"); },
  );
  assert.deepEqual(modelEvents, ["openrouter/test"]);
  assert.equal(eventOrder[0], "model");
  assert.equal(result.choices[0].message.content, "Hello");
  assert.deepEqual(deltas, ["Hel", "lo"]);
  assert.equal(result.usage.completion_tokens, 2);
  assert.equal(result.choices[0].finish_reason, "stop");
});

test("collects URL citations from top-level, choice, delta and message annotation frames", async () => {
  const body = streamFrom([
    'data: {"choices":[{"delta":{"content":"A cited answer.","annotations":[{"type":"url_citation","url_citation":{"url":"https://delta.example","title":"Delta","start_index":0,"end_index":6}}]}}]}\n\n',
    'data: {"annotations":[{"type":"url_citation","url_citation":{"url":"https://top.example","title":"Top"}}],"choices":[{"message":{"annotations":[{"type":"url_citation","url_citation":{"url":"https://message.example","title":"Message"}}]},"delta":{} }]}\n\n',
    "data: [DONE]\n\n",
  ]);
  const result = await readOpenRouterStream({ body });
  const urls = result.choices[0].message.annotations.map((item) => (item.url_citation || item).url);
  assert.deepEqual(urls, ["https://delta.example", "https://message.example", "https://top.example"]);
});

test("reassembles fragmented tool calls without treating arguments as visible text", async () => {
  const body = streamFrom([
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"get_","arguments":"{\\"q\\""}}]}}]}\n\n',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"name":"weather","arguments":":\\"SF\\"}"}}]},"finish_reason":"tool_calls"}]}\n\n',
    "data: [DONE]\n\n",
  ]);
  const deltas = [];
  const result = await readOpenRouterStream({ body }, (delta) => deltas.push(delta));
  assert.deepEqual(deltas, []);
  assert.equal(result.choices[0].message.tool_calls[0].function.name, "get_weather");
  assert.equal(result.choices[0].message.tool_calls[0].function.arguments, '{"q":"SF"}');
});

test("reads final HUDBY metadata after delta events", async () => {
  const body = streamFrom([
    'event: status\ndata: {"status":"Checking sources"}\n\n',
    'event: delta\ndata: {"delta":"Hi"}\n\n',
    'event: final\ndata: {"data":{"reply":"Hi","balance_cents":100}}\n\n',
  ]);
  const deltas = [];
  const statuses = [];
  const result = await readHudbyChatStream({ body }, (delta) => deltas.push(delta), (status) => statuses.push(status));
  assert.deepEqual(statuses, ["Checking sources"]);
  assert.deepEqual(deltas, ["Hi"]);
  assert.deepEqual(result, { reply: "Hi", balance_cents: 100 });
});

test("rejects a stream that closes without a final settlement payload", async () => {
  const body = streamFrom(['event: delta\ndata: {"delta":"partial"}\n\n']);
  await assert.rejects(() => readHudbyChatStream({ body }), /before HUDBY confirmed/);
});

test("supports multiline SSE data events", async () => {
  const events = [];
  for await (const event of readSseEvents(streamFrom(["event: test\ndata: first\ndata: second\n\n"]))) events.push(event);
  assert.deepEqual(events, [{ event: "test", data: "first\nsecond" }]);
});


test("rejects an OpenRouter stream that omits the terminal DONE marker", async () => {
  const body = streamFrom([
    'data: {"choices":[{"delta":{"content":"partial"},"finish_reason":"stop"}]}\n\n',
  ]);
  const result = await readOpenRouterStream({ body });
  assert.equal(result.choices[0].message.content, "partial");
  assert.equal(result.stream_complete, false);
  assert.match(result.error.message, /DONE/);
});

test("captures provider errors inside streamed choices without throwing away usage", async () => {
  const body = streamFrom([
    'data: {"choices":[{"delta":{},"error":{"message":"provider failed"},"finish_reason":"error"}],"usage":{"prompt_tokens":4,"completion_tokens":2}}\n\n',
    "data: [DONE]\n\n",
  ]);
  const result = await readOpenRouterStream({ body });
  assert.equal(result.usage.prompt_tokens, 4);
  assert.equal(result.stream_complete, false);
  assert.match(result.error.message, /provider failed/);
});

test("marks a DONE stream incomplete when it has no finish reason", async () => {
  const body = streamFrom([
    'data: {"choices":[{"delta":{"content":"partial"}}]}\n\n',
    "data: [DONE]\n\n",
  ]);
  const result = await readOpenRouterStream({ body });
  assert.equal(result.stream_complete, false);
  assert.match(result.error.message, /finish reason/);
});
