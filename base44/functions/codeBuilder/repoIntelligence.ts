// Repository Intelligence — reads and searches GitHub repos, builds a structured architecture map.
// This is the "understanding" layer: before the AI writes any code, it inspects what already exists.
import { gh, fromBase64 } from './github.ts';

const TEXT_EXT = /\.(html?|css|js|jsx|ts|tsx|mjs|cjs|json|md|txt|svg|toml|ya?ml|xml|env|config|sh)$/i;
const KEY_FILES = /^(package\.json|tsconfig\.json|vite\.config\.[jt]s?|next\.config\.[jt]s?|nuxt\.config\.[jt]s?|svelte\.config\.[jt]s?|astro\.config\.[jt]s?|tailwind\.config\.[jt]s?|postcss\.config\.[jt]s?|netlify\.toml|vercel\.json|\.env\.example|README\.md|readme\.md|index\.html|src\/main\.[jt]sx?|src\/App\.[jt]sx?|src\/index\.[jt]sx?|app\/layout\.[jt]sx?|app\/page\.[jt]sx?|pages\/index\.[jt]sx?)$/i;

export interface FileEntry { path: string; size: number; type: string; }

// Full recursive file tree from the branch HEAD.
export async function getFileTree(token: string, fullName: string, branch: string): Promise<FileEntry[]> {
  try {
    const tree = await gh(token, 'GET', `/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    return (tree?.tree || [])
      .filter((t: any) => t.type === 'blob')
      .map((t: any) => ({ path: t.path, size: t.size || 0, type: t.type }));
  } catch { return []; }
}

// Read a single file's content from the repo.
export async function readFile(token: string, fullName: string, branch: string, path: string): Promise<string | null> {
  try {
    const data = await gh(token, 'GET', `/repos/${fullName}/contents/${encodeURIComponent(path)}?ref=${encodeURIComponent(branch)}`);
    if (data?.content) return fromBase64(data.content);
    if (data?.encoding === 'base64' && data?.content) return fromBase64(data.content);
    return null;
  } catch { return null; }
}

// Read multiple files in parallel (batched to avoid rate limits).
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

// GitHub code search across the repository.
export async function searchCode(token: string, fullName: string, query: string): Promise<{ path: string; text: string }[]> {
  try {
    const q = encodeURIComponent(`${query} repo:${fullName}`);
    const data = await gh(token, 'GET', `/search/code?q=${q}&per_page=20`);
    return (data?.items || []).map((item: any) => ({ path: item.path, text: item.name }));
  } catch { return []; }
}

// Get the current HEAD commit SHA for the branch.
export async function getHeadSha(token: string, fullName: string, branch: string): Promise<string | null> {
  try {
    const ref = await gh(token, 'GET', `/repos/${fullName}/git/ref/heads/${encodeURIComponent(branch)}`);
    return ref?.object?.sha || null;
  } catch { return null; }
}

// Determine which files to read for architecture analysis.
// Prioritizes: config files, entry points, routing, then a sample of source files.
export function selectFilesForInspection(tree: FileEntry[]): string[] {
  const key: string[] = [];
  const source: string[] = [];
  for (const f of tree) {
    if (KEY_FILES.test(f.path)) key.push(f.path);
    else if (TEXT_EXT.test(f.path) && f.size > 0 && f.size < 50000 && !/^node_modules\//.test(f.path) && !/^\.git\//.test(f.path)) {
      source.push(f.path);
    }
  }
  // Always read key files; sample up to 20 source files (prefer smaller, config-adjacent files).
  const sampledSource = source.sort((a, b) => a.length - b.length).slice(0, 20);
  return [...new Set([...key, ...sampledSource])].slice(0, 30);
}

// Build a compact file index (path + size) for change detection.
export function buildFileIndex(tree: FileEntry[]): { path: string; size: number }[] {
  return tree.map((f) => ({ path: f.path, size: f.size }));
}

// Detect whether the file index has changed since the last inspection.
export function fileIndexChanged(current: { path: string; size: number }[], previous: { path: string; size: number }[]): boolean {
  if (!previous?.length) return true;
  if (current.length !== previous.length) return true;
  const prevMap = new Map(previous.map((f) => [f.path, f.size]));
  for (const f of current) {
    if (prevMap.get(f.path) !== f.size) return true;
  }
  return false;
}