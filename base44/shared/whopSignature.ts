function constantTimeEqual(actual: string, expected: string): boolean {
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < actual.length; index++) {
    diff |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return diff === 0;
}

/**
 * Verify a Whop Standard Webhooks/Svix signature.
 * Whop issues ws_ secrets that are used as literal UTF-8 HMAC keys.
 * Standard Webhooks/Svix whsec_ secrets instead contain a Base64-encoded key.
 * The request body must be the exact raw body received from the provider.
 */
export async function verifyWhopWebhookSignature(
  rawBody: string,
  headers: Headers,
  secret: string,
): Promise<Record<string, unknown> | null> {
  const signatureHeader = headers.get("webhook-signature");
  const messageId = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  if (!signatureHeader || !messageId || !timestamp) return null;

  const timestampSeconds = Number(timestamp);
  if (!Number.isInteger(timestampSeconds)) return null;
  const ageSeconds = Math.floor(Date.now() / 1000) - timestampSeconds;
  if (ageSeconds > 300 || ageSeconds < -60) return null;

  let keyBuffer: ArrayBuffer;
  if (secret.startsWith("ws_")) {
    // Whop's ws_ signing secret is the literal HMAC key, including its prefix.
    keyBuffer = new TextEncoder().encode(secret).buffer;
  } else if (secret.startsWith("whsec_")) {
    // Generic Standard Webhooks/Svix secrets encode the HMAC key after whsec_.
    try {
      const decoded = atob(secret.slice("whsec_".length));
      if (!decoded) return null;
      const bytes = new Uint8Array(decoded.length);
      for (let index = 0; index < decoded.length; index++) {
        bytes[index] = decoded.charCodeAt(index);
      }
      keyBuffer = bytes.buffer;
    } catch {
      return null;
    }
  } else {
    return null;
  }

  const signedContent = `${messageId}.${timestamp}.${rawBody}`;
  const key = await crypto.subtle.importKey(
    "raw",
    keyBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signatureBytes = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signedContent),
  );
  const expectedSignature = btoa(
    String.fromCharCode(...new Uint8Array(signatureBytes)),
  );

  const signatures = signatureHeader.trim().split(/\s+/);
  const valid = signatures.some((entry) => {
    const comma = entry.indexOf(",");
    if (comma < 0 || entry.slice(0, comma) !== "v1") return false;
    return constantTimeEqual(entry.slice(comma + 1), expectedSignature);
  });
  if (!valid) return null;

  try {
    const event = JSON.parse(rawBody);
    return event && typeof event === "object" && !Array.isArray(event)
      ? event as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}
