// Generated from base44/functions/whopWebhook/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.


// hudby-virtual:hudby:supabase-compat
import { createClient as createSupabase } from "npm:@supabase/supabase-js@2";
import { createClient as createShim } from "npm:@staticbot/base44-supabase-shim";
var config = { "schemaPrefix": "public", "entityMap": { "Bot": { "table": "bots", "schema": "public" }, "ApiKey": { "table": "api_keys", "schema": "public" }, "Wallet": { "table": "wallets", "schema": "public" }, "BotChat": { "table": "bot_chats", "schema": "public" }, "BotVote": { "table": "bot_votes", "schema": "public" }, "Message": { "table": "messages", "schema": "public" }, "Payment": { "table": "payments", "schema": "public" }, "Pricing": { "table": "pricings", "schema": "public" }, "AuditLog": { "table": "audit_logs", "schema": "public" }, "CodeTask": { "table": "code_tasks", "schema": "public" }, "OAuthApp": { "table": "oauth_apps", "schema": "public" }, "ApiRequest": { "table": "api_requests", "schema": "public" }, "CodeProject": { "table": "code_projects", "schema": "public" }, "LinkProject": { "table": "link_projects", "schema": "public" }, "Transaction": { "table": "transactions", "schema": "public" }, "UsageRecord": { "table": "usage_records", "schema": "public" }, "Conversation": { "table": "conversations", "schema": "public" }, "OAuthSession": { "table": "oauth_sessions", "schema": "public" }, "TopUpProduct": { "table": "top_up_products", "schema": "public" }, "UserSettings": { "table": "user_settingses", "schema": "public" }, "AffiliateLink": { "table": "affiliate_links", "schema": "public" }, "KnowledgeFile": { "table": "knowledge_files", "schema": "public" }, "ProviderAudit": { "table": "provider_audits", "schema": "public" }, "AffiliateClick": { "table": "affiliate_clicks", "schema": "public" }, "RateLimitState": { "table": "rate_limit_states", "schema": "public" }, "AffiliateConfig": { "table": "affiliate_configs", "schema": "public" }, "AffiliateSignup": { "table": "affiliate_signups", "schema": "public" }, "PlatformSettings": { "table": "platform_settingses", "schema": "public" }, "ConnectorConnection": { "table": "connector_connections", "schema": "public" }, "ConnectorCredentials": { "table": "connector_credentialses", "schema": "public" } }, "integrations": { "defaultBucket": "public_base44_assets", "privateBucket": "public_base44_assets_private" } };
function createClientFromRequest(req) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const client = createSupabase(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: req?.headers?.get?.("Authorization") ?? "" } }
  });
  return createShim({
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
    schemaPrefix: config.schemaPrefix,
    entityMap: config.entityMap,
    integrations: config.integrations,
    client
  });
}

// hudby-virtual:hudby:runtime
var secrets = { get: (name) => Deno.env.get(name) };

