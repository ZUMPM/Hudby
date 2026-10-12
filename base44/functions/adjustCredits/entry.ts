import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// ============================================================================
// Admin-only: adjust a user's credit balance
// ============================================================================
// POST { user_id, amount_cents, description? }
//   amount_cents > 0  → add credits
//   amount_cents < 0  → remove credits (clamped at 0)
// Returns { success, user_id, previous_balance, new_balance, adjusted_amount }
// ============================================================================

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

    const body = await req.json();

    // List all users with their wallet balances — admin only (checked above).
    if (body.action === 'list_users') {
      const users = await base44.asServiceRole.entities.User.list();
      const userList = Array.isArray(users) ? users : (users.items || []);
      const walletPage = await base44.asServiceRole.entities.Wallet.filter({}, { limit: 500 });
      const wallets = walletPage.items || [];
      const bal = new Map();
      for (const w of wallets) bal.set(w.user_id, w.balance || 0);
      return Response.json({
        users: userList.map((u) => ({
          id: u.id,
          email: u.email,
          full_name: u.full_name,
          role: u.role,
          balance: bal.get(u.id) || 0,
        })),
      });
    }

    const { user_id, amount_cents, description } = body;

    if (!user_id) return Response.json({ error: 'user_id is required' }, { status: 400 });
    if (typeof amount_cents !== 'number' || amount_cents === 0) {
      return Response.json({ error: 'amount_cents must be a non-zero number (cents)' }, { status: 400 });
    }

    // Find or create the target user's wallet
    const walletPage = await base44.asServiceRole.entities.Wallet.filter(
      { user_id: user_id },
      { limit: 1 }
    );
    let wallet = walletPage.items?.[0];

    if (!wallet) {
      wallet = await base44.asServiceRole.entities.Wallet.create({
        user_id: user_id,
        balance: 0,
        reserved: 0,
        currency: 'USD',
        total_credits: 0,
        total_spent: 0,
      });
    }

    const previousBalance = wallet.balance || 0;

    if (amount_cents > 0) {
      // Atomic add — $inc so a concurrent usage deduction isn't overwritten.
      await base44.asServiceRole.entities.Wallet.updateMany(
        { user_id: user_id },
        { $inc: { balance: amount_cents, total_credits: amount_cents } },
      );
    } else {
      // Debit with a 0 floor (rare, manual — no concurrency expected).
      await base44.asServiceRole.entities.Wallet.update(wallet.id, {
        balance: Math.max(0, previousBalance + amount_cents),
        total_spent: (wallet.total_spent || 0) + Math.min(Math.abs(amount_cents), previousBalance),
      });
    }

    // Compute from the pre-read balance (avoids a stale post-write re-read).
    const newBalance = Math.max(0, previousBalance + amount_cents);
    const actualAdjust = newBalance - previousBalance;

    await base44.asServiceRole.entities.Transaction.create({
      user_id: user_id,
      amount: actualAdjust,
      type: 'manual_adjustment',
      status: 'completed',
      description: description || (amount_cents > 0 ? 'Admin credit adjustment' : 'Admin debit'),
      balance_after: newBalance,
      metadata: { adjusted_by: user.id, target_user: user_id },
    });

    return Response.json({
      success: true,
      user_id,
      previous_balance: previousBalance,
      new_balance: newBalance,
      adjusted_amount: actualAdjust,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}