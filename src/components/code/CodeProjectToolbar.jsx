import { Triangle } from "lucide-react";

// The workspace stays local-first. These are the only optional external
// integrations exposed in the project toolbar.
export default function CodeProjectToolbar({ project, supabaseControl, githubControl }) {
  if (!project) return null;

  const integrationConfig = project.integration_config || {};
  const activeConnectorIds = Array.isArray(project.active_connectors)
    ? project.active_connectors
    : [];
  const productionSupabase = activeConnectorIds
    .map((id) => integrationConfig[id])
    .find((item) =>
      item?.provider_id === "supabase" &&
      /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(item?.production_project_url || "")) &&
      Boolean(item?.production_publishable_key)
    );
  const vercelUrl = project.repo_full_name
    ? (() => {
        const url = new URL("https://vercel.com/new/clone");
        url.searchParams.set(
          "repository-url",
          `https://github.com/${project.repo_full_name}`,
        );
        if (productionSupabase) {
          url.searchParams.set(
            "env",
            "VITE_SUPABASE_URL,VITE_SUPABASE_PUBLISHABLE_KEY",
          );
          url.searchParams.set(
            "envDescription",
            "Enter the production Supabase publishable key from Supabase API settings. The production URL is prefilled; never use development credentials.",
          );
          url.searchParams.set(
            "envDefaults",
            JSON.stringify({
              VITE_SUPABASE_URL: productionSupabase.production_project_url,
            }),
          );
        }
        return url.toString();
      })()
    : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {githubControl}
      {vercelUrl ? (
        <a
          href={vercelUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium hudby-text transition-colors hover:opacity-80"
          title={productionSupabase
            ? `Import ${project.repo_full_name} into your own Vercel account. Vercel deploys future GitHub pushes automatically and will ask for the production Supabase publishable key.`
            : `Import ${project.repo_full_name} into your own Vercel account. Vercel deploys future GitHub pushes automatically.`}
          aria-label={`Connect ${project.repo_full_name} to your Vercel account`}
        >
          <Triangle size={13} />
          <span>Connect Vercel</span>
        </a>
      ) : (
        <button
          type="button"
          disabled
          className="hudby-surface-2 hudby-border flex cursor-not-allowed items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium hudby-muted opacity-55"
          title="Push this workspace to GitHub first; then connect that repository to your Vercel account."
          aria-label="Connect Vercel after pushing to GitHub"
        >
          <Triangle size={13} />
          <span>Connect Vercel</span>
        </button>
      )}
      {supabaseControl}
    </div>
  );
}
