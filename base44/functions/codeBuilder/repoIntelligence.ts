// Reads files from the user's GitHub repo so the AI edits real code.
// Missing files are represented as null; provider/network failures are never disguised as missing data.
import { gh, fromBase64 } from './github.ts';

export interface FileEntry { path: string; size: number; }

const encodedPath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

// Full recursive file tree from the branch HEAD. A truncated tree is not a trustworthy project index.
export async function getFileTree(token: string, fullName: string, branch: string): Promise<FileEntry[]> {
  const tree = await gh(token, 'GET', `/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  if (tree?.truncated) {
    const err: any = new Error('GitHub returned a truncated repository tree. Hudby stopped rather than planning changes against an incomplete file list. Try again after the repository is available.');
    err.code = 'github_tree_truncated';
    throw err;
  }
  if (!Array.isArray(tree?.tree)) throw new Error('GitHub returned an invalid repository tree. Please retry.');
  return tree.tree
    .filter((entry: any) => entry.type === 'blob')
    .map((entry: any) => ({ path: entry.path, size: entry.size || 0 }));
}

// One file's content, or null only when GitHub explicitly reports that it does not exist.
export async function readFile(token: string, fullName: string, branch: string, path: string): Promise<string | null> {
  try {
    const data = await gh(token, 'GET', `/repos/${fullName}/contents/${encodedPath(path)}?ref=${encodeURIComponent(branch)}`);
    if (Array.isArray(data)) throw new Error(`${path} is a directory, not a file.`);
    if (!data?.content || data.encoding !== 'base64') {
      throw new Error(`GitHub did not return readable content for ${path}. The file may be larger than the Contents API limit.`);
    }
    return fromBase64(data.content);
  } catch (e: any) {
    if (e?.status === 404 || e?.code === 'github_not_found') return null;
    throw e;
  }
}

// Bounded batches reduce bursts, while Promise.all ensures a failed read fails the task visibly.
// We do not silently omit unreadable files from the AI's context.
export async function readFiles(token: string, fullName: string, branch: string, paths: string[]): Promise<{ path: string; content: string }[]> {
  const out: { path: string; content: string }[] = [];
  const unique = [...new Set(paths.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 3) {
    const batch = unique.slice(i, i + 3);
    const results = await Promise.all(batch.map(async (path) => ({
      path,
      content: await readFile(token, fullName, branch, path),
    })));
    for (const result of results) {
      if (result.content !== null) out.push({ path: result.path, content: result.content });
    }
  }
  return out;
}
