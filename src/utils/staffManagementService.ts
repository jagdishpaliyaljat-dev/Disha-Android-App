import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { withTimeout, ADMIN_FETCH_TIMEOUT_MS } from "./timeoutRace";
import {
  StaffMember,
  StaffInvitation,
  StaffAuditLog,
  StaffRole,
  StaffStatus,
  PermissionAction,
  PermissionResource,
} from "../types";
import { 
  ADMIN_EMAILS, 
  ADMIN_UIDS, 
  isSuperAdmin, 
  loadUserProfile 
} from "./userProfileStorage";
import { DEFAULT_ROLE_PERMISSIONS, getStaffRole } from "./rbac";

const STAFF_MEMBERS_STORAGE_KEY = "disha2020_staff_members_v1";
const STAFF_INVITATIONS_STORAGE_KEY = "disha2020_staff_invitations_v1";
const STAFF_AUDIT_LOGS_STORAGE_KEY = "disha2020_staff_audit_logs_v1";

/**
 * In-memory fallback caches
 */
let inMemoryStaffMembers: StaffMember[] = [];
let inMemoryInvitations: StaffInvitation[] = [];
let inMemoryAuditLogs: StaffAuditLog[] = [];

/**
 * Generate default seed staff if cache is blank
 */
function getSeedStaffMembers(): StaffMember[] {
  return [];
}

export function getCachedStaffMembers(): StaffMember[] {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STAFF_MEMBERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((m: StaffMember) => !m?.id?.startsWith("staff-seed-"));
          if (cleaned.length !== parsed.length) {
            setCachedStaffMembers(cleaned);
          }
          if (cleaned.length > 0) return cleaned;
        }
      }
    }
  } catch {}
  if (inMemoryStaffMembers.length > 0) {
    return inMemoryStaffMembers.filter((m) => !m?.id?.startsWith("staff-seed-"));
  }
  return getSeedStaffMembers();
}

export function setCachedStaffMembers(members: StaffMember[]): void {
  inMemoryStaffMembers = members;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STAFF_MEMBERS_STORAGE_KEY, JSON.stringify(members));
    }
  } catch (err) {
    console.warn("Could not cache staff members to localStorage:", err);
  }
}

export function getCachedStaffInvitations(): StaffInvitation[] {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STAFF_INVITATIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}
  return inMemoryInvitations;
}

export function setCachedStaffInvitations(invites: StaffInvitation[]): void {
  inMemoryInvitations = invites;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STAFF_INVITATIONS_STORAGE_KEY, JSON.stringify(invites));
    }
  } catch (err) {
    console.warn("Could not cache staff invitations:", err);
  }
}

export function getCachedStaffAuditLogs(): StaffAuditLog[] {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STAFF_AUDIT_LOGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    }
  } catch {}
  return inMemoryAuditLogs;
}

export function setCachedStaffAuditLogs(logs: StaffAuditLog[]): void {
  inMemoryAuditLogs = logs;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STAFF_AUDIT_LOGS_STORAGE_KEY, JSON.stringify(logs));
    }
  } catch (err) {
    console.warn("Could not cache staff audit logs:", err);
  }
}

/**
 * Record an audit log entry for staff operations
 */
export async function recordStaffAuditLog(entry: {
  action: string;
  resourceType: PermissionResource | string;
  resourceId?: string;
  details?: Record<string, any>;
}): Promise<StaffAuditLog> {
  const currentAdmin = loadUserProfile();
  const actorRole = getStaffRole(currentAdmin);
  const now = new Date().toISOString();

  const logRecord: StaffAuditLog = {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorId: currentAdmin?.id || "admin_system",
    actorEmail: currentAdmin?.email || "admin@dishapyq.online",
    actorRole,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    details: entry.details || {},
    timestamp: now,
    createdAt: now,
  };

  const logs = [logRecord, ...getCachedStaffAuditLogs()].slice(0, 200);
  setCachedStaffAuditLogs(logs);

  if (isSupabaseConfigured()) {
    try {
      await supabase.from("staff_audit_logs").insert({
        id: logRecord.id,
        actor_id: currentAdmin?.id && currentAdmin.id.length === 36 ? currentAdmin.id : null,
        actor_email: logRecord.actorEmail,
        actor_role: logRecord.actorRole,
        action: logRecord.action,
        resource_type: logRecord.resourceType,
        resource_id: logRecord.resourceId,
        details: logRecord.details,
        created_at: now,
      });
    } catch (err) {
      console.warn("Supabase staff audit log write note:", err);
    }
  }

  return logRecord;
}

