import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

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
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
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

Deno.serve(async (req: Request) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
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

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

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

    const body = await req.json().catch(() => ({}));
    const action = body?.action || "dispatch_campaign";

    // Check configured external channels accurately
    const fcmServerKey = Deno.env.get("FCM_SERVER_KEY") || "";
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
    const resendApiKey = Deno.env.get("RESEND_API_KEY") || "";

    if (action === "channel_capabilities") {
      return new Response(
        JSON.stringify({
          success: true,
          channels: {
            in_app: { configured: true, label: "Real-time In-App Inbox (Supabase)" },
            web_push: {
              configured: Boolean(vapidPrivateKey),
              label: vapidPrivateKey ? "VAPID Web Push Ready" : "Service Worker Local Only (VAPID key not set)",
            },
            android_push: {
              configured: Boolean(fcmServerKey),
              label: fcmServerKey ? "FCM Server Key Configured" : "FCM_SERVER_KEY not set in secrets",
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
      const testUserIds: string[] = Array.isArray(body?.testUserIds) ? body.testUserIds : [];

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

      // Process in controlled batches
      for (let i = 0; i < targetIds.length; i += batchSize) {
        const chunk = targetIds.slice(i, i + batchSize);
        const directInserts: any[] = [];
        const queueRows: any[] = [];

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
              directInserts.push({
                user_id: uid,
                sent_by: user.id,
                title: finalTitle,
                message: finalBody,
                type: camp.priority === "urgent" ? "warning" : "info",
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
              queueRows.push({
                campaign_id: camp.id,
                user_id: uid,
                channel: ch,
                variant_key: variantKey,
                idempotency_key: idempKey,
                status: vapidPrivateKey ? "ACCEPTED_BY_PROVIDER" : "FAILED",
                payload: { title: finalTitle, body: finalBody, deepLink: camp.deep_link_screen },
                attempt_count: 1,
                error_message: vapidPrivateKey ? null : "VAPID_PRIVATE_KEY not configured on server.",
              });
              if (!vapidPrivateKey) failedCount++;
            } else if (ch === "android_push") {
              if (!fcmServerKey) {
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
                  error_message: "FCM_SERVER_KEY not configured on server.",
                });
              } else {
                // Provider present -> queued for FCM HTTP v1 push
                queueRows.push({
                  campaign_id: camp.id,
                  user_id: uid,
                  channel: ch,
                  variant_key: variantKey,
                  idempotency_key: idempKey,
                  status: "ACCEPTED_BY_PROVIDER",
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
