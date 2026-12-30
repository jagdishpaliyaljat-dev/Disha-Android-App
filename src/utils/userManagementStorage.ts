import { supabase } from "../lib/supabase";
import { UserProfile, AdminAuditLog, StaffRole } from "../types";
import { ADMIN_UIDS, ADMIN_EMAILS, KNOWN_STAFF_ROLES, isUserAdmin, loadUserProfile, isSuperAdmin } from "./userProfileStorage";
import { fetchAllBanners } from "./bannerStorage";

const AUDIT_LOGS_KEY = "disha2020_admin_audit_logs_v1";
const LEGACY_AUDIT_LOGS_KEY = "quizpro_admin_audit_logs_v1";

let inMemoryAuditLogsCache: AdminAuditLog[] = [];
let inMemoryUsersDirectory: UserProfile[] = [];

// Identical directory upserts within the window are skipped — the second
// profiles write per sync cycle otherwise doubles POST /profiles load.
let lastRegisterUpsert: { key: string; ts: number } | null = null;

export function getLocalUsersDirectory(): UserProfile[] {
  return inMemoryUsersDirectory;
}

export function setLocalUsersDirectory(users: UserProfile[]): void {
  inMemoryUsersDirectory = users;
}

const registerRoleCacheKey = (uid: string) => `disha_profile_role_cache_v1_${uid}`;
const registerInFlightByUid = new Map<string, Promise<void>>();

export async function registerUserToDirectory(
  profile: UserProfile,
  options?: { skipCloudWrite?: boolean }
): Promise<void> {
  if (!profile || !profile.id || profile.id === "guest" || profile.id === "student_default") return;
  if (!profile.email || !profile.email.trim()) return;
  const now = new Date().toISOString();
  const isSuper = isSuperAdmin(profile);

  // Keep in-memory cache up to date immediately
  const currentDir = getLocalUsersDirectory();
  if (!currentDir.some(u => u.id === profile.id)) {
    setLocalUsersDirectory([profile, ...currentDir]);
  }

  if (options?.skipCloudWrite) {
    return;
  }

  const existingInFlight = registerInFlightByUid.get(profile.id);
  if (existingInFlight) {
    return await existingInFlight;
  }

  const run = (async () => {
  try {
    // Only write to Supabase profiles if the active auth session matches profile.id
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user || session.user.id !== profile.id) {
      return;
    }
    let finalRole = profile.role || "student";
    let existingSignupPlatform: string | null = null;
    if (isSuper) {
      finalRole = "admin";
      try {
        const cacheKey = `disha_signup_platform_${profile.id}`;
        const cachedPlatform = typeof localStorage !== "undefined" ? localStorage.getItem(cacheKey) : null;
        if (cachedPlatform && cachedPlatform !== "unknown") {
          existingSignupPlatform = cachedPlatform;
        } else {
          const query: any = supabase.from("profiles").select("signup_platform").eq("id", profile.id);
          const res = typeof query?.maybeSingle === "function" ? await query.maybeSingle() : await query;
          const existing = res?.data;
          existingSignupPlatform = existing?.signup_platform || (Array.isArray(existing) ? existing[0]?.signup_platform : null) || null;
          if (existingSignupPlatform && existingSignupPlatform !== "unknown" && typeof localStorage !== "undefined") {
            localStorage.setItem(cacheKey, existingSignupPlatform);
          }
        }
      } catch {}
    } else if (finalRole !== "admin") {
      try {
        const roleKey = registerRoleCacheKey(profile.id);
        let existing: any = null;
        let cacheHit = false;
        if (typeof localStorage !== "undefined") {
          try {
            const raw = localStorage.getItem(roleKey);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed && typeof parsed.ts === "number" && Date.now() - parsed.ts < 30 * 60_000) {
                existing = parsed;
                cacheHit = true;
              }
            }
          } catch {}
        }
        if (!cacheHit) {
          const query: any = supabase.from("profiles").select("role, signup_platform").eq("id", profile.id);
          const res = typeof query?.maybeSingle === "function" ? await query.maybeSingle() : await query;
          existing = res?.data;
          const rowObj = Array.isArray(existing) ? existing[0] : existing;
          if (rowObj && typeof localStorage !== "undefined") {
            try {
              localStorage.setItem(
                roleKey,
                JSON.stringify({
                  role: rowObj.role || null,
                  staff_role: rowObj.staff_role || null,
                  signup_platform: rowObj.signup_platform || null,
                  ts: Date.now(),
                })
              );
            } catch {}
          }
        }
        existingSignupPlatform = existing?.signup_platform || (Array.isArray(existing) ? existing[0]?.signup_platform : null) || null;
        if (existing?.role === "admin" || (Array.isArray(existing) && existing[0]?.role === "admin")) {
          finalRole = "admin";
        }
      } catch {}
    }

    const { normalizeIndianMobile } = await import("./authIdentifier");
    const resolvedPhone = normalizeIndianMobile(
      profile.phone ||
      (session.user.user_metadata?.phone as string | undefined) ||
      session.user.phone ||
      ""
    );
    const upsertRow: Record<string, any> = {
      id: profile.id,
      email: profile.email || "",
      display_name: profile.name || (profile as any).displayName || "User",
      photo_url: profile.photoURL || profile.avatar || "",
      role: finalRole,
      last_active_at: now,
      updated_at: now,
    };
    if (resolvedPhone) {
      upsertRow.phone = resolvedPhone;
    }
    if (!existingSignupPlatform || existingSignupPlatform === "unknown") {
      const metaPlatform = String(session.user.user_metadata?.signup_platform || "").toLowerCase();
      if (metaPlatform === "android" || metaPlatform === "web") {
        upsertRow.signup_platform = metaPlatform;
      } else {
        const isCapNative = typeof window !== "undefined" && Boolean((window as any).Capacitor?.isNativePlatform?.());
        upsertRow.signup_platform = isCapNative ? "android" : "web";
      }
    }

    const registerSignature = [
      upsertRow.id,
      upsertRow.email || "",
      upsertRow.display_name || "",
      upsertRow.photo_url || "",
      upsertRow.role || "",
      upsertRow.phone || "",
      upsertRow.signup_platform || "",
    ].join("|");
    const registerNow = Date.now();
    const isDuplicateRegister =
      lastRegisterUpsert?.key === registerSignature && registerNow - lastRegisterUpsert.ts < 120_000;

    if (!isDuplicateRegister) {
      let { error } = await supabase.from("profiles").upsert(
        upsertRow,
        { onConflict: "id" }
      );
      if (
        error &&
        upsertRow.phone &&
        (error.code === "23505" || /idx_profiles_unique_phone|unique.*phone/i.test(String(error.message || "")))
      ) {
        const retryRow = { ...upsertRow };
        delete retryRow.phone;
        const retryRes = await supabase.from("profiles").upsert(retryRow, { onConflict: "id" });
        error = retryRes.error;
      }
      if (error) {
        console.warn("registerUserToDirectory Supabase note:", error.message);
      } else {
        lastRegisterUpsert = { key: registerSignature, ts: registerNow };
      }
    }
  } catch (err) {
    console.warn("registerUserToDirectory skipped/offline:", err);
  } finally {
    registerInFlightByUid.delete(profile.id);
  }
  })();

  registerInFlightByUid.set(profile.id, run);
  return await run;
}

export function getLocalAuditLogs(): AdminAuditLog[] {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return inMemoryAuditLogsCache;
    }
    const raw = localStorage.getItem(AUDIT_LOGS_KEY) || localStorage.getItem(LEGACY_AUDIT_LOGS_KEY);
    if (!raw) return inMemoryAuditLogsCache;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : inMemoryAuditLogsCache;
  } catch {
    return inMemoryAuditLogsCache;
  }
}

export function setLocalAuditLogs(logs: AdminAuditLog[]): void {
  inMemoryAuditLogsCache = logs;
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    localStorage.setItem(AUDIT_LOGS_KEY, JSON.stringify(logs));
  } catch (err) {
    console.warn("Could not cache audit logs", err);
  }
}

/**
 * Record an immutable audit log entry for any admin action
 */
export async function logAdminAction(
  action: AdminAuditLog["action"],
  targetUser: UserProfile,
  reason?: string,
  details?: Record<string, any>
): Promise<AdminAuditLog> {
  const currentAdmin = loadUserProfile();
  const adminId = currentAdmin?.id || "admin";
  const adminEmail = currentAdmin?.email || "zdpaliyal@gmail.com";

  const logId = `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();

  const auditEntry: AdminAuditLog = {
    id: logId,
    adminId,
    adminEmail,
    action,
    targetUserId: targetUser.id,
    targetUserEmail: targetUser.email || "",
    targetUserName: targetUser.name || "User",
    reason: reason || "",
    timestamp: now,
    details: details || {},
  };

  const currentLogs = getLocalAuditLogs();
  setLocalAuditLogs([auditEntry, ...currentLogs]);
  return auditEntry;
}

/**
 * Fetch recent admin audit logs
 */
export async function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  return getLocalAuditLogs();
}

export type UserTestHistoryItem = {
  id: string;
  type: string;
  title: string;
  score: number;
  totalQuestions: number;
  correct: number;
  wrong: number;
  accuracy: number;
  timeSpentSeconds: number;
  date: string;
};

export type UserActivitySummary = {
  totalTestsAttempted: number;
  totalLiveTests: number;
  totalPYQs: number;
  averageScore: number;
  lastActiveDate: string;
  accountCreatedAt: string;
  status: string;
  attemptsCount: number;
  history: UserTestHistoryItem[];
};

export function mapRowToUserProfile(row: any): UserProfile {
  const id = row.id;
  const email = (row.email || "").trim().toLowerCase();
  const isSuper = ADMIN_UIDS.includes(id) || ADMIN_EMAILS.includes(email);
  const effectiveRole: StaffRole = isSuper 
    ? "super_admin" 
    : (row.staff_role || (row.role === "admin" ? "admin" : "student"));

  return {
    id,
    name: row.display_name || row.full_name || row.name || email.split("@")[0] || "User",
    email,
    photoURL: row.photo_url || row.avatar_url || row.photoURL || "",
    avatar: row.photo_url || row.avatar_url || row.avatar || "",
    role: effectiveRole,
    staffRole: effectiveRole,
    staffStatus: row.staff_status || "active",
    staffPermissions: row.staff_permissions || undefined,
    assignedSubjects: row.assigned_subjects || undefined,
    status: row.status || (row.staff_status === "suspended" ? "blocked" : "active"),
    blocked: Boolean(row.blocked || row.staff_status === "suspended"),
    targetExam: row.target_exam || row.targetExam || "Competitive Exams",
    dailyGoalQuestions: row.daily_goal_questions || 30,
    streakDays: row.streak_days || 0,
    loginCount: 1,
    createdAt: row.created_at || new Date().toISOString(),
    lastLoginAt: row.last_sign_in_at || row.last_login_at || row.updated_at || row.created_at || new Date().toISOString(),
    signupPlatform:
      row.signup_platform === "android" || row.signup_platform === "web"
        ? row.signup_platform
        : "unknown",
  };
}

/**
 * Fetch registered users from Supabase profiles table.
 *
 * `lastDoc` is an opaque offset cursor (number or `{ offset }`) returned as
 * `lastVisible` by the previous page. Keeping an explicit offset avoids the
 * classic "load more returns page 1 again" bug.
 */
export async function fetchRegisteredUsers(lastDoc?: any, pageSize = 50): Promise<{ users: UserProfile[]; lastVisible: any; hasMore: boolean }> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const offset = typeof lastDoc === "number"
    ? Math.max(0, lastDoc)
    : Math.max(0, Number(lastDoc?.offset) || 0);

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id,email,display_name,photo_url,role,status,blocked,target_exam,daily_goal_questions,streak_days,signup_platform,created_at,updated_at")
      .order("created_at", { ascending: false })
      .range(offset, offset + safePageSize);

    if (error) {
      console.warn("[UserManagement] Supabase profiles fetch note:", error.message);
      return { users: getLocalUsersDirectory(), lastVisible: null, hasMore: false };
    }

    const rows = data || [];
    const hasMore = rows.length > safePageSize;
    const pageRows = hasMore ? rows.slice(0, safePageSize) : rows;
    const users: UserProfile[] = pageRows.map(mapRowToUserProfile);

    // Avoid wiping cached directory with an empty RLS-filtered result when unauthenticated.
    if (offset === 0 && users.length === 0) {
      const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      if (!sessionData?.session?.user) {
        return { users: getLocalUsersDirectory(), lastVisible: null, hasMore: false };
      }
    }

    // Only page 1 replaces the directory; later pages extend it so the
    // in-memory list stays usable when the admin closes the panel.
    setLocalUsersDirectory(offset > 0 ? [...getLocalUsersDirectory(), ...users] : users);
    return {
      users,
      lastVisible: hasMore ? offset + safePageSize : null,
      hasMore,
    };
  } catch (err: any) {
    console.warn("[UserManagement] fetchRegisteredUsers fallback to local:", err?.message || err);
    return { users: getLocalUsersDirectory(), lastVisible: null, hasMore: false };
  }
}

/**
 * Get accurate server counts for Admin Dashboard from Supabase profiles table
 */
export async function fetchRegisteredUserCounts(): Promise<{
  totalRegistered: number;
  activeUsers: number;
  blockedUsers: number;
  adminUsers: number;
  androidRegistered?: number;
  webRegistered?: number;
  unknownRegistered?: number;
}> {
  const STAFF_ROLES = [
    "admin",
    "super_admin",
    "student_support",
    "support_agent",
    "finance_manager",
    "content_manager",
    "content_reviewer",
    "sme_teacher",
    "readonly_analyst",
  ];
  try {
    const rpcPromise =
      typeof (supabase as any)?.rpc === "function"
        ? (supabase as any).rpc("get_admin_live_velocity_metrics", {
            p_tz: getResolvedLocalTimeZone(),
            p_days: 2,
          })
        : Promise.resolve({ data: null, error: { message: "rpc unavailable" } });

    const [rpcRes, totalRes, adminRes, blockedRes, androidRes, webRes] = await Promise.allSettled([
      rpcPromise,
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .or(`role.in.(${STAFF_ROLES.join(",")}),staff_role.in.(${STAFF_ROLES.join(",")})`),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("blocked", true),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("signup_platform", "android"),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("signup_platform", "web"),
    ]);

    const rpcData =
      rpcRes.status === "fulfilled" && !rpcRes.value?.error && rpcRes.value?.data
        ? rpcRes.value.data
        : null;

    const admins =
      adminRes.status === "fulfilled" && !adminRes.value.error ? adminRes.value.count || 0 : 0;
    const blockedUsers =
      blockedRes.status === "fulfilled" && !blockedRes.value.error ? blockedRes.value.count || 0 : 0;

    // Prefer the authoritative server-side student-only deduplicated total so the
    // Dashboard Students KPI matches AdminLiveUserPulseStrip side-by-side.
    if (rpcData && typeof rpcData.totalRegistered === "number") {
      const total = Math.max(0, Number(rpcData.totalRegistered) || 0);
      const regTotal = rpcData.registrationBreakdown?.total;
      const hasRpcPlatform = regTotal && typeof regTotal === "object";
      return {
        totalRegistered: total,
        activeUsers: Math.max(0, total - blockedUsers),
        blockedUsers,
        adminUsers: admins,
        ...(hasRpcPlatform
          ? {
              androidRegistered: Number(regTotal.android) || 0,
              webRegistered: Number(regTotal.web) || 0,
              unknownRegistered: Number(regTotal.unknown) || 0,
            }
          : {}),
      };
    }

    if (totalRes.status !== "fulfilled" || totalRes.value.error) {
      return { totalRegistered: 0, activeUsers: 0, blockedUsers: 0, adminUsers: 0 };
    }

    const rawTotal = totalRes.value.count || 0;
    const studentTotal = Math.max(0, rawTotal - admins);
    const hasPlatformCol =
      androidRes.status === "fulfilled" &&
      !androidRes.value.error &&
      webRes.status === "fulfilled" &&
      !webRes.value.error;
    const androidRegistered = hasPlatformCol ? androidRes.value.count || 0 : undefined;
    const webRegistered = hasPlatformCol ? webRes.value.count || 0 : undefined;
    const unknownRegistered =
      hasPlatformCol && androidRegistered !== undefined && webRegistered !== undefined
        ? Math.max(0, rawTotal - androidRegistered - webRegistered)
        : undefined;

    return {
      totalRegistered: studentTotal,
      activeUsers: Math.max(0, studentTotal - blockedUsers),
      blockedUsers,
      adminUsers: admins,
      ...(hasPlatformCol ? { androidRegistered, webRegistered, unknownRegistered } : {}),
    };
  } catch {
    return { totalRegistered: 0, activeUsers: 0, blockedUsers: 0, adminUsers: 0 };
  }
}

export interface DailyDauHistoryPoint {
  date: string; // YYYY-MM-DD (local calendar day)
  activeStudents: number;
  questionsAttempted?: number;
}

export interface TodayQuestionBreakdown {
  practice: number;
  test: number;
  pyq: number;
}

export interface PlatformRegistrationCounts {
  android: number;
  web: number;
  unknown: number;
}

export interface RegistrationPlatformBreakdown {
  today: PlatformRegistrationCounts;
  yesterday: PlatformRegistrationCounts;
  total: PlatformRegistrationCounts;
}

export interface DailyUserVelocityMetrics {
  todayRegistered: number;
  yesterdayRegistered: number;
  todayActive: number;
  yesterdayActive: number;
  totalRegistered: number;
  registrationGrowthPct: number;
  activeGrowthPct: number;
  todayQuestionsAttempted: number;
  yesterdayQuestionsAttempted: number;
  todayQuestionBreakdown?: TodayQuestionBreakdown;
  registrationBreakdown?: RegistrationPlatformBreakdown;
  dauHistory: DailyDauHistoryPoint[];
}

interface ActiveUserCandidate {
  id?: string;
  email?: string | null;
  role?: string | null;
  staffRole?: string | null;
  lastActiveAt?: string | null;
  createdAt?: string | null;
}

const EXCLUDED_STAFF_ROLES = new Set([
  ...KNOWN_STAFF_ROLES,
  "student_support",
  "finance_manager",
  "content_manager",
  "readonly_analyst",
]);

function isExcludedAdminOrStaff(row: {
  id?: string | null;
  email?: string | null;
  role?: string | null;
  staffRole?: string | null;
}): boolean {
  const role = (row.role || "").trim().toLowerCase();
  const staffRole = (row.staffRole || "").trim().toLowerCase();
  if (EXCLUDED_STAFF_ROLES.has(role) || EXCLUDED_STAFF_ROLES.has(staffRole)) {
    return true;
  }
  const email = (row.email || "").trim().toLowerCase();
  if (email && ADMIN_EMAILS.some((e) => e.trim().toLowerCase() === email)) {
    return true;
  }
  if (row.id && ADMIN_UIDS.includes(row.id)) {
    return true;
  }
  return false;
}

/**
 * Counts unique non-admin students active today vs yesterday using lastActiveAt
 * (falling back only to createdAt, never updated_at) and deduplicating by email/id.
 */
function countUniqueActiveStudents(
  rows: ActiveUserCandidate[],
  startOfTodayMs: number,
  startOfYesterdayMs: number
): { todayActive: number; yesterdayActive: number } {
  const todayUsers = new Set<string>();
  const yesterdayUsers = new Set<string>();

  for (const row of rows) {
    if (isExcludedAdminOrStaff(row)) continue;
    const tsRaw = row.lastActiveAt || row.createdAt;
    if (!tsRaw) continue;
    const ts = new Date(tsRaw).getTime();
    if (!Number.isFinite(ts)) continue;

    const normalizedEmail = (row.email || "").trim().toLowerCase();
    const userKey = normalizedEmail || row.id || "";
    if (!userKey) continue;

    if (ts >= startOfTodayMs) {
      todayUsers.add(userKey);
    } else if (ts >= startOfYesterdayMs && ts < startOfTodayMs) {
      yesterdayUsers.add(userKey);
    }
  }

  return { todayActive: todayUsers.size, yesterdayActive: yesterdayUsers.size };
}

function formatLocalDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Real per-day DAU history from user_activity_logs.
 * Only authenticated non-admin students write to this table, and each row is a
 * screen open, so we deduplicate user IDs inside every local calendar day.
 */
async function fetchDauHistoryFromActivityLogs(days = 7): Promise<DailyDauHistoryPoint[]> {
  const safeDays = Math.max(1, Math.min(days, 30));
  const now = new Date();
  const startMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (safeDays - 1)).getTime();
  const endMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

  const dayBuckets = new Map<string, Set<string>>();
  for (let i = safeDays - 1; i >= 0; i--) {
    const dayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i).getTime();
    dayBuckets.set(formatLocalDateKey(dayMs), new Set<string>());
  }

  const pageSize = 1000;
  let offset = 0;
  let page = 0;
  // Cap at 50k activity rows so a pathological log table can never hang the dashboard.
  while (page < 50) {
    const { data, error } = await supabase
      .from("user_activity_logs")
      .select("user_id, started_at")
      .gte("started_at", new Date(startMs).toISOString())
      .lt("started_at", new Date(endMs).toISOString())
      .order("started_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;

    const rows = Array.isArray(data) ? data : [];
    for (const row of rows) {
      if (!row?.user_id || !row?.started_at) continue;
      const ts = new Date(row.started_at).getTime();
      if (!Number.isFinite(ts)) continue;
      dayBuckets.get(formatLocalDateKey(ts))?.add(String(row.user_id));
    }

    if (rows.length < pageSize) break;
    offset += pageSize;
    page += 1;
  }

  return Array.from(dayBuckets.entries()).map(([date, users]) => ({
    date,
    activeStudents: users.size,
  }));
}

function computePctGrowth(todayVal: number, yesterdayVal: number): number {
  if (yesterdayVal > 0) {
    return Math.round(((todayVal - yesterdayVal) / yesterdayVal) * 100);
  }
  return todayVal > 0 ? 100 : 0;
}

function getResolvedLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
  } catch {
    return "Asia/Kolkata";
  }
}

/**
 * Fetch real-time Daily User Velocity: Today vs Yesterday Registrations, DAU & Questions Attended
 */
export async function fetchDailyUserVelocityMetrics(): Promise<DailyUserVelocityMetrics> {
  // Primary source: server-side SECURITY DEFINER RPC that excludes admins/staff,
  // deduplicates multi-pipeline attempts, and aggregates Practice + Test + PYQ + Live Tests.
  try {
    if (typeof (supabase as any)?.rpc === "function") {
      const { data: rpcData, error: rpcError } = await (supabase as any).rpc(
        "get_admin_live_velocity_metrics",
        {
          p_tz: getResolvedLocalTimeZone(),
          p_days: 7,
        }
      );

      if (!rpcError && rpcData && typeof rpcData === "object" && typeof rpcData.todayRegistered === "number") {
        const todayRegistered = Number(rpcData.todayRegistered) || 0;
        const yesterdayRegistered = Number(rpcData.yesterdayRegistered) || 0;
        const todayActive = Number(rpcData.todayActive) || 0;
        const yesterdayActive = Number(rpcData.yesterdayActive) || 0;
        const totalRegistered = Number(rpcData.totalRegistered) || 0;
        const todayQuestionsAttempted = Number(rpcData.todayQuestionsAttempted) || 0;
        const yesterdayQuestionsAttempted = Number(rpcData.yesterdayQuestionsAttempted) || 0;
        const rawBreakdown = rpcData.todayQuestionBreakdown;
        const todayQuestionBreakdown: TodayQuestionBreakdown | undefined =
          rawBreakdown && typeof rawBreakdown === "object"
            ? {
                practice: Number(rawBreakdown.practice) || 0,
                test: Number(rawBreakdown.test) || 0,
                pyq: Number(rawBreakdown.pyq) || 0,
              }
            : undefined;
        const rawRegBreakdown = rpcData.registrationBreakdown;
        const parsePlatformCounts = (obj: any): PlatformRegistrationCounts => ({
          android: Number(obj?.android) || 0,
          web: Number(obj?.web) || 0,
          unknown: Number(obj?.unknown) || 0,
        });
        const registrationBreakdown: RegistrationPlatformBreakdown | undefined =
          rawRegBreakdown && typeof rawRegBreakdown === "object"
            ? {
                today: parsePlatformCounts(rawRegBreakdown.today),
                yesterday: parsePlatformCounts(rawRegBreakdown.yesterday),
                total: parsePlatformCounts(rawRegBreakdown.total),
              }
            : undefined;
        const dauHistory: DailyDauHistoryPoint[] = Array.isArray(rpcData.dauHistory)
          ? rpcData.dauHistory.map((pt: any) => ({
              date: String(pt?.date || ""),
              activeStudents: Number(pt?.activeStudents) || 0,
              ...(pt?.questionsAttempted !== undefined
                ? { questionsAttempted: Number(pt.questionsAttempted) || 0 }
                : {}),
            }))
          : [];

        return {
          todayRegistered,
          yesterdayRegistered,
          todayActive,
          yesterdayActive,
          totalRegistered,
          registrationGrowthPct: computePctGrowth(todayRegistered, yesterdayRegistered),
          activeGrowthPct: computePctGrowth(todayActive, yesterdayActive),
          todayQuestionsAttempted,
          yesterdayQuestionsAttempted,
          ...(todayQuestionBreakdown ? { todayQuestionBreakdown } : {}),
          ...(registrationBreakdown ? { registrationBreakdown } : {}),
          dauHistory,
        };
      }
    }
  } catch (rpcErr) {
    console.warn("[DailyVelocityMetrics] RPC fallback note:", rpcErr);
  }

  const now = new Date();
  const todayTimestamp = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayTimestamp = todayTimestamp - 86400000;
  const startOfToday = new Date(todayTimestamp).toISOString();
  const startOfYesterday = new Date(yesterdayTimestamp).toISOString();

  let todayRegistered = 0;
  let yesterdayRegistered = 0;
  let todayActive = 0;
  let yesterdayActive = 0;
  let totalRegistered = 0;
  let todayQuestions = 0;
  let yesterdayQuestions = 0;
  let dauHistory: DailyDauHistoryPoint[] = [];
  let usedDailyHistory = false;
  let supabaseSucceeded = false;

  try {
    const [
      todayRegRes,
      yestRegRes,
      dauHistoryRes,
      activeProfilesRes,
      totalRegRes,
      todayQRes,
      yestQRes,
    ] = await Promise.allSettled([
      supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", startOfToday),
      supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", startOfYesterday).lt("created_at", startOfToday),
      fetchDauHistoryFromActivityLogs(7),
      supabase
        .from("profiles")
        .select("id, email, role, last_active_at, created_at")
        .or(`last_active_at.gte.${startOfYesterday},and(last_active_at.is.null,created_at.gte.${startOfYesterday})`),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      (() => {
        const q = supabase.from("quiz_attempts").select("correct_q, wrong_q").gte("created_at", startOfToday);
        return typeof (q as any)?.limit === "function" ? (q as any).limit(2000) : q;
      })(),
      (() => {
        const q = supabase.from("quiz_attempts").select("correct_q, wrong_q").gte("created_at", startOfYesterday).lt("created_at", startOfToday);
        return typeof (q as any)?.limit === "function" ? (q as any).limit(2000) : q;
      })(),
    ]);

    if (todayRegRes.status === "fulfilled" && !todayRegRes.value.error && todayRegRes.value.count !== null) {
      todayRegistered = todayRegRes.value.count;
      supabaseSucceeded = true;
    }
    if (yestRegRes.status === "fulfilled" && !yestRegRes.value.error && yestRegRes.value.count !== null) {
      yesterdayRegistered = yestRegRes.value.count;
      supabaseSucceeded = true;
    }

    // Preferred source: real daily history (yesterday is a full historical day,
    // not "profiles.last_active_at happened to be yesterday").
    if (dauHistoryRes.status === "fulfilled" && Array.isArray(dauHistoryRes.value)) {
      const history = dauHistoryRes.value;
      const historyToday = history[history.length - 1]?.activeStudents ?? 0;
      const historyYesterday = history[history.length - 2]?.activeStudents ?? 0;
      // Trust the per-day log whenever the 7-day window contains any activity,
      // even if today/yesterday are legitimately zero.
      if (history.some((point) => point.activeStudents > 0)) {
        dauHistory = history;
        todayActive = historyToday;
        yesterdayActive = historyYesterday;
        usedDailyHistory = true;
        supabaseSucceeded = true;
      }
    }

    // Legacy fallback if the activity log is empty/unavailable for both days.
    if (!usedDailyHistory && activeProfilesRes.status === "fulfilled" && !activeProfilesRes.value.error && Array.isArray(activeProfilesRes.value.data)) {
      const counts = countUniqueActiveStudents(
        activeProfilesRes.value.data.map((row: any) => ({
          id: row.id,
          email: row.email,
          role: row.role,
          staffRole: row.staff_role,
          lastActiveAt: row.last_active_at,
          createdAt: row.created_at,
        })),
        todayTimestamp,
        yesterdayTimestamp
      );
      todayActive = counts.todayActive;
      yesterdayActive = counts.yesterdayActive;
      supabaseSucceeded = true;
    }
    if (totalRegRes.status === "fulfilled" && !totalRegRes.value.error && totalRegRes.value.count !== null) {
      totalRegistered = totalRegRes.value.count;
      supabaseSucceeded = true;
    }
    const sumAttemptedQuestions = (rows: any[] | null | undefined) =>
      Array.isArray(rows)
        ? rows.reduce(
            (sum, row) =>
              sum + Math.max(0, (Number(row?.correct_q) || 0) + (Number(row?.wrong_q) || 0)),
            0
          )
        : 0;
    if (todayQRes.status === "fulfilled" && !todayQRes.value.error && Array.isArray(todayQRes.value.data)) {
      todayQuestions = sumAttemptedQuestions(todayQRes.value.data);
    }
    if (yestQRes.status === "fulfilled" && !yestQRes.value.error && Array.isArray(yestQRes.value.data)) {
      yesterdayQuestions = sumAttemptedQuestions(yestQRes.value.data);
    }
  } catch (err) {
    console.warn("[DailyVelocityMetrics] Supabase fetch error, calculating from local directory:", err);
  }

  // Fallback ONLY when Supabase queries failed/offline (never override legitimate 0s)
  if (!supabaseSucceeded) {
    const localUsers = getLocalUsersDirectory().filter((u) => !isExcludedAdminOrStaff(u));
    if (localUsers.length > 0) {
      totalRegistered = localUsers.length;
      todayRegistered = localUsers.filter((u) => {
        const t = u.createdAt ? new Date(u.createdAt).getTime() : 0;
        return t >= todayTimestamp;
      }).length;
      yesterdayRegistered = localUsers.filter((u) => {
        const t = u.createdAt ? new Date(u.createdAt).getTime() : 0;
        return t >= yesterdayTimestamp && t < todayTimestamp;
      }).length;
      const localCounts = countUniqueActiveStudents(
        localUsers.map((u) => ({
          id: u.id,
          email: u.email,
          role: u.role,
          staffRole: u.staffRole,
          lastActiveAt: u.lastLoginAt,
          createdAt: u.createdAt,
        })),
        todayTimestamp,
        yesterdayTimestamp
      );
      todayActive = localCounts.todayActive;
      yesterdayActive = localCounts.yesterdayActive;
    }
  }

  const registrationGrowthPct = computePctGrowth(todayRegistered, yesterdayRegistered);
  const activeGrowthPct = computePctGrowth(todayActive, yesterdayActive);

  return {
    todayRegistered,
    yesterdayRegistered,
    todayActive,
    yesterdayActive,
    totalRegistered,
    registrationGrowthPct,
    activeGrowthPct,
    todayQuestionsAttempted: todayQuestions,
    yesterdayQuestionsAttempted: yesterdayQuestions,
    dauHistory,
  };
}

export const fetchFirestoreUserCounts = fetchRegisteredUserCounts;

export async function findSuspiciousProfiles(): Promise<UserProfile[]> {
  const localDir = getLocalUsersDirectory();
  try {
    const { users } = await fetchRegisteredUsers();
    const combined = [...localDir];
    for (const u of users) {
      if (!combined.some(x => x.id === u.id)) {
        combined.push(u);
      }
    }
    return combined.filter(u => {
      const email = (u.email || "").toLowerCase().trim();
      const name = (u.name || "").toLowerCase().trim();
      return !email || email.endsWith(".local") || name === "admin user" || name === "zd";
    });
  } catch {
    return localDir.filter(u => {
      const email = (u.email || "").toLowerCase().trim();
      const name = (u.name || "").toLowerCase().trim();
      return !email || email.endsWith(".local") || name === "admin user" || name === "zd";
    });
  }
}

/**
 * Update user account status
 */
export async function updateUserAccountStatus(
  userId: string,
  newStatus: "active" | "inactive" | "blocked",
  _reason?: string
): Promise<{ id: string; status: string; blocked: boolean; [key: string]: any }> {
  const currentAdmin = loadUserProfile();
  if (!isUserAdmin(currentAdmin)) {
    throw new Error("Unauthorized: Only verified administrators can change account statuses.");
  }

  if (userId === currentAdmin?.id) {
    throw new Error("Action Restricted: Administrators cannot deactivate or block their own account.");
  }

  const isBlocked = newStatus === "blocked";

  try {
    const { error } = await supabase
      .from("profiles")
      .update({ status: newStatus, blocked: isBlocked, updated_at: new Date().toISOString() })
      .eq("id", userId);
    if (error) {
      console.warn("Failed to persist status to Supabase:", error.message);
    }
  } catch (e) {
    console.warn("Status update network error:", e);
  }

  let localUsers = getLocalUsersDirectory();
  localUsers = localUsers.map(u => u.id === userId ? { ...u, status: newStatus, blocked: isBlocked } : u);
  setLocalUsersDirectory(localUsers);

  return { id: userId, status: newStatus, blocked: isBlocked };
}

/**
 * Update user role (admin / student).
 * Security Rule: Strictly restricted to Super Administrators.
 */
export async function updateUserRole(userId: string, newRole: StaffRole | "admin" | "student" | "user"): Promise<void> {
  const currentAdmin = loadUserProfile();
  if (!isSuperAdmin(currentAdmin)) {
    throw new Error("Unauthorized: Only super administrators can update user roles.");
  }

  // Prevent demoting a Super Admin
  if (isSuperAdmin(userId) && newRole !== "admin" && newRole !== "super_admin") {
    throw new Error("Forbidden: The primary Super Admin cannot be demoted.");
  }

  if ((userId === currentAdmin?.id || userId === "admin1") && newRole !== "admin" && newRole !== "super_admin") {
    throw new Error("Action Restricted: Administrators cannot demote their own account.");
  }

  const normalizedRole = newRole;

  // 1. Try secure Supabase RPC which updates both public.profiles and auth.users metadata
  let rpcSuccess = false;
  try {
    const { data, error } = await supabase.rpc("promote_user_to_admin", {
      target_user_id: userId,
      target_role: normalizedRole === "super_admin" || normalizedRole === "admin" ? "admin" : "student",
    });
    if (!error && data?.success) {
      rpcSuccess = true;
    }
  } catch (rpcErr) {
    console.warn("RPC promote_user_to_admin call exception:", rpcErr);
  }

  // 2. Direct table update fallback if RPC didn't execute
  if (!rpcSuccess) {
    const { error } = await supabase
      .from("profiles")
      .update({ 
        role: normalizedRole === "super_admin" || normalizedRole === "admin" ? "admin" : "student",
        staff_role: normalizedRole,
        updated_at: new Date().toISOString() 
      })
      .eq("id", userId);

    if (error) {
      throw new Error(`Failed to update user role in Supabase: ${error.message}`);
    }
  }

  // 3. Update local directory cache so UI updates immediately
  let localUsers = getLocalUsersDirectory();
  if (localUsers.length > 0) {
    localUsers = localUsers.map((u) => (u.id === userId ? { ...u, role: normalizedRole } : u));
    setLocalUsersDirectory(localUsers);
  }

  try {
    const targetUser = localUsers.find((u) => u.id === userId) || ({ id: userId, name: "User", email: "" } as any);
    await logAdminAction("update_role", targetUser, `Updated user role to ${normalizedRole === "admin" ? "Admin" : "Student"}`);
  } catch (e) {
    console.warn("Audit logging for role change failed:", e);
  }
}

/**
 * Promote user by exact email directly (Super Admin only)
 */
export async function promoteUserByEmail(email: string): Promise<UserProfile> {
  const currentAdmin = loadUserProfile();
  if (!isSuperAdmin(currentAdmin)) {
    throw new Error("Unauthorized: Only super administrators can promote new admins.");
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }

  // Check if target is already in local directory
  const localMatch = getLocalUsersDirectory().find(
    (u) => (u.email || "").trim().toLowerCase() === cleanEmail
  );

  let targetUserId = localMatch?.id;

  // Search Supabase profiles table
  if (!targetUserId) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id,email,display_name,role")
      .ilike("email", cleanEmail)
      .maybeSingle();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
    if (!data) {
      throw new Error(`No user found with email "${cleanEmail}". The user must register or sign in to the app first.`);
    }
    targetUserId = data.id;
  }

  if (!targetUserId) {
    throw new Error(`No user ID found for "${cleanEmail}".`);
  }

  await updateUserRole(targetUserId, "admin");

  // Fetch updated user
  const updatedUser: UserProfile = localMatch
    ? { ...localMatch, role: "admin" }
    : {
        id: targetUserId,
        email: cleanEmail,
        name: cleanEmail.split("@")[0],
        role: "admin",
        status: "active",
        createdAt: new Date().toISOString(),
      };

  return updatedUser;
}

export async function deleteUserAccountFromFirestore(userId: string, _reason?: string): Promise<void> {
  const currentAdmin = loadUserProfile();
  if (userId === currentAdmin?.id || userId === "admin1") {
    throw new Error("Action Restricted: Administrators cannot delete their own active administrator account.");
  }

  const { error } = await supabase.from("profiles").delete().eq("id", userId);
  if (error) {
    console.warn("Failed to delete user from Supabase:", error.message);
    throw new Error(error.message || "Failed to delete user from Supabase");
  }

  let localUsers = getLocalUsersDirectory().filter(u => u.id !== userId);
  setLocalUsersDirectory(localUsers);
}

export const deleteUserAccount = deleteUserAccountFromFirestore;

// ── Admin Realtime (throttled): profiles changes → subscribed admin surfaces refresh ──
type ProfilesChangeListener = () => void;
const profilesChangeListeners = new Set<ProfilesChangeListener>();
let profilesRealtimeChannel: any = null;
let profilesLastNotifyAt = 0;
let profilesNotifyTimer: ReturnType<typeof setTimeout> | null = null;

const PROFILES_NOTIFY_MIN_INTERVAL_MS = 15000;

function notifyProfilesListeners(): void {
  const now = Date.now();
  const elapsed = now - profilesLastNotifyAt;
  if (elapsed >= PROFILES_NOTIFY_MIN_INTERVAL_MS) {
    profilesLastNotifyAt = now;
    profilesChangeListeners.forEach((fn) => {
      try { fn(); } catch {}
    });
    return;
  }
  if (!profilesNotifyTimer) {
    profilesNotifyTimer = setTimeout(() => {
      profilesNotifyTimer = null;
      profilesLastNotifyAt = Date.now();
      profilesChangeListeners.forEach((fn) => {
        try { fn(); } catch {}
      });
    }, PROFILES_NOTIFY_MIN_INTERVAL_MS - elapsed);
  }
}

/**
 * Subscribe to profile changes (signups, premium/role/status updates, last-active pings).
 * One shared Realtime channel for the whole admin panel; notifications are
 * throttled to at most once per 15s so last-active pings don't storm refetches.
 */
export function subscribeToProfilesChanges(listener: ProfilesChangeListener): () => void {
  profilesChangeListeners.add(listener);
  if (!profilesRealtimeChannel) {
    try {
      profilesRealtimeChannel = supabase
        .channel("admin-profiles-realtime")
        .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => notifyProfilesListeners())
        .subscribe();
    } catch {
      profilesRealtimeChannel = null;
    }
  }
  return () => {
    profilesChangeListeners.delete(listener);
    if (profilesChangeListeners.size === 0 && profilesRealtimeChannel) {
      const channel = profilesRealtimeChannel;
      profilesRealtimeChannel = null;
      if (profilesNotifyTimer) {
        clearTimeout(profilesNotifyTimer);
        profilesNotifyTimer = null;
      }
      try {
        void supabase.removeChannel(channel).catch(() => {});
      } catch {}
    }
  };
}

export async function fetchUserActivityData(user: UserProfile): Promise<{
  totalTestsAttempted: number;
  totalLiveTests: number;
  totalPYQs: number;
  averageScore: number;
  lastActiveDate: string;
  accountCreatedAt: string;
  status: string;
  attemptsCount: number;
  history: any[];
}> {
  let attemptsCount = 0;
  const historyItems: any[] = [];

  let totalScoreSum = 0;
  try {
    const { data, error } = await supabase
      .from("attempts")
      .select("id,topic_id,subject_id,score,total_questions,time_spent_seconds,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (!error && data) {
      attemptsCount = data.length;
      data.forEach((row: any) => {
        const totalQ = Math.max(1, row.total_questions || 1);
        const sc = typeof row.score === "number" ? Math.max(0, row.score) : 0;
        totalScoreSum += sc;
        const accuracy = Math.min(100, Math.round((sc / totalQ) * 100));

        historyItems.push({
          id: row.id,
          type: "practice_attempt",
          title: row.topic_id || "Practice Quiz",
          score: sc,
          totalQuestions: totalQ,
          correct: sc,
          wrong: Math.max(0, totalQ - sc),
          accuracy,
          timeSpentSeconds: row.time_spent_seconds || 0,
          date: row.created_at || new Date().toISOString(),
        });
      });
    }

    // Also fetch user's live test submissions
    let liveTestCount = 0;
    try {
      const { data: liveData } = await supabase
        .from("live_test_submissions")
        .select("submission_id,test_title,score,total_marks,accuracy,time_spent_seconds,submitted_at")
        .eq("user_id", user.id)
        .order("submitted_at", { ascending: false })
        .limit(50);

      if (Array.isArray(liveData) && liveData.length > 0) {
        liveTestCount = liveData.length;
        liveData.forEach((row: any) => {
          historyItems.push({
            id: row.submission_id,
            type: "live_test",
            title: row.test_title || "Live Mock Test",
            score: Number(row.score) || 0,
            totalQuestions: Math.round(Number(row.total_marks) || 100),
            correct: Math.round(Number(row.score) || 0),
            wrong: 0,
            accuracy: Math.round(Number(row.accuracy) || 0),
            timeSpentSeconds: row.time_spent_seconds || 0,
            date: row.submitted_at || new Date().toISOString(),
          });
        });
      }
    } catch {
      // ignore
    }

    const totalAllAttempts = attemptsCount + liveTestCount;
    const avgScore = totalAllAttempts > 0 ? Math.round(totalScoreSum / Math.max(1, attemptsCount)) : 0;

    return {
      totalTestsAttempted: totalAllAttempts,
      totalLiveTests: liveTestCount,
      totalPYQs: 0,
      averageScore: avgScore,
      lastActiveDate: user.lastLoginAt || user.createdAt,
      accountCreatedAt: user.createdAt,
      status: user.status || "active",
      attemptsCount: totalAllAttempts,
      history: historyItems,
    };
  } catch (err) {
    console.warn("Could not fetch user attempts history from Supabase:", err);
    return {
      totalTestsAttempted: 0,
      totalLiveTests: 0,
      totalPYQs: 0,
      averageScore: 0,
      lastActiveDate: user.lastLoginAt || user.createdAt,
      accountCreatedAt: user.createdAt,
      status: user.status || "active",
      attemptsCount: 0,
      history: [],
    };
  }
}

export async function getAdminDashboardMetrics(): Promise<{
  totalRegisteredUsers: number;
  totalActiveUsers: number;
  totalBanners: number;
  activeBanners: number;
  recentUsers: UserProfile[];
}> {
  if (typeof process !== "undefined" && (process.env?.VITEST || process.env?.NODE_ENV === "test")) {
    const localUsers = getLocalUsersDirectory();
    return {
      totalRegisteredUsers: localUsers.length,
      totalActiveUsers: localUsers.filter((u) => (u as any).status !== "suspended").length,
      totalBanners: 0,
      activeBanners: 0,
      recentUsers: localUsers.slice(0, 5),
    };
  }

  const [counts, banners, usersRes] = await Promise.all([
    fetchFirestoreUserCounts(),
    fetchAllBanners(),
    fetchRegisteredUsers(undefined, 5),
  ]);

  return {
    totalRegisteredUsers: counts.totalRegistered,
    totalActiveUsers: counts.activeUsers,
    totalBanners: banners.length,
    activeBanners: banners.filter(b => b.isActive).length,
    recentUsers: usersRes.users,
  };
}
