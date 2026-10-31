import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";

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
  invokeLlmFunction: "staticbot-llm-relay",
  extractDataFunction: "staticbot-llm-relay",
  generateImageFunction: "staticbot-image-relay",
  defaultBucket: "public_base44_assets",
  privateBucket: "public_base44_assets_private",
  signFileFunction: "staticbot-file-signer",
};

const sdkVirtual = "hudby:base44-sdk";
const runtimeVirtual = "hudby:base44-runtime";

await mkdir(resolve(root, "supabase/functions/codeBuilder"), { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ["scripts/codebuilder-runtime.ts"],
  outfile: "supabase/functions/codeBuilder/index.ts",
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  external: ["npm:*", "https://*"],
  legalComments: "none",
  sourcemap: false,
  plugins: [{
    name: "staticbot-base44-compatibility",
    setup(build) {
      build.onResolve({ filter: /^npm:@base44\\/sdk@/ }, () => ({
        path: sdkVirtual, namespace: "hudby-virtual",
      }));
      build.onLoad({ filter: /.*/, namespace: "hudby-virtual" }, (args) => {
        if (args.path === sdkVirtual) return {
          loader: "js",
          contents: `
            import { createClient as createSupabase } from "https://esm.sh/@supabase/supabase-js@2";
            import { createClient as createShim } from "npm:@staticbot/base44-supabase-shim";
            const config = ${JSON.stringify({ schemaPrefix: "public", entityMap, integrations })};
            export function createClientFromRequest(req) {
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
          `,
        };
        throw new Error("Unexpected virtual Base44 module: " + args.path);
      });
      build.onResolve({ filter: /^base44:runtime$/ }, () => ({
        path: runtimeVirtual, namespace: "hudby-virtual",
      }));
      build.onLoad({ filter: /.*/, namespace: "hudby-virtual" }, (args) => {
        if (args.path === runtimeVirtual) return {
          loader: "js",
          contents: 'export const secrets = { get: (name) => Deno.env.get(name) };',
        };
        throw new Error("Unexpected virtual runtime module: " + args.path);
      });
    },
  }],
  banner: {
    js: "// Generated from base44/functions/codeBuilder/entry.ts by scripts/build-codebuilder.mjs. Do not edit by hand.",
  },
  logLevel: "info",
});
console.log("Generated supabase/functions/codeBuilder/index.ts from the current Base44 source.");
