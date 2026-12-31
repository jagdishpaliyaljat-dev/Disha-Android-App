import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import webpush from "npm:web-push@3.6.7";

const FALLBACK_ADMIN_EMAILS = [
  "jagdishpaliyaljat@gmail.com",
  "jagdishpaliyaljat2003@gmail.com",
  "zdpaliyal@gmail.com",
  "kamleshchoudhary96022@gmail.com",
  "disha2020prep@gmail.com",
];

function getCorsHeaders(req: Request) {
  const defaultOrigin = Deno.env.get("APP_URL") || "https://dishapyq.online";
  const allowed = [defaultOrigin, "https://localhost", "http://localhost", "capacitor://localhost"];
  const origin = req.headers.get("origin");
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-reconcile-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_SCREEN_RE = /^[a-z0-9_-]{1,40}$/i;

function isSafeCampaignUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    return (
      parsed.protocol === "https:" &&
      (host === "dishapyq.online" || host.endsWith(".dishapyq.online"))
    );
  } catch {
    return false;
  }
}

async function constantTimeEqualsSha256(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) diff |= bytesA[i] ^ bytesB[i];
  return diff === 0;
}

function isWithinQuietHours(startHHMM: string, endHHMM: string, timezone: string): boolean {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const nowTime = formatter.format(new Date()); // "HH:MM"
    if (startHHMM <= endHHMM) {
      return nowTime >= startHHMM && nowTime <= endHHMM;
    }
    // Overnight e.g. 22:00 -> 06:30
    return nowTime >= startHHMM || nowTime <= endHHMM;
  } catch {
    return false;
  }
}

