type ProjectIntegrationProject = {
  title?: unknown;
  active_connectors?: unknown;
  integration_config?: unknown;
};

function safeText(value: unknown, max = 240): string {
  return String(value ?? "").trim().slice(0, max);
}

function integrationConfig(
  project: ProjectIntegrationProject,
): Record<string, Record<string, unknown>> {
  const raw = project.integration_config;
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? raw as Record<string, Record<string, unknown>>
    : {};
}

function selectedSupabaseIds(
  project: ProjectIntegrationProject,
  connectorIds?: string[] | null,
): string[] {
  const config = integrationConfig(project);
  const saved = Array.isArray(project.active_connectors)
    ? project.active_connectors
    : [];
  const source = Array.isArray(connectorIds) && connectorIds.length
    ? connectorIds
    : saved;
  return [
    ...new Set(
      source.filter((id): id is string =>
        typeof id === "string" && config[id]?.provider_id === "supabase"
      ),
    ),
  ];
}

function isPublicPublishableKey(value: string): boolean {
  if (/^sb_publishable_[a-z0-9_-]{12,}$/i.test(value)) return true;
  const parts = value.split(".");
  if (parts.length !== 3 || !parts[0].startsWith("eyJ")) return false;
  try {
    const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(
      atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")),
    );
    return payload?.role === "anon";
  } catch {
    return false;
  }
}

export function buildProjectIntegrationContext(
  project: ProjectIntegrationProject,
  connectorIds?: string[] | null,
): string {
  const config = integrationConfig(project);
  const ids = selectedSupabaseIds(project, connectorIds);
  if (!ids.length) return "";

  return ids.map((id) => {
    const item = config[id] || {};
    const status = safeText(item.resource_status, 40);
    const resourceId = safeText(item.resource_id, 80);
    const resourceName = safeText(
      item.resource_name || project.title || "App",
      120,
    );
    if (status !== "ready" || !/^[a-z0-9]{10,40}$/i.test(resourceId)) {
      return "- Supabase: this app's development project is not ready yet. Do not use account-wide tools or guess a project reference. Ask the user to finish Supabase setup in the App Builder before creating database/auth/storage code.";
    }

    const developmentUrl = safeText(item.resource_project_url, 500);
    const developmentKey = safeText(item.resource_publishable_key, 500);
    const validDevelopmentUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(
      developmentUrl,
    );
    const validDevelopmentKey = isPublicPublishableKey(developmentKey);
    const productionUrl = safeText(item.production_project_url, 500);
    const productionKey = safeText(item.production_publishable_key, 500);
    const validProductionUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(
      productionUrl,
    );
    const validProductionKey = isPublicPublishableKey(productionKey);
    const developmentRuntime = validDevelopmentUrl && validDevelopmentKey
      ? "HUDBY injects this development project's public URL and publishable key into the private browser preview as VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (also available as VITE_SUPABASE_ANON_KEY for compatibility). Read them through import.meta.env; use VITE_SUPABASE_PUBLISHABLE_KEY || VITE_SUPABASE_ANON_KEY for the key. Never hardcode them or create .env/.env.local files."
      : "The Supabase development project is ready, but its public preview settings are not synchronized yet. The browser preview expects VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, and the VITE_SUPABASE_ANON_KEY compatibility alias. Do not guess credentials or hardcode keys; ask the user to retry the Supabase connection.";
    const productionRuntime = validProductionUrl && validProductionKey
      ? "Production Supabase is configured separately. Use import.meta.env.VITE_SUPABASE_URL and (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) in source code; the Vercel import flow requests the separate production URL and publishable key. Never embed either project's credentials in source or expose production values in preview."
      : "No production project is configured yet. Use the MCP-connected development project for preview/testing only; do not handle real customer data.";

    return [
      "- Supabase: use the verified development/testing project " +
      resourceName + " (project_ref: " + resourceId + ").",
      "This MCP-connected project is strictly for development/testing; never query or write real customer/production data, and never call it production-ready.",
      "Use only the project-scoped MCP endpoint https://mcp.supabase.com/mcp?project_ref=" +
      resourceId +
      "&features=docs,database,debugging,development,functions,storage. Do not use account-wide tools for app implementation.",
      "Use Supabase publishable keys (sb_publishable_) or legacy anon keys only in browser code; never use service_role or sb_secret keys. For Storage, create explicit storage.objects RLS policies per bucket and operation; uploads/upserts need matching INSERT, SELECT and UPDATE privileges/policies. Pin @supabase/supabase-js v2 and commit the package lockfile.",
      "Before implementing Supabase-specific features, use the official Supabase search_docs/documentation reader for the relevant current Auth, Postgres/RLS, Storage, migrations, Edge Functions, and secrets guidance. Use the verified VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY environment variables for the development preview. Do not call account-wide tools, write .env files, or hardcode development or production keys. Use @supabase/supabase-js v2 for client-side Auth, Data API, Storage and Realtime.",
      "Keep the visitor-facing app client-side by default; use Supabase Edge Functions only for operations requiring server-side secrets or elevated privileges. Edge Functions must validate the caller JWT/user authorization for user-scoped operations, apply input validation and rate limits, use CORS deliberately, and never trust client-supplied user IDs as authorization. Read secrets only from Deno.env on the server.",
      "Supabase changed Data API exposure defaults: do not assume a newly created public table is automatically reachable through PostgREST. Verify the public schema is exposed in Project Settings → Data API; if not, tell the user what setting must be enabled. Explicitly GRANT only the needed schema/table privileges to anon and/or authenticated roles, then enable RLS and add matching policies. For every exposed table, enable RLS and set least-privilege GRANTs as well as policies; policies do not revoke broad default grants. Write operation-specific ownership-aware policies. UPDATE policies need both USING and WITH CHECK. Never use TO authenticated alone, auth.role(), or user-editable user_metadata for authorization; use auth.uid() ownership predicates and trusted app_metadata/custom claims where role claims are required. Views must use security_invoker=true (Postgres 15+) or be kept unexposed/revoked. Avoid SECURITY DEFINER unless strictly necessary; if used, keep it in a non-exposed schema, check auth.uid() explicitly, and run security advisors.",
      "Keep SQL migrations in the repository and preserve migration history; use apply_migration for development changes. Deploy Supabase Edge Functions with deploy_edge_function only after explicit user approval. Never ask for, accept, pass, or log secret values in chat or MCP arguments. Use Supabase Dashboard URL elicitation for secret entry only if the MCP client supports it; otherwise direct the user to Project Settings → Edge Function Secrets in the Supabase Dashboard.",
      "Never put a service-role/secret key, database password, OAuth token, or connection string in client code.",
      developmentRuntime,
      productionRuntime,
      "Do not call MCP from browser code.",
    ].join(" ");
  }).join("\n");
}