/**
 * Fetch all staff members from Supabase profiles and local cache
 */
export async function fetchStaffMembers(): Promise<{
  staff: StaffMember[];
  invitations: StaffInvitation[];
}> {
  const cachedStaff = getCachedStaffMembers();
  const cachedInvites = getCachedStaffInvitations();

  if (!isSupabaseConfigured()) {
    return { staff: cachedStaff, invitations: cachedInvites };
  }

  try {
    // 1. Fetch profiles having a staff role, admin/super_admin role, or listed in ADMIN_EMAILS
    const adminEmailsFilter = ADMIN_EMAILS.map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .join(",");
    const roleFilter = [
      "staff_role.in.(super_admin,admin,sme_teacher,content_reviewer,support_agent,student_support,finance_manager,content_manager,readonly_analyst)",
      "role.in.(admin,super_admin)",
      ...(adminEmailsFilter ? [`email.in.(${adminEmailsFilter})`] : []),
    ].join(",");

    let profResult: any = await withTimeout(
      supabase
        .from("profiles")
        .select("id, email, display_name, photo_url, role, staff_role, staff_status, staff_permissions, assigned_subjects, invited_by, invited_at, last_active_at, created_at, updated_at")
        .or(roleFilter),
      ADMIN_FETCH_TIMEOUT_MS
    );

    if (profResult?.error) {
      // Retry with core columns in case an optional RBAC column isn't present in this environment
      profResult = await withTimeout(
        supabase
          .from("profiles")
          .select("id, email, display_name, photo_url, role, created_at, updated_at")
          .or([
            "role.in.(admin,super_admin)",
            ...(adminEmailsFilter ? [`email.in.(${adminEmailsFilter})`] : []),
          ].join(",")),
        ADMIN_FETCH_TIMEOUT_MS
      );
    }

    if (!profResult) {
      // Hung network: surface a retryable error instead of silently
      // showing an empty directory when there is no cache to fall back on.
      if (cachedStaff.length === 0) {
        throw new Error("Staff directory timed out. Please check your connection and try again.");
      }
      console.warn("fetchStaffMembers timed out; using cached staff list.");
    }
    const { data: profilesData, error: profError } = profResult ?? { data: null, error: null };
    if (profError && cachedStaff.length === 0) {
      throw new Error(profError.message || "Failed to load staff directory.");
    }

    let liveStaff: StaffMember[] = [];
    if (!profError && profilesData && profilesData.length > 0) {
      liveStaff = profilesData.map((row: any) => {
        const isSuper = ADMIN_EMAILS.some((e) => e.toLowerCase() === (row.email || "").toLowerCase()) ||
          ADMIN_UIDS.includes(row.id);
        const effectiveRole: StaffRole = isSuper 
          ? "super_admin" 
          : (row.staff_role || (row.role === "super_admin" ? "super_admin" : row.role === "admin" ? "admin" : "student"));

        return {
          id: row.id,
          email: row.email || "",
          name: row.display_name || "Staff Member",
          displayName: row.display_name,
          photoURL: row.photo_url,
          avatar: row.photo_url,
          role: effectiveRole,
          status: (row.staff_status as StaffStatus) || "active",
          permissions: row.staff_permissions || DEFAULT_ROLE_PERMISSIONS[effectiveRole],
          assignedSubjects: row.assigned_subjects || ["All Subjects"],
          invitedBy: row.invited_by,
          invitedAt: row.invited_at,
          lastActiveAt: row.last_active_at || row.updated_at,
          createdAt: row.created_at || new Date().toISOString(),
          updatedAt: row.updated_at,
        };
      });
    }

    // Merge live with cache; when live staff loads, prune stale non-invited cached entries
    const mergedStaffMap = new Map<string, StaffMember>();
    if (liveStaff.length > 0) {
      for (const m of cachedStaff) {
        if (m.status === "invited") {
          mergedStaffMap.set(m.id, m);
        }
      }
      for (const m of liveStaff) {
        mergedStaffMap.set(m.id, m);
      }
    } else {
      for (const m of cachedStaff) {
        mergedStaffMap.set(m.id, m);
      }
    }
    const finalStaff = Array.from(mergedStaffMap.values());
    setCachedStaffMembers(finalStaff);

    // 2. Fetch active invitations
    let liveInvites: StaffInvitation[] = cachedInvites;
    const invitesResult: any = await withTimeout(
      supabase
        .from("staff_invitations")
        .select("*")
        .order("created_at", { ascending: false }),
      ADMIN_FETCH_TIMEOUT_MS
    );
    const { data: invitesData, error: invError } = invitesResult ?? { data: null, error: null };

    if (!invError && invitesData) {
      liveInvites = invitesData.map((row: any) => ({
        id: row.id,
        email: row.email,
        role: row.role as StaffRole,
        permissions: row.permissions,
        assignedSubjects: row.assigned_subjects,
        token: row.token,
        invitedBy: row.invited_by,
        status: row.status,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      }));
      setCachedStaffInvitations(liveInvites);
    }

    return { staff: finalStaff, invitations: liveInvites };
  } catch (err) {
    console.warn("fetchStaffMembers error:", err);
    // With no cache to fall back on, surface the failure so the UI can
    // show a retryable error instead of a misleading empty directory.
    if (cachedStaff.length === 0) throw err;
    return { staff: cachedStaff, invitations: cachedInvites };
  }
}

