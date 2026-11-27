import { createClientFromRequest } from 'hudby:supabase-compat';
import { secrets } from 'hudby:runtime';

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

// Idempotency: check if we already processed this payment event
async function isAlreadyProcessed(base44, paymentId) {
  const page = await base44.asServiceRole.entities.Transaction.filter(
    { reference: paymentId },
    { limit: 1 }
  );
  return (page.items?.length || 0) > 0;
}

// Get or create the user's wallet
async function getOrCreateWallet(base44, userId) {
  const page = await base44.asServiceRole.entities.Wallet.filter(
    { user_id: userId },
    { limit: 1 }
  );
  if (page.items?.[0]) return page.items[0];

  // Create wallet with 0 balance
  const wallet = await base44.asServiceRole.entities.Wallet.create({
    user_id: userId,
    balance: 0,
    reserved: 0,
    currency: 'USD',
    total_credits: 0,
    total_spent: 0,
  });
  return wallet;
}

// Award credits to a user's wallet.
// `checkoutConfigurationId` is the Whop checkout configuration ID — we match
// the Payment record on this (provider_order_id), falling back to user + amount.
async function awardCredits(base44, userId, creditCents, paymentId, description, checkoutConfigurationId) {
  // Idempotency check
  if (await isAlreadyProcessed(base44, paymentId)) {
    return { already_processed: true };
  }

  // Ensure the wallet exists, then credit atomically — $inc so a concurrent
  // usage deduction can't be overwritten by this top-up (and vice versa).
  const wallet = await getOrCreateWallet(base44, userId);
  const newBalance = (wallet.balance || 0) + creditCents;
  await base44.asServiceRole.entities.Wallet.updateMany(
    { user_id: userId },
    { $inc: { balance: creditCents, total_credits: creditCents } },
  );

  await base44.asServiceRole.entities.Transaction.create({
    user_id: userId,
    amount: creditCents,
    type: 'top_up',
    status: 'completed',
    description,
    provider: 'whop',
    reference: paymentId,
    balance_after: newBalance,
  });

  // Update the Payment record if it exists — try checkout config ID first
  // (that's what we store in provider_order_id), then fall back to matching
  // by user + amount + pending status.
  const cfgId = checkoutConfigurationId || paymentId;
  let payPage = await base44.asServiceRole.entities.Payment.filter(
    { provider_order_id: cfgId },
    { limit: 1 }
  );
  if (!payPage.items?.[0]) {
    payPage = await base44.asServiceRole.entities.Payment.filter(
      { user_id: userId, amount_cents: creditCents, status: 'pending' },
      { sort: '-created_date', limit: 1 }
    );
  }
  if (payPage.items?.[0]) {
    await base44.asServiceRole.entities.Payment.update(payPage.items[0].id, {
      status: 'succeeded',
      provider_transaction_id: paymentId,
      transaction_id: paymentId,
    });
  }

  return { already_processed: false, new_balance: newBalance };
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
          base44,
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
        const paymentId = data.id;
        const refundAmountCents = data.amount || 0;

        if (userId && refundAmountCents > 0) {
          // Deduct the refunded credits back (if user has enough balance)
          if (await isAlreadyProcessed(base44, `refund_${paymentId}`)) {
            return Response.json({ received: true, type, already_processed: true });
          }
          const wallet = await getOrCreateWallet(base44, userId);
          // Deduct atomically via $inc so a concurrent usage deduction or top-up
          // landing between read and write can't be overwritten by the stale refund value.
          // We cannot cap at the current balance atomically, so we deduct the full refund
          // amount; a negative balance is acceptable and self-corrects on the next top-up.
          const deduct = refundAmountCents;
          await base44.asServiceRole.entities.Wallet.updateMany(
            { user_id: userId },
            { $inc: { balance: -deduct } },
          );
          await base44.asServiceRole.entities.Transaction.create({
            user_id: userId,
            amount: -deduct,
            type: 'refund',
            status: 'completed',
            description: `Whop refund — ${paymentId}`,
            provider: 'whop',
            reference: `refund_${paymentId}`,
            balance_after: (wallet.balance || 0) - deduct,
          });
        }
        console.log('[whopWebhook] refund.created', { paymentId, userId });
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