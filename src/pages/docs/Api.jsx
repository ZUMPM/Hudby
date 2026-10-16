import DocsPage, { H2, H3, P, UL, LI, InlineCode } from "@/components/docs/DocsPage";
import Callout from "@/components/docs/Callout";
import CodeBlock from "@/components/docs/CodeBlock";
import DocsFigure from "@/components/docs/DocsFigure";
import { ApiRequestFlowFigure } from "@/components/docs/UiMockup";

const SECTIONS = [
  { id: "overview", title: "Overview" },
  { id: "api-keys", title: "Creating API keys" },
  { id: "authentication", title: "Authentication" },
  { id: "endpoints", title: "Endpoints" },
  { id: "chat-completions", title: "Chat completions" },
  { id: "messages", title: "Messages (Anthropic)" },
  { id: "models", title: "List models" },
  { id: "scopes", title: "Scopes & limits" },
  { id: "rate-limiting", title: "Rate limiting" },
  { id: "bot-linking", title: "Bot linking" },
  { id: "examples", title: "Code examples" },
  { id: "errors", title: "Error handling" },
];

export default function Api() {
  return (
    <DocsPage
      title="API Reference"
      description="Use Hudby programmatically through OpenAI and Anthropic-compatible API endpoints. Create API keys, set scopes and limits, and integrate Hudby into your applications."
      category="Integrations"
      slug="api"
      sections={SECTIONS}
    >
      <H2 id="overview">Overview</H2>
      <P>
        Hudby provides a REST API that is compatible with both the OpenAI and Anthropic API formats.
        This means you can use existing SDKs, libraries, and tools that target either platform — just
        point them at Hudby's endpoints with your API key.
      </P>
      <P>The API is available at the following base URL:</P>
      <CodeBlock code="https://echo-ai-copy-4a59f7b3.base44.app" label="Base URL" />
      <DocsFigure caption="An API request flows from your API key through Hudby's endpoints, is processed by the AI, and returns a response in the OpenAI or Anthropic format you already use.">
        <ApiRequestFlowFigure />
      </DocsFigure>

      <H2 id="api-keys">Creating API keys</H2>
      <P>To create an API key:</P>
      <UL>
        <LI><strong>1.</strong> Go to the <a href="/api-keys" className="text-[var(--hudby-accent)] underline">API Keys</a> page.</LI>
        <LI><strong>2.</strong> Click <strong>Create key</strong>.</LI>
        <LI><strong>3.</strong> Give it a name, select a model (Flash or Pro), and choose scopes.</LI>
        <LI><strong>4.</strong> Optionally set daily and total credit limits.</LI>
        <LI><strong>5.</strong> Optionally link a bot to apply its system prompt to all requests.</LI>
        <LI><strong>6.</strong> Click create — your key is shown <strong>once</strong>. Copy it immediately.</LI>
      </UL>
      <Callout type="warning" title="Key security">
        API keys are shown only once at creation. Store them securely — there is no way to retrieve a
        lost key. You can revoke a key at any time from the API Keys page.
      </Callout>
      <P>
        API keys use the <InlineCode>hudby_live_</InlineCode> prefix. Only a SHA-256 hash of the key is
        stored — the raw key is never accessible after creation.
      </P>

      <H2 id="authentication">Authentication</H2>
      <P>All API requests require authentication via a Bearer token:</P>
      <CodeBlock code={`Authorization: Bearer hudby_live_abc123...`} label="Header" />

      <H2 id="endpoints">Endpoints</H2>
      <P>Hudby exposes three endpoints:</P>
      <UL>
        <LI><InlineCode>POST /functions/v1/chat/completions</InlineCode> — OpenAI-compatible chat completions.</LI>
        <LI><InlineCode>POST /functions/v1/messages</InlineCode> — Anthropic-compatible messages API.</LI>
        <LI><InlineCode>GET /functions/v1/models</InlineCode> — List available models.</LI>
      </UL>

      <H2 id="chat-completions">Chat completions</H2>
      <P>
        The <InlineCode>/functions/v1/chat/completions</InlineCode> endpoint is compatible with the
        OpenAI chat completions API. Send a list of messages and receive a completion:
      </P>
      <CodeBlock code={`curl https://echo-ai-copy-4a59f7b3.base44.app/functions/v1/chat/completions \\
  -H "Authorization: Bearer hudby_live_abc123..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "hudby-flash",
    "messages": [
      { "role": "user", "content": "Hello, what can you do?" }
    ]
  }'`} label="cURL" />
      <P>The response follows the OpenAI format:</P>
      <CodeBlock code={`{
   "id": "chatcmpl-...",
   "object": "chat.completion",
   "model": "hudby-flash",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Hi! I'm Hudby..."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 12,
    "completion_tokens": 28,
    "total_tokens": 40
  }
}`} label="Response" />

      <H2 id="messages">Messages (Anthropic)</H2>
      <P>
        The <InlineCode>/functions/v1/messages</InlineCode> endpoint is compatible with the Anthropic
        Messages API. Use it with Anthropic SDKs:
      </P>
      <CodeBlock code={`curl https://echo-ai-copy-4a59f7b3.base44.app/functions/v1/messages \\
  -H "Authorization: Bearer hudby_live_abc123..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "hudby-flash",
    "max_tokens": 1024,
    "messages": [
      { "role": "user", "content": "Hello!" }
    ]
  }'`} label="cURL" />

      <H2 id="models">List models</H2>
      <P>Retrieve the list of available models:</P>
      <CodeBlock code={`curl https://echo-ai-copy-4a59f7b3.base44.app/functions/v1/models \\
  -H "Authorization: Bearer hudby_live_abc123..."`} label="cURL" />
      <CodeBlock code={`{
  "object": "list",
  "data": [
    { "id": "hudby-flash", "object": "model", "owned_by": "hudby" },
    { "id": "hudby-pro", "object": "model", "owned_by": "hudby" }
  ]
}`} label="Response" />

      <H2 id="scopes">Scopes &amp; limits</H2>
      <P>Each API key has scopes that control what it can do:</P>
      <UL>
        <LI><InlineCode>chat</InlineCode> — Access chat completions.</LI>
        <LI><InlineCode>api</InlineCode> — General API access.</LI>
        <LI><InlineCode>read</InlineCode> — Read access to resources.</LI>
        <LI><InlineCode>write</InlineCode> — Write access to resources.</LI>
      </UL>
      <P>You can also set spending limits per key:</P>
      <UL>
        <LI><strong>Daily credit limit</strong> — Maximum credits per day. When reached, the key is paused until the next day.</LI>
        <LI><strong>Total credit limit</strong> — Lifetime spending cap. When reached, the key is permanently revoked.</LI>
        <LI><strong>Rate limit per minute</strong> — Override the default RPM for this key.</LI>
      </UL>

      <H2 id="rate-limiting">Rate limiting</H2>
      <P>
        API requests are rate-limited per key. If you exceed the rate limit, you'll receive a
        <InlineCode>429</InlineCode> response with a <InlineCode>rate_limit</InlineCode> error code.
        Wait and retry. You can set a custom per-key RPM override when creating a key.
      </P>

      <H2 id="bot-linking">Bot linking</H2>
      <P>
        When you link a bot to an API key, the bot's system prompt (including its knowledge documents
        and instructions) is applied to every request made with that key. This lets you create
        specialized API endpoints — for example, a key linked to a "code reviewer" bot that always
        responds with code review feedback.
      </P>
      <P>
        You can also set a preferred language on the key, which overrides the bot's language setting.
      </P>

      <H2 id="examples">Code examples</H2>
      <H3>Python (OpenAI SDK)</H3>
      <CodeBlock code={`from openai import OpenAI

client = OpenAI(
    base_url="https://echo-ai-copy-4a59f7b3.base44.app/functions/v1",
    api_key="hudby_live_abc123...",
)

response = client.chat.completions.create(
    model="hudby-flash",
    messages=[{"role": "user", "content": "Hello!"}],
)
print(response.choices[0].message.content)`} label="Python" />

      <H3>JavaScript (fetch)</H3>
      <CodeBlock code={`const res = await fetch("https://echo-ai-copy-4a59f7b3.base44.app/functions/v1/chat/completions", {
  method: "POST",
  headers: {
    "Authorization": "Bearer hudby_live_abc123...",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "hudby-flash",
    messages: [{ role: "user", content: "Hello!" }],
  }),
});
const data = await res.json();
console.log(data.choices[0].message.content);`} label="JavaScript" />

      <H3>Anthropic SDK</H3>
      <CodeBlock code={`import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  baseURL: "https://echo-ai-copy-4a59f7b3.base44.app/functions/v1",
  apiKey: "hudby_live_abc123...",
});

const msg = await client.messages.create({
  model: "hudby-flash",
  max_tokens: 1024,
  messages: [{ role: "user", content: "Hello!" }],
});
console.log(msg.content[0].text);`} label="TypeScript" />

      <H2 id="errors">Error handling</H2>
      <P>Common error responses:</P>
      <UL>
        <LI><InlineCode>401</InlineCode> — Invalid or missing API key.</LI>
        <LI><InlineCode>402</InlineCode> — Insufficient credits. Top up your wallet and retry.</LI>
        <LI><InlineCode>429</InlineCode> — Rate limit exceeded. Wait and retry, or reduce request frequency.</LI>
        <LI><InlineCode>400</InlineCode> — Invalid request (bad model, missing fields, etc.).</LI>
        <LI><InlineCode>500</InlineCode> — Server error. Retry with backoff.</LI>
      </UL>
      <Callout type="tip" title="Key paused or revoked">
        If a key hits its daily credit limit, it's paused until the next day. If it hits its total
        credit limit, it's permanently revoked. Check the key's status on the API Keys page.
      </Callout>
    </DocsPage>
  );
}