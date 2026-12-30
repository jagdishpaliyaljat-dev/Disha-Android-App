import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

type CrmAdminRole =
  | "super_admin"
  | "admin"
  | "student_support"
  | "support_agent"
  | "finance_manager"
  | "content_manager"
  | "content_reviewer"
  | "sme_teacher"
  | "readonly_analyst";

type PermissionKey =
  | "view_student_data"
  | "view_pii"
  | "edit_student_info"
  | "manage_memberships"
  | "view_payment_details"
  | "manage_configurations"
  | "publish_global_changes"
  | "restrict_accounts"
  | "export_sensitive_data"
  | "manage_support_tickets"
  | "emergency_kill_switch";

const ROLE_PERMISSIONS: Record<CrmAdminRole, Set<PermissionKey>> = {
  super_admin: new Set([
    "view_student_data",
    "view_pii",
    "edit_student_info",
    "manage_memberships",
    "view_payment_details",
    "manage_configurations",
    "publish_global_changes",
    "restrict_accounts",
    "export_sensitive_data",
    "manage_support_tickets",
    "emergency_kill_switch",
  ]),
  admin: new Set([
    "view_student_data",
    "view_pii",
    "edit_student_info",
    "manage_memberships",
    "view_payment_details",
    "manage_configurations",
    "publish_global_changes",
    "restrict_accounts",
    "export_sensitive_data",
    "manage_support_tickets",
    "emergency_kill_switch",
  ]),
  student_support: new Set([
    "view_student_data",
    "view_pii",
    "edit_student_info",
    "view_payment_details",
    "manage_support_tickets",
    "restrict_accounts",
  ]),
  support_agent: new Set([
    "view_student_data",
    "view_pii",
    "view_payment_details",
    "manage_support_tickets",
  ]),
  finance_manager: new Set([
    "view_student_data",
    "view_pii",
    "manage_memberships",
    "view_payment_details",
    "export_sensitive_data",
  ]),
  content_manager: new Set([
    "view_student_data",
    "manage_configurations",
    "manage_support_tickets",
  ]),
  content_reviewer: new Set([
    "manage_support_tickets",
  ]),
  sme_teacher: new Set([]),
  readonly_analyst: new Set([
    "view_student_data",
  ]),
};

const FALLBACK_SUPER_ADMINS = new Set([
  "jagdishpaliyaljat@gmail.com",
  "jagdishpaliyaljat2003@gmail.com",
  "zdpaliyal@gmail.com",
  "kamleshchoudhary96022@gmail.com",
  "disha2020prep@gmail.com",
]);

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
  const allowed = [DEFAULT_ORIGIN, "https://dishapyq.online", "https://www.dishapyq.online", "https://localhost", "http://localhost", "capacitor://localhost"];
  let isAllowed = Boolean(origin && allowed.includes(origin));
  if (!isAllowed && origin) {
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (
        ((parsed.protocol === "http:" || parsed.protocol === "https:") && (host === "localhost" || host === "127.0.0.1")) ||
        (parsed.protocol === "https:" && (/^disha[a-z0-9-]*\.vercel\.app$/i.test(host) || host === "dishapyq.online" || host.endsWith(".dishapyq.online")))
      ) {
        isAllowed = true;
      }
    } catch {}
  }
  const allowOrigin = isAllowed && origin ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

