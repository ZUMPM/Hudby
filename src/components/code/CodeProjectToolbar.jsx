// Keep the local workspace toolbar deliberately simple: one optional GitHub push.
export default function CodeProjectToolbar({ project, githubControl }) {
  if (!project) return null;
  return <div className="flex flex-wrap items-center gap-2">{githubControl}</div>;
}
