import { createClientFromRequest } from 'hudby:supabase-compat';
import { requireMfaForRequest } from '../../shared/mfa.ts';

// Admin-only wallet adjustments. Wallet changes and their transaction record are
// performed together by a row-locking Postgres RPC to avoid shim retry timeouts.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    await requireMfaForRequest(user.id, req);
    if (user.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

    const body = await req.json();

    if (body.action === 'list_users') {
      const users = await base44.asServiceRole.entities.User.list();
      const userList = Array.isArray(users) ? users : (users.items || []);
      const walletPage = await base44.asServiceRole.entities.Wallet.filter({}, { limit: 500 });
      const wallets = walletPage.items || [];
      const balances = new Map();
      for (const wallet of wallets) balances.set(wallet.user_id, wallet.balance || 0);
      return Response.json({
        users: userList.map((item) => ({
          id: item.id,
          email: item.email,
          full_name: item.full_name,
          role: item.role,
          balance: balances.get(item.id) || 0,
        })),
      });
    }

    const { user_id, amount_cents, description } = body;
    if (!user_id) return Response.json({ error: 'user_id is required' }, { status: 400 });
    if (typeof amount_cents !== 'number' || !Number.isFinite(amount_cents) || amount_cents === 0) {
      return Response.json({ error: 'amount_cents must be a non-zero number (cents)' }, { status: 400 });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return Response.json({ error: 'Server wallet adjustment credentials are unavailable.' }, { status: 503 });
    }

    const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/admin_adjust_wallet_credits`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        p_user_id: String(user_id),
        p_amount_cents: amount_cents,
        p_description: typeof description === 'string' ? description.slice(0, 500) : null,
        p_adjusted_by: user.id,
      }),
      signal: AbortSignal.timeout(10000),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok) {
      console.error('[adjustCredits] wallet adjustment RPC failed:', response.status, result?.message || result?.details || 'Unknown database error');
      return Response.json({ error: result?.message || 'The wallet adjustment could not be completed.' }, { status: 500 });
    }
    if (!result?.success) {
      return Response.json({ error: 'The wallet adjustment did not return a confirmed result.' }, { status: 500 });
    }
    return Response.json(result);
  } catch (error) {
    console.error('[adjustCredits] request failed:', error?.message || error);
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    return Response.json({ error: error?.message || 'Credit adjustment failed.', ...(error?.code ? { code: error.code } : {}) }, { status });
  }
}
