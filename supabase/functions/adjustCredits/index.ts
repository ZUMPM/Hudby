import { createClient as createSupabase } from "npm:@supabase/supabase-js@2.118.0";
import { createClient as createShim } from "npm:@staticbot/base44-supabase-shim";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};
const config = { schemaPrefix: "public", entityMap: { Wallet: { table: "wallets", schema: "public" } } };
function createClientFromRequest(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const client = createSupabase(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  return createShim({
    supabaseUrl, supabaseAnonKey,
    supabaseServiceRoleKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
    schemaPrefix: config.schemaPrefix, entityMap: config.entityMap, client,
  });
}
async function handle(req: Request) {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Admin access required" }, { status: 403 });
  const body = await req.json();
  if (body.action === "list_users") {
    const users = await base44.asServiceRole.entities.User.list();
    const userList = Array.isArray(users) ? users : users.items || [];
    const walletPage = await base44.asServiceRole.entities.Wallet.filter({}, { limit: 500 });
    const balances = new Map();
    for (const wallet of walletPage.items || []) balances.set(wallet.user_id, wallet.balance || 0);
    return Response.json({ users: userList.map((item) => ({
      id: item.id, email: item.email, full_name: item.full_name,
      role: item.role, balance: balances.get(item.id) || 0,
    })) });
  }
  const { user_id, amount_cents, description } = body;
  if (!user_id) return Response.json({ error: "user_id is required" }, { status: 400 });
  if (typeof amount_cents !== "number" || !Number.isFinite(amount_cents) || amount_cents === 0) {
    return Response.json({ error: "amount_cents must be a non-zero number (cents)" }, { status: 400 });
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return Response.json({ error: "Server wallet adjustment credentials are unavailable." }, { status: 503 });
  const root = supabaseUrl.endsWith("/") ? supabaseUrl.slice(0, -1) : supabaseUrl;
  const rpcResponse = await fetch(root + "/rest/v1/rpc/admin_adjust_wallet_credits", {
    method: "POST",
    headers: {
      apikey: serviceRoleKey, Authorization: "Bearer " + serviceRoleKey,
      "Content-Type": "application/json", Accept: "application/json",
    },
    body: JSON.stringify({
      p_user_id: String(user_id), p_amount_cents: amount_cents,
      p_description: typeof description === "string" ? description.slice(0, 500) : null,
      p_adjusted_by: user.id,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const result = await rpcResponse.json().catch(() => null);
  if (!rpcResponse.ok) {
    console.error("[adjustCredits] RPC failed:", rpcResponse.status, result?.message || result?.details || "Unknown database error");
    return Response.json({ error: result?.message || "The wallet adjustment could not be completed." }, { status: 500 });
  }
  if (!result?.success) return Response.json({ error: "The wallet adjustment did not return a confirmed result." }, { status: 500 });
  return Response.json(result);
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const response = await handle(req);
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(CORS)) if (!headers.has(key)) headers.set(key, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch (error) {
    console.error("[adjustCredits] request failed:", error?.message || error);
    return Response.json({ error: error?.message || "Credit adjustment failed." }, { status: 500, headers: CORS });
  }
});