export function validateProjectIntegrationFiles(
  files: { path: string; content: string }[],
  project: ProjectIntegrationProject,
  connectorIds?: string[] | null,
): { valid: boolean; message: string; invalidPaths: string[] } {
  const ids = selectedSupabaseIds(project, connectorIds);
  const config = integrationConfig(project);
  const hasReadySupabase = ids.some((id) =>
    config[id]?.resource_status === "ready" &&
    /^[a-z0-9]{10,40}$/i.test(String(config[id]?.resource_id || ""))
  );
  if (!hasReadySupabase) {
    return {
      valid: true,
      message: "No ready Supabase development project to validate.",
      invalidPaths: [],
    };
  }

  const invalidPaths: string[] = [];
  const frontendPath = /^(src|app|pages|public)\//i;
  const sourceFile = /\.(?:[cm]?[jt]sx?|html)$/i;
  const secretPatterns = [
    /sb_secret_[a-z0-9_-]{12,}/i,
    /SUPABASE_SERVICE_ROLE_KEY/i,
    /SUPABASE_ACCESS_TOKEN/i,
    /postgres(?:ql)?:\/\/[^\s"']+/i,
    /service_role\s*[:=]\s*["'][^"']{16,}["']/i,
  ];
  const containsServiceRoleJwt = (source: string) => {
    const tokens = source.match(
      /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    ) || [];
    return tokens.some((token) => {
      try {
        const encoded = token.split(".")[1].replace(/-/g, "+").replace(
          /_/g,
          "/",
        );
        const payload = JSON.parse(
          atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")),
        );
        return payload?.role === "service_role";
      } catch {
        return false;
      }
    });
  };
  for (const file of files || []) {
    if (!frontendPath.test(file.path) || !sourceFile.test(file.path)) continue;
    const source = String(file.content || "");
    if (
      secretPatterns.some((pattern) => pattern.test(source)) ||
      containsServiceRoleJwt(source)
    ) invalidPaths.push(file.path);
  }
  if (!invalidPaths.length) {
    return {
      valid: true,
      message:
        "Generated browser files contain no Supabase secret credentials.",
      invalidPaths: [],
    };
  }
  return {
    valid: false,
    message:
      "Browser code must never contain Supabase secret/service-role credentials, personal access tokens, or database connection strings. Move privileged work into a Supabase Edge Function and read secrets from server-side environment variables. Offending files: " +
      invalidPaths.join(", "),
    invalidPaths,
  };
}
