import { supabase, isSupabaseConfigured } from "../../lib/supabase";

export async function recordStudentAttempt(attempt: {
  id?: string;
  idempotencyKey?: string;
  userId?: string;
  topicId?: string;
  subjectId?: string;
  mode?: "practice" | "test" | "pyq";
  score: number;
  totalQuestions: number;
  answers: Record<string, any>;
  timeSpentSeconds: number;
}) {
  if (!isSupabaseConfigured()) return;
  try {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    let uid = attempt.userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }

    // Protect Supabase Free-tier DB (500 MB) and Log Ingestion (1 GB):
    // Keep anonymous/guest attempts strictly local in IndexedDB until login migration.
    const validUserId = (uid && UUID_REGEX.test(uid) && uid !== "student_default" && !String(uid).startsWith("guest_"))
      ? uid
      : null;
    if (!validUserId) {
      return;
    }

    const isValidUUID = Boolean(attempt.id && UUID_REGEX.test(attempt.id));
    const normalizedMode =
      attempt.mode && ["practice", "test", "pyq", "live", "full_exam"].includes(String(attempt.mode))
        ? String(attempt.mode)
        : null;
    // Hybrid local-first: full per-question answers stay strictly on-device in IndexedDB.
    // Supabase receives only slim scalar metrics + mode for leaderboards & admin telemetry.
    const row: any = {
      ...(isValidUUID ? { id: attempt.id } : {}),
      user_id: validUserId,
      topic_id: attempt.topicId || null,
      subject_id: attempt.subjectId || null,
      score: Math.max(0, Math.round(Number(attempt.score) || 0)),
      total_questions: Math.max(0, Math.round(Number(attempt.totalQuestions) || 0)),
      mode: normalizedMode,
      ...(attempt.idempotencyKey && validUserId ? { idempotency_key: attempt.idempotencyKey } : {}),
      answers: null,
      time_spent_seconds: Math.max(0, Math.round(Number(attempt.timeSpentSeconds) || 0))
    };

    // Idempotent write: If client supplied a valid UUID, upsert safely;
    // if idempotency_key triggers unique constraint (23505), treat as already recorded.
    const { error } = isValidUUID
      ? await supabase.from("attempts").upsert(row, { onConflict: "id" })
      : await supabase.from("attempts").insert(row);

    if (error && error.code !== "23505") {
      console.warn("[Supabase] Attempt sync error:", error.message);
    }
  } catch (e: any) {
    console.warn("[Supabase] Attempt sync exception:", e.message);
  }
}

export async function fetchUserAttemptsFromSupabase(userId?: string): Promise<any[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_")) return [];

    // Selective projection using covering index idx_attempts_user_created_at
    const { data, error } = await supabase
      .from("attempts")
      .select("id, topic_id, subject_id, score, total_questions, time_spent_seconds, created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return data || [];
  } catch (e: any) {
    console.warn("[Supabase] Attempts fetch error:", e.message);
    return [];
  }
}

export async function fetchUserBookmarksFromSupabase(userId?: string): Promise<string[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_")) return [];

    const { data, error } = await supabase
      .from("bookmarks")
      .select("question_id")
      .eq("user_id", uid);

    if (error) throw error;
    return (data || []).map(b => b.question_id);
  } catch (e: any) {
    console.warn("[Supabase] Bookmarks fetch error:", e.message);
    return [];
  }
}

export async function toggleBookmarkInSupabase(questionId: string, bookmarked: boolean, userId?: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !questionId) return false;
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_")) return false;

    if (bookmarked) {
      const { error } = await supabase.from("bookmarks").upsert({
        user_id: uid,
        question_id: questionId
      }, { onConflict: "user_id,question_id" });
      if (error) throw error;
      return true;
    } else {
      const { error } = await supabase
        .from("bookmarks")
        .delete()
        .match({ user_id: uid, question_id: questionId });
      if (error) throw error;
      return true;
    }
  } catch (e: any) {
    console.warn("[Supabase] Bookmark toggle error:", e.message);
    return false;
  }
}

const profileFetchCache = new Map<string, { data: any; ts: number }>();
const profileFetchInFlight = new Map<string, Promise<any | null>>();
const PROFILE_FETCH_CACHE_TTL_MS = 10_000;

export function invalidateUserProfileCache(userId?: string): void {
  if (userId) {
    profileFetchCache.delete(userId);
  } else {
    profileFetchCache.clear();
  }
}

export async function fetchUserProfileFromSupabase(userId?: string): Promise<any | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_") || !UUID_REGEX.test(uid)) return null;

    const cached = profileFetchCache.get(uid);
    if (cached && Date.now() - cached.ts < PROFILE_FETCH_CACHE_TTL_MS) {
      return cached.data;
    }

    const inFlight = profileFetchInFlight.get(uid);
    if (inFlight) {
      return await inFlight;
    }

    const req = (async (): Promise<any | null> => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id,email,display_name,photo_url,role,staff_role,staff_status,staff_permissions,assigned_subjects,status,blocked,account_restricted_until,restriction_reason,session_revoked_at,deletion_status,is_premium,premium_plan,premium_until,streak_days,created_at,updated_at")
          .eq("id", uid)
          .maybeSingle();

        if (error) throw error;
        if (!data) return null;

        const staffRole = data.staff_role || (data.role === "admin" ? "admin" : "student");

        const mapped = {
          id: data.id,
          uid: data.id,
          email: data.email || "",
          name: data.display_name || "Student",
          displayName: data.display_name || "Student",
          photoURL: data.photo_url || "",
          role: staffRole,
          staffRole: data.staff_role,
          staffStatus: data.staff_status || "active",
          staffPermissions: data.staff_permissions,
          assignedSubjects: data.assigned_subjects,
          status: data.status || "active",
          blocked: Boolean(data.blocked || data.status === "blocked"),
          accountRestrictedUntil: data.account_restricted_until || null,
          restrictionReason: data.restriction_reason || null,
          sessionRevokedAt: data.session_revoked_at || null,
          deletionStatus: data.deletion_status || undefined,
          isPremium: Boolean(data.is_premium),
          premiumPlan: data.premium_plan || undefined,
          premiumUntil: data.premium_until || undefined,
          streakDays: Number(data.streak_days || 0),
          streak: Number(data.streak_days || 0),
          createdAt: data.created_at,
          updatedAt: data.updated_at
        };
        profileFetchCache.set(uid, { data: mapped, ts: Date.now() });
        return mapped;
      } catch (e: any) {
        console.warn("[Supabase] Profile fetch error:", e.message);
        return null;
      } finally {
        profileFetchInFlight.delete(uid);
      }
    })();

    profileFetchInFlight.set(uid, req);
    return await req;
  } catch (e: any) {
    console.warn("[Supabase] Profile fetch error:", e.message);
    return null;
  }
}

// Last profiles upsert signature — identical payloads within the window are
// skipped so profile-state churn cannot storm POST /profiles (each upsert
// also fires realtime, which app listeners turn into more fetches).
let lastProfileUpsert: { key: string; ts: number } | null = null;
const profileSyncInFlight = new Map<string, Promise<boolean>>();

export async function syncUserProfileToSupabase(profile: any): Promise<boolean> {
  if (!isSupabaseConfigured() || !profile) return false;
  const uid = profile.id || profile.uid;
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uid || uid === "student_default" || String(uid).startsWith("guest_") || !UUID_REGEX.test(uid)) {
    return false;
  }
  const existingSync = profileSyncInFlight.get(uid);
  if (existingSync) {
    return await existingSync;
  }

  const syncReq = (async (): Promise<boolean> => {
  try {
    // If an active session exists matching the UID, allow potential admin privileges if authorized
    const { data: { session } } = await supabase.auth.getSession();
    const hasValidSession = Boolean(session?.user && session.user.id === uid);

    // Prevent privilege escalation: verify super admin or existing persistent admin role in database
    const { isSuperAdmin } = await import("../userProfileStorage");
    const userEmail = (session?.user?.email || profile.email || "").trim().toLowerCase();
    const isSuper = isSuperAdmin(userEmail) || isSuperAdmin(uid);

    let assignedRole: "admin" | "student" = "student";
    let staffRole: string = profile.staffRole || profile.role || "student";
    let existingSignupPlatform: string | null = null;

    if (isSuper && hasValidSession) {
      assignedRole = "admin";
      staffRole = "super_admin";
      try {
        const cacheKey = `disha_signup_platform_${uid}`;
        const cachedPlatform = typeof localStorage !== "undefined" ? localStorage.getItem(cacheKey) : null;
        if (cachedPlatform && cachedPlatform !== "unknown") {
          existingSignupPlatform = cachedPlatform;
        } else {
          const { data: superRow } = await supabase
            .from("profiles")
            .select("signup_platform")
            .eq("id", uid)
            .maybeSingle();
          existingSignupPlatform = superRow?.signup_platform || null;
          if (existingSignupPlatform && existingSignupPlatform !== "unknown" && typeof localStorage !== "undefined") {
            localStorage.setItem(cacheKey, existingSignupPlatform);
          }
        }
      } catch {}
    } else if (hasValidSession) {
      // Check existing row in profiles table (cached 30m per user to avoid redundant GETs)
      // so we never demote a staff member promoted by Super Admin!
      const roleCacheKey = `disha_profile_role_cache_v1_${uid}`;
      let existingRow: any = null;
      let roleCacheHit = false;
      if (typeof localStorage !== "undefined") {
        try {
          const cachedRaw = localStorage.getItem(roleCacheKey);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed && typeof parsed.ts === "number" && Date.now() - parsed.ts < 30 * 60_000) {
              existingRow = parsed;
              roleCacheHit = true;
            }
          }
        } catch {}
      }
      if (!roleCacheHit) {
        const { data: fetchedRow } = await supabase
          .from("profiles")
          .select("role, staff_role, signup_platform")
          .eq("id", uid)
          .maybeSingle();
        existingRow = fetchedRow;
        if (fetchedRow && typeof localStorage !== "undefined") {
          try {
            localStorage.setItem(
              roleCacheKey,
              JSON.stringify({
                role: fetchedRow.role || null,
                staff_role: fetchedRow.staff_role || null,
                signup_platform: fetchedRow.signup_platform || null,
                ts: Date.now(),
              })
            );
          } catch {}
        }
      }

      existingSignupPlatform = existingRow?.signup_platform || null;
      const existingRole = existingRow?.staff_role || existingRow?.role || profile.staffRole || profile.role;
      if (existingRole && ["super_admin", "admin", "sme_teacher", "content_reviewer", "support_agent"].includes(existingRole)) {
        staffRole = existingRole;
        assignedRole = (existingRole === "super_admin" || existingRole === "admin") ? "admin" : "student";
      } else {
        assignedRole = "student";
        staffRole = "student";
      }
    } else {
      // Unauthenticated / guest users cannot write to RLS-protected profiles table
      return false;
    }

    const cleanDisplayName = (
      (profile.name && profile.name !== "Guest Aspirant" ? profile.name : "") ||
      profile.displayName ||
      session?.user?.user_metadata?.full_name ||
      session?.user?.user_metadata?.name ||
      (userEmail ? userEmail.split("@")[0] : "") ||
      "Student"
    );

    const { normalizeIndianMobile } = await import("../authIdentifier");
    const resolvedPhone = normalizeIndianMobile(
      profile.phone ||
      (session?.user?.user_metadata?.phone as string | undefined) ||
      session?.user?.phone ||
      ""
    );

    const resolvedStreakDays = Math.max(0, Number(profile.streakDays ?? profile.streak ?? 0) || 0);
    const upsertPayload: Record<string, any> = {
      id: uid,
      email: profile.email || session?.user?.email || null,
      display_name: cleanDisplayName,
      photo_url: profile.photoURL || session?.user?.user_metadata?.avatar_url || session?.user?.user_metadata?.picture || null,
      role: assignedRole,
      staff_role: staffRole,
      last_login_at: session?.user?.last_sign_in_at || new Date().toISOString(),
      last_active_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    if (resolvedStreakDays > 0) {
      upsertPayload.streak_days = resolvedStreakDays;
    }
    if (resolvedPhone) {
      upsertPayload.phone = resolvedPhone;
    }
    // Capture signup_platform once (first-write-wins) so later cross-platform logins never overwrite it
    if (!existingSignupPlatform || existingSignupPlatform === "unknown") {
      const metaPlatform = String(session?.user?.user_metadata?.signup_platform || "").toLowerCase();
      if (metaPlatform === "android" || metaPlatform === "web") {
        upsertPayload.signup_platform = metaPlatform;
      } else {
        const isCapNative = typeof window !== "undefined" && Boolean((window as any).Capacitor?.isNativePlatform?.());
        upsertPayload.signup_platform = isCapNative ? "android" : "web";
      }
    }

    const syncSignature = [
      uid,
      upsertPayload.email || "",
      upsertPayload.display_name || "",
      upsertPayload.photo_url || "",
      upsertPayload.role || "",
      upsertPayload.staff_role || "",
      upsertPayload.streak_days || 0,
      upsertPayload.phone || "",
      upsertPayload.signup_platform || "",
    ].join("|");
    const nowMs = Date.now();
    const isDuplicateSync =
      lastProfileUpsert?.key === syncSignature && nowMs - lastProfileUpsert.ts < 15 * 60_000;

    if (!isDuplicateSync) {
      let { error } = await supabase.from("profiles").upsert(upsertPayload, { onConflict: "id" });
      if (
        error &&
        upsertPayload.phone &&
        (error.code === "23505" || /idx_profiles_unique_phone|unique.*phone/i.test(String(error.message || "")))
      ) {
        const retryPayload = { ...upsertPayload };
        delete retryPayload.phone;
        const retryRes = await supabase.from("profiles").upsert(retryPayload, { onConflict: "id" });
        error = retryRes.error;
      }

      if (error) throw error;
      lastProfileUpsert = { key: syncSignature, ts: nowMs };
      invalidateUserProfileCache(uid);
    }

    // Record one login/app session per browser/app session so Admin Login History stays populated
    try {
      const sessKey = `disha_session_recorded_${uid}`;
      const alreadyRecorded = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(sessKey) : null;
      if (!alreadyRecorded) {
        const newSessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const isCapNative = typeof window !== "undefined" && Boolean((window as any).Capacitor?.isNativePlatform?.());
        await supabase.from("user_sessions").insert({
          user_id: uid,
          session_id: newSessionId,
          platform: isCapNative ? "android" : "web",
          started_at: new Date().toISOString(),
          pages_visited: 1,
          events_count: 1,
        });
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(sessKey, newSessionId);
        }
      }
    } catch {
      // Non-critical session logging
    }

    return true;
  } catch (e: any) {
    console.warn("[Supabase] Profile sync error:", e.message);
    return false;
  } finally {
    profileSyncInFlight.delete(uid);
  }
  })();

  profileSyncInFlight.set(uid, syncReq);
  return await syncReq;
}

let lastActivePingUserId: string | null = null;
let lastActivePingTs = 0;
const LAST_ACTIVE_PING_COOLDOWN_MS = 6 * 60 * 60_000;

/**
 * Updates `profiles.last_active_at` in Supabase when a logged-in student opens
 * or resumes the app. Throttled to once every 6 hours per user (persisted across reloads).
 */
export async function recordUserLastActive(userId?: string | null): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const now = Date.now();
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id || userId;
    if (!uid || uid.startsWith("guest_")) return false;
    const lsKey = `disha_last_active_ping_ts_${uid}`;
    let persistedTs = 0;
    if (typeof localStorage !== "undefined") {
      try {
        persistedTs = Number(localStorage.getItem(lsKey) || 0) || 0;
      } catch {}
    }
    const lastTs = lastActivePingUserId === uid ? Math.max(lastActivePingTs, persistedTs) : persistedTs;
    if (lastTs > 0 && now - lastTs < LAST_ACTIVE_PING_COOLDOWN_MS) {
      lastActivePingUserId = uid;
      lastActivePingTs = lastTs;
      return false;
    }
    lastActivePingUserId = uid;
    lastActivePingTs = now;
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(lsKey, String(now));
      } catch {}
    }

    const nowIso = new Date(now).toISOString();
    const { error } = await supabase
      .from("profiles")
      .update({ last_active_at: nowIso })
      .eq("id", uid);

    if (error) {
      console.warn("[Supabase] last_active_at update note:", error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

