import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const FCM_CONCURRENCY = 25;
const FCM_REQUEST_TIMEOUT_MS = 8000;

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function getGoogleAccessToken(sa: {
  client_email: string;
  private_key: string;
  token_uri?: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: sa.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput)
  );
  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;
  const resp = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const data = await resp.json();
  if (!resp.ok || !data.access_token) {
    throw new Error(data.error_description || "OAuth failed");
  }
  return data.access_token;
}

async function runBatched<T>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < items.length; i += batchSize) {
    await Promise.allSettled(items.slice(i, i + batchSize).map(worker));
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const rawSa = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") || "";

    const reconcileSecret = (Deno.env.get("RECONCILE_SECRET") || Deno.env.get("CRON_SECRET") || "").trim();
    const providedSecret = (req.headers.get("x-reconcile-secret") || "").trim();
    const isSecretAuthorized = Boolean(reconcileSecret) && constantTimeEquals(providedSecret, reconcileSecret);

    const admin = createClient(supabaseUrl, serviceKey);

    if (!isSecretAuthorized) {
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!token) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }

      const isServiceToken = Boolean(serviceKey) && constantTimeEquals(token, serviceKey);
      if (!isServiceToken) {
        if (token === anonKey) {
          return new Response(
            JSON.stringify({ success: false, error: "Unauthorized" }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          );
        }
        const authClient = createClient(supabaseUrl, anonKey || serviceKey);
        const { data: { user }, error: authErr } = await authClient.auth.getUser(token);
        if (authErr || !user) {
          return new Response(
            JSON.stringify({ success: false, error: "Unauthorized" }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          );
        }
        const metaRole = String(user.app_metadata?.role || "").toLowerCase();
        let isAdmin = metaRole === "admin" || metaRole === "super_admin";
        if (!isAdmin) {
          const { data: prof } = await admin
            .from("profiles")
            .select("role, staff_role, staff_status")
            .eq("id", user.id)
            .maybeSingle();
          const active = String(prof?.staff_status || "active").toLowerCase() === "active";
          const role = String(prof?.role || "").toLowerCase();
          const staffRole = String(prof?.staff_role || "").toLowerCase();
          isAdmin = active && (["admin", "super_admin"].includes(role) || ["admin", "super_admin"].includes(staffRole));
        }
        if (!isAdmin) {
          return new Response(
            JSON.stringify({ success: false, error: "Forbidden" }),
            { status: 403, headers: { "Content-Type": "application/json" } }
          );
        }
      }
    }

    const threeDaysAgo = new Date(Date.now() - 3 * 86400_000).toISOString();
    const fiveDaysAgo = new Date(Date.now() - 5 * 86400_000).toISOString();

    const { data: inactiveUsers, error: inactiveErr } = await admin
      .from("profiles")
      .select("id, display_name, target_exam")
      .lt("last_active_at", threeDaysAgo)
      .eq("blocked", false)
      .limit(200);

    if (inactiveErr) {
      console.error("[auto-inactive-reminder] Profile query failed:", inactiveErr.message);
      return new Response(
        JSON.stringify({ success: false, error: "Failed to query inactive users" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    if (!inactiveUsers || inactiveUsers.length === 0) {
      return new Response(
        JSON.stringify({ success: true, processed: 0, pushSent: 0 }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    const userIds = inactiveUsers.map((u) => u.id);
    const { data: recentReminders } = await admin
      .from("user_direct_notifications")
      .select("user_id")
      .in("user_id", userIds)
      .eq("type", "reminder")
      .gte("created_at", fiveDaysAgo);

    const cooledDown = new Set((recentReminders || []).map((r) => r.user_id));
    const eligible = inactiveUsers.filter((u) => !cooledDown.has(u.id));

    if (eligible.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          processed: 0,
          pushSent: 0,
          reason: "all_in_cooldown",
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    const inboxRows = eligible.map((u) => {
      const firstName = String(u.display_name || "Aspirant").trim().split(/\s+/)[0] || "Aspirant";
      const exam = u.target_exam || "Competitive Exams";
      return {
        user_id: u.id,
        title: `Miss you, ${firstName}! Your ${exam} prep awaits`,
        message: "Solve 10 quick PYQs today to keep your daily streak and accuracy sharp.",
        type: "reminder",
        action_url: "disha://tab/topics",
      };
    });

    await admin.from("user_direct_notifications").insert(inboxRows);

    let pushSent = 0;
    const staleIds: string[] = [];

    if (rawSa.trim()) {
      const sa = JSON.parse(rawSa);
      const { data: tokens } = await admin
        .from("fcm_tokens")
        .select("id, user_id, token")
        .in("user_id", eligible.map((u) => u.id))
        .eq("is_active", true);

      if (tokens && tokens.length > 0) {
        const accessToken = await getGoogleAccessToken(sa);
        const fcmUrl = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
        const userMap = new Map(eligible.map((u) => [u.id, u]));

        await runBatched(tokens, FCM_CONCURRENCY, async (row) => {
          const u = userMap.get(row.user_id);
          const firstName = String(u?.display_name || "Aspirant").trim().split(/\s+/)[0] || "Aspirant";
          const exam = u?.target_exam || "Competitive Exams";
          try {
            const resp = await fetch(fcmUrl, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                message: {
                  token: row.token,
                  notification: {
                    title: `Miss you, ${firstName}! Your ${exam} prep awaits`,
                    body: "Solve 10 quick PYQs today to keep your daily streak and accuracy sharp.",
                  },
                  data: {
                    actionUrl: "disha://tab/topics",
                    mode: "reminder",
                  },
                  android: {
                    priority: "high",
                    notification: {
                      sound: "default",
                      channel_id: "disha_default_channel",
                    },
                  },
                },
              }),
              signal: AbortSignal.timeout(FCM_REQUEST_TIMEOUT_MS),
            });
            if (resp.ok) {
              pushSent++;
            } else {
              const errBody = await resp.text().catch(() => "");
              if (errBody.includes("UNREGISTERED") || errBody.includes("NOT_FOUND")) {
                staleIds.push(row.id);
              }
            }
          } catch {
            // Skip individual token timeout/network error so other users still receive reminders
          }
        });

        if (staleIds.length > 0) {
          await admin.from("fcm_tokens").update({ is_active: false }).in("id", staleIds);
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        processed: eligible.length,
        pushSent,
        deactivatedStale: staleIds.length,
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[auto-inactive-reminder] Internal error:", err?.message || err);
    return new Response(
      JSON.stringify({ success: false, error: "Internal error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
