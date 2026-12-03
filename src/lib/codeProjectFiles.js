const MAX_CODE_FILE_BYTES = 2 * 1024 * 1024;
const RESERVED_DIRECTORY = /(^|\/)(?:\.git|node_modules|dist|build|\.next|\.hudby|\.vercel|\.cache|\.turbo)(\/|$)/i;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const PRIVATE_KEY_FILE = /(^|\/)(?:id_rsa|id_ed25519|[^/]+\.(?:pem|key))$/i;
const ENV_FILE = /(^|\/)\.env(?:$|\.)/i;
const PRIVATE_CONFIG_FILE = /(^|\/)(?:\.npmrc|\.yarnrc(?:\.yml)?|\.pypirc|\.netrc|auth\.json|credentials\.json|\.dockerconfigjson)$/i;

const saveQueues = new Map();

export function isMissingCodeProjectFilesTable(error) {
  const code = String(error?.code || error?.status || "");
  const message = String(error?.message || error?.details || "");
  return code === "42P01" || code === "PGRST205" ||
    /(?:relation|table).{0,100}code_project_files.{0,80}(?:does not exist|not found)/i.test(message) ||
    /could not find the table.{0,100}code_project_files/i.test(message);
}

// Merge a single validated AI checkpoint into the durable workspace snapshot.
// Generated paths replace prior contents; untouched user files are preserved.
export function mergeCodeProjectCheckpointFiles(existingFiles, checkpointFiles) {
  const merged = new Map(normalizeCodeProjectFiles(Array.isArray(existingFiles) ? existingFiles : []).map((file) => [file.path, file]));
  for (const file of normalizeCodeProjectFiles(Array.isArray(checkpointFiles) ? checkpointFiles : [])) merged.set(file.path, file);
  return [...merged.values()].sort((left, right) => left.path.localeCompare(right.path));
}

export function normalizeCodeProjectFiles(files) {
  if (!Array.isArray(files)) throw new Error("Workspace files must be an array.");
  const seen = new Set();

  return files.map((file) => {
    const path = String(file?.path || "").trim();
    const content = String(file?.content ?? "");
    const segments = path.split("/");
    const bytes = new TextEncoder().encode(content).byteLength;

    if (!path || path.length > 512 || path.startsWith("/") || path.includes("\\") || CONTROL_CHARACTERS.test(path) ||
      segments.some((segment) => !segment || segment === "." || segment === "..") ||
      RESERVED_DIRECTORY.test(path) ||
      (ENV_FILE.test(path) && !/(^|\/)\.env\.example$/i.test(path)) ||
      PRIVATE_KEY_FILE.test(path) || PRIVATE_CONFIG_FILE.test(path)) {
      throw new Error(`The workspace path "${path || "(empty)"}" is not allowed.`);
    }
    if (bytes > MAX_CODE_FILE_BYTES) {
      throw new Error(`"${path}" exceeds the 2 MB workspace file limit.`);
    }
    if (seen.has(path)) throw new Error(`The workspace contains the duplicate path "${path}".`);
    seen.add(path);
    return { path, content };
  });
}

async function getProjectRows(entities, projectId) {
  const result = await entities.CodeProjectFile.filter(
    { project_id: projectId },
    { limit: 1000 },
  );
  if (Array.isArray(result)) return result;
  return Array.isArray(result?.items) ? result.items : [];
}

async function persistCodeProjectFiles(entities, project, files) {
  if (!entities?.CodeProjectFile || typeof entities.CodeProjectFile.filter !== "function") {
    return { stored: false, legacyOnly: true };
  }

  const projectId = String(project?.id || "");
  const ownerId = String(project?.created_by_id || project?.user_id || "");
  if (!projectId || !ownerId) throw new Error("The project owner could not be verified before saving workspace files.");

  const normalized = normalizeCodeProjectFiles(files);
  const nextPaths = new Set(normalized.map((file) => file.path));
  const existing = await getProjectRows(entities, projectId);
  const existingByPath = new Map(existing.map((row) => [row.path, row]));

  for (const file of normalized) {
    const row = existingByPath.get(file.path);
    if (!row) {
      await entities.CodeProjectFile.create({
        project_id: projectId,
        user_id: ownerId,
        created_by_id: ownerId,
        path: file.path,
        content: file.content,
        revision: 1,
      });
      continue;
    }

    if (String(row.content ?? "") !== file.content) {
      const revision = Math.max(1, Number(row.revision) || 1) + 1;
      await entities.CodeProjectFile.update(row.id, {
        content: file.content,
        revision,
        updated_date: new Date().toISOString(),
      });
    }
  }

  for (const row of existing) {
    if (!nextPaths.has(row.path)) await entities.CodeProjectFile.delete(row.id);
  }

  return { stored: true, count: normalized.length };
}

export async function saveCodeProjectFiles(entities, project, files) {
  const projectId = String(project?.id || "");
  if (!projectId) throw new Error("A saved project is required before workspace files can be stored.");

  const previous = saveQueues.get(projectId) || Promise.resolve();
  const operation = previous.catch(() => undefined).then(async () => {
    try {
      return await persistCodeProjectFiles(entities, project, files);
    } catch (error) {
      if (isMissingCodeProjectFilesTable(error)) return { stored: false, legacyOnly: true };
      throw error;
    }
  });
  saveQueues.set(projectId, operation);

  try {
    return await operation;
  } finally {
    if (saveQueues.get(projectId) === operation) saveQueues.delete(projectId);
  }
}

export async function loadCodeProjectFiles(entities, project, legacyFiles = []) {
  const projectId = String(project?.id || "");
  const fallback = normalizeCodeProjectFiles(Array.isArray(legacyFiles) ? legacyFiles : []);
  if (!projectId || !entities?.CodeProjectFile || typeof entities.CodeProjectFile.filter !== "function") {
    return fallback;
  }

  let rows;
  try {
    rows = await getProjectRows(entities, projectId);
  } catch (error) {
    if (isMissingCodeProjectFilesTable(error)) return fallback;
    throw error;
  }

  if (rows.length) {
    return normalizeCodeProjectFiles(rows.map((row) => ({ path: row.path, content: row.content })))
      .sort((left, right) => left.path.localeCompare(right.path));
  }

  // Backfill projects created during the compatibility window without removing
  // their original JSONB copy.
  if (fallback.length) await saveCodeProjectFiles(entities, project, fallback);
  return fallback;
}
