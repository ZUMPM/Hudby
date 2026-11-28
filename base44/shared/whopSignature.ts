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
 * Svix signing secrets are "whsec_" followed by a Base64-encoded HMAC key.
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

  const prefix = "whsec_";
  if (!secret.startsWith(prefix)) return null;

  let keyBuffer: ArrayBuffer | null = null;
  try {
    const decoded = atob(secret.slice(prefix.length));
    if (!decoded) return null;
    keyBuffer = new ArrayBuffer(decoded.length);
    const keyBytes = new Uint8Array(keyBuffer);
    for (let index = 0; index < decoded.length; index++) {
      keyBytes[index] = decoded.charCodeAt(index);
    }
  } catch {
    return null;
  }
  if (!keyBuffer) return null;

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
