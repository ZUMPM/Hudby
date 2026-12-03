import { Github, Triangle } from "lucide-react";
import CommitHistoryDropdown from "./CommitHistoryDropdown";
import HostingSwitcher from "./HostingSwitcher";

// Project-level controls that live in the main top bar so they're always
// accessible — even when the preview iframe hasn't loaded or the build failed.
// GitHub icon links to the repo; History restores earlier commits; HostingSwitcher changes provider.
export default function CodeProjectToolbar({ project, connections, onRevert, onRefresh, busy, supabaseControl, githubControl }) {
  if (!project) return null;

  return (
    <div className="flex items-center gap-2">
      {project.repo_full_name && project.hosting_provider !== "local" && project.source_settings?.__execution_mode !== "local" && <HostingSwitcher project={project} connections={connections} onSwitched={onRefresh} onConnected={onRefresh} />}
      {supabaseControl}
      {githubControl}
      {project.repo_full_name && (
        <a
          href={`https://vercel.com/new?repository-url=${encodeURIComponent(`https://github.com/${project.repo_full_name}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium hudby-text transition-colors hover:opacity-80"
          title={`Import ${project.repo_full_name} into your Vercel account. The repository is preselected; Vercel deploys future GitHub pushes automatically.`}
          aria-label={`Connect ${project.repo_full_name} to your Vercel account`}
        >
          <Triangle size={13} />
          <span className="hidden sm:inline">Connect Vercel</span>
        </a>
      )}
      {project.repo_full_name && <CommitHistoryDropdown project={project} onRevert={onRevert} busy={busy} />}
      {project.repo_full_name && <a
        href={project.repo_url || `https://github.com/${project.repo_full_name}`}
        target="_blank"
        rel="noopener noreferrer"
        className="hudby-surface-2 hudby-border flex items-center justify-center rounded-lg border px-2.5 py-1.5 transition-colors hover:opacity-80"
        title={`Open ${project.repo_full_name} on GitHub`}
      >
        <Github size={14} className="hudby-text" />
      </a>}
    </div>
  );
}