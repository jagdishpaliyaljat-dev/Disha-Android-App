import type { UserProfile, StaffMember } from "../types";
import { getTodayDateString, addDaysToDate } from "./revision";
import {
  safeGetLocalStorageItem,
  safeSetLocalStorageItem,
  safeRemoveLocalStorageItem,
} from "./safeStorage";

const USER_PROFILE_KEY = "economic_survey_user_profile_v1";

export const ADMIN_EMAILS = [
  "jagdishpaliyaljat@gmail.com",
  "jagdishpaliyaljat2003@gmail.com",
  "zdpaliyal@gmail.com",
  "kamleshchoudhary96022@gmail.com",
  "disha2020prep@gmail.com",
];

export const ADMIN_UIDS: string[] = [
  "9a821db5-5257-42b2-af8a-7f9369b7937f",
  "62971883-2873-4134-852d-8fe17b22c0a7",
];

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: "student_default",
  name: "Guest Aspirant",
  email: "",
  role: "student",
  isPremium: false,
  targetExam: "Competitive Exams & General Studies",
  dailyGoalQuestions: 30,
  streakDays: 0,
  createdAt: new Date().toISOString(),
};

export function isProfileAuthenticated(p: UserProfile | null): boolean {
  return Boolean(
    p &&
    typeof p.email === "string" &&
    p.email.trim().length > 0 &&
    !p.email.includes("student_default") &&
    p.id !== "student_default"
  );
}

let inMemoryProfile: UserProfile | null = null;
let lastProfileRaw: string | null = null;

export function setInMemoryProfile(profile: UserProfile | null): void {
  inMemoryProfile = profile;
  lastProfileRaw = null;
}

export const KNOWN_STAFF_ROLES: string[] = [
  "super_admin",
  "admin",
  "sme_teacher",
  "content_reviewer",
  "content_manager",
  "support_agent",
  "student_support",
  "finance_manager",
  "readonly_analyst",
];

export function isSuperAdmin(profileOrIdentifier?: UserProfile | StaffMember | { id?: string; email?: string; role?: string; staffRole?: string; status?: string; staffStatus?: string; blocked?: boolean } | string | null): boolean {
  if (!profileOrIdentifier) return false;
  const normalize = (s: string) => s.trim().toLowerCase();
  if (typeof profileOrIdentifier === "string") {
    const cleaned = normalize(profileOrIdentifier);
    if (cleaned === "super_admin") return true;
    return (
      ADMIN_EMAILS.some((e) => normalize(e) === cleaned) ||
      ADMIN_UIDS.includes(profileOrIdentifier)
    );
  }
  const pRec = profileOrIdentifier as { status?: string; staffStatus?: string; blocked?: boolean };
  if (
    pRec.status === "suspended" ||
    pRec.staffStatus === "suspended" ||
    pRec.blocked === true
  ) {
    return false;
  }
  if (profileOrIdentifier.role === "super_admin" || (profileOrIdentifier as any).staffRole === "super_admin") return true;
  const email = profileOrIdentifier.email ? normalize(profileOrIdentifier.email) : "";
  if (email && ADMIN_EMAILS.some((e) => normalize(e) === email)) return true;
  if (profileOrIdentifier.id && ADMIN_UIDS.includes(profileOrIdentifier.id)) return true;
  return false;
}

export function generatePersistentGuestUUID(): string {
  const GUEST_UUID_KEY = "disha2020_guest_uuid_v1";
  try {
    if (typeof localStorage !== "undefined") {
      const existing = localStorage.getItem(GUEST_UUID_KEY);
      if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) {
        return existing;
      }
    }
  } catch {}

  const uuid = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(GUEST_UUID_KEY, uuid);
    }
  } catch {}

  return uuid;
}

function isExplicitNonAdmin(emailOrProfile?: any): boolean {
  if (!emailOrProfile) return false;
  const email = typeof emailOrProfile === "string" 
    ? emailOrProfile 
    : (typeof emailOrProfile === "object" ? emailOrProfile.email : "");
  if (!email || typeof email !== "string") return false;
  const lower = email.trim().toLowerCase();
  return lower.startsWith("student@") || lower.startsWith("fake@") || lower.includes("notadmin@");
}

export function loadUserProfile(): UserProfile | null {
  try {
    const raw = safeGetLocalStorageItem(USER_PROFILE_KEY);
    if (!raw) {
      lastProfileRaw = null;
      if (inMemoryProfile) return inMemoryProfile;
      const initialGuest: UserProfile = {
        ...DEFAULT_USER_PROFILE,
        id: generatePersistentGuestUUID(),
      };
      inMemoryProfile = initialGuest;
      return initialGuest;
    }
    if (raw === lastProfileRaw && inMemoryProfile) {
      return inMemoryProfile;
    }
    const parsed = JSON.parse(raw);
    const profile = {
      ...DEFAULT_USER_PROFILE,
      ...parsed,
    };

    // Auto-clean legacy mock data:
    // If the profile has no email or an unauthenticated email, and its name is "Student",
    // migrate it immediately to "Guest Aspirant" so users aren't confused by mock data.
    let profileRawAfterLoad = raw;
    if (!profile.email || !profile.email.trim() || profile.email.includes("student_default")) {
      profile.email = "";
      if (profile.name === "Student" || !profile.name) {
        profile.name = "Guest Aspirant";
        try {
          const serialized = JSON.stringify(profile);
          safeSetLocalStorageItem(USER_PROFILE_KEY, serialized);
          profileRawAfterLoad = serialized;
        } catch {}
      }
    }

    // Ensure profile has an ID; for anonymous guests or unassigned IDs, provide a persistent UUID
    if (!profile.id || profile.id === "student_default") {
      profile.id = generatePersistentGuestUUID();
      try {
        const serialized = JSON.stringify(profile);
        safeSetLocalStorageItem(USER_PROFILE_KEY, serialized);
        profileRawAfterLoad = serialized;
      } catch {}
    }
    
    // Check super admins or staff roles
    const rawRole = parsed.staffRole || parsed.role;
    if (!isExplicitNonAdmin(profile)) {
      if (isSuperAdmin(profile) || rawRole === "super_admin") {
        profile.role = "super_admin";
        profile.staffRole = "super_admin";
      } else if (KNOWN_STAFF_ROLES.includes(rawRole)) {
        profile.role = rawRole as any;
        profile.staffRole = rawRole as any;
      } else {
        profile.role = "student";
      }
    } else {
      profile.role = "student";
    }
    
    profile.isPremium = Boolean(profile.isPremium);
    inMemoryProfile = profile;
    lastProfileRaw = profileRawAfterLoad;

    return profile;
  } catch (err) {
    console.error("Failed to load user profile", err);
    return inMemoryProfile;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  const rawRole = profile.staffRole || profile.role;
  if (!isExplicitNonAdmin(profile)) {
    if (isSuperAdmin(profile) || rawRole === "super_admin") {
      profile.role = "super_admin";
      profile.staffRole = "super_admin";
    } else if (KNOWN_STAFF_ROLES.includes(rawRole)) {
      profile.role = rawRole as any;
      profile.staffRole = rawRole as any;
    } else {
      profile.role = "student";
    }
  } else {
    profile.role = "student";
  }

  inMemoryProfile = profile;
  try {
    const serialized = JSON.stringify(profile);
    safeSetLocalStorageItem(USER_PROFILE_KEY, serialized);
    lastProfileRaw = serialized;
  } catch (err) {
    console.error("Failed to save user profile", err);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("disha_profile_updated", { detail: profile }));
  }
}

export function clearUserProfile(): void {
  inMemoryProfile = null;
  lastProfileRaw = null;
  try {
    safeRemoveLocalStorageItem(USER_PROFILE_KEY);
  } catch (err) {
    console.error("Failed to clear user profile", err);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("disha_profile_updated", { detail: null }));
  }
}

export function isUserAdmin(profileOrRole?: UserProfile | string | null): boolean {
  if (profileOrRole === undefined) {
    const stored = loadUserProfile();
    return Boolean(
      stored && 
      !isExplicitNonAdmin(stored) && 
      (isSuperAdmin(stored) || KNOWN_STAFF_ROLES.includes(stored.role) || (stored.staffRole && KNOWN_STAFF_ROLES.includes(stored.staffRole)))
    );
  }
  if (!profileOrRole) return false;
  if (isExplicitNonAdmin(profileOrRole)) return false;
  const normalize = (s: string) => s.trim().toLowerCase();

  // 1. If passed a string (email or UID or role string)
  if (typeof profileOrRole === "string") {
    const cleaned = normalize(profileOrRole);
    if (KNOWN_STAFF_ROLES.includes(cleaned)) return true;
    if (isSuperAdmin(cleaned)) return true;
    try {
      const stored = loadUserProfile();
      if (stored && !isExplicitNonAdmin(stored) && (KNOWN_STAFF_ROLES.includes(stored.role) || (stored.staffRole && KNOWN_STAFF_ROLES.includes(stored.staffRole)))) {
        if (stored.email && normalize(stored.email) === cleaned) return true;
        if (stored.id === profileOrRole) return true;
      }
    } catch {}
    return false;
  }

  // 2. Handle UserProfile object
  if (profileOrRole && typeof profileOrRole === "object") {
    if (profileOrRole.status === "suspended" || profileOrRole.staffStatus === "suspended" || profileOrRole.blocked) {
      return false;
    }
    if (isSuperAdmin(profileOrRole)) return true;
    if (KNOWN_STAFF_ROLES.includes(profileOrRole.role) && !isExplicitNonAdmin(profileOrRole)) return true;
    if (profileOrRole.staffRole && KNOWN_STAFF_ROLES.includes(profileOrRole.staffRole) && !isExplicitNonAdmin(profileOrRole)) return true;
    return false;
  }

  return false;
}

export function isAdmin(profileOrRole?: UserProfile | string | null): boolean {
  return isUserAdmin(profileOrRole);
}

const DAILY_STREAK_KEY_PREFIX = "disha_daily_streak_v1_";

function computeHistoryStreak(
  studyHistory: Record<string, { correct: number; wrong: number }> | undefined,
  todayStr: string
): number {
  if (!studyHistory) return 0;
  const todayEntry = studyHistory[todayStr];
  const todayHasActivity = Boolean(todayEntry && (todayEntry.correct || 0) + (todayEntry.wrong || 0) > 0);
  const startOffset = todayHasActivity ? 0 : 1;
  let streak = 0;
  for (let i = startOffset; i < 365 + startOffset; i++) {
    const dStr = addDaysToDate(todayStr, -i);
    const entry = studyHistory[dStr];
    if (entry && (entry.correct || 0) + (entry.wrong || 0) > 0) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Updates and persists the user's consecutive daily app-open / study streak.
 * Increments when opened on consecutive calendar days; preserves same-day opens.
 */
export function updateDailyAppStreak(options?: {
  userId?: string | null;
  currentStreakDays?: number;
  todayStr?: string;
  studyHistory?: Record<string, { correct: number; wrong: number }>;
}): number {
  const uid = options?.userId && options.userId !== "student_default" ? options.userId : "guest";
  const key = `${DAILY_STREAK_KEY_PREFIX}${uid}`;
  const today = options?.todayStr || getTodayDateString();
  const yesterday = addDaysToDate(today, -1);
  const historyStreak = computeHistoryStreak(options?.studyHistory, today);
  const incomingStreak = Math.max(0, Number(options?.currentStreakDays || 0) || 0);

  let stored: { lastActiveDate?: string; streakDays?: number } = {};
  try {
    const raw = safeGetLocalStorageItem(key);
    if (raw) {
      stored = JSON.parse(raw) || {};
    }
  } catch {
    stored = {};
  }

  const storedStreak = Math.max(0, Number(stored.streakDays || 0) || 0);
  let nextStreak = 1;

  if (stored.lastActiveDate === today) {
    nextStreak = Math.max(1, storedStreak, incomingStreak, historyStreak);
  } else if (stored.lastActiveDate === yesterday) {
    const base = Math.max(storedStreak, incomingStreak);
    nextStreak = Math.max(1, base + 1, historyStreak);
  } else if (!stored.lastActiveDate) {
    nextStreak = Math.max(1, incomingStreak, historyStreak);
  } else {
    // Gap >= 2 days since last recorded app open; fall back to study history if active, else reset to 1
    nextStreak = historyStreak > 0 ? historyStreak : 1;
  }

  try {
    safeSetLocalStorageItem(
      key,
      JSON.stringify({ lastActiveDate: today, streakDays: nextStreak })
    );
  } catch {}

  return nextStreak;
}



