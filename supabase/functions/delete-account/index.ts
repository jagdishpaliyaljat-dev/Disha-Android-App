import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const DEFAULT_ORIGIN = (() => {
  const raw = Deno.env.get("APP_URL") || Deno.env.get("SITE_URL") || "";
  try {
    if (raw) {
      const u = new URL(raw.includes("://") ? raw : `https://${raw}`);
      if (u.protocol === "https:") return u.origin;
    }
  } catch {}
  return "https://dishapyq.online";
})();

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = [
    DEFAULT_ORIGIN,
    "https://dishapyq.online",
    "https://www.dishapyq.online",
    "https://dishapyq.online",
    "https://www.dishapyq.online",
    "https://dishapyq.online",
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
  ];
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Server configuration missing" }, 500);
  }

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return json({ error: "Missing authorization token" }, 401);
  }

  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  if (body.confirm !== "DELETE") {
    return json({ error: "Explicit confirmation required" }, 400);
  }

  const userClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData?.user?.id) {
    return json({ error: "Invalid or expired session" }, 401);
  }

  const userId = userData.user.id;
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Best-effort cleanup of user-owned tables before deleting the auth record
  const cleanupTargets: Array<{ table: string; column: string }> = [
    { table: "user_direct_notifications", column: "user_id" },
    { table: "push_subscriptions", column: "user_id" },
    { table: "user_progress", column: "user_id" },
    { table: "profiles", column: "id" },
  ];

  for (const target of cleanupTargets) {
    try {
      await adminClient.from(target.table).delete().eq(target.column, userId);
    } catch {
      // Ignore optional/non-existent tables so auth deletion still proceeds
    }
  }

  const { error: deleteErr } = await adminClient.auth.admin.deleteUser(userId);
  if (deleteErr) {
    console.error("[delete-account] deleteUser failed:", deleteErr.message);
    return json({ error: "Failed to delete auth account. Please try again or contact support." }, 500);
  }

  return json({ success: true, deletedUserId: userId });
});
