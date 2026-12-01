import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const BUCKET = "video-studio";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

function getServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Video cleanup is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const db = getServiceClient();
    const token = req.headers.get("x-cleanup-token") || "";
    const { data: authorized, error: authError } = await db.rpc("verify_video_studio_cleanup_token", { p_token: token });
    if (authError || authorized !== true) return json({ error: "Unauthorized." }, 401);

    const { data: rows, error: listError } = await db.rpc("list_expired_generated_video_records");
    if (listError) throw listError;

    let expiredCount = 0;
    let skippedCount = 0;
    const records = Array.isArray(rows) ? rows : [];

    async function expireRecord(row: any): Promise<boolean> {
      try {
        const id = String(row?.id || "");
        const userId = String(row?.user_id || "");
        const listedPath = row?.storage_path == null ? "" : String(row.storage_path);
        const listedExpiry = Date.parse(String(row?.expires_at || ""));
        if (!UUID.test(id) || !UUID.test(userId) || !Number.isFinite(listedExpiry) || listedExpiry > Date.now()) {
          return false;
        }

        const expectedPath = `${userId}/outputs/${id}/output.mp4`;
        if (listedPath && listedPath !== expectedPath) return false;

        const { data: generation, error: readError } = await db.from("video_generations")
          .select("settings,status")
          .eq("id", id)
          .eq("user_id", userId)
          .in("status", ["completed", "completed_settlement_pending"])
          .maybeSingle();
        if (readError || !generation) return false;

        const originalSettings = generation.settings && typeof generation.settings === "object" ? generation.settings : {};
        const currentExpiry = Date.parse(String(row.expires_at || originalSettings.expires_at || ""));
        if (!Number.isFinite(currentExpiry) || currentExpiry > Date.now()) return false;

        const currentPath = String(originalSettings.output_storage_path || "");
        if (currentPath && currentPath !== expectedPath) return false;
        if (listedPath && currentPath && listedPath !== currentPath) return false;

        const pathToDelete = currentPath || listedPath;
        if (pathToDelete) {
          const { error: removeError } = await db.storage.from(BUCKET).remove([pathToDelete]);
          if (removeError) return false;
        }

        const now = new Date().toISOString();
        const settings = {
          ...originalSettings,
          output_storage_path: null,
          output_mime_type: null,
          output_bytes: null,
          output_status: "expired",
          output_expired: true,
          output_expired_at: originalSettings.output_expired_at || now,
        };
        const { error: updateError } = await db.from("video_generations")
          .update({ settings, updated_at: now })
          .eq("id", id)
          .eq("user_id", userId)
          .in("status", ["completed", "completed_settlement_pending"]);
        return !updateError;
      } catch (error) {
        console.warn("[cleanupVideoFiles] record cleanup failed:", error instanceof Error ? error.message : "cleanup failed");
        return false;
      }
    }

    // Bound concurrency so large histories do not serialize thousands of storage/DB round trips.
    let nextIndex = 0;
    const workerCount = Math.min(8, records.length);
    await Promise.all(Array.from({ length: workerCount }, async () => {
      while (nextIndex < records.length) {
        const index = nextIndex++;
        if (await expireRecord(records[index])) expiredCount++;
        else skippedCount++;
      }
    }));

    console.info("[cleanupVideoFiles] completed", JSON.stringify({
      records_checked: records.length,
      records_expired: expiredCount,
      skipped: skippedCount,
    }));
    return json({ ok: true, expired_count: expiredCount, skipped_count: skippedCount });
  } catch (error) {
    console.error("[cleanupVideoFiles]", error instanceof Error ? error.message : "cleanup failed");
    return json({ error: "Generated video cleanup failed." }, 500);
  }
});
