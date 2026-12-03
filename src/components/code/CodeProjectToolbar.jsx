import { Triangle } from "lucide-react";

// The workspace stays local-first. These are the only optional external
// integrations exposed in the project toolbar.
export default function CodeProjectToolbar({ project, supabaseControl, githubControl }) {
  if (!project) return null;

  const vercelUrl = project.repo_full_name
    ? `https://vercel.com/new?repository-url=${encodeURIComponent(`https://github.com/${project.repo_full_name}`)}`
    : null;

  return (
    <div className="flex items-center gap-2">
      {supabaseControl}
      {githubControl}
      {vercelUrl ? (
        <a
          href={vercelUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium hudby-text transition-colors hover:opacity-80"
          title={`Import ${project.repo_full_name} into your own Vercel account. Vercel deploys future GitHub pushes automatically.`}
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
    </div>
  );
}
