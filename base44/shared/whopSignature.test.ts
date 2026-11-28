import { verifyWhopWebhookSignature } from "./whopSignature.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const testKey = new TextEncoder().encode("hudby-whop-signature-test-key");
const testSecret = `whsec_${btoa(String.fromCharCode(...testKey))}`;
const whopTestSecret = "ws_hudby-whop-signature-test-key";

async function sign(
  body: string,
  messageId: string,
  timestamp: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    testKey,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${messageId}.${timestamp}.${body}`),
  );
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function headers(
  signature: string,
  timestamp = String(Math.floor(Date.now() / 1000)),
): Headers {
  return new Headers({
    "webhook-id": "msg_hudby_test_001",
    "webhook-timestamp": timestamp,
    "webhook-signature": signature,
  });
}

Deno.test(
  "Whop Svix signature accepts the Base64-decoded whsec key",
  async () => {
    const body = JSON.stringify({
      type: "payment.succeeded",
      data: { id: "pay_1" },
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(body, "msg_hudby_test_001", timestamp);
    const event = await verifyWhopWebhookSignature(
      body,
      headers(`v1,${signature}`, timestamp),
      testSecret,
    );
    assert(
      event?.type === "payment.succeeded",
      "Expected signed event to verify",
    );
  },
);

Deno.test(
  "Whop ws_ secret is used as the literal UTF-8 HMAC key",
  async () => {
    const body = JSON.stringify({
      type: "payment.succeeded",
      data: { id: "pay_ws_1" },
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(whopTestSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const bytes = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`msg_hudby_test_001.${timestamp}.${body}`),
    );
    const signature = btoa(String.fromCharCode(...new Uint8Array(bytes)));
    const event = await verifyWhopWebhookSignature(
      body,
      headers(`v1,${signature}`, timestamp),
      whopTestSecret,
    );
    assert(
      event?.type === "payment.succeeded",
      "Expected Whop ws_ signing secret to verify as a literal key",
    );
  },
);

Deno.test(
  "Whop Svix signature accepts any matching v1 signature during rotation",
  async () => {
    const body = JSON.stringify({ type: "refund.created" });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(body, "msg_hudby_test_001", timestamp);
    const event = await verifyWhopWebhookSignature(
      body,
      headers(`v2,ignored v1,invalid v1,${signature}`, timestamp),
      testSecret,
    );
    assert(
      event?.type === "refund.created",
      "Expected one valid v1 signature to verify",
    );
  },
);

Deno.test(
  "Whop signature rejects unsupported secret prefixes",
  async () => {
    const body = JSON.stringify({ type: "payment.succeeded" });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(body, "msg_hudby_test_001", timestamp);
    const event = await verifyWhopWebhookSignature(
      body,
      headers(`v1,${signature}`, timestamp),
      "raw_secret_without_supported_prefix",
    );
    assert(event === null, "Unsupported secret prefixes must be rejected");
  },
);

Deno.test(
  "Whop signature rejects bad secrets, stale timestamps, and body changes",
  async () => {
    const body = JSON.stringify({ type: "payment.succeeded" });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(body, "msg_hudby_test_001", timestamp);

    const malformed = await verifyWhopWebhookSignature(
      body,
      headers(`v1,${signature}`, timestamp),
      "whsec_not-valid-base64!!!",
    );
    assert(malformed === null, "Malformed secret must be rejected");

    const stale = await verifyWhopWebhookSignature(
      body,
      headers(`v1,${signature}`, String(Number(timestamp) - 301)),
      testSecret,
    );
    assert(stale === null, "Stale signature must be rejected");

    const altered = await verifyWhopWebhookSignature(
      body + " ",
      headers(`v1,${signature}`, timestamp),
      testSecret,
    );
    assert(altered === null, "Altered raw body must be rejected");
  },
);

Deno.test(
  "Whop signature rejects missing headers and malformed JSON",
  async () => {
    const body = "{";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(body, "msg_hudby_test_001", timestamp);
    const missing = await verifyWhopWebhookSignature(
      body,
      new Headers({ "webhook-id": "msg_hudby_test_001" }),
      testSecret,
    );
    const malformed = await verifyWhopWebhookSignature(
      body,
      headers(`v1,${signature}`, timestamp),
      testSecret,
    );
    assert(missing === null, "Missing required headers must be rejected");
    assert(malformed === null, "Malformed JSON must be rejected");
  },
);