/**
 * Invite a new staff member
 */
export async function inviteStaffMember(params: {
  email: string;
  name: string;
  role: StaffRole;
  permissions?: Partial<Record<PermissionResource, PermissionAction[]>>;
  assignedSubjects?: string[];
}): Promise<{ invitation: StaffInvitation; staffMember: StaffMember }> {
  const currentAdmin = loadUserProfile();
  const cleanEmail = params.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const token =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `inv_${crypto.randomUUID()}`
      : `inv_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const role = params.role || "sme_teacher";
  const permissions = params.permissions || DEFAULT_ROLE_PERMISSIONS[role];
  const assignedSubjects = params.assignedSubjects && params.assignedSubjects.length > 0 
    ? params.assignedSubjects 
    : ["All Subjects"];

  const invitation: StaffInvitation = {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `inv_id_${Date.now()}`,
    email: cleanEmail,
    name: params.name,
    role,
    permissions,
    assignedSubjects,
    token,
    invitedBy: currentAdmin?.id || "super_admin",
    invitedByName: currentAdmin?.name || "Super Admin",
    status: "pending",
    createdAt: now,
    expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
  };

  const newStaffMember: StaffMember = {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `staff_${Date.now()}`,
    email: cleanEmail,
    name: params.name,
    displayName: params.name,
    role,
    status: "invited",
    permissions,
    assignedSubjects,
    invitedBy: currentAdmin?.id,
    invitedByName: currentAdmin?.name,
    invitedAt: now,
    createdAt: now,
  };

  // 1. Persist to Supabase first when configured so failures do not poison local cache.
  // Reuse any existing pending invitation for the same email so retries remain idempotent.
  if (isSupabaseConfigured()) {
    const { data: existingInv, error: existingInvErr } = await supabase
      .from("staff_invitations")
      .select("id, token")
      .ilike("email", cleanEmail)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!existingInvErr && existingInv?.id) {
      invitation.id = existingInv.id;
      if (existingInv.token) invitation.token = existingInv.token;
      const { error: updInvErr } = await supabase
        .from("staff_invitations")
        .update({
          role,
          permissions,
          assigned_subjects: assignedSubjects,
          invited_by: currentAdmin?.id && currentAdmin.id.length === 36 ? currentAdmin.id : null,
          expires_at: invitation.expiresAt,
        })
        .eq("id", existingInv.id);
      if (updInvErr) {
        throw new Error(updInvErr.message || "Failed to update existing staff invitation.");
      }
    } else {
      const { error: invErr } = await supabase.from("staff_invitations").insert({
        id: invitation.id,
        email: cleanEmail,
        role,
        permissions,
        assigned_subjects: assignedSubjects,
        token,
        invited_by: currentAdmin?.id && currentAdmin.id.length === 36 ? currentAdmin.id : null,
        status: "pending",
        created_at: now,
        expires_at: invitation.expiresAt,
      });
      if (invErr) {
        throw new Error(invErr.message || "Failed to save staff invitation.");
      }
    }

    // Also check if a profile already exists for this email and elevate it
    const { data: existingProfile, error: lookupErr } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", cleanEmail)
      .maybeSingle();

    if (lookupErr) {
      console.warn("Supabase invitation profile lookup note:", lookupErr.message);
    } else if (existingProfile?.id) {
      const { error: profErr } = await supabase.from("profiles").update({
        staff_role: role,
        staff_status: "invited",
        staff_permissions: permissions,
        assigned_subjects: assignedSubjects,
        invited_by: currentAdmin?.id && currentAdmin.id.length === 36 ? currentAdmin.id : null,
        invited_at: now,
        updated_at: now,
      }).eq("id", existingProfile.id);
      if (profErr) {
        throw new Error(profErr.message || "Failed to update invited staff profile.");
      }
    }
  }

  // 2. Update local caches
  const staff = [newStaffMember, ...getCachedStaffMembers().filter(m => m.email.toLowerCase() !== cleanEmail)];
  setCachedStaffMembers(staff);

  const invitations = [invitation, ...getCachedStaffInvitations().filter(i => i.email.toLowerCase() !== cleanEmail)];
  setCachedStaffInvitations(invitations);

  // 3. Record Audit Log
  await recordStaffAuditLog({
    action: "invite_staff",
    resourceType: "staff",
    resourceId: newStaffMember.id,
    details: {
      invitedEmail: cleanEmail,
      invitedName: params.name,
      assignedRole: role,
      assignedSubjects,
    },
  });

  return { invitation, staffMember: newStaffMember };
}

/**
 * Update staff member role, permissions, and assigned subjects
 */
export async function updateStaffRoleAndPermissions(
  userId: string,
  newRole: StaffRole,
  permissions?: Partial<Record<PermissionResource, PermissionAction[]>>,
  assignedSubjects?: string[]
): Promise<StaffMember> {
  const currentAdmin = loadUserProfile();
  const staff = getCachedStaffMembers();
  const target = staff.find((s) => s.id === userId);

  if (!target) {
    throw new Error(`Staff member with ID ${userId} not found.`);
  }

  if (isSuperAdmin(target) && newRole !== "super_admin") {
    throw new Error("Action Forbidden: The primary Super Admin cannot be demoted.");
  }

  const finalPermissions = permissions || DEFAULT_ROLE_PERMISSIONS[newRole];
  const finalSubjects = assignedSubjects || target.assignedSubjects || ["All Subjects"];
  const now = new Date().toISOString();

  const updated: StaffMember = {
    ...target,
    role: newRole,
    permissions: finalPermissions,
    assignedSubjects: finalSubjects,
    updatedAt: now,
  };

  // Update Supabase first so failures do not poison local cache
  if (isSupabaseConfigured()) {
    const { error: updErr } = await supabase.from("profiles").update({
      role: newRole === "super_admin" || newRole === "admin" ? "admin" : "student",
      staff_role: newRole,
      staff_permissions: finalPermissions,
      assigned_subjects: finalSubjects,
      updated_at: now,
    }).eq("id", userId);
    if (updErr) {
      throw new Error(updErr.message || "Failed to update staff role in cloud.");
    }
  }

  const updatedList = staff.map((s) => (s.id === userId ? updated : s));
  setCachedStaffMembers(updatedList);

  // If updating current active session
  if (currentAdmin && currentAdmin.id === userId) {
    currentAdmin.role = newRole as any;
    currentAdmin.staffRole = newRole;
    currentAdmin.staffPermissions = finalPermissions;
    currentAdmin.assignedSubjects = finalSubjects;
    try {
      localStorage.setItem("economic_survey_user_profile_v1", JSON.stringify(currentAdmin));
    } catch {}
  }

  await recordStaffAuditLog({
    action: "update_staff_role",
    resourceType: "staff",
    resourceId: userId,
    details: {
      targetEmail: target.email,
      targetName: target.name,
      previousRole: target.role,
      newRole,
    },
  });

  return updated;
}

/**
 * Suspend or reactivate staff member account
 */
export async function updateStaffStatus(
  userId: string,
  newStatus: StaffStatus,
  reason?: string
): Promise<StaffMember> {
  const currentAdmin = loadUserProfile();
  if (currentAdmin?.id === userId) {
    throw new Error("Action Restricted: You cannot suspend or deactivate your own account.");
  }

  const staff = getCachedStaffMembers();
  const target = staff.find((s) => s.id === userId);
  if (!target) {
    throw new Error(`Staff member with ID ${userId} not found.`);
  }

  if (isSuperAdmin(target)) {
    throw new Error("Action Forbidden: Super Administrators cannot be suspended.");
  }

  const now = new Date().toISOString();
  const updated: StaffMember = {
    ...target,
    status: newStatus,
    updatedAt: now,
  };

  if (isSupabaseConfigured()) {
    const { error: statusErr } = await supabase.from("profiles").update({
      staff_status: newStatus,
      blocked: newStatus === "suspended",
      updated_at: now,
    }).eq("id", userId);
    if (statusErr) {
      throw new Error(statusErr.message || "Failed to update staff status in cloud.");
    }
  }

  const updatedList = staff.map((s) => (s.id === userId ? updated : s));
  setCachedStaffMembers(updatedList);

  await recordStaffAuditLog({
    action: newStatus === "suspended" ? "suspend_staff" : "reactivate_staff",
    resourceType: "staff",
    resourceId: userId,
    details: {
      targetEmail: target.email,
      targetName: target.name,
      previousStatus: target.status,
      newStatus,
      reason: reason || "Administrative action",
    },
  });

  return updated;
}

/**
 * Revoke staff access and demote back to standard student aspirant
 */
export async function revokeStaffAccess(userId: string): Promise<void> {
  const currentAdmin = loadUserProfile();
  if (currentAdmin?.id === userId) {
    throw new Error("Action Restricted: You cannot remove your own staff access.");
  }

  const staff = getCachedStaffMembers();
  const target = staff.find((s) => s.id === userId);
  if (!target) return;

  if (isSuperAdmin(target)) {
    throw new Error("Action Forbidden: Super Administrator access cannot be deleted.");
  }

  if (isSupabaseConfigured()) {
    const { error: revErr } = await supabase.from("profiles").update({
      role: "student",
      staff_role: "student",
      staff_status: "active",
      staff_permissions: {},
      assigned_subjects: [],
      updated_at: new Date().toISOString(),
    }).eq("id", userId);
    if (revErr) {
      throw new Error(revErr.message || "Failed to revoke staff access in cloud.");
    }

    const { error: invRevErr } = await supabase.from("staff_invitations").update({
      status: "revoked",
    }).ilike("email", target.email);
    if (invRevErr) {
      console.warn("Supabase revokeStaffAccess invitation update note:", invRevErr.message);
    }
  }

  const updatedList = staff.filter((s) => s.id !== userId);
  setCachedStaffMembers(updatedList);

  // Clean pending invitations if any
  const invites = getCachedStaffInvitations().filter(i => i.email.toLowerCase() !== target.email.toLowerCase());
  setCachedStaffInvitations(invites);

  await recordStaffAuditLog({
    action: "delete_staff",
    resourceType: "staff",
    resourceId: userId,
    details: {
      revokedEmail: target.email,
      revokedName: target.name,
      previousRole: target.role,
    },
  });
}

/**
 * Fetch staff audit logs with optional filtering
 */
export async function fetchStaffAuditLogs(filters?: {
  actorRole?: StaffRole;
  action?: string;
  resourceType?: string;
  search?: string;
  limit?: number;
}): Promise<StaffAuditLog[]> {
  const cachedLogs = getCachedStaffAuditLogs();

  const isTestEnv = typeof process !== "undefined" && Boolean(process.env?.VITEST || process.env?.NODE_ENV === "test");
  if (!isSupabaseConfigured() || isTestEnv) {
    return filterAuditLogsLocally(cachedLogs, filters);
  }

  try {
    let query = supabase
      .from("staff_audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(filters?.limit || 100);

    if (filters?.actorRole) {
      query = query.eq("actor_role", filters.actorRole);
    }
    if (filters?.action) {
      query = query.eq("action", filters.action);
    }
    if (filters?.resourceType) {
      query = query.eq("resource_type", filters.resourceType);
    }

    const { data, error } = await query;
    if (error || !data) {
      return filterAuditLogsLocally(cachedLogs, filters);
    }

    const mapped: StaffAuditLog[] = data.map((row: any) => ({
      id: row.id,
      actorId: row.actor_id || "system",
      actorEmail: row.actor_email || "system@dishapyq.online",
      actorRole: (row.actor_role as StaffRole) || "admin",
      action: row.action,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      details: row.details || {},
      ipAddress: row.ip_address,
      timestamp: row.created_at,
      createdAt: row.created_at,
    }));

    // Merge unsynced local cache logs so optimistic entries aren't dropped by empty/lagging cloud reads
    const remoteIds = new Set(mapped.map((m) => m.id));
    const merged = [
      ...cachedLogs.filter((c) => !remoteIds.has(c.id)),
      ...mapped,
    ].slice(0, filters?.limit || 100);

    setCachedStaffAuditLogs(merged);
    return filterAuditLogsLocally(merged, filters);
  } catch {
    return filterAuditLogsLocally(cachedLogs, filters);
  }
}

function filterAuditLogsLocally(logs: StaffAuditLog[], filters?: {
  actorRole?: StaffRole;
  action?: string;
  resourceType?: string;
  search?: string;
}): StaffAuditLog[] {
  let result = [...logs];
  if (!filters) return result;

  if (filters.actorRole) {
    result = result.filter(l => l.actorRole === filters.actorRole);
  }
  if (filters.action) {
    result = result.filter(l => l.action.toLowerCase() === filters.action?.toLowerCase());
  }
  if (filters.resourceType) {
    result = result.filter(l => l.resourceType.toLowerCase() === filters.resourceType?.toLowerCase());
  }
  if (filters.search) {
    const s = filters.search.toLowerCase().trim();
    result = result.filter(l => 
      l.actorEmail.toLowerCase().includes(s) ||
      l.action.toLowerCase().includes(s) ||
      l.resourceType.toLowerCase().includes(s) ||
      JSON.stringify(l.details || {}).toLowerCase().includes(s)
    );
  }
  return result;
}
