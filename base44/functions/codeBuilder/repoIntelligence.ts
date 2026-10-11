// Reads files from the user's GitHub repo so the AI edits real code.
import { gh, fromBase64 } from './github.ts';

export interface FileEntry { path: string; size: number; }

// Full recursive file tree from the branch HEAD.
export async function getFileTree(token: string, fullName: string, branch: string): Promise<FileEntry[]> {
  try {
    const tree = await gh(token, 'GET', `/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    return (tree?.tree || []).filter((t: any) => t.type === 'blob').map((t: any) => ({ path: t.path, size: t.size || 0 }));
  } catch { return []; }
}

// One file's content, or null when it doesn't exist yet.
export async function readFile(token: string, fullName: string, branch: string, path: string): Promise<string | null> {
  try {
    const data = await gh(token, 'GET', `/repos/${fullName}/contents/${encodeURIComponent(path)}?ref=${encodeURIComponent(branch)}`);
    return data?.content ? fromBase64(data.content) : null;
  } catch { return null; }
}

// Several files, a few at a time to stay under GitHub's rate limits.
export async function readFiles(token: string, fullName: string, branch: string, paths: string[]): Promise<{ path: string; content: string }[]> {
  const out: { path: string; content: string }[] = [];
  for (let i = 0; i < paths.length; i += 6) {
    const batch = paths.slice(i, i + 6);
    const results = await Promise.allSettled(batch.map((p) => readFile(token, fullName, branch, p)));
    results.forEach((r, j) => {
      if (r.status === 'fulfilled' && r.value) out.push({ path: batch[j], content: r.value });
    });
  }
  return out;
}