import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const BUCKET = "audio-studio";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

function getServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Audio cleanup is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const db = getServiceClient();
    const token = req.headers.get("x-cleanup-token") || "";
    const { data: authorized, error: authError } = await db.rpc("verify_audio_studio_cleanup_token", { p_token: token });
    if (authError || authorized !== true) return json({ error: "Unauthorized." }, 401);

    const { data: rows, error: listError } = await db.rpc("list_expired_generated_audio_records");
    if (listError) throw listError;

    let deletedCount = 0;
    for (const row of Array.isArray(rows) ? rows : []) {
      const id = String(row?.id || "");
      const userId = String(row?.user_id || "");
      const path = String(row?.storage_path || "");
      const expectedPrefix = `${userId}/generated-audio/audio-studio/${id}.`;
      if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(userId) ||
          !path.startsWith(expectedPrefix) || path.includes("..") || path.slice(expectedPrefix.length).includes("/")) {
        continue;
      }

      const { error: removeError } = await db.storage.from(BUCKET).remove([path]);
      if (removeError) continue;

      const updateValues: Record<string, unknown> = {
        output_storage_path: null,
        output_bytes: null,
        updated_at: new Date().toISOString(),
      };
      if (row.status === "completed") updateValues.status = "expired";
      const { error: updateError } = await db.from("audio_generations")
        .update(updateValues)
        .eq("id", id)
        .eq("user_id", userId)
        .eq("output_storage_path", path);
      if (!updateError) deletedCount++;
    }

    const { data: segmentRows, error: segmentListError } = await db.rpc("list_expired_audio_segment_records");
    if (segmentListError) throw segmentListError;
    for (const row of Array.isArray(segmentRows) ? segmentRows : []) {
      const id = String(row?.id || "");
      const generationId = String(row?.generation_id || "");
      const userId = String(row?.user_id || "");
      const path = String(row?.storage_path || "");
      const prefix = userId + "/generated-audio/audio-studio/" + generationId + "/segments/";
      if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(generationId) ||
          !/^[0-9a-f-]{36}$/i.test(userId) || !path.startsWith(prefix) || path.includes("..") ||
          path.slice(prefix.length).includes("/") || !/^[0-9]{3}\.(mp3|wav)$/.test(path.slice(prefix.length))) continue;
      const { error: removeError } = await db.storage.from(BUCKET).remove([path]);
      if (removeError) continue;
      const { error: updateError } = await db.from("audio_generation_segments")
        .update({ output_storage_path: null, temporary_files_cleaned_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", id).eq("generation_id", generationId).eq("user_id", userId);
      if (!updateError) deletedCount++;
    }

    return json({ ok: true, deleted_count: deletedCount });
  } catch (error) {
    console.error("[cleanupAudioFiles]", error instanceof Error ? error.message : "cleanup failed");
    return json({ error: "Generated audio cleanup failed." }, 500);
  }
});
