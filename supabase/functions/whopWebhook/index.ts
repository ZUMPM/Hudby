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
async function verifySignature(rawBody, headers, secret) {
  const sigHeader = headers.get("webhook-signature");
  const msgId = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  if (!sigHeader || !msgId || !timestamp) return null;
  const sigVersions = sigHeader.split(" ");
  let sig = null;
  for (const sv of sigVersions) {
    const [version, value] = sv.split(",");
    if (version === "v1" && value) {
      sig = value;
      break;
    }
  }
  if (!sig) return null;
  const timestampSeconds = Number(timestamp);
  if (!Number.isInteger(timestampSeconds)) return null;
  const ageSeconds = Math.floor(Date.now() / 1e3) - timestampSeconds;
  if (ageSeconds > 300 || ageSeconds < -60) return null;
  const signedContent = `${msgId}.${timestamp}.${rawBody}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, encoder.encode(signedContent));
  const expectedSig = btoa(String.fromCharCode(...new Uint8Array(sigBuf)));
  if (sig.length !== expectedSig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) {
    diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  }
  if (diff !== 0) return null;
  return JSON.parse(rawBody);
}
async function isAlreadyProcessed(base44, paymentId) {
  const page = await base44.asServiceRole.entities.Transaction.filter(
    { reference: paymentId },
    { limit: 1 }
  );
  return (page.items?.length || 0) > 0;
}
async function getOrCreateWallet(base44, userId) {
  const page = await base44.asServiceRole.entities.Wallet.filter(
    { user_id: userId },
    { limit: 1 }
  );
  if (page.items?.[0]) return page.items[0];
  const wallet = await base44.asServiceRole.entities.Wallet.create({
    user_id: userId,
    balance: 0,
    reserved: 0,
    currency: "USD",
    total_credits: 0,
    total_spent: 0
  });
  return wallet;
}
async function awardCredits(base44, userId, creditCents, paymentId, description, checkoutConfigurationId) {
  if (await isAlreadyProcessed(base44, paymentId)) {
    return { already_processed: true };
  }
  const wallet = await getOrCreateWallet(base44, userId);
  const newBalance = (wallet.balance || 0) + creditCents;
  await base44.asServiceRole.entities.Wallet.updateMany(
    { user_id: userId },
    { $inc: { balance: creditCents, total_credits: creditCents } }
  );
  await base44.asServiceRole.entities.Transaction.create({
    user_id: userId,
    amount: creditCents,
    type: "top_up",
    status: "completed",
    description,
    provider: "whop",
    reference: paymentId,
    balance_after: newBalance
  });
  const cfgId = checkoutConfigurationId || paymentId;
  let payPage = await base44.asServiceRole.entities.Payment.filter(
    { provider_order_id: cfgId },
    { limit: 1 }
  );
  if (!payPage.items?.[0]) {
    payPage = await base44.asServiceRole.entities.Payment.filter(
      { user_id: userId, amount_cents: creditCents, status: "pending" },
      { sort: "-created_date", limit: 1 }
    );
  }
  if (payPage.items?.[0]) {
    await base44.asServiceRole.entities.Payment.update(payPage.items[0].id, {
      status: "succeeded",
      provider_transaction_id: paymentId,
      transaction_id: paymentId
    });
  }
  return { already_processed: false, new_balance: newBalance };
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
      event = await verifySignature(rawBody, req.headers, webhookSecret);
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
          base44,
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
        const paymentId = data.id;
        const refundAmountCents = data.amount || 0;
        if (userId && refundAmountCents > 0) {
          if (await isAlreadyProcessed(base44, `refund_${paymentId}`)) {
            return Response.json({ received: true, type, already_processed: true });
          }
          const wallet = await getOrCreateWallet(base44, userId);
          const deduct = refundAmountCents;
          await base44.asServiceRole.entities.Wallet.updateMany(
            { user_id: userId },
            { $inc: { balance: -deduct } }
          );
          await base44.asServiceRole.entities.Transaction.create({
            user_id: userId,
            amount: -deduct,
            type: "refund",
            status: "completed",
            description: `Whop refund \u2014 ${paymentId}`,
            provider: "whop",
            reference: `refund_${paymentId}`,
            balance_after: (wallet.balance || 0) - deduct
          });
        }
        console.log("[whopWebhook] refund.created", { paymentId, userId });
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
