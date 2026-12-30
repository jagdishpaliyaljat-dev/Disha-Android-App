import type { UserProfile } from "../types";

/**
 * Determines whether a user account is currently blocked, suspended,
 * temporarily restricted, or permanently deleted by an administrator.
 */
export function isAccountCurrentlyRestricted(
  profile?: UserProfile | null,
  nowMs: number = Date.now()
): boolean {
  if (!profile) return false;
  if (profile.blocked) return true;
  if (profile.status === "blocked" || profile.status === "suspended") return true;
  if (profile.staffStatus === "suspended") return true;
  if (profile.deletionStatus === "completed") return true;

  if (profile.accountRestrictedUntil) {
    const untilMs = Date.parse(profile.accountRestrictedUntil);
    if (Number.isFinite(untilMs) && untilMs > nowMs) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether an admin force-logout (`session_revoked_at`) occurred after
 * the current auth session was issued/signed in.
 */
export function isSessionRevoked(
  sessionRevokedAt?: string | null,
  sessionIssuedAtMs?: number | null
): boolean {
  if (!sessionRevokedAt) return false;
  const revokedMs = Date.parse(sessionRevokedAt);
  if (!Number.isFinite(revokedMs)) return false;
  if (!sessionIssuedAtMs || !Number.isFinite(sessionIssuedAtMs)) return true;
  // Allow 2s clock skew tolerance
  return revokedMs > sessionIssuedAtMs + 2000;
}

/**
 * Extracts the session issue timestamp (ms) from a Supabase session
 * (JWT `iat` claim preferred, falling back to `user.last_sign_in_at`).
 */
export function getSupabaseSessionIssuedAtMs(session: any): number | null {
  try {
    const token = session?.access_token;
    if (typeof token === "string" && token.includes(".")) {
      const parts = token.split(".");
      if (parts[1]) {
        const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const jsonStr =
          typeof atob === "function"
            ? atob(b64)
            : Buffer.from(b64, "base64").toString("utf8");
        const payload = JSON.parse(jsonStr);
        if (typeof payload?.iat === "number" && Number.isFinite(payload.iat)) {
          return payload.iat * 1000;
        }
      }
    }
  } catch {
    // Fallback below
  }

  const signInAt = session?.user?.last_sign_in_at;
  if (signInAt) {
    const ms = Date.parse(signInAt);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

/**
 * Merges authoritative server profile & enforcement fields into local UserProfile
 * without skipping status/restriction updates when role & name are unchanged.
 */
export function mergeRemoteEnforcementIntoProfile(
  prev: UserProfile,
  remote: Partial<UserProfile>,
  authoritativeRole: UserProfile["role"]
): { changed: boolean; next: UserProfile } {
  const nextName = remote.name || remote.displayName || prev.name;
  const nextDisplayName = remote.displayName || remote.name || prev.displayName;
  const nextPhoto = remote.photoURL || prev.photoURL;
  const nextStatus = (remote.status || prev.status || "active") as UserProfile["status"];
  const nextBlocked =
    remote.blocked !== undefined || remote.status !== undefined
      ? Boolean(remote.blocked || remote.status === "blocked")
      : Boolean(prev.blocked || prev.status === "blocked");
  const nextStaffStatus = remote.staffStatus ?? prev.staffStatus;
  const nextStaffRole: UserProfile["staffRole"] =
    authoritativeRole === "student"
      ? undefined
      : (remote.staffRole ?? (authoritativeRole as UserProfile["staffRole"]));
  const nextStaffPermissions =
    remote.staffPermissions !== undefined ? remote.staffPermissions : prev.staffPermissions;
  const nextAssignedSubjects =
    remote.assignedSubjects !== undefined ? remote.assignedSubjects : prev.assignedSubjects;
  const nextRestrictedUntil =
    remote.accountRestrictedUntil !== undefined
      ? remote.accountRestrictedUntil
      : prev.accountRestrictedUntil ?? null;
  const nextRestrictionReason =
    remote.restrictionReason !== undefined
      ? remote.restrictionReason
      : prev.restrictionReason ?? null;
  const nextSessionRevokedAt =
    remote.sessionRevokedAt !== undefined
      ? remote.sessionRevokedAt
      : prev.sessionRevokedAt ?? null;
  const nextDeletionStatus =
    remote.deletionStatus !== undefined
      ? remote.deletionStatus
      : prev.deletionStatus;

  const staffPermissionsChanged =
    JSON.stringify(prev.staffPermissions ?? null) !== JSON.stringify(nextStaffPermissions ?? null);
  const assignedSubjectsChanged =
    JSON.stringify(prev.assignedSubjects ?? null) !== JSON.stringify(nextAssignedSubjects ?? null);

  const changed =
    prev.role !== authoritativeRole ||
    prev.staffRole !== nextStaffRole ||
    staffPermissionsChanged ||
    assignedSubjectsChanged ||
    prev.name !== nextName ||
    prev.displayName !== nextDisplayName ||
    prev.photoURL !== nextPhoto ||
    prev.status !== nextStatus ||
    Boolean(prev.blocked) !== nextBlocked ||
    prev.staffStatus !== nextStaffStatus ||
    (prev.accountRestrictedUntil ?? null) !== nextRestrictedUntil ||
    (prev.restrictionReason ?? null) !== nextRestrictionReason ||
    (prev.sessionRevokedAt ?? null) !== nextSessionRevokedAt ||
    prev.deletionStatus !== nextDeletionStatus;

  if (!changed) {
    return { changed: false, next: prev };
  }

  return {
    changed: true,
    next: {
      ...prev,
      role: authoritativeRole,
      staffRole: nextStaffRole,
      staffPermissions: nextStaffPermissions,
      assignedSubjects: nextAssignedSubjects,
      name: nextName,
      displayName: nextDisplayName,
      photoURL: nextPhoto,
      status: nextStatus,
      blocked: nextBlocked,
      staffStatus: nextStaffStatus,
      accountRestrictedUntil: nextRestrictedUntil,
      restrictionReason: nextRestrictionReason,
      sessionRevokedAt: nextSessionRevokedAt,
      deletionStatus: nextDeletionStatus,
    },
  };
}