function renderVariables(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? "");
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleAccessToken(serviceAccount: {
  client_email: string;
  private_key: string;
  token_uri?: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: serviceAccount.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(serviceAccount.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenResp = await fetch(serviceAccount.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const tokenData = await tokenResp.json();
  if (!tokenResp.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || "Failed to mint Google OAuth access token");
  }
  return tokenData.access_token;
}



// Per-instance IP rate limit (E2E audit P1-3). In-memory map resets on cold
// start — a defence-in-depth throttle against order/push spam, not a
// distributed quota. Sibling of the admin-crm-config pattern.
const rateLimitHits = new Map<string, { start: number; count: number }>();
function isRateLimitedIp(req: Request, limitPerMinute: number): boolean {
  const ip =
    (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()) ||
    req.headers.get("cf-connecting-ip") ||
    "unknown";
  const now = Date.now();
  const entry = rateLimitHits.get(ip);
  if (!entry || now - entry.start > 60_000) {
    rateLimitHits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > limitPerMinute;
}
Deno.serve(async (req: Request) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  if (isRateLimitedIp(req, 60)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json", "Retry-After": "60" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ success: false, error: "Server credentials missing" }),
        { status: 500, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json().catch(() => ({}));
    const action = body?.action || "dispatch_campaign";

    const reconcileSecret = (Deno.env.get("RECONCILE_SECRET") || "").trim();
    const providedCronSecret = (req.headers.get("x-reconcile-secret") || "").trim();
    const isCronAuthorized =
      action === "run_scheduled" &&
      Boolean(reconcileSecret) &&
      (await constantTimeEqualsSha256(providedCronSecret, reconcileSecret));

    let actorUserId: string | null = null;
    let actorEmail: string | null = null;

    if (!isCronAuthorized) {
      const authHeader = req.headers.get("Authorization") || "";
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const {
        data: { user },
        error: authErr,
      } = await userClient.auth.getUser();

      if (authErr || !user) {
        return new Response(
          JSON.stringify({ success: false, error: "Unauthorized" }),
          { status: 401, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      // RBAC Check against public.profiles
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("role, staff_role, staff_status")
        .eq("id", user.id)
        .maybeSingle();

      const userEmail = (user.email || "").toLowerCase();
      const isAdminEmail = FALLBACK_ADMIN_EMAILS.includes(userEmail);
      const isSuspended = String(profile?.staff_status || "").toLowerCase() === "suspended";
      const role = String(profile?.staff_role || profile?.role || "").toLowerCase();
      const canDispatch =
        !isSuspended &&
        (isAdminEmail || ["admin", "super_admin", "content_manager", "monetization_manager"].includes(role));

      if (!canDispatch) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "Forbidden: Support/Student roles cannot dispatch notification campaigns.",
          }),
          { status: 403, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      actorUserId = user.id;
      actorEmail = user.email || null;
    }

    const user = { id: actorUserId || "00000000-0000-0000-0000-000000000000", email: actorEmail || "system-cron" };

    // Check configured external channels accurately
    const rawSa = (Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") || "").trim();
    const vapidPublicKey = (Deno.env.get("VAPID_PUBLIC_KEY") || "").trim();
    const vapidPrivateKey = (Deno.env.get("VAPID_PRIVATE_KEY") || "").trim();
    const resendApiKey = (Deno.env.get("RESEND_API_KEY") || "").trim();
    const hasWebPush = Boolean(vapidPublicKey && vapidPrivateKey);
    const hasAndroidPush = Boolean(rawSa);

    if (action === "channel_capabilities") {
      return new Response(
        JSON.stringify({
          success: true,
          channels: {
            in_app: { configured: true, label: "Real-time In-App Inbox (Supabase)" },
            web_push: {
              configured: hasWebPush,
              label: hasWebPush ? "VAPID Web Push Ready" : "VAPID keys not set in secrets",
            },
            android_push: {
              configured: hasAndroidPush,
              label: hasAndroidPush ? "FCM HTTP v1 Configured" : "FIREBASE_SERVICE_ACCOUNT_JSON not set in secrets",
            },
            email: {
              configured: Boolean(resendApiKey),
              label: resendApiKey ? "Email Provider Active" : "No Email Provider Configured",
            },
          },
        }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    if (action === "dispatch_campaign") {
      const campaignId = body?.campaignId;
      const isTest = Boolean(body?.isTest);
      const rawTestUserIds: string[] = Array.isArray(body?.testUserIds) ? body.testUserIds : [];
      const testUserIds: string[] = Array.from(
        new Set(
          rawTestUserIds
            .filter((id): id is string => typeof id === "string" && UUID_RE.test(id.trim()))
            .map((id) => id.trim())
        )
      ).slice(0, 20);
      if (isTest && rawTestUserIds.length > 0 && testUserIds.length === 0) {
        return new Response(
          JSON.stringify({ success: false, error: "Invalid testUserIds; expected UUID strings." }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      if (!campaignId) {
        return new Response(
          JSON.stringify({ success: false, error: "campaignId is required" }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      const { data: camp, error: campErr } = await supabaseAdmin
        .from("notification_campaigns")
        .select("*")
        .eq("id", campaignId)
        .single();

      if (campErr || !camp) {
        return new Response(
          JSON.stringify({ success: false, error: "Campaign not found" }),
          { status: 404, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      // Suppress expired or cancelled campaigns automatically
      if (camp.status === "CANCELLED" || (camp.expires_at && new Date(camp.expires_at) < new Date())) {
        await supabaseAdmin
          .from("notification_campaigns")
          .update({ status: "EXPIRED" })
          .eq("id", campaignId);
        return new Response(
          JSON.stringify({ success: false, error: "Campaign expired or cancelled; suppressed." }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      // Load Global Settings
      const { data: globalSetting } = await supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "smart_notification_config")
        .maybeSingle();

      const gCfg = (globalSetting?.value as any) || {
        maxPerStudentPerDay: 4,
        minGapMinutes: 90,
        quietHoursEnabled: true,
        quietHoursStart: "22:00",
        quietHoursEnd: "06:30",
        timezone: "Asia/Kolkata",
        batchSize: 50,
      };

      const isTransactional = ["payment", "membership"].includes(camp.category) || camp.priority === "urgent";

      // Resolve Audience User IDs
      let targetIds: string[] = [];
      if (isTest) {
        targetIds = testUserIds.length > 0 ? testUserIds : [user.id];
      } else {
        const { data: segRes, error: segErr } = await supabaseAdmin.rpc("compute_notification_segment", {
          p_filters: camp.target_segment || { segmentType: "all" },
          p_limit: 500,
        });
        if (segErr) {
          console.error("[smart-notification-dispatcher] Segment RPC error:", segErr.message);
          return new Response(
            JSON.stringify({ success: false, error: "Could not resolve target student segment." }),
            { status: 500, headers: { ...cors, "Content-Type": "application/json" } }
          );
        }
        targetIds = Array.isArray(segRes?.userIds) ? segRes.userIds : [];
      }

      if (targetIds.length === 0) {
        return new Response(
          JSON.stringify({ success: false, error: "Target segment matched 0 real students." }),
          { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      // Fetch preferences & profiles for batch
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, display_name, target_exam, premium_until")
        .in("id", targetIds);

      const { data: prefs } = await supabaseAdmin
        .from("notification_student_preferences")
        .select("*")
        .in("user_id", targetIds);

      const prefMap = new Map((prefs || []).map((p: any) => [p.user_id, p]));
      const profileMap = new Map((profiles || []).map((p: any) => [p.id, p]));

      const channels: string[] = Array.isArray(camp.channels) ? camp.channels : ["in_app"];
      const parsedBatch = Number(gCfg.batchSize);
      const batchSize = Number.isFinite(parsedBatch) ? Math.min(100, Math.max(1, Math.trunc(parsedBatch))) : 50;

      let deliveredCount = 0;
      let suppressedCount = 0;
      let failedCount = 0;

      // Lazy-initialized external push credentials for this dispatch run
      let fcmAccessToken: string | null = null;
      let fcmProjectId: string | null = null;
      if (hasAndroidPush && channels.includes("android_push")) {
        try {
          const sa = JSON.parse(rawSa);
          fcmProjectId = sa.project_id;
          fcmAccessToken = await getGoogleAccessToken(sa);
        } catch (e: any) {
          console.error("[smart-notification-dispatcher] FCM OAuth init error:", e?.message || e);
        }
      }
      if (hasWebPush && channels.includes("web_push")) {
        webpush.setVapidDetails("mailto:support@dishapyq.online", vapidPublicKey, vapidPrivateKey);
      }

      // Process in controlled batches
      for (let i = 0; i < targetIds.length; i += batchSize) {
        const chunk = targetIds.slice(i, i + batchSize);
        const directInserts: any[] = [];
        const queueRows: any[] = [];
        const webPushJobs: Array<{ uid: string; title: string; body: string; idempKey: string }> = [];
        const androidPushJobs: Array<{ uid: string; title: string; body: string; idempKey: string }> = [];

        for (const uid of chunk) {
          const pPref = prefMap.get(uid);
          const sProf = profileMap.get(uid);

          // Check opt-out / category preference unless urgent transactional
          let suppressedReason: string | null = null;
          if (!isTest && !isTransactional && pPref) {
            if (pPref.opted_out_all) suppressedReason = "SUPPRESSED_OPT_OUT";
            else if (camp.category === "study" && pPref.study_reminders === false) suppressedReason = "SUPPRESSED_OPT_OUT";
            else if (camp.category === "revision" && pPref.revision_reminders === false) suppressedReason = "SUPPRESSED_OPT_OUT";
            else if (camp.category === "exam" && pPref.exam_announcements === false) suppressedReason = "SUPPRESSED_OPT_OUT";
            else if (camp.category === "test" && pPref.test_notifications === false) suppressedReason = "SUPPRESSED_OPT_OUT";
            else if (camp.category === "offer" && pPref.promotional_offers === false) suppressedReason = "SUPPRESSED_OPT_OUT";
          }

          // Check Quiet Hours unless test or urgent transactional
          if (
            !suppressedReason &&
            !isTest &&
            !isTransactional &&
            gCfg.quietHoursEnabled &&
            isWithinQuietHours(
              pPref?.quiet_hours_start || gCfg.quietHoursStart || "22:00",
              pPref?.quiet_hours_end || gCfg.quietHoursEnd || "06:30",
              pPref?.timezone || gCfg.timezone || "Asia/Kolkata"
            )
          ) {
            suppressedReason = "SUPPRESSED_QUIET_HOURS";
          }

          // Deterministic A/B variant selection
          const variantKey =
            camp.ab_test_enabled && camp.ab_variants
              ? uid.charCodeAt(0) % 2 === 0
                ? "B"
                : "A"
              : "A";

          const baseTitle =
            variantKey === "B" && camp.ab_variants?.B?.hindiTitle
              ? camp.ab_variants.B.hindiTitle
              : camp.hindi_title || camp.title;

          const baseMsg =
            variantKey === "B" && camp.ab_variants?.B?.hindiMessage
              ? camp.ab_variants.B.hindiMessage
              : camp.hindi_message || camp.message;

          const vars: Record<string, string> = {
            student_name: sProf?.display_name || "अभ्यर्थी",
            exam_name: sProf?.target_exam || "RPSC / RSMSSB",
            expiry_date: sProf?.premium_until
              ? new Date(sProf.premium_until).toLocaleDateString("en-IN")
              : "N/A",
            revision_count: "",
            test_name: camp.name,
            score: "",
          };

          const finalTitle = renderVariables(baseTitle, vars);
          const finalBody = renderVariables(baseMsg, vars);

          for (const ch of channels) {
            const idempKey = `${isTest ? "test_" : ""}camp_${camp.id}_${uid}_${ch}`;

            if (suppressedReason) {
              suppressedCount++;
              queueRows.push({
                campaign_id: camp.id,
                user_id: uid,
                channel: ch,
                variant_key: variantKey,
                idempotency_key: idempKey,
                status: suppressedReason,
                payload: { title: finalTitle, body: finalBody },
              });
              continue;
            }

            if (ch === "in_app") {
              const rawPayloadUrl = typeof camp.deep_link_payload?.url === "string" ? camp.deep_link_payload.url.trim() : "";
              const rawScreen = typeof camp.deep_link_screen === "string" ? camp.deep_link_screen.trim() : "";
              const resolvedActionUrl =
                rawScreen === "custom_url" && isSafeCampaignUrl(rawPayloadUrl)
                  ? rawPayloadUrl.slice(0, 500)
                  : rawScreen && rawScreen !== "home" && SAFE_SCREEN_RE.test(rawScreen)
                    ? `disha://tab/${rawScreen}`
                    : null;
              directInserts.push({
                user_id: uid,
                sent_by: user.id,
                title: finalTitle,
                message: finalBody,
                type: camp.priority === "urgent" ? "warning" : "info",
                ...(resolvedActionUrl ? { action_url: resolvedActionUrl } : {}),
              });
              queueRows.push({
                campaign_id: camp.id,
                user_id: uid,
                channel: ch,
                variant_key: variantKey,
                idempotency_key: idempKey,
                status: "DELIVERED",
                payload: { title: finalTitle, body: finalBody, deepLink: camp.deep_link_screen },
                attempt_count: 1,
              });
            } else if (ch === "web_push") {
              if (!hasWebPush) {
                failedCount++;
                queueRows.push({
                  campaign_id: camp.id,
                  user_id: uid,
                  channel: ch,
                  variant_key: variantKey,
                  idempotency_key: idempKey,
                  status: "FAILED",
                  payload: { title: finalTitle, body: finalBody, deepLink: camp.deep_link_screen },
                  attempt_count: 1,
                  error_message: "VAPID keys not configured on server.",
                });
              } else {
                webPushJobs.push({ uid, title: finalTitle, body: finalBody, idempKey });
                queueRows.push({
                  campaign_id: camp.id,
                  user_id: uid,
                  channel: ch,
                  variant_key: variantKey,
                  idempotency_key: idempKey,
                  status: "DELIVERED",
                  payload: { title: finalTitle, body: finalBody, deepLink: camp.deep_link_screen },
                  attempt_count: 1,
                });
              }
            } else if (ch === "android_push") {
              if (!hasAndroidPush || !fcmAccessToken || !fcmProjectId) {
                failedCount++;
                queueRows.push({
                  campaign_id: camp.id,
                  user_id: uid,
                  channel: ch,
                  variant_key: variantKey,
                  idempotency_key: idempKey,
                  status: "FAILED",
                  payload: { title: finalTitle, body: finalBody },
                  attempt_count: 1,
                  error_message: "FIREBASE_SERVICE_ACCOUNT_JSON not configured or invalid on server.",
                });
              } else {
                androidPushJobs.push({ uid, title: finalTitle, body: finalBody, idempKey });
                queueRows.push({
                  campaign_id: camp.id,
                  user_id: uid,
                  channel: ch,
                  variant_key: variantKey,
                  idempotency_key: idempKey,
                  status: "DELIVERED",
                  payload: { title: finalTitle, body: finalBody },
                  attempt_count: 1,
                });
              }
            } else if (ch === "email") {
              if (!resendApiKey) {
                failedCount++;
                queueRows.push({
                  campaign_id: camp.id,
                  user_id: uid,
                  channel: ch,
                  variant_key: variantKey,
                  idempotency_key: idempKey,
                  status: "FAILED",
                  payload: { title: finalTitle, body: finalBody },
                  attempt_count: 1,
                  error_message: "Email provider API key not configured.",
                });
              }
            }
          }
        }

        if (directInserts.length > 0) {
          const { error: directErr } = await supabaseAdmin.from("user_direct_notifications").insert(directInserts);
          if (directErr) {
            console.error("[smart-notification-dispatcher] Direct notification insert error:", directErr.message);
            failedCount += directInserts.length;
            for (const qRow of queueRows) {
              if (qRow.channel === "in_app" && qRow.status === "DELIVERED") {
                qRow.status = "FAILED";
                qRow.error_message = "In-app inbox insert failed";
              }
            }
          } else {
            deliveredCount += directInserts.length;
          }
        }
        if (androidPushJobs.length > 0 && fcmAccessToken && fcmProjectId) {
          const uids = [...new Set(androidPushJobs.map((j) => j.uid))];
          const { data: fcmRows } = await supabaseAdmin
            .from("fcm_tokens")
            .select("id, user_id, token")
            .in("user_id", uids)
            .eq("is_active", true);

          const tokensByUser = new Map<string, Array<{ id: string; token: string }>>();
          for (const r of fcmRows || []) {
            const list = tokensByUser.get(r.user_id) || [];
            list.push({ id: r.id, token: r.token });
            tokensByUser.set(r.user_id, list);
          }

          const staleFcmIds: string[] = [];
          const fcmEndpoint = `https://fcm.googleapis.com/v1/projects/${fcmProjectId}/messages:send`;
          for (const job of androidPushJobs) {
            const userTokens = tokensByUser.get(job.uid) || [];
            if (userTokens.length === 0) {
              for (const qRow of queueRows) {
                if (qRow.idempotency_key === job.idempKey) {
                  qRow.status = "SKIPPED";
                  qRow.error_message = "No active Android FCM token";
                }
              }
              continue;
            }
            let jobDelivered = false;
            for (const t of userTokens) {
              const resp = await fetch(fcmEndpoint, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${fcmAccessToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  message: {
                    token: t.token,
                    notification: { title: job.title, body: job.body },
                    data: {
                      mode: "campaign",
                      ...(typeof camp.deep_link_screen === "string" && SAFE_SCREEN_RE.test(camp.deep_link_screen.trim())
                        ? { deepLink: camp.deep_link_screen.trim() }
                        : {}),
                    },
                    android: {
                      priority: "high",
                      notification: { sound: "default", channel_id: "disha_default_channel" },
                    },
                  },
                }),
                signal: AbortSignal.timeout(10_000),
              });
              if (resp.ok) {
                jobDelivered = true;
              } else {
                const errBody = await resp.text().catch(() => "");
                if (errBody.includes("UNREGISTERED") || errBody.includes("NOT_FOUND")) {
                  staleFcmIds.push(t.id);
                }
              }
            }
            if (jobDelivered) {
              deliveredCount++;
            } else {
              failedCount++;
              for (const qRow of queueRows) {
                if (qRow.idempotency_key === job.idempKey) {
                  qRow.status = "FAILED";
                  qRow.error_message = "FCM delivery failed";
                }
              }
            }
          }
          if (staleFcmIds.length > 0) {
            await supabaseAdmin.from("fcm_tokens").update({ is_active: false }).in("id", staleFcmIds);
          }
        }

        if (webPushJobs.length > 0 && hasWebPush) {
          const uids = [...new Set(webPushJobs.map((j) => j.uid))];
          const { data: webRows } = await supabaseAdmin
            .from("push_subscriptions")
            .select("id, user_id, endpoint, p256dh, auth")
            .in("user_id", uids)
            .eq("is_active", true);

          const subsByUser = new Map<string, Array<{ id: string; endpoint: string; p256dh: string; auth: string }>>();
          for (const r of webRows || []) {
            const list = subsByUser.get(r.user_id) || [];
            list.push({ id: r.id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth });
            subsByUser.set(r.user_id, list);
          }

          const staleWebIds: string[] = [];
          for (const job of webPushJobs) {
            const userSubs = subsByUser.get(job.uid) || [];
            if (userSubs.length === 0) {
              for (const qRow of queueRows) {
                if (qRow.idempotency_key === job.idempKey) {
                  qRow.status = "SKIPPED";
                  qRow.error_message = "No active Web Push subscription";
                }
              }
              continue;
            }
            const payload = JSON.stringify({
              title: job.title,
              body: job.body,
              url: "/",
              tag: `disha-camp-${camp.id}`,
            });
            let jobDelivered = false;
            for (const sub of userSubs) {
              try {
                await webpush.sendNotification(
                  { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                  payload
                );
                jobDelivered = true;
              } catch (err: any) {
                if (err?.statusCode === 404 || err?.statusCode === 410) {
                  staleWebIds.push(sub.id);
                }
              }
            }
            if (jobDelivered) {
              deliveredCount++;
            } else {
              failedCount++;
              for (const qRow of queueRows) {
                if (qRow.idempotency_key === job.idempKey) {
                  qRow.status = "FAILED";
                  qRow.error_message = "Web Push delivery failed";
                }
              }
            }
          }
          if (staleWebIds.length > 0) {
            await supabaseAdmin.from("push_subscriptions").update({ is_active: false }).in("id", staleWebIds);
          }
        }

        if (queueRows.length > 0) {
          const { error: qErr } = await supabaseAdmin
            .from("notification_delivery_queue")
            .upsert(queueRows, { onConflict: "idempotency_key", ignoreDuplicates: true });
          if (qErr) {
            console.warn("[smart-notification-dispatcher] Queue upsert warning:", qErr.message);
          }
        }
      }

      if (!isTest) {
        await supabaseAdmin
          .from("notification_campaigns")
          .update({
            status: "COMPLETED",
            sent_count: (camp.sent_count || 0) + targetIds.length,
            delivered_count: (camp.delivered_count || 0) + deliveredCount,
            failed_count: (camp.failed_count || 0) + failedCount,
            updated_at: new Date().toISOString(),
          })
          .eq("id", camp.id);

        await supabaseAdmin.from("admin_audit_logs").insert({
          actor_id: user.id,
          actor_email: user.email || null,
          module: "notifications",
          action: "DISPATCH",
          target_type: "notification_campaign",
          target_id: camp.id,
          details: { targetCount: targetIds.length, deliveredCount, failedCount, suppressedCount },
        });
      } else {
        await supabaseAdmin.from("admin_audit_logs").insert({
          actor_id: user.id,
          actor_email: user.email || null,
          module: "notifications",
          action: "TEST_DISPATCH",
          target_type: "notification_campaign",
          target_id: camp.id,
          details: { targetCount: targetIds.length, deliveredCount, failedCount, suppressedCount, testUserIds: targetIds },
        });
      }

      return new Response(
        JSON.stringify({
          success: true,
          isTest,
          targeted: targetIds.length,
          deliveredCount,
          failedCount,
          suppressedCount,
        }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    if (action === "run_scheduled") {
      const nowIso = new Date().toISOString();
      const istFormatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hour12: false,
      });
      const istParts = Object.fromEntries(istFormatter.formatToParts(new Date()).map((p) => [p.type, p.value]));
      const todayIST = `${istParts.year}-${istParts.month}-${istParts.day}`;
      const currentHourIST = istParts.hour;

      // 1. Find due scheduled campaigns
      const { data: dueCampaigns } = await supabaseAdmin
        .from("notification_campaigns")
        .select("id")
        .eq("status", "SCHEDULED")
        .lte("scheduled_at", nowIso)
        .limit(10);

      // 2. Find due enabled automation rules matching current IST hour & cooldown
      const { data: rules } = await supabaseAdmin
        .from("notification_automation_rules")
        .select("*")
        .eq("is_enabled", true)
        .not("schedule_time", "is", null);

      const { data: templates } = await supabaseAdmin.from("notification_templates").select("*").eq("is_active", true);
      const tplMap = new Map((templates || []).map((t: any) => [t.template_key, t]));

      let fcmAccessToken: string | null = null;
      let fcmProjectId: string | null = null;
      if (hasAndroidPush) {
        try {
          const sa = JSON.parse(rawSa);
          fcmProjectId = sa.project_id;
          fcmAccessToken = await getGoogleAccessToken(sa);
        } catch (e: any) {
          console.error("[smart-notification-dispatcher] Cron FCM OAuth init error:", e?.message || e);
        }
      }
      if (hasWebPush) {
        webpush.setVapidDetails("mailto:support@dishapyq.online", vapidPublicKey, vapidPrivateKey);
      }

      const ruleResults: Array<{ ruleKey: string; targeted: number; delivered: number; skippedReason?: string }> = [];
      for (const rule of rules || []) {
        const ruleHour = String(rule.schedule_time || "").slice(0, 2);
        if (ruleHour !== currentHourIST) continue;
        const cooldownMs = Math.max(1, Number(rule.cooldown_hours || 24) - 0.5) * 3600000;
        if (rule.last_executed_at) {
          const elapsedMs = Date.now() - new Date(rule.last_executed_at).getTime();
          if (elapsedMs < cooldownMs) continue;
        }

        const tpl = tplMap.get(rule.template_key);
        if (!tpl) continue;

        // Atomically claim this rule run before sending so overlapping cron runs / retries cannot double-fire.
        const cooldownCutoffIso = new Date(Date.now() - cooldownMs).toISOString();
        const { data: claimedRows, error: claimErr } = await supabaseAdmin
          .from("notification_automation_rules")
          .update({ last_executed_at: nowIso, updated_at: nowIso })
          .eq("id", rule.id)
          .or(`last_executed_at.is.null,last_executed_at.lte.${cooldownCutoffIso}`)
          .select("id");
        if (claimErr || !claimedRows || claimedRows.length === 0) {
          ruleResults.push({ ruleKey: rule.rule_key, targeted: 0, delivered: 0, skippedReason: "already_claimed" });
          continue;
        }

        // For daily_challenge_alert, never emit a hardcoded fake "नया टेस्ट शुरू: दैनिक 20-20 चैलेंज" alert
        // when no live test is actually running today.
        let dynamicTestName = "";
        let dailyChallengeScope = todayIST;
        if (rule.rule_key === "daily_challenge_alert") {
          const nowMs = Date.now();
          const { data: candidateTests } = await supabaseAdmin
            .from("live_tests")
            .select("id, title, hindi_title, status, start_time, end_time")
            .order("start_time", { ascending: false })
            .limit(20);
          const liveTest = (candidateTests || []).find((t: any) => {
            const st = String(t.status || "").toLowerCase();
            if (st === "live" || st === "active") return true;
            const startMs = t.start_time ? Date.parse(t.start_time) : NaN;
            const endMs = t.end_time ? Date.parse(t.end_time) : NaN;
            return Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= nowMs && endMs >= nowMs;
          });
          if (!liveTest) {
            ruleResults.push({ ruleKey: rule.rule_key, targeted: 0, delivered: 0, skippedReason: "no_active_live_test" });
            continue;
          }
          dynamicTestName = String(liveTest.hindi_title || liveTest.title || "").trim();
          if (!dynamicTestName) {
            ruleResults.push({ ruleKey: rule.rule_key, targeted: 0, delivered: 0, skippedReason: "untitled_live_test" });
            continue;
          }
          // Scope idempotency to the specific test ID so the same test is announced only once, not repeated daily.
          dailyChallengeScope = `test_${liveTest.id}`;
        }

        const segmentMap: Record<string, string> = {
          premium_expiry_warning: "expiring_premium",
          renewal_reminder: "expired_premium",
          daily_study_reminder: "active_users",
          inactivity_recovery: "inactive_users",
          daily_challenge_alert: "all",
        };
        const segmentType = segmentMap[rule.rule_key] || "all";

        const { data: segRes } = await supabaseAdmin.rpc("compute_notification_segment", {
          p_filters: { segmentType },
          p_limit: 500,
        });
        const rawUids: string[] = Array.isArray(segRes?.userIds) ? segRes.userIds : [];
        const uids: string[] = [...new Set(rawUids.filter((u): u is string => typeof u === "string" && u.length > 0))];
        if (uids.length === 0) {
          ruleResults.push({ ruleKey: rule.rule_key, targeted: 0, delivered: 0 });
          continue;
        }

        const runScope = rule.rule_key === "daily_challenge_alert" ? dailyChallengeScope : todayIST;
        const idempKeyFor = (uid: string, channel: "in_app" | "push") =>
          `auto_${rule.rule_key}_${runScope}_${uid}_${channel}`;

        // Pre-send idempotency check: skip any user/channel already recorded in notification_delivery_queue.
        const candidateKeys = uids.flatMap((uid) => [idempKeyFor(uid, "in_app"), idempKeyFor(uid, "push")]);
        const existingKeys = new Set<string>();
        for (let i = 0; i < candidateKeys.length; i += 400) {
          const slice = candidateKeys.slice(i, i + 400);
          const { data: existingRows } = await supabaseAdmin
            .from("notification_delivery_queue")
            .select("idempotency_key")
            .in("idempotency_key", slice);
          for (const row of existingRows || []) {
            if (row?.idempotency_key) existingKeys.add(row.idempotency_key);
          }
        }

        const { data: profs } = await supabaseAdmin
          .from("profiles")
          .select("id, display_name, target_exam, premium_until")
          .in("id", uids);
        const { data: prefs } = await supabaseAdmin
          .from("notification_student_preferences")
          .select("*")
          .in("user_id", uids);
        const profMap = new Map((profs || []).map((p: any) => [p.id, p]));
        const prefMap = new Map((prefs || []).map((p: any) => [p.user_id, p]));

        const directEntries: Array<{ idempKey: string; row: any }> = [];
        const inAppQueueRows: any[] = [];
        const ruleChannels: string[] = Array.isArray(rule.channels) ? rule.channels : ["in_app", "web_push"];
        const sendInApp = ruleChannels.includes("in_app");
        const sendWebPush = ruleChannels.includes("web_push");
        const sendAndroidPush = ruleChannels.includes("android_push") || ruleChannels.includes("web_push");
        const titleTemplate = tpl.title_hi || tpl.title_en;
        const msgTemplate = tpl.message_hi || tpl.message_en;

        const pushTargets: Array<{ uid: string; title: string; body: string; idempKey: string }> = [];

        for (const uid of uids) {
          const pPref = prefMap.get(uid);
          if (pPref?.opted_out_all) continue;
          const sProf = profMap.get(uid);
          const vars: Record<string, string> = {
            student_name: sProf?.display_name || "अभ्यर्थी",
            exam_name: sProf?.target_exam || "RPSC / RSMSSB",
            expiry_date: sProf?.premium_until ? new Date(sProf.premium_until).toLocaleDateString("en-IN") : "N/A",
            revision_count: "5+",
            test_name: dynamicTestName || "नया मॉक टेस्ट",
            score: "",
          };
          const title = renderVariables(titleTemplate, vars);
          const messageBody = renderVariables(msgTemplate, vars);

          const pushIdempKey = idempKeyFor(uid, "push");
          if ((sendWebPush || sendAndroidPush) && !existingKeys.has(pushIdempKey)) {
            pushTargets.push({ uid, title, body: messageBody, idempKey: pushIdempKey });
          }

          const inAppIdempKey = idempKeyFor(uid, "in_app");
          if (sendInApp && !existingKeys.has(inAppIdempKey)) {
            const ruleDeepLink = typeof tpl.default_deep_link === "string" ? tpl.default_deep_link.trim() : "";
            const ruleActionUrl =
              ruleDeepLink && ruleDeepLink !== "home" && SAFE_SCREEN_RE.test(ruleDeepLink)
                ? `disha://tab/${ruleDeepLink}`
                : null;
            directEntries.push({
              idempKey: inAppIdempKey,
              row: {
                user_id: uid,
                title,
                message: messageBody,
                type: rule.priority === "urgent" ? "warning" : "info",
                ...(ruleActionUrl ? { action_url: ruleActionUrl } : {}),
              },
            });
            inAppQueueRows.push({
              automation_rule_key: rule.rule_key,
              user_id: uid,
              channel: "in_app",
              idempotency_key: inAppIdempKey,
              status: "DELIVERED",
              payload: { title, body: messageBody },
              attempt_count: 1,
            });
          }
        }

        let delivered = 0;
        // Reserve idempotency keys BEFORE inserting into user_direct_notifications so only newly claimed rows are sent.
        if (inAppQueueRows.length > 0 && directEntries.length > 0) {
          const { data: reservedRows, error: qErr } = await supabaseAdmin
            .from("notification_delivery_queue")
            .upsert(inAppQueueRows, { onConflict: "idempotency_key", ignoreDuplicates: true })
            .select("idempotency_key");
          if (!qErr && reservedRows && reservedRows.length > 0) {
            const reservedSet = new Set(reservedRows.map((r: any) => r.idempotency_key));
            const rowsToInsert = directEntries.filter((e) => reservedSet.has(e.idempKey)).map((e) => e.row);
            if (rowsToInsert.length > 0) {
              const { error: dErr } = await supabaseAdmin.from("user_direct_notifications").insert(rowsToInsert);
              if (!dErr) delivered += rowsToInsert.length;
            }
          }
        }

        const collapseTag = `disha-auto-${rule.rule_key}-${runScope}`;
        const pushDeliveredKeys = new Set<string>();

        // Send Web Push + Android FCM v1 for eligible, non-duplicate users
        if (pushTargets.length > 0 && sendWebPush && hasWebPush) {
          const targetUids = pushTargets.map((t) => t.uid);
          const { data: webRows } = await supabaseAdmin
            .from("push_subscriptions")
            .select("id, user_id, endpoint, p256dh, auth")
            .in("user_id", targetUids)
            .eq("is_active", true);
          const targetMap = new Map(pushTargets.map((t) => [t.uid, t]));
          const seenEndpoints = new Set<string>();
          const staleWebIds: string[] = [];
          for (const sub of webRows || []) {
            if (!sub.endpoint || seenEndpoints.has(sub.endpoint)) continue;
            seenEndpoints.add(sub.endpoint);
            const msg = targetMap.get(sub.user_id);
            if (!msg) continue;
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                JSON.stringify({ title: msg.title, body: msg.body, url: "/", tag: collapseTag, renotify: false })
              );
              delivered++;
              pushDeliveredKeys.add(msg.idempKey);
            } catch (err: any) {
              if (err?.statusCode === 404 || err?.statusCode === 410) staleWebIds.push(sub.id);
            }
          }
          if (staleWebIds.length > 0) {
            await supabaseAdmin.from("push_subscriptions").update({ is_active: false }).in("id", staleWebIds);
          }
        }

        if (pushTargets.length > 0 && sendAndroidPush && hasAndroidPush && fcmAccessToken && fcmProjectId) {
          const targetUids = pushTargets.map((t) => t.uid);
          const { data: fcmRows } = await supabaseAdmin
            .from("fcm_tokens")
            .select("id, user_id, token")
            .in("user_id", targetUids)
            .eq("is_active", true);
          const targetMap = new Map(pushTargets.map((t) => [t.uid, t]));
          const seenTokens = new Set<string>();
          const staleFcmIds: string[] = [];
          const fcmEndpoint = `https://fcm.googleapis.com/v1/projects/${fcmProjectId}/messages:send`;
          for (const row of fcmRows || []) {
            if (!row.token || seenTokens.has(row.token)) continue;
            seenTokens.add(row.token);
            const msg = targetMap.get(row.user_id);
            if (!msg) continue;
            const resp = await fetch(fcmEndpoint, {
              method: "POST",
              headers: { Authorization: `Bearer ${fcmAccessToken}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                message: {
                  token: row.token,
                  notification: { title: msg.title, body: msg.body },
                  data: { mode: "automation", ruleKey: rule.rule_key, tag: collapseTag },
                  android: {
                    priority: "high",
                    collapse_key: collapseTag.slice(0, 64),
                    notification: {
                      sound: "default",
                      channel_id: "disha_default_channel",
                      tag: collapseTag,
                    },
                  },
                },
              }),
              signal: AbortSignal.timeout(10_000),
            });
            if (resp.ok) {
              delivered++;
              pushDeliveredKeys.add(msg.idempKey);
            } else {
              const errBody = await resp.text().catch(() => "");
              if (errBody.includes("UNREGISTERED") || errBody.includes("NOT_FOUND")) staleFcmIds.push(row.id);
            }
          }
          if (staleFcmIds.length > 0) {
            await supabaseAdmin.from("fcm_tokens").update({ is_active: false }).in("id", staleFcmIds);
          }
        }

        if (pushDeliveredKeys.size > 0) {
          const pushQueueRows = pushTargets
            .filter((t) => pushDeliveredKeys.has(t.idempKey))
            .map((t) => ({
              automation_rule_key: rule.rule_key,
              user_id: t.uid,
              channel: "web_push",
              idempotency_key: t.idempKey,
              status: "DELIVERED",
              payload: { title: t.title, body: t.body },
              attempt_count: 1,
            }));
          await supabaseAdmin
            .from("notification_delivery_queue")
            .upsert(pushQueueRows, { onConflict: "idempotency_key", ignoreDuplicates: true });
        }

        await supabaseAdmin
          .from("notification_automation_rules")
          .update({
            total_triggered_count: (rule.total_triggered_count || 0) + 1,
            updated_at: nowIso,
          })
          .eq("id", rule.id);

        ruleResults.push({ ruleKey: rule.rule_key, targeted: uids.length, delivered });
      }

      return new Response(
        JSON.stringify({
          success: true,
          istHour: currentHourIST,
          dueScheduledCampaigns: (dueCampaigns || []).map((c: any) => c.id),
          ruleResults,
        }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: false, error: "Unsupported action" }),
      { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[smart-notification-dispatcher] Error:", err?.message || err);
    return new Response(
      JSON.stringify({ success: false, error: "Internal dispatch error" }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
