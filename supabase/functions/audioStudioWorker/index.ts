import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
    const token = req.headers.get("x-audio-studio-worker-token") || "";
    if (!url || !serviceKey || !publishableKey || !token) return json({ error: "Worker is not configured." }, 503);

    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authorized, error } = await db.rpc("verify_audio_studio_worker_token", { p_token: token });
    if (error || authorized !== true) return json({ error: "Unauthorized." }, 401);

    const response = await fetch(url.replace(/\/+$/, "") + "/functions/v1/audioStudio", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + serviceKey,
        apikey: publishableKey,
        "Content-Type": "application/json",
        "x-audio-studio-worker-token": token,
      },
      body: JSON.stringify({ action: "process_long_form_segment" }),
      signal: AbortSignal.timeout(110_000),
    });
    const payload = await response.json().catch(() => ({ error: "Audio worker returned an invalid response." }));
    return json(payload, response.status);
  } catch (error) {
    console.error("[audioStudioWorker]", error instanceof Error ? error.message : "worker request failed");
    return json({ error: "Audio background processing failed." }, 500);
  }
});
