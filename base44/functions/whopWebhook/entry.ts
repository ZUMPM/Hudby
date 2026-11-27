import { createClientFromRequest } from 'hudby:supabase-compat';
import { secrets } from 'hudby:runtime';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { processWhopCreditEvent } from '../../shared/whopBilling.ts';

// ============================================================================
// Whop webhook handler
// ============================================================================
// Webhook URL: https://vtbxidqshrkbeewpqeaq.supabase.co/functions/v1/whopWebhook
//
// Configure in Whop dashboard → Developers → Webhooks:
//   URL: the Supabase Edge Function URL above
//   Events: payment.succeeded, payment.failed, refund.created
//
// Signature verification is mandatory. If WHOP_WEBHOOK_SECRET is missing,
// the handler rejects events with 503; never disable signature verification.
// ============================================================================

// Verify Whop webhook signature using Web Crypto API.
// Whop uses Svix: the signed content is `${webhook-id}.${webhook-timestamp}.${rawBody}`
// and the signature is HMAC-SHA256, base64-encoded, in the `webhook-signature`
// header after the `v1,` prefix.
async function verifySignature(rawBody, headers, secret) {
  const sigHeader = headers.get('webhook-signature');
  const msgId = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');

  if (!sigHeader || !msgId || !timestamp) return null;

  // Extract the v1 signature
  const sigVersions = sigHeader.split(' ');
  let sig = null;
  for (const sv of sigVersions) {
    const [version, value] = sv.split(',');
    if (version === 'v1' && value) { sig = value; break; }
  }
  if (!sig) return null;

  // Reject stale timestamps and timestamps more than 60 seconds in the future.
  const timestampSeconds = Number(timestamp);
  if (!Number.isInteger(timestampSeconds)) return null;
  const ageSeconds = Math.floor(Date.now() / 1000) - timestampSeconds;
  if (ageSeconds > 300 || ageSeconds < -60) return null;

  // Compute HMAC-SHA256
  const signedContent = `${msgId}.${timestamp}.${rawBody}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(signedContent));
  const expectedSig = btoa(String.fromCharCode(...new Uint8Array(sigBuf)));

  // Constant-time comparison
  if (sig.length !== expectedSig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) {
    diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  }
  if (diff !== 0) return null;

  return JSON.parse(rawBody);
}

// Award credits to a user's wallet.
// `checkoutConfigurationId` is the Whop checkout configuration ID — we match
// the Payment record on this (provider_order_id), falling back to user + amount.
function createServiceRoleClient() {
  const supabaseUrl = secrets.get('SUPABASE_URL');
  const serviceRoleKey = secrets.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase service-role configuration is missing');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// All wallet changes, transaction idempotency and checkout reconciliation are
// committed by one service-role-only database transaction.
async function awardCredits(userId, creditCents, paymentId, description, checkoutConfigurationId) {
  return processWhopCreditEvent(createServiceRoleClient(), {
    userId,
    eventType: 'payment.succeeded',
    eventReference: paymentId,
    amountCents: creditCents,
    description,
    checkoutConfigurationId,
    paymentId,
  });
}

async function refundCredits(userId, refundAmountCents, refundId) {
  return processWhopCreditEvent(createServiceRoleClient(), {
    userId,
    eventType: 'refund.created',
    eventReference: `refund_${refundId}`,
    amountCents: refundAmountCents,
    description: `Whop refund — ${refundId}`,
  });
}

export default async function(req) {
  try {
    const rawBody = await req.text();
    const base44 = createClientFromRequest(req);

    // --- Verify signature ---
    const webhookSecret = secrets.get('WHOP_WEBHOOK_SECRET');
    let event;

    if (!webhookSecret) {
      // Fail closed: without the webhook secret we cannot verify the signature,
      // so we must not process the event — otherwise anyone can forge credit grants.
      console.error('[whopWebhook] WHOP_WEBHOOK_SECRET not set — rejecting webhook (fail closed)');
      return Response.json({ error: 'Webhook secret not configured' }, { status: 503 });
    } else {
      event = await verifySignature(rawBody, req.headers, webhookSecret);
      if (!event) {
        return Response.json({ error: 'Invalid signature' }, { status: 401 });
      }
    }

    const { type, data } = event;

    switch (type) {
      case 'payment.succeeded': {
        const metadata = data.metadata || {};
        let userId = metadata.user_id;
        let creditCents = parseInt(metadata.credit_cents || data.plan?.metadata?.credit_cents || '0', 10);
        const paymentId = data.id;

        // Fallback for subscription renewals where metadata may not be passed:
        // look up the user by the customer's email and derive credits from the amount.
        if (!userId || !creditCents) {
          const customerEmail = data.customer?.email || data.customer_email || '';
          const amountCents = data.amount || 0;
          if (customerEmail && amountCents > 0) {
            const userPage = await base44.asServiceRole.entities.User.filter(
              { email: customerEmail },
              { limit: 1 }
            );
            const userRecord = userPage.items?.[0];
            if (userRecord) {
              userId = userRecord.id;
              creditCents = amountCents; // $1 = 1 credit = 100 cents
              console.log('[whopWebhook] metadata fallback used', { paymentId, customerEmail, userId, creditCents });
            }
          }
        }

        if (!userId || !creditCents || !paymentId) {
          console.error('[whopWebhook] Missing metadata for payment.succeeded', { paymentId, metadata, customer: data.customer });
          return Response.json({ error: 'Missing metadata' }, { status: 400 });
        }

        const result = await awardCredits(
          userId,
          creditCents,
          paymentId,
          `Whop top-up — ${creditCents / 100} credits`,
          data.checkout_configuration_id
        );

        console.log('[whopWebhook] payment.succeeded processed', { paymentId, userId, creditCents, result });
        return Response.json({ received: true, type, ...result });
      }

      case 'payment.failed': {
        const paymentId = data.id;
        // createCheckout stores the checkout configuration ID as provider_order_id.
        // Whop includes it on payment events; fall back to the payment ID for older rows.
        const checkoutConfigurationId = data.checkout_configuration_id || data.checkout_configuration?.id;
        const payPage = await base44.asServiceRole.entities.Payment.filter(
          { provider_order_id: checkoutConfigurationId || paymentId },
          { limit: 1 }
        );
        if (payPage.items?.[0]) {
          await base44.asServiceRole.entities.Payment.update(payPage.items[0].id, {
            status: 'failed',
            failure_reason: data.decline_code || 'Payment failed',
          });
        }
        console.log('[whopWebhook] payment.failed', { paymentId });
        return Response.json({ received: true, type });
      }

      case 'refund.created': {
        const metadata = data.metadata || {};
        const userId = metadata.user_id;
        const refundId = data.id;
        const refundAmountCents = data.amount || 0;

        if (userId && refundAmountCents > 0) {
          const result = await refundCredits(userId, refundAmountCents, refundId);
          console.log('[whopWebhook] refund.created', { refundId, userId, result });
          return Response.json({ received: true, type, ...result });
        }
        console.log('[whopWebhook] refund.created without credit metadata', { refundId });
        return Response.json({ received: true, type });
      }

      default:
        // Acknowledge unhandled events so Whop doesn't retry
        console.log('[whopWebhook] unhandled event', type);
        return Response.json({ received: true, type });
    }
  } catch (error) {
    console.error('[whopWebhook] error', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}