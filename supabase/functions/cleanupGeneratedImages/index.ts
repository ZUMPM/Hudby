import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const BUCKET = "chat-attachments";
const TTL_MS = 24 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function getServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Storage cleanup is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const db = getServiceClient();
    const token = req.headers.get("x-cleanup-token") || "";
    const { data: authorized, error: authError } = await db.rpc("verify_image_studio_cleanup_token", { p_token: token });
    if (authError || authorized !== true) return json({ error: "Unauthorized." }, 401);

    const cutoff = new Date(Date.now() - TTL_MS);
    const { data: expiredRows, error: listError } = await db.rpc("list_expired_generated_image_paths");
    if (listError) throw listError;
    const expiredPaths = (Array.isArray(expiredRows) ? expiredRows : [])
      .map((row: any) => row?.name)
      .filter((path: any) => typeof path === "string" && /^[0-9a-f-]{36}\/generated-images\/(chat|image-studio)\/[^/]+$/i.test(path));

    let deletedCount = 0;
    for (let index = 0; index < expiredPaths.length; index += 100) {
      const batch = expiredPaths.slice(index, index + 100);
      const { error } = await db.storage.from(BUCKET).remove(batch);
      if (error) throw error;
      deletedCount += batch.length;
    }

    return json({ ok: true, deleted_count: deletedCount, cutoff: cutoff.toISOString() });
  } catch (error) {
    console.error("[cleanupGeneratedImages]", error instanceof Error ? error.message : "cleanup failed");
    return json({ error: "Generated image cleanup failed." }, 500);
  }
});
