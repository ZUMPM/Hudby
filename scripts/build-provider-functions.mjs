import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const esbuildPath = process.env.ESBUILD_MODULE;
if (!esbuildPath) throw new Error("ESBUILD_MODULE must point to the installed esbuild module.");
const { build } = await import(pathToFileURL(resolve(esbuildPath)).href);

const entityMap = {
  Bot: { table: "bots", schema: "public" },
  ApiKey: { table: "api_keys", schema: "public" },
  Wallet: { table: "wallets", schema: "public" },
  BotChat: { table: "bot_chats", schema: "public" },
  BotVote: { table: "bot_votes", schema: "public" },
  Message: { table: "messages", schema: "public" },
  Payment: { table: "payments", schema: "public" },
  Pricing: { table: "pricings", schema: "public" },
  AuditLog: { table: "audit_logs", schema: "public" },
  CodeTask: { table: "code_tasks", schema: "public" },
  OAuthApp: { table: "oauth_apps", schema: "public" },
  ApiRequest: { table: "api_requests", schema: "public" },
  CodeProject: { table: "code_projects", schema: "public" },
  LinkProject: { table: "link_projects", schema: "public" },
  Transaction: { table: "transactions", schema: "public" },
  UsageRecord: { table: "usage_records", schema: "public" },
  Conversation: { table: "conversations", schema: "public" },
  OAuthSession: { table: "oauth_sessions", schema: "public" },
  TopUpProduct: { table: "top_up_products", schema: "public" },
  UserSettings: { table: "user_settingses", schema: "public" },
  AffiliateLink: { table: "affiliate_links", schema: "public" },
  KnowledgeFile: { table: "knowledge_files", schema: "public" },
  ProviderAudit: { table: "provider_audits", schema: "public" },
  AffiliateClick: { table: "affiliate_clicks", schema: "public" },
  RateLimitState: { table: "rate_limit_states", schema: "public" },
  AffiliateConfig: { table: "affiliate_configs", schema: "public" },
  AffiliateSignup: { table: "affiliate_signups", schema: "public" },
  PlatformSettings: { table: "platform_settingses", schema: "public" },
  ConnectorConnection: { table: "connector_connections", schema: "public" },
  ConnectorCredentials: { table: "connector_credentialses", schema: "public" },
};
const integrations = {
  // Preserve existing Supabase Storage buckets while disabling retired Staticbot AI relays.
  defaultBucket: "public_base44_assets",
  privateBucket: "public_base44_assets_private",
};

const compatVirtual = "hudby:supabase-compat";
const runtimeVirtual = "hudby:runtime";
const functions = [
  "adjustCredits", "affiliatePortal", "botVote", "createCheckout",
  "deepseekChat", "adminAction", "apiChat", "messages", "v1", "botDirectory",
  "mcpConnect", "mcpCallback", "mcpAdmin", "mcpManage", "translateUi", "whopWebhook",
];

function wrapper(name) {
  return `
import handler from "../base44/functions/${name}/entry.ts";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const response = await handler(req);
    if (!(response instanceof Response) || response.status === 101) return response;
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(CORS)) if (!headers.has(key)) headers.set(key, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch (error) {
    console.error("[${name}] Unhandled function error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500, headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
`;
}

for (const name of functions) {
  await mkdir(resolve(root, "supabase/functions", name), { recursive: true });
  await writeFile(
    resolve(root, "supabase/functions", name, "deno.json"),
    JSON.stringify({ imports: { "@supabase/supabase-js": "npm:@supabase/supabase-js@2.118.0" } }, null, 2),
  );
  await build({
    absWorkingDir: root,
    stdin: {
      contents: wrapper(name),
      resolveDir: resolve(root, "scripts"),
      sourcefile: `scripts/${name}-runtime.ts`,
    },
    outfile: `supabase/functions/${name}/index.ts`,
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    external: ["npm:*", "https://*"],
    legalComments: "none",
    sourcemap: false,
    plugins: [{
      name: "hudby-supabase-compatibility",
      setup(build) {
        build.onResolve({ filter: /^hudby:supabase-compat$/ }, () => ({ path: compatVirtual, namespace: "hudby-virtual" }));
        build.onResolve({ filter: /^hudby:runtime$/ }, () => ({ path: runtimeVirtual, namespace: "hudby-virtual" }));
        build.onLoad({ filter: /.*/, namespace: "hudby-virtual" }, (args) => {
          if (args.path === runtimeVirtual) return {
            loader: "js",
            contents: 'export const secrets = { get: (name) => Deno.env.get(name) };',
          };
          if (args.path === compatVirtual) return {
            loader: "js",
            contents: `
              import { createClient as createSupabase } from "npm:@supabase/supabase-js@2";
              import { createClient as createShim } from "npm:@staticbot/base44-supabase-shim";
              const config = ${JSON.stringify({ schemaPrefix: "public", entityMap, integrations })};
              export function createClientFromRequest(req) {
                const supabaseUrl = Deno.env.get("SUPABASE_URL");
                const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
                const client = createSupabase(supabaseUrl, supabaseAnonKey, {
                  global: { headers: { Authorization: req?.headers?.get?.("Authorization") ?? "" } }
                });
                return createShim({
                  supabaseUrl, supabaseAnonKey,
                  supabaseServiceRoleKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
                  schemaPrefix: config.schemaPrefix, entityMap: config.entityMap,
                  integrations: config.integrations, client
                });
              }
            `,
          };
          throw new Error("Unexpected virtual compatibility module: " + args.path);
        });
      },
    }],
    banner: { js: `// Generated from base44/functions/${name}/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.\n` },
    logLevel: "info",
  });
  console.log(`Generated supabase/functions/${name}/index.ts`);
}