// base44/functions/whopWebhook/entry.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// base44/shared/whopBilling.ts
async function processWhopCreditEvent(client, input) {
  if (!input.userId.trim()) {
    throw new Error("Whop credit event requires a user ID");
  }
  if (!input.eventReference.trim()) {
    throw new Error("Whop credit event requires an event reference");
  }
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    throw new Error("Whop credit event amount must be a positive safe integer");
  }
  if (input.eventType !== "payment.succeeded" && input.eventType !== "refund.created") {
    throw new Error("Unsupported Whop credit event type");
  }
  const { data, error } = await client.rpc("process_whop_credit_event", {
    p_user_id: input.userId,
    p_event_type: input.eventType,
    p_event_reference: input.eventReference,
    p_amount_cents: input.amountCents,
    p_description: input.description,
    p_checkout_configuration_id: input.checkoutConfigurationId ?? null,
    p_payment_id: input.paymentId ?? null
  });
  if (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Whop credit event could not be committed: ${detail}`);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Whop credit event returned an invalid database response");
  }
  const result = data;
  if (result.success !== true) {
    throw new Error("Whop credit event was not committed successfully");
  }
  return result;
}

// base44/shared/whopSignature.ts
function constantTimeEqual(actual, expected) {
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < actual.length; index++) {
    diff |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return diff === 0;
}
async function verifyWhopWebhookSignature(rawBody, headers, secret) {
  const signatureHeader = headers.get("webhook-signature");
  const messageId = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  if (!signatureHeader || !messageId || !timestamp) return null;
  const timestampSeconds = Number(timestamp);
  if (!Number.isInteger(timestampSeconds)) return null;
  const ageSeconds = Math.floor(Date.now() / 1e3) - timestampSeconds;
  if (ageSeconds > 300 || ageSeconds < -60) return null;
  let keyBuffer;
  if (secret.startsWith("ws_")) {
    keyBuffer = new TextEncoder().encode(secret).buffer;
  } else if (secret.startsWith("whsec_")) {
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
    ["sign"]
  );
  const signatureBytes = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signedContent)
  );
  const expectedSignature = btoa(
    String.fromCharCode(...new Uint8Array(signatureBytes))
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
    return event && typeof event === "object" && !Array.isArray(event) ? event : null;
  } catch {
    return null;
  }
}

// base44/functions/whopWebhook/entry.ts
function createServiceRoleClient() {
  const supabaseUrl = secrets.get("SUPABASE_URL");
  const serviceRoleKey = secrets.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase service-role configuration is missing");
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}
async function awardCredits(userId, creditCents, paymentId, description, checkoutConfigurationId) {
  return processWhopCreditEvent(createServiceRoleClient(), {
    userId,
    eventType: "payment.succeeded",
    eventReference: paymentId,
    amountCents: creditCents,
    description,
    checkoutConfigurationId,
    paymentId
  });
}
async function refundCredits(userId, refundAmountCents, refundId) {
  return processWhopCreditEvent(createServiceRoleClient(), {
    userId,
    eventType: "refund.created",
    eventReference: `refund_${refundId}`,
    amountCents: refundAmountCents,
    description: `Whop refund \u2014 ${refundId}`
  });
}
async function entry_default(req) {
  try {
    const rawBody = await req.text();
    const base44 = createClientFromRequest(req);
    const webhookSecret = secrets.get("WHOP_WEBHOOK_SECRET");
    let event;
    if (!webhookSecret) {
      console.error("[whopWebhook] WHOP_WEBHOOK_SECRET not set \u2014 rejecting webhook (fail closed)");
      return Response.json({ error: "Webhook secret not configured" }, { status: 503 });
    } else {
      event = await verifyWhopWebhookSignature(rawBody, req.headers, webhookSecret);
      if (!event) {
        return Response.json({ error: "Invalid signature" }, { status: 401 });
      }
    }
    const { type, data } = event;
    switch (type) {
      case "payment.succeeded": {
        const metadata = data.metadata || {};
        let userId = metadata.user_id;
        let creditCents = parseInt(metadata.credit_cents || data.plan?.metadata?.credit_cents || "0", 10);
        const paymentId = data.id;
        if (!userId || !creditCents) {
          const customerEmail = data.customer?.email || data.customer_email || "";
          const amountCents = data.amount || 0;
          if (customerEmail && amountCents > 0) {
            const userPage = await base44.asServiceRole.entities.User.filter(
              { email: customerEmail },
              { limit: 1 }
            );
            const userRecord = userPage.items?.[0];
            if (userRecord) {
              userId = userRecord.id;
              creditCents = amountCents;
              console.log("[whopWebhook] metadata fallback used", { paymentId, customerEmail, userId, creditCents });
            }
          }
        }
        if (!userId || !creditCents || !paymentId) {
          console.error("[whopWebhook] Missing metadata for payment.succeeded", { paymentId, metadata, customer: data.customer });
          return Response.json({ error: "Missing metadata" }, { status: 400 });
        }
        const result = await awardCredits(
          userId,
          creditCents,
          paymentId,
          `Whop top-up \u2014 ${creditCents / 100} credits`,
          data.checkout_configuration_id
        );
        console.log("[whopWebhook] payment.succeeded processed", { paymentId, userId, creditCents, result });
        return Response.json({ received: true, type, ...result });
      }
      case "payment.failed": {
        const paymentId = data.id;
        const checkoutConfigurationId = data.checkout_configuration_id || data.checkout_configuration?.id;
        const payPage = await base44.asServiceRole.entities.Payment.filter(
          { provider_order_id: checkoutConfigurationId || paymentId },
          { limit: 1 }
        );
        if (payPage.items?.[0]) {
          await base44.asServiceRole.entities.Payment.update(payPage.items[0].id, {
            status: "failed",
            failure_reason: data.decline_code || "Payment failed"
          });
        }
        console.log("[whopWebhook] payment.failed", { paymentId });
        return Response.json({ received: true, type });
      }
      case "refund.created": {
        const metadata = data.metadata || {};
        const userId = metadata.user_id;
        const refundId = data.id;
        const refundAmountCents = data.amount || 0;
        if (userId && refundAmountCents > 0) {
          const result = await refundCredits(userId, refundAmountCents, refundId);
          console.log("[whopWebhook] refund.created", { refundId, userId, result });
          return Response.json({ received: true, type, ...result });
        }
        console.log("[whopWebhook] refund.created without credit metadata", { refundId });
        return Response.json({ received: true, type });
      }
      default:
        console.log("[whopWebhook] unhandled event", type);
        return Response.json({ received: true, type });
    }
  } catch (error) {
    console.error("[whopWebhook] error", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// scripts/scripts/whopWebhook-runtime.ts
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS"
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const response = await entry_default(req);
    if (!(response instanceof Response) || response.status === 101) return response;
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(CORS)) if (!headers.has(key)) headers.set(key, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch (error) {
    console.error("[whopWebhook] Unhandled function error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" }
    });
  }
});
