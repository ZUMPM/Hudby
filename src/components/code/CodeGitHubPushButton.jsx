import { useState } from "react";
import { Loader2, UploadCloud } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { saveCodeProjectFiles } from "@/lib/codeProjectFiles";
function unwrap(response) {
  const data = response?.data ?? response;
  if (response?.error) throw new Error(response.error.message || String(response.error));
  if (data?.error) throw new Error(data.error);
  return data;
}
export default function CodeGitHubPushButton({ project, files = [], disabled = false, onPushed }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const push = async () => {
    if (!project?.id || busy || disabled) return;
    setBusy(true); setError("");
    try {
      await saveCodeProjectFiles(base44.entities, project, files);
      await base44.entities.CodeProject.update(project.id, { code_files: files });
      const created = unwrap(await base44.functions.invoke("codeBuilder", { action: "create_repo", project_id: project.id }));
      const current = await base44.entities.CodeProject.get(project.id);
      const listing = unwrap(await base44.functions.invoke("codeFileManager", { action: "list_files", project_id: project.id }));
      let head = listing.branch_head_sha;
      const existing = new Map((listing.files || []).map((file) => [file.path, file]));
      const safeFiles = (files || []).filter((file) => {
        const path = String(file.path || "");
        return path && !/(^|\/)(?:node_modules|\.git|dist|build|\.next|secrets?|credentials?)(?:\/|$)/i.test(path) &&
          !/(^|\/)\.env(?:\.|$)/i.test(path) && !/(^|\/)[^/]*(?:secret|credential|private-key)[^/]*$/i.test(path);
      });
      for (let offset = 0; offset < safeFiles.length; offset += 25) {
        const batch = safeFiles.slice(offset, offset + 25).map((file) => {
          const currentFile = existing.get(file.path);
          return { path: file.path, content: String(file.content ?? ""), action: currentFile ? "modify" : "create", ...(currentFile ? { sha: currentFile.sha } : {}) };
        });
        const saved = unwrap(await base44.functions.invoke("codeFileManager", { action: "save_files", project_id: project.id, branch_head_sha: head, files: batch }));
        head = saved.branch_head_sha || saved.commit_sha || head;
        for (const savedFile of saved.files || []) if (savedFile.action !== "delete") existing.set(savedFile.path, { path: savedFile.path, sha: savedFile.sha });
      }
      const refreshed = await base44.entities.CodeProject.get(project.id).catch(() => current);
      onPushed?.({ ...current, ...refreshed, repo_full_name: refreshed?.repo_full_name || created.repo_full_name, repo_url: refreshed?.repo_url || created.repo_url });
    } catch (err) {
      setError(err?.message || "Could not push this project to GitHub.");
    } finally { setBusy(false); }
  };
  return (
    <div className="relative shrink-0">
      <button type="button" onClick={push} disabled={disabled || busy || !project?.id} title="Create or update a private GitHub repository with this project's files" className="hudby-glass-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-[11.5px] disabled:opacity-40">
        {busy ? <Loader2 size={13} className="animate-spin" /> : <UploadCloud size={13} />}{busy ? "Pushing..." : "Push to GitHub"}
      </button>
      {error && <div role="alert" className="absolute right-0 top-full z-[110] mt-2 w-[280px] rounded-lg border border-red-400/20 bg-[#17131a] p-2.5 text-[10.5px] text-red-200 shadow-xl">{error}</div>}
    </div>
  );
}
