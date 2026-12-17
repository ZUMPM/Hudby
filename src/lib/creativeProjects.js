import { supabase } from "@/lib/supabaseClient";

// Existing private chat-attachments bucket: both its owner-prefix RLS and
// restrictive MFA policy apply. Never persist signed URLs or session tokens.
const bucket = () => supabase.storage.from("chat-attachments");
const MAX = 20 * 1024 * 1024;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const roles = ["source", "music", "voice"];
async function owner() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user?.id) throw new Error("Sign in again to access creative projects.");
  return data.user.id;
}
function manifestPath(uid, id) {
  if (!ID.test(id)) throw new Error("Invalid project identifier.");
  return uid + "/creative-projects/" + id + ".json";
}
function assetPath(uid, id, role) {
  if (!ID.test(id) || !roles.includes(role)) throw new Error("Invalid project asset.");
  return uid + "/creative-project-assets/" + id + "/" + role;
}
async function readManifest(uid, id) {
  const { data, error } = await bucket().download(manifestPath(uid, id));
  if (error || !data) throw new Error("This project is not available.");
  const record = JSON.parse(await data.text());
  if (record.id !== id || record.version !== 1 || !["image", "video"].includes(record.kind) || !record.assets?.source) throw new Error("Unsupported creative project.");
  return record;
}
export async function listCreativeProjects() {
  const uid = await owner();
  const { data, error } = await bucket().list(uid + "/creative-projects", { limit: 100, sortBy: { column: "created_at", order: "desc" } });
  if (error) throw error;
  const ids = (data || []).map((item) => item.name.replace(/\.json$/, "")).filter((id) => ID.test(id));
  const projects = [];
  for (let i = 0; i < ids.length; i += 8) {
    const rows = await Promise.allSettled(ids.slice(i, i + 8).map((id) => readManifest(uid, id)));
    projects.push(...rows.filter((row) => row.status === "fulfilled").map((row) => row.value));
  }
  return projects.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
export async function saveCreativeProject({ name, kind, settings, source, music, voice }) {
  if (!["image", "video"].includes(kind) || !source?.blob) throw new Error("A source asset is required.");
  const uid = await owner(), id = crypto.randomUUID();
  const input = { source, music, voice };
  const uploaded = [];
  const assets = {};
  // Validate all files before creating any object. The bucket limit is enforced
  // again by Storage. Save is deliberately immutable: every save creates a copy.
  for (const role of roles) {
    const asset = input[role];
    if (!asset) continue;
    const mime = asset.blob?.type || "";
    const expected = role === "source" ? kind : "audio";
    if (!asset.blob?.size || !mime.startsWith(expected + "/") || mime === "image/svg+xml") throw new Error("Unsupported " + role + " media format.");
    if (asset.blob.size > MAX) throw new Error("Each saved asset must be 20 MB or smaller. You can still export locally.");
  }
  const record = { id, version: 1, name: String(name || "Untitled project").trim().slice(0, 120) || "Untitled project", kind, createdAt: new Date().toISOString(), settings, assets };
  try {
    for (const role of roles) {
      const asset = input[role];
      if (!asset) continue;
      const path = assetPath(uid, id, role);
      const { error } = await bucket().upload(path, asset.blob, { contentType: asset.blob.type, upsert: false });
      if (error) throw error;
      uploaded.push(path);
      assets[role] = { name: String(asset.name || role).slice(0, 180), type: asset.blob.type };
    }
    const { error } = await bucket().upload(manifestPath(uid, id), new Blob([JSON.stringify(record)], { type: "application/json" }), { contentType: "application/json", upsert: false });
    if (error) throw error;
    return record;
  } catch (error) {
    if (uploaded.length) await bucket().remove(uploaded).catch(() => {});
    throw error;
  }
}
export async function openCreativeProject(id) {
  const uid = await owner(), project = await readManifest(uid, id);
  const assets = {};
  for (const role of roles) {
    if (!project.assets[role]) continue;
    const { data, error } = await bucket().download(assetPath(uid, id, role));
    if (error || !data) throw new Error("A saved project asset could not be loaded.");
    assets[role] = { name: project.assets[role].name, blob: new Blob([data], { type: project.assets[role].type }) };
  }
  return { ...project, ...assets };
}
export async function deleteCreativeProject(id) {
  const uid = await owner();
  const record = await readManifest(uid, id);
  const { error } = await bucket().remove([manifestPath(uid, id), ...roles.filter((role) => record.assets[role]).map((role) => assetPath(uid, id, role))]);
  if (error) throw error;
}
export async function fetchCreativeMedia(url, name, kind) {
  const response = await fetch(url, { cache: "no-store", credentials: "omit" });
  if (!response.ok) throw new Error("This media is no longer available. Refresh the Library and try again.");
  const blob = await response.blob();
  if (!blob.type.startsWith(kind + "/") || blob.type === "image/svg+xml") throw new Error("This media format is not supported in the editor.");
  return { name, blob };
}
