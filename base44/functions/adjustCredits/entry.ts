import { createClientFromRequest } from 'hudby:supabase-compat';
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { requireMfaForRequest } from '../../shared/mfa.ts';

// Admin-only wallet adjustments. Wallet changes and their transaction record are
// performed together by a row-locking Postgres RPC to avoid shim retry timeouts.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    await requireMfaForRequest(user.id, req);

    const body = await req.json();
    const { user_id, amount_cents, description } = body;
    if (typeof user_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user_id)) {
      return Response.json({ error: 'A valid user_id is required.' }, { status: 400 });
    }
    if (typeof amount_cents !== 'number' || !Number.isSafeInteger(amount_cents) || amount_cents === 0) {
      return Response.json({ error: 'amount_cents must be a non-zero whole number of cents.' }, { status: 400 });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      return Response.json({ error: 'Server wallet adjustment credentials are unavailable.' }, { status: 503 });
    }

    // Enforce account eligibility on the server. UI disabled states are only a
    // convenience and must never be the authorization boundary for wallet changes.
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // The JWT can outlive an administrator demotion. Verify the current
    // server-controlled role before allowing any wallet mutation.
    const { data: liveAdmin, error: liveAdminError } = await adminClient.auth.admin.getUserById(user.id);
    if (liveAdminError) throw liveAdminError;
    if (liveAdmin?.user?.app_metadata?.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const [{ data: authResult, error: authError }, { data: profile, error: profileError }] = await Promise.all([
      adminClient.auth.admin.getUserById(user_id),
      adminClient.schema('core').from('users').select('id,deleted').eq('id', user_id).maybeSingle(),
    ]);
    if (authError && authError.status !== 404 && authError.code !== 'user_not_found') throw authError;
    if (profileError) throw profileError;
    if (!authResult?.user || !profile) {
      return Response.json({ error: 'The requested account could not be found.' }, { status: 404 });
    }
    if (authResult.user.app_metadata?.deleted === true || profile.deleted === true) {
      return Response.json({ error: 'Credits cannot be adjusted for a deleted account.' }, { status: 409 });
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
        p_user_id: user_id,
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