// Per-instance rate limit window for sensitive mutations
const sensitiveActionTimestamps = new Map<string, number[]>();
function checkRateLimit(actorId: string, actionKey: string, maxPerMinute = 20): boolean {
  const key = `${actorId}:${actionKey}`;
  const now = Date.now();
  const recent = (sensitiveActionTimestamps.get(key) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= maxPerMinute) return false;
  recent.push(now);
  sensitiveActionTimestamps.set(key, recent);
  return true;
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || token === supabaseAnonKey) {
      return json({ success: false, error: "Authentication required" }, 401);
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user) {
      return json({ success: false, error: "Session expired" }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Resolve authoritative role from profiles / app_metadata / app_settings.admin_emails / bootstrap allowlist
    const superAdminEmails = new Set(Array.from(FALLBACK_SUPER_ADMINS, (e) => e.toLowerCase()));
    try {
      const { data: adminEmailsRow } = await supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "admin_emails")
        .maybeSingle();
      const rawEmails: unknown = Array.isArray(adminEmailsRow?.value)
        ? adminEmailsRow.value
        : Array.isArray((adminEmailsRow?.value as any)?.emails)
          ? (adminEmailsRow.value as any).emails
          : [];
      for (const item of rawEmails as unknown[]) {
        const em = String(item || "").trim().toLowerCase();
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) superAdminEmails.add(em);
      }
    } catch {}

    const { data: actorProfile } = await supabaseAdmin
      .from("profiles")
      .select("role, staff_role, staff_status, email")
      .eq("id", user.id)
      .maybeSingle();

    const emailLower = String(user.email || "").toLowerCase();
    if (String(actorProfile?.staff_status || "").toLowerCase() === "suspended") {
      return json({ success: false, error: "Suspended staff account cannot perform CRM actions" }, 403);
    }

    let callerRole: CrmAdminRole | null = null;
    if (superAdminEmails.has(emailLower) || user.app_metadata?.role === "super_admin") {
      callerRole = "super_admin";
    } else if (actorProfile?.staff_status === "active" && actorProfile?.staff_role && actorProfile.staff_role in ROLE_PERMISSIONS) {
      callerRole = actorProfile.staff_role as CrmAdminRole;
    } else if (actorProfile?.role === "admin" || user.app_metadata?.role === "admin") {
      callerRole = "admin";
    }

    if (!callerRole) {
      return json({ success: false, error: "Administrator or authorized staff role required" }, 403);
    }

    const perms = ROLE_PERMISSIONS[callerRole];
    const hasPerm = (p: PermissionKey) => perms.has(p);

    const writeAudit = async (entry: {
      module: "app_config" | "feature_control" | "student_crm" | "support" | "membership" | "security" | "export";
      action: string;
      target_type: string;
      target_id?: string;
      target_user_id?: string | null;
      reason?: string;
      details?: Record<string, unknown>;
    }) => {
      try {
        await supabaseAdmin.from("admin_audit_logs").insert({
          module: entry.module,
          action: entry.action,
          target_type: entry.target_type,
          target_id: entry.target_id || null,
          target_user_id: entry.target_user_id || null,
          actor_id: user.id,
          actor_email: emailLower || "admin",
          actor_role: callerRole,
          reason: entry.reason || "",
          details: entry.details || {},
        });
      } catch {}
    };

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    // =========================================================================
    // APP CONFIGURATION CENTER ACTIONS
    // =========================================================================
    if (action === "save_draft_config" || action === "publish_config" || action === "schedule_config") {
      const requiredPerm: PermissionKey = action === "save_draft_config" ? "manage_configurations" : "publish_global_changes";
      if (!hasPerm(requiredPerm)) {
        return json({ success: false, error: `Permission denied: ${requiredPerm}` }, 403);
      }

      const configPayload = body?.config;
      const releaseNotes = String(body?.releaseNotes || "").slice(0, 1000);
      const scheduledFor = body?.scheduledFor ? String(body.scheduledFor) : null;

      if (!configPayload || typeof configPayload !== "object") {
        return json({ success: false, error: "Invalid configuration payload" }, 400);
      }

      if (action === "schedule_config" && (!scheduledFor || Number.isNaN(Date.parse(scheduledFor)))) {
        return json({ success: false, error: "Valid future scheduledFor timestamp is required" }, 400);
      }

      const { data: latestVerRow } = await supabaseAdmin
        .from("app_configuration_versions")
        .select("version_number")
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextVersion = Number(latestVerRow?.version_number || 0) + 1;
      const cacheVersion = `cfg_v${nextVersion}_${Date.now()}`;
      const stampedConfig = {
        ...configPayload,
        versionNumber: nextVersion,
        cacheVersion,
        updatedAt: new Date().toISOString(),
        updatedBy: emailLower,
      };

      const versionStatus = action === "publish_config" ? "published" : action === "schedule_config" ? "scheduled" : "draft";

      if (action === "publish_config") {
        // Archive previous published snapshots atomically before promoting new version
        await supabaseAdmin
          .from("app_configuration_versions")
          .update({ status: "archived" })
          .eq("status", "published");

        await supabaseAdmin.from("app_settings").upsert(
          {
            key: "app_global_configuration_live",
            value: stampedConfig,
            description: releaseNotes || `Published configuration v${nextVersion}`,
            updated_at: new Date().toISOString(),
            updated_by: emailLower,
          },
          { onConflict: "key" }
        );
      } else {
        await supabaseAdmin.from("app_settings").upsert(
          {
            key: "app_global_configuration_draft",
            value: stampedConfig,
            description: `Draft v${nextVersion}`,
            updated_at: new Date().toISOString(),
            updated_by: emailLower,
          },
          { onConflict: "key" }
        );
      }

      const { data: insertedVer, error: verErr } = await supabaseAdmin
        .from("app_configuration_versions")
        .insert({
          version_number: nextVersion,
          status: versionStatus,
          config_payload: stampedConfig,
          release_notes: releaseNotes,
          scheduled_for: action === "schedule_config" ? scheduledFor : null,
          created_by: user.id,
          created_by_email: emailLower,
          published_by: action === "publish_config" ? user.id : null,
          published_by_email: action === "publish_config" ? emailLower : null,
          published_at: action === "publish_config" ? new Date().toISOString() : null,
        })
        .select()
        .single();

      if (verErr) {
        console.error("[admin-crm-config] version save failed:", verErr.message);
        return json({ success: false, error: "Failed to save configuration version" }, 500);
      }

      await writeAudit({
        module: "app_config",
        action: action.toUpperCase(),
        target_type: "app_configuration_version",
        target_id: insertedVer.id,
        reason: releaseNotes || `Version ${nextVersion}`,
        details: { versionNumber: nextVersion, status: versionStatus, cacheVersion },
      });

      return json({ success: true, version: insertedVer, config: stampedConfig });
    }

    if (action === "rollback_config") {
      if (!hasPerm("publish_global_changes")) {
        return json({ success: false, error: "Permission denied: publish_global_changes" }, 403);
      }
      if (!checkRateLimit(user.id, "rollback_config", 10)) {
        return json({ success: false, error: "Rate limit exceeded for configuration rollback" }, 429);
      }

      const versionId = String(body?.versionId || "");
      const reason = String(body?.reason || "Manual admin rollback");
      if (!versionId) return json({ success: false, error: "versionId is required" }, 400);

      const { data: targetVer, error: findErr } = await supabaseAdmin
        .from("app_configuration_versions")
        .select("*")
        .eq("id", versionId)
        .maybeSingle();

      if (findErr || !targetVer) return json({ success: false, error: "Target configuration version not found" }, 404);

      const { data: latestVerRow } = await supabaseAdmin
        .from("app_configuration_versions")
        .select("version_number")
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextVersion = Number(latestVerRow?.version_number || 0) + 1;
      const cacheVersion = `cfg_v${nextVersion}_rollback_${Date.now()}`;
      const restoredPayload = {
        ...(targetVer.config_payload || {}),
        versionNumber: nextVersion,
        cacheVersion,
        updatedAt: new Date().toISOString(),
        updatedBy: emailLower,
      };

      await supabaseAdmin
        .from("app_configuration_versions")
        .update({ status: "rolled_back" })
        .eq("status", "published");

      const { data: newVer, error: insErr } = await supabaseAdmin
        .from("app_configuration_versions")
        .insert({
          version_number: nextVersion,
          status: "published",
          config_payload: restoredPayload,
          release_notes: `Rollback to v${targetVer.version_number}: ${reason}`,
          created_by: user.id,
          created_by_email: emailLower,
          published_by: user.id,
          published_by_email: emailLower,
          published_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (insErr) {
        console.error("[admin-crm-config] rollback version insert failed:", insErr.message);
        return json({ success: false, error: "Failed to rollback configuration version" }, 500);
      }

      await supabaseAdmin.from("app_settings").upsert(
        {
          key: "app_global_configuration_live",
          value: restoredPayload,
          description: `Rolled back to v${targetVer.version_number}`,
          updated_at: new Date().toISOString(),
          updated_by: emailLower,
        },
        { onConflict: "key" }
      );

      await writeAudit({
        module: "app_config",
        action: "CONFIG_ROLLBACK",
        target_type: "app_configuration_version",
        target_id: newVer.id,
        reason,
        details: { fromVersion: targetVer.version_number, newVersion: nextVersion },
      });

      return json({ success: true, version: newVer, config: restoredPayload });
    }

    if (action === "emergency_kill_switch") {
      if (!hasPerm("emergency_kill_switch")) {
        return json({ success: false, error: "Permission denied: emergency_kill_switch" }, 403);
      }
      if (!checkRateLimit(user.id, "kill_switch", 15)) {
        return json({ success: false, error: "Rate limit exceeded" }, 429);
      }

      const switchKey = String(body?.switchKey || "");
      const enabled = Boolean(body?.enabled);
      const reason = String(body?.reason || "Emergency administrative intervention");

      const { data: liveRow } = await supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "app_global_configuration_live")
        .maybeSingle();

      const liveConfig: Record<string, any> = liveRow?.value || {};
      const killSwitches = { ...(liveConfig.killSwitches || {}) };
      const maintenance = { ...(liveConfig.maintenance || {}) };

      if (switchKey === "maintenance_mode") {
        maintenance.enabled = enabled;
        if (body?.message) maintenance.message = String(body.message);
      } else if (["globalReadOnlyMode", "disablePayments", "disableAllAds", "disableAITutor", "disableLiveBattles"].includes(switchKey)) {
        killSwitches[switchKey] = enabled;
      } else {
        return json({ success: false, error: "Unknown kill switch key" }, 400);
      }

      const nextConfig = {
        ...liveConfig,
        maintenance,
        killSwitches,
        cacheVersion: `cfg_kill_${Date.now()}`,
        updatedAt: new Date().toISOString(),
        updatedBy: emailLower,
      };

      await supabaseAdmin.from("app_settings").upsert(
        {
          key: "app_global_configuration_live",
          value: nextConfig,
          description: `Kill switch ${switchKey}=${enabled}`,
          updated_at: new Date().toISOString(),
          updated_by: emailLower,
        },
        { onConflict: "key" }
      );

      if (switchKey === "disableAllAds") {
        // Bridge safely with existing admob_config emergency switch if present
        const { data: admobRow } = await supabaseAdmin
          .from("app_settings")
          .select("value")
          .eq("key", "admob_config")
          .maybeSingle();
        if (admobRow?.value) {
          await supabaseAdmin.from("app_settings").upsert(
            {
              key: "admob_config",
              value: { ...(admobRow.value as Record<string, unknown>), emergencyKillSwitch: enabled },
              updated_at: new Date().toISOString(),
              updated_by: emailLower,
            },
            { onConflict: "key" }
          );
        }
      }

      await writeAudit({
        module: "security",
        action: "EMERGENCY_KILL_SWITCH",
        target_type: "kill_switch",
        target_id: switchKey,
        reason,
        details: { switchKey, enabled },
      });

      return json({ success: true, config: nextConfig });
    }

    // =========================================================================
    // STUDENT MEMBERSHIP MANAGEMENT (NEVER FORGES PAID CASHFREE ORDERS)
    // =========================================================================
    if (action === "manage_membership") {
      if (!hasPerm("manage_memberships")) {
        return json({ success: false, error: "Permission denied: manage_memberships" }, 403);
      }

      const operation = String(body?.operation || "");
      const targetUserId = String(body?.targetUserId || "").trim();
      const planId = String(body?.planId || "monthly").trim();
      const rawDays = body?.days !== undefined && body?.days !== null ? Number(body.days) : 30;
      if (!Number.isFinite(rawDays) || rawDays < 1 || rawDays > 36500) {
        return json({ success: false, error: "days must be a valid finite number between 1 and 36500" }, 400);
      }
      const days = Math.trunc(rawDays);
      const reason = String(body?.reason || "Admin membership action").trim() || "Admin membership action";

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return json({ success: false, error: "Valid targetUserId UUID is required" }, 400);
      }

      if (operation === "grant" && body?.planId) {
        const { data: planRow } = await supabaseAdmin
          .from("subscription_plans")
          .select("id")
          .eq("id", planId)
          .maybeSingle();
        if (!planRow) {
          return json({ success: false, error: "Invalid planId: plan does not exist" }, 400);
        }
      }

      const { data: targetProfile, error: profErr } = await supabaseAdmin
        .from("profiles")
        .select("id, email, is_premium, premium_plan, premium_until, vip_expiry")
        .eq("id", targetUserId)
        .maybeSingle();

      if (profErr || !targetProfile) return json({ success: false, error: "Student profile not found" }, 404);

      if (operation === "grant") {
        const expiresAt = new Date(Date.now() + days * 86400_000).toISOString();
        const { error: pUpdErr } = await supabaseAdmin
          .from("profiles")
          .update({
            is_premium: true,
            premium_plan: planId,
            premium_plan_id: planId,
            premium_until: expiresAt,
            vip_expiry: expiresAt,
            updated_at: new Date().toISOString(),
          })
          .eq("id", targetUserId);
        if (pUpdErr) return json({ success: false, error: "Failed to update student profile" }, 500);

        await supabaseAdmin
          .from("user_subscriptions")
          .update({ status: "superseded", updated_at: new Date().toISOString() })
          .eq("user_id", targetUserId)
          .eq("status", "active");

        // NOTE: order_id stays NULL for authorized manual grants — never fabricates a Cashfree payment order
        const { error: subInsErr } = await supabaseAdmin.from("user_subscriptions").insert({
          user_id: targetUserId,
          plan_id: planId,
          order_id: null,
          status: "active",
          starts_at: new Date().toISOString(),
          expires_at: expiresAt,
        });
        if (subInsErr) return json({ success: false, error: "Failed to record subscription grant" }, 500);

        await supabaseAdmin.from("subscription_audit_logs").insert({
          target_user_id: targetUserId,
          action: "GRANT",
          plan_id: planId,
          duration_days: days,
          performed_by: user.id,
          performed_by_email: emailLower,
          notes: `[CRM Manual Grant] ${reason}`,
        });

        await writeAudit({
          module: "membership",
          action: "MANUAL_MEMBERSHIP_GRANT",
          target_type: "user_subscription",
          target_id: planId,
          target_user_id: targetUserId,
          reason,
          details: { planId, days, expiresAt },
        });

        return json({ success: true, isPremium: true, planId, expiresAt });
      }

      if (operation === "extend") {
        const baseTs = Math.max(
          Date.now(),
          targetProfile.premium_until ? Date.parse(targetProfile.premium_until) : 0,
          targetProfile.vip_expiry ? Date.parse(targetProfile.vip_expiry) : 0
        );
        const newExpiry = new Date(baseTs + days * 86400_000).toISOString();

        const { error: profErr } = await supabaseAdmin
          .from("profiles")
          .update({
            is_premium: true,
            premium_until: newExpiry,
            vip_expiry: newExpiry,
            updated_at: new Date().toISOString(),
          })
          .eq("id", targetUserId);
        if (profErr) {
          console.error("[admin-crm-config] membership extend profile update failed:", profErr.message);
          return json({ success: false, error: "Failed to extend membership on profile" }, 500);
        }

        const { error: subErr } = await supabaseAdmin
          .from("user_subscriptions")
          .update({ expires_at: newExpiry, updated_at: new Date().toISOString() })
          .eq("user_id", targetUserId)
          .eq("status", "active");
        if (subErr) {
          console.error("[admin-crm-config] membership extend subscription update failed:", subErr.message);
          return json({ success: false, error: "Failed to extend active subscription" }, 500);
        }

        await supabaseAdmin.from("subscription_audit_logs").insert({
          target_user_id: targetUserId,
          action: "EXTEND",
          plan_id: targetProfile.premium_plan,
          duration_days: days,
          performed_by: user.id,
          performed_by_email: emailLower,
          notes: `[CRM Extend] ${reason}`,
        });

        await writeAudit({
          module: "membership",
          action: "MANUAL_MEMBERSHIP_EXTEND",
          target_type: "user_subscription",
          target_user_id: targetUserId,
          reason,
          details: { days, newExpiry },
        });

        return json({ success: true, isPremium: true, expiresAt: newExpiry });
      }

      if (operation === "revoke") {
        const { error: profErr } = await supabaseAdmin
          .from("profiles")
          .update({
            is_premium: false,
            premium_plan: "free",
            premium_plan_id: "free",
            premium_until: null,
            vip_expiry: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", targetUserId);
        if (profErr) {
          console.error("[admin-crm-config] membership revoke profile update failed:", profErr.message);
          return json({ success: false, error: "Failed to revoke membership on profile" }, 500);
        }

        const { error: subErr } = await supabaseAdmin
          .from("user_subscriptions")
          .update({ status: "cancelled", expires_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("user_id", targetUserId)
          .eq("status", "active");
        if (subErr) {
          console.error("[admin-crm-config] membership revoke subscription update failed:", subErr.message);
          return json({ success: false, error: "Failed to cancel active subscription" }, 500);
        }

        await supabaseAdmin.from("subscription_audit_logs").insert({
          target_user_id: targetUserId,
          action: "REVOKE",
          plan_id: targetProfile.premium_plan,
          performed_by: user.id,
          performed_by_email: emailLower,
          notes: `[CRM Revoke] ${reason}`,
        });

        await writeAudit({
          module: "membership",
          action: "MANUAL_MEMBERSHIP_REVOKE",
          target_type: "user_subscription",
          target_user_id: targetUserId,
          reason,
        });

        return json({ success: true, isPremium: false });
      }

      return json({ success: false, error: "Unsupported membership operation" }, 400);
    }

    // =========================================================================
    // STUDENT ENTITLEMENT OVERRIDE (GLOBAL DISABLE SAFETY CHECKED)
    // =========================================================================
    if (action === "manage_entitlement_override") {
      if (!hasPerm("manage_memberships") && !hasPerm("manage_configurations")) {
        return json({ success: false, error: "Permission denied" }, 403);
      }

      const targetUserId = String(body?.targetUserId || "");
      const featureKey = String(body?.featureKey || "");
      const overrideType = String(body?.overrideType || "grant").trim().toLowerCase();
      const reason = String(body?.reason || "").trim();
      const expiresAt = body?.expiresAt ? String(body.expiresAt) : null;
      const rawDailyLimit = body?.customDailyLimit !== undefined && body?.customDailyLimit !== null ? Number(body.customDailyLimit) : null;

      if (!targetUserId || !featureKey || !reason) {
        return json({ success: false, error: "targetUserId, featureKey and reason are required" }, 400);
      }
      if (!["grant", "revoke", "deactivate"].includes(overrideType)) {
        return json({ success: false, error: "overrideType must be grant, revoke, or deactivate" }, 400);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return json({ success: false, error: "Invalid targetUserId format" }, 400);
      }
      if (rawDailyLimit !== null && (!Number.isFinite(rawDailyLimit) || rawDailyLimit < 0 || rawDailyLimit > 100000)) {
        return json({ success: false, error: "customDailyLimit must be a finite integer between 0 and 100000" }, 400);
      }
      const customDailyLimit = rawDailyLimit !== null ? Math.floor(rawDailyLimit) : null;

      const { data: feat } = await supabaseAdmin
        .from("feature_access")
        .select("is_enabled, access_level")
        .eq("feature_key", featureKey)
        .maybeSingle();

      if (overrideType === "grant" && feat && (!feat.is_enabled || feat.access_level === "disabled")) {
        return json({
          success: false,
          error: `Global policy block: Feature '${featureKey}' is globally disabled and cannot be bypassed via individual entitlement.`,
        }, 409);
      }

      if (overrideType === "deactivate" && body?.overrideId) {
        const { error: deactErr } = await supabaseAdmin
          .from("student_entitlement_overrides")
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq("id", String(body.overrideId))
          .eq("user_id", targetUserId);
        if (deactErr) {
          console.error("[admin-crm-config] deactivate override failed:", deactErr.message);
          return json({ success: false, error: "Failed to deactivate entitlement override" }, 500);
        }
      } else {
        const { error: clearErr } = await supabaseAdmin
          .from("student_entitlement_overrides")
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq("user_id", targetUserId)
          .eq("feature_key", featureKey)
          .eq("is_active", true);
        if (clearErr) {
          console.error("[admin-crm-config] clear override failed:", clearErr.message);
          return json({ success: false, error: "Failed to update existing entitlement override" }, 500);
        }

        const { error: insErr } = await supabaseAdmin.from("student_entitlement_overrides").insert({
          user_id: targetUserId,
          feature_key: featureKey,
          override_type: overrideType,
          custom_daily_limit: customDailyLimit,
          expires_at: expiresAt,
          reason,
          granted_by: user.id,
          granted_by_email: emailLower,
          is_active: true,
        });
        if (insErr) {
          console.error("[admin-crm-config] insert override failed:", insErr.message);
          return json({ success: false, error: "Failed to save entitlement override" }, 500);
        }
      }

      await writeAudit({
        module: "membership",
        action: `ENTITLEMENT_OVERRIDE_${overrideType.toUpperCase()}`,
        target_type: "feature_override",
        target_id: featureKey,
        target_user_id: targetUserId,
        reason,
        details: { featureKey, overrideType, expiresAt, customDailyLimit },
      });

      return json({ success: true });
    }

    // =========================================================================
    // STUDENT ACCOUNT CONTROLS & AUTHORIZED DATA EXPORT
    // =========================================================================
    if (action === "account_control") {
      if (!hasPerm("restrict_accounts")) {
        return json({ success: false, error: "Permission denied: restrict_accounts" }, 403);
      }
      if (!checkRateLimit(user.id, "account_control", 20)) {
        return json({ success: false, error: "Rate limit exceeded for account controls" }, 429);
      }

      const targetUserId = String(body?.targetUserId || "");
      const operation = String(body?.operation || "");
      const reason = String(body?.reason || `Admin account control: ${operation}`).trim() || `Admin account control: ${operation}`;

      if (!targetUserId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return json({ success: false, error: "Valid targetUserId UUID is required" }, 400);
      }
      if (targetUserId === user.id) {
        return json({ success: false, error: "Admins cannot restrict or revoke their own account" }, 400);
      }

      const nowIso = new Date().toISOString();
      let updateErr: { message?: string } | null = null;

      if (operation === "activate") {
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({
            status: "active",
            blocked: false,
            account_restricted_until: null,
            restriction_reason: null,
            updated_at: nowIso,
          })
          .eq("id", targetUserId);
        updateErr = error;
      } else if (operation === "deactivate") {
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({ status: "blocked", blocked: true, restriction_reason: reason, updated_at: nowIso })
          .eq("id", targetUserId);
        updateErr = error;
      } else if (operation === "restrict_temp") {
        const rawHours = body?.hours !== undefined && body?.hours !== null ? Number(body.hours) : 24;
        if (!Number.isFinite(rawHours) || rawHours < 1 || rawHours > 24 * 365) {
          return json({ success: false, error: "hours must be a finite number between 1 and 8760" }, 400);
        }
        const hours = Math.trunc(rawHours);
        const until = new Date(Date.now() + hours * 3600_000).toISOString();
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({
            account_restricted_until: until,
            restriction_reason: reason,
            updated_at: nowIso,
          })
          .eq("id", targetUserId);
        updateErr = error;
      } else if (operation === "flag_suspicious") {
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({ suspicious_flag: true, suspicious_reason: reason, updated_at: nowIso })
          .eq("id", targetUserId);
        updateErr = error;
      } else if (operation === "clear_suspicious") {
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({ suspicious_flag: false, suspicious_reason: null, updated_at: nowIso })
          .eq("id", targetUserId);
        updateErr = error;
      } else if (operation === "revoke_sessions" || operation === "force_logout") {
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({ session_revoked_at: nowIso, updated_at: nowIso })
          .eq("id", targetUserId);
        updateErr = error;
        // Best-effort Supabase Auth admin session revocation
        try {
          await (supabaseAdmin.auth.admin as any).signOut(targetUserId, "global");
        } catch {}
      } else if (operation === "mark_deletion_requested" || operation === "process_deletion") {
        const statusVal = operation === "mark_deletion_requested" ? "requested" : String(body?.deletionStatus || "processing").toLowerCase();
        const allowedDeletionStatuses = ["none", "requested", "processing", "scheduled", "completed", "cancelled"];
        if (!allowedDeletionStatuses.includes(statusVal)) {
          return json({ success: false, error: "Invalid deletionStatus value" }, 400);
        }
        const patch: Record<string, unknown> = {
          deletion_requested_at: nowIso,
          deletion_status: statusVal,
          updated_at: nowIso,
        };
        if (statusVal === "completed") {
          patch.status = "blocked";
          patch.blocked = true;
        }
        const { error } = await supabaseAdmin
          .from("profiles")
          .update(patch)
          .eq("id", targetUserId);
        updateErr = error;
      } else {
        return json({ success: false, error: "Unsupported account control operation" }, 400);
      }

      if (updateErr) {
        console.error("[admin-crm-config] account_control update failed:", updateErr.message);
        return json({ success: false, error: "Failed to update student account" }, 500);
      }

      await writeAudit({
        module: "security",
        action: `ACCOUNT_${operation.toUpperCase()}`,
        target_type: "student_account",
        target_id: targetUserId,
        target_user_id: targetUserId,
        reason,
      });

      return json({ success: true, operation, targetUserId });
    }

    if (action === "send_direct_notification") {
      if (!hasPerm("manage_support_tickets") && !hasPerm("edit_student_info")) {
        return json({ success: false, error: "Permission denied: cannot send direct student notifications" }, 403);
      }
      if (!checkRateLimit(user.id, "send_direct_notification", 30)) {
        return json({ success: false, error: "Rate limit exceeded for direct notifications" }, 429);
      }

      const targetUserId = String(body?.targetUserId || "").trim();
      const title = String(body?.title || "").trim().slice(0, 160);
      const message = String(body?.message || "").trim().slice(0, 1000);
      const rawType = String(body?.type || "info").trim();
      const notifType = ["info", "warning", "reminder", "promo"].includes(rawType) ? rawType : "info";
      const rawActionUrl = String(body?.actionUrl || "").trim().slice(0, 500);
      const isValidHttpUrl = /^https?:\/\//i.test(rawActionUrl);
      const isValidDeepLink = /^disha:\/\/tab\/[a-z0-9_-]+$/i.test(rawActionUrl);
      const actionUrl = isValidHttpUrl || isValidDeepLink ? rawActionUrl : null;

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return json({ success: false, error: "Valid targetUserId UUID is required" }, 400);
      }
      if (!title || !message) {
        return json({ success: false, error: "Notification title and message are required" }, 400);
      }

      const { data: insData, error: insErr } = await supabaseAdmin
        .from("user_direct_notifications")
        .insert({
          user_id: targetUserId,
          sent_by: user.id,
          title,
          message,
          type: notifType,
          action_url: actionUrl,
        })
        .select("id")
        .single();
      if (insErr) {
        console.error("[admin-crm-config] send_direct_notification failed:", insErr.message);
        return json({ success: false, error: "Failed to deliver notification" }, 500);
      }

      await writeAudit({
        module: "student_crm",
        action: "SEND_DIRECT_NOTIFICATION",
        target_type: "student_account",
        target_id: targetUserId,
        target_user_id: targetUserId,
        reason: `Direct notification: ${title}`,
        details: { type: notifType },
      });

      // Thread the row id to the caller so the FCM payload can carry it —
      // tapping the tray notification then marks this exact direct read.
      return json({ success: true, notificationId: insData?.id ?? null });
    }

    if (action === "update_user_role") {
      if (callerRole !== "super_admin" && callerRole !== "admin") {
        return json({ success: false, error: "Only Super Admin or Admin can update user roles" }, 403);
      }
      if (!checkRateLimit(user.id, "update_user_role", 20)) {
        return json({ success: false, error: "Rate limit exceeded for role updates" }, 429);
      }

      const targetUserId = String(body?.targetUserId || "").trim();
      const targetRole = String(body?.targetRole || "").trim().toLowerCase();
      const reason = String(body?.reason || `Role updated to ${targetRole}`).trim();
      const allowedRoles = ["student", "admin", "super_admin", "support_agent", "student_support", "content_manager", "content_reviewer", "finance_manager", "sme_teacher", "readonly_analyst"];

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return json({ success: false, error: "Valid targetUserId UUID is required" }, 400);
      }
      if (!allowedRoles.includes(targetRole)) {
        return json({ success: false, error: `Unsupported targetRole: ${targetRole}` }, 400);
      }
      if (targetRole === "super_admin" && callerRole !== "super_admin") {
        return json({ success: false, error: "Only Super Admin can promote another user to Super Admin" }, 403);
      }
      if (targetUserId === user.id && targetRole !== "admin" && targetRole !== "super_admin") {
        return json({ success: false, error: "Administrators cannot demote their own active account" }, 400);
      }

      const { data: targetProfile } = await supabaseAdmin
        .from("profiles")
        .select("id, email, role")
        .eq("id", targetUserId)
        .maybeSingle();

      if (!targetProfile) {
        return json({ success: false, error: "User profile not found" }, 404);
      }

      const targetEmailLower = String(targetProfile.email || "").toLowerCase();
      if (superAdminEmails.has(targetEmailLower) && targetRole !== "admin" && targetRole !== "super_admin") {
        return json({ success: false, error: "Primary Super Admin cannot be demoted" }, 403);
      }

      const profileRole = targetRole === "admin" || targetRole === "super_admin" ? "admin" : "student";
      const appMetadataRole = targetRole === "super_admin" ? "super_admin" : profileRole;
      const staffRole = targetRole === "student" ? null : targetRole;
      const staffStatus = targetRole === "student" ? null : "active";

      const { error: profErr } = await supabaseAdmin
        .from("profiles")
        .update({
          role: profileRole,
          staff_role: staffRole,
          staff_status: staffStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", targetUserId);

      if (profErr) {
        console.error("[admin-crm-config] update_user_role failed:", profErr.message);
        return json({ success: false, error: "Failed to update user role" }, 500);
      }

      const { error: authUpdErr } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        app_metadata: { role: appMetadataRole, staff_role: staffRole },
      });
      if (authUpdErr) {
        console.error("[admin-crm-config] updateUserById app_metadata failed:", authUpdErr.message);
        return json({ success: false, error: "Profile role updated, but auth metadata sync failed" }, 500);
      }

      await writeAudit({
        module: "security",
        action: `UPDATE_ROLE_${targetRole.toUpperCase()}`,
        target_type: "student_account",
        target_id: targetUserId,
        target_user_id: targetUserId,
        reason,
        details: { targetRole, profileRole, appMetadataRole },
      });

      return json({ success: true, targetUserId, role: profileRole, staffRole });
    }

    if (action === "delete_user_permanently") {
      if (callerRole !== "super_admin") {
        return json({ success: false, error: "Only Super Admin can permanently delete a user account" }, 403);
      }
      if (!checkRateLimit(user.id, "delete_user_permanently", 10)) {
        return json({ success: false, error: "Rate limit exceeded for permanent deletions" }, 429);
      }

      const targetUserId = String(body?.targetUserId || "").trim();
      const reason = String(body?.reason || "Permanent deletion by Super Admin").trim();

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return json({ success: false, error: "Valid targetUserId UUID is required" }, 400);
      }
      if (targetUserId === user.id) {
        return json({ success: false, error: "Super Admin cannot delete their own active account" }, 400);
      }

      const cleanupTargets: Array<{ table: string; column: string }> = [
        { table: "user_direct_notifications", column: "user_id" },
        { table: "push_subscriptions", column: "user_id" },
        { table: "student_entitlement_overrides", column: "user_id" },
        { table: "student_admin_notes", column: "user_id" },
        { table: "user_progress", column: "user_id" },
        { table: "bookmarks", column: "user_id" },
      ];
      for (const target of cleanupTargets) {
        try {
          await supabaseAdmin.from(target.table).delete().eq(target.column, targetUserId);
        } catch {}
      }

      const { error: profDelErr } = await supabaseAdmin.from("profiles").delete().eq("id", targetUserId);
      if (profDelErr) {
        console.error("[admin-crm-config] profile delete failed:", profDelErr.message);
        return json({ success: false, error: "Failed to delete student profile" }, 500);
      }

      const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
      if (authDelErr && !String(authDelErr.message || "").toLowerCase().includes("not found")) {
        console.error("[admin-crm-config] auth deleteUser failed:", authDelErr.message);
        return json({ success: false, error: "Profile deleted, but auth user removal failed" }, 500);
      }

      await writeAudit({
        module: "security",
        action: "PERMANENT_DELETE_USER",
        target_type: "student_account",
        target_id: targetUserId,
        target_user_id: null,
        reason,
        details: { deletedUserId: targetUserId },
      });

      return json({ success: true, deletedUserId: targetUserId });
    }

    if (action === "export_student_data") {
      if (!hasPerm("export_sensitive_data")) {
        return json({ success: false, error: "Permission denied: export_sensitive_data" }, 403);
      }
      if (!checkRateLimit(user.id, "export_student_data", 10)) {
        return json({ success: false, error: "Rate limit exceeded for sensitive data exports" }, 429);
      }

      const targetUserId = String(body?.targetUserId || "").trim();
      const reason = String(body?.reason || "Authorized GDPR / student export request");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
        return json({ success: false, error: "Valid targetUserId UUID is required" }, 400);
      }

      const { data: bundle, error: rpcErr } = await supabaseAdmin.rpc("crm_get_student_360", { p_user_id: targetUserId });
      // Note: service_role caller auth.uid() may be null inside RPC if called directly; assemble sanitized payload safely:
      let exportPayload = bundle;
      if (rpcErr || !bundle) {
        const [profRes, subRes, orderRes, attemptRes, ticketRes] = await Promise.all([
          supabaseAdmin
            .from("profiles")
            .select("id, display_name, email, phone, target_exam, status, is_premium, premium_plan, premium_until, created_at, updated_at")
            .eq("id", targetUserId)
            .maybeSingle(),
          supabaseAdmin.from("user_subscriptions").select("id, plan_id, status, starts_at, expires_at, created_at").eq("user_id", targetUserId),
          supabaseAdmin.from("orders").select("order_id, plan_id, amount, currency, status, payment_method, paid_at, created_at").eq("user_id", targetUserId),
          supabaseAdmin.from("quiz_attempts").select("id, topic_name, subject, total_q, correct_q, score_pct, created_at").eq("user_id", targetUserId).limit(200),
          supabaseAdmin.from("student_support_tickets").select("ticket_number, category, priority, status, subject, created_at, resolved_at").eq("user_id", targetUserId),
        ]);
        exportPayload = {
          exported_at: new Date().toISOString(),
          profile: profRes.data || null,
          subscriptions: subRes.data || [],
          payments: orderRes.data || [],
          quiz_attempts: attemptRes.data || [],
          support_tickets: ticketRes.data || [],
        };
      }

      await writeAudit({
        module: "export",
        action: "STUDENT_DATA_EXPORT",
        target_type: "student_account",
        target_id: targetUserId,
        target_user_id: targetUserId,
        reason,
      });

      return json({ success: true, exportPayload });
    }

    // =========================================================================
    // SUPPORT DESK REPLIES & TICKET OPERATIONS
    // =========================================================================
    if (action === "reply_support_ticket") {
      if (!hasPerm("manage_support_tickets")) {
        return json({ success: false, error: "Permission denied: manage_support_tickets" }, 403);
      }

      const ticketId = String(body?.ticketId || "").trim();
      const message = String(body?.message || "").trim();
      const isInternalNote = Boolean(body?.isInternalNote);
      const nextStatus = body?.status ? String(body.status).trim().toLowerCase() : null;
      const allowedStatuses = ["open", "in_progress", "pending", "waiting_on_student", "resolved", "closed"];

      if (!ticketId || !message) {
        return json({ success: false, error: "ticketId and message are required" }, 400);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticketId)) {
        return json({ success: false, error: "Valid ticketId UUID is required" }, 400);
      }
      if (nextStatus && !allowedStatuses.includes(nextStatus)) {
        return json({ success: false, error: "Unsupported ticket status value" }, 400);
      }

      const { data: ticket, error: tErr } = await supabaseAdmin
        .from("student_support_tickets")
        .select("*")
        .eq("id", ticketId)
        .maybeSingle();

      if (tErr || !ticket) return json({ success: false, error: "Support ticket not found" }, 404);

      const { error: msgInsErr } = await supabaseAdmin.from("student_support_messages").insert({
        ticket_id: ticketId,
        sender_id: user.id,
        sender_email: emailLower,
        sender_type: "staff",
        is_internal_note: isInternalNote,
        message,
        channel: isInternalNote ? "internal" : "in_app",
      });
      if (msgInsErr) {
        console.error("[admin-crm-config] support message insert failed:", msgInsErr.message);
        return json({ success: false, error: "Failed to save ticket reply" }, 500);
      }

      const nowIso = new Date().toISOString();
      const updates: Record<string, unknown> = { updated_at: nowIso };
      if (!isInternalNote && !ticket.first_response_at) updates.first_response_at = nowIso;
      if (nextStatus) {
        updates.status = nextStatus;
        if (nextStatus === "resolved" || nextStatus === "closed") {
          updates.resolved_at = nowIso;
          updates.resolution_notes = message;
        }
      }

      const { error: tUpdErr } = await supabaseAdmin.from("student_support_tickets").update(updates).eq("id", ticketId);
      if (tUpdErr) {
        console.error("[admin-crm-config] support ticket update failed:", tUpdErr.message);
        return json({ success: false, error: "Reply saved, but ticket status update failed" }, 500);
      }

      // Deliver public reply to student's In-App inbox (respecting opted_out_all preference)
      if (!isInternalNote && ticket.user_id) {
        const { data: pref } = await supabaseAdmin
          .from("notification_student_preferences")
          .select("opted_out_all")
          .eq("user_id", ticket.user_id)
          .maybeSingle();

        if (!pref?.opted_out_all) {
          await supabaseAdmin.from("user_direct_notifications").insert({
            user_id: ticket.user_id,
            sent_by: user.id,
            title: `Support Reply (${ticket.ticket_number})`,
            message: message.slice(0, 400),
            type: "info",
          });
        }
      }

      await writeAudit({
        module: "support",
        action: isInternalNote ? "TICKET_INTERNAL_NOTE" : "TICKET_STAFF_REPLY",
        target_type: "support_ticket",
        target_id: ticket.ticket_number || ticketId,
        target_user_id: ticket.user_id,
        details: { status: nextStatus || ticket.status },
      });

      return json({ success: true });
    }

    return json({ success: false, error: `Unknown action: ${action}` }, 400);
  } catch (err: any) {
    console.error("[admin-crm-config] Error:", err?.message || err);
    return json({ success: false, error: "Internal server error" }, 500);
  }
});
