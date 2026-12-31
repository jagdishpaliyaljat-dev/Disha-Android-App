import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import webpush from "npm:web-push@3.6.7";
import { checkDistributedRateLimit, getClientIp } from "../_shared/rateLimit.ts";
import { buildCorsHeaders, FALLBACK_ADMIN_EMAILS as SHARED_ADMIN_EMAILS } from "../_shared/http.ts";
import { getGoogleAccessToken } from "../_shared/googleOAuth.ts";

const corsHeaders = (origin: string | null): Record<string, string> =>
  buildCorsHeaders(origin, {
    allowVercelPreview: true,
    allowSubdomains: true,
    allowLocalhostPorts: true,
  });

const FALLBACK_ADMIN_EMAILS = new Set(SHARED_ADMIN_EMAILS);

// Distributed IP rate limit backed by Postgres check_rate_limit RPC
// with safe bounded in-memory fallback on transient DB errors.
const rateLimitHits = new Map<string, { start: number; count: number }>();
async function isRateLimitedIp(req: Request, limitPerMinute: number): Promise<boolean> {
  const ip = getClientIp(req);
  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const admin = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  const res = await checkDistributedRateLimit(admin, {
    key: `fn:send-fcm-push:ip:${ip}`,
    limit: limitPerMinute,
    windowMs: 60_000,
    fallbackMap: rateLimitHits,
  });
  return !res.allowed;
}
Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (await isRateLimitedIp(req, 30)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json", "Retry-After": "60" },
    });
  }
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const rawSa = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") || "";
    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || token === supabaseAnonKey) {
      return json({ success: false, error: "Authentication required" }, 401);
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authErr } = await authClient.auth.getUser(token);
    if (authErr || !user) {
      return json({ success: false, error: "Session expired" }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const { data: actor } = await supabaseAdmin
      .from("profiles")
      .select("role, staff_role, staff_status")
      .eq("id", user.id)
      .maybeSingle();

    const userEmailLower = String(user.email || "").toLowerCase();
    const isSuspended = String(actor?.staff_status || "").toLowerCase() === "suspended";

    const isAllowed =
      !isSuspended &&
      (FALLBACK_ADMIN_EMAILS.has(userEmailLower) ||
        actor?.role === "admin" ||
        actor?.role === "super_admin" ||
        user.app_metadata?.role === "admin" ||
        user.app_metadata?.role === "super_admin" ||
        (actor?.staff_status === "active" &&
          ["super_admin", "admin", "student_support", "content_manager", "monetization_manager", "finance_manager"].includes(
            String(actor?.staff_role || "")
          )));

    if (!isAllowed) {
      return json({ success: false, error: "Admin authorization required" }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const mode = String(body?.mode || "direct"); // "direct" | "broadcast"
    const actorEffectiveRole = String(actor?.staff_role || actor?.role || "").toLowerCase();
    const canBroadcast =
      FALLBACK_ADMIN_EMAILS.has(userEmailLower) ||
      user.app_metadata?.role === "super_admin" ||
      user.app_metadata?.role === "admin" ||
      ["super_admin", "admin", "content_manager"].includes(actorEffectiveRole);
    if (mode === "broadcast" && !canBroadcast) {
      return json({ success: false, error: "Broadcast permission denied" }, 403);
    }
    const targetUserId = body?.targetUserId ? String(body.targetUserId).trim() : null;
    const title = String(body?.title || "Disha PYQ").trim().slice(0, 160);
    const message = String(body?.message || "").trim().slice(0, 1000);
    let actionUrl = "";
    if (typeof body?.actionUrl === "string") {
      const candidate = body.actionUrl.trim();
      if (/^disha:\/\/tab\/[a-z0-9_-]+$/i.test(candidate)) {
        actionUrl = candidate.slice(0, 500);
      } else {
        try {
          const parsed = new URL(candidate);
          const host = parsed.hostname.toLowerCase();
          if (
            parsed.protocol === "https:" &&
            (host === "dishapyq.online" || host.endsWith(".dishapyq.online"))
          ) {
            actionUrl = candidate.slice(0, 500);
          }
        } catch {}
      }
    }
    // Direct notifications carry their row id so a tray tap can mark that
    // exact notification read on the device (Admin sees ✓✓ Seen).
    const notificationId = typeof body?.notificationId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.notificationId.trim())
      ? body.notificationId.trim()
      : "";

    // Delivery receipt: record the push outcome on the direct row itself
    // (service-role write) so Admin can see Sent -> Push -> Seen, including
    // the not_configured case below which previously failed silently.
    const recordPushStatus = async (status: string) => {
      if (!notificationId || mode !== "direct") return;
      try {
        await supabaseAdmin
          .from("user_direct_notifications")
          .update({ push_status: status, push_attempted_at: new Date().toISOString() })
          .eq("id", notificationId);
      } catch {}
    };

    if (!rawSa.trim() && (!vapidPublicKey.trim() || !vapidPrivateKey.trim())) {
      await recordPushStatus("not_configured");
      return json({
        success: false,
        configured: false,
        pushStatus: "not_configured",
        error: "Neither FIREBASE_SERVICE_ACCOUNT_JSON nor VAPID keys are configured",
      });
    }

    if (!title || !message) {
      return json({ success: false, error: "title and message are required" }, 400);
    }
    if (mode === "direct" && !targetUserId) {
      return json({ success: false, error: "targetUserId is required for direct mode" }, 400);
    }

    let sent = 0;
    let failed = 0;
    let webSent = 0;
    let webFailed = 0;
    let androidTargets = 0;
    let webTargets = 0;
    let lastError = "";
    const staleIds: string[] = [];

    const FCM_CONCURRENCY = 25;
    const WEB_PUSH_CONCURRENCY = 15;
    const FCM_REQUEST_TIMEOUT_MS = 8000;

    async function runBatched<T>(
      items: T[],
      batchSize: number,
      worker: (item: T) => Promise<void>
    ): Promise<void> {
      for (let i = 0; i < items.length; i += batchSize) {
        const slice = items.slice(i, i + batchSize);
        await Promise.allSettled(slice.map(worker));
      }
    }

    // 1. Android FCM Push (parallelized in batches of 25 instead of sequential 1-by-1)
    const sendFcmTask = async () => {
      if (!rawSa.trim()) return;
      try {
        const serviceAccount = JSON.parse(rawSa);
        let query = supabaseAdmin.from("fcm_tokens").select("id, token").eq("is_active", true);
        if (mode === "direct" && targetUserId) {
          query = query.eq("user_id", targetUserId);
        }

        const { data: tokenRows, error: tokenQueryErr } = await query.limit(500);
        if (tokenQueryErr) {
          lastError = `fcm_tokens query error: ${tokenQueryErr.message}`;
        }
        androidTargets = tokenRows?.length || 0;
        if (tokenRows && tokenRows.length > 0) {
          const accessToken = await getGoogleAccessToken(serviceAccount);
          const fcmEndpoint = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;
          const sharedDataPayload = {
            ...(actionUrl ? { actionUrl } : {}),
            mode,
            ...(notificationId ? { directNotificationId: notificationId } : {}),
          };

          await runBatched(tokenRows, FCM_CONCURRENCY, async (row) => {
            try {
              const resp = await fetch(fcmEndpoint, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  message: {
                    token: row.token,
                    notification: { title, body: message },
                    data: sharedDataPayload,
                    android: {
                      priority: "high",
                      notification: { sound: "default", channel_id: "disha_default_channel" },
                    },
                  },
                }),
                signal: AbortSignal.timeout(FCM_REQUEST_TIMEOUT_MS),
              });

              if (resp.ok) {
                sent++;
              } else {
                failed++;
                const errBody = await resp.text().catch(() => "");
                lastError = errBody.slice(0, 240) || `FCM HTTP ${resp.status}`;
                if (errBody.includes("UNREGISTERED") || errBody.includes("NOT_FOUND")) {
                  staleIds.push(row.id);
                }
              }
            } catch (reqErr: any) {
              failed++;
              if (!lastError) {
                lastError = reqErr?.message || "FCM request failed";
              }
            }
          });

          if (staleIds.length > 0) {
            await supabaseAdmin.from("fcm_tokens").update({ is_active: false }).in("id", staleIds);
          }
        }
      } catch (fcmErr: any) {
        lastError = `FCM init error: ${fcmErr?.message || String(fcmErr)}`;
        console.error("[send-fcm-push] FCM error:", lastError);
      }
    };

    // 2. Browser Web Push (VAPID, parallelized in batches of 15)
    const sendWebPushTask = async () => {
      if (!vapidPublicKey.trim() || !vapidPrivateKey.trim()) return;
      webpush.setVapidDetails("mailto:support@dishapyq.online", vapidPublicKey.trim(), vapidPrivateKey.trim());
      let webQuery = supabaseAdmin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("is_active", true);
      if (mode === "direct" && targetUserId) {
        webQuery = webQuery.eq("user_id", targetUserId);
      }
      const { data: subRows, error: webQueryErr } = await webQuery.limit(500);
      if (webQueryErr && !lastError) {
        lastError = `push_subscriptions query error: ${webQueryErr.message}`;
      }
      webTargets = subRows?.length || 0;
      if (subRows && subRows.length > 0) {
        const staleWebIds: string[] = [];
        const webPayload = JSON.stringify({
          title,
          body: message,
          url: actionUrl || "/",
          tag: notificationId
            ? `direct_${notificationId}`
            : mode === "direct"
              ? "disha-direct"
              : "disha-broadcast",
          ...(notificationId ? { directNotificationId: notificationId } : {}),
        });

        await runBatched(subRows, WEB_PUSH_CONCURRENCY, async (sub) => {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              webPayload
            );
            webSent++;
          } catch (err: any) {
            webFailed++;
            if (!lastError) {
              lastError = err?.message || `WebPush HTTP ${err?.statusCode || "error"}`;
            }
            const statusCode = err?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              staleWebIds.push(sub.id);
            }
          }
        });
        if (staleWebIds.length > 0) {
          await supabaseAdmin.from("push_subscriptions").update({ is_active: false }).in("id", staleWebIds);
        }
      }
    };

    await Promise.all([sendFcmTask(), sendWebPushTask()]);

    const pushStatus = sent > 0 || webSent > 0
      ? "sent"
      : androidTargets === 0 && webTargets === 0
        ? (lastError ? "failed" : "no_token")
        : "failed";
    await recordPushStatus(pushStatus);

    return json({
      success: pushStatus === "sent",
      sent,
      failed,
      webSent,
      webFailed,
      androidTargets,
      webTargets,
      deactivatedStale: staleIds.length,
      pushStatus,
      ...(lastError ? { error: lastError } : {}),
    });
  } catch (err: any) {
    console.error("[send-fcm-push] Error:", err?.message || err);
    return json({ success: false, error: "Internal server error" }, 500);
  }
});
