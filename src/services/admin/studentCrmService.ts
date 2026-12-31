/**
 * DISHA PYQ — Student Relationship Manager (Student CRM) Core Service
 * Unified RBAC, PII Masking, Paginated Directory, 14-Section 360 Profile,
 * Membership Management, Account Controls, Entitlement Overrides, Support Desk,
 * Real Segmentation & Opt-Out/Quiet-Hours-Compliant Engagement Automation.
 */

import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { withTimeout, ADMIN_FETCH_TIMEOUT_MS } from '../../utils/timeoutRace';
import { buildIlikeOrFilter } from '../../utils/postgrestFilter';
import { UserProfile } from '../../types';
import { getStaffRole, isSuperAdminRole } from '../../utils/rbac';
import {
  CrmAdminRole,
  CrmPermission,
  StudentDirectoryRow,
  StudentDirectoryQuery,
  Student360Profile,
  StudentSupportTicket,
  StudentSupportMessage,
  StudentAdminNote,
  StudentEntitlementOverride,
  StudentAuditEntry,
  CrmSegmentKey,
  CrmSegmentSummary,
} from '../../types/studentCrm';
import { FeatureControlItem } from '../../types/appConfigCenter';
import {
  evaluateStudentDeliveryEligibility,
  fetchStudentNotificationPreferences,
  fetchGlobalNotificationConfig,
} from '../notifications/smartNotificationService';

const isTestEnv = () =>
  typeof process !== 'undefined' && Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');

// ============================================================================
// 1. RBAC PERMISSION MATRIX & PII MASKING
// ============================================================================

export const CRM_ROLE_PERMISSIONS: Record<CrmAdminRole, CrmPermission[]> = {
  super_admin: [
    'view_student_data',
    'view_pii',
    'edit_student_info',
    'manage_memberships',
    'view_payment_details',
    'manage_configurations',
    'publish_global_changes',
    'restrict_accounts',
    'export_sensitive_data',
    'manage_support_tickets',
    'emergency_kill_switch',
  ],
  admin: [
    'view_student_data',
    'view_pii',
    'edit_student_info',
    'manage_memberships',
    'view_payment_details',
    'manage_configurations',
    'publish_global_changes',
    'restrict_accounts',
    'export_sensitive_data',
    'manage_support_tickets',
    'emergency_kill_switch',
  ],
  student_support: [
    'view_student_data',
    'view_pii',
    'edit_student_info',
    'view_payment_details',
    'manage_support_tickets',
    'restrict_accounts',
  ],
  support_agent: [
    'view_student_data',
    'view_pii',
    'view_payment_details',
    'manage_support_tickets',
  ],
  finance_manager: [
    'view_student_data',
    'view_pii',
    'manage_memberships',
    'view_payment_details',
    'export_sensitive_data',
  ],
  content_manager: [
    'view_student_data',
    'manage_configurations',
    'manage_support_tickets',
  ],
  content_reviewer: [
    'manage_support_tickets',
  ],
  sme_teacher: [],
  readonly_analyst: [
    'view_student_data',
  ],
};

export function resolveCrmRole(profile?: UserProfile | null, overrideRole?: CrmAdminRole | null): CrmAdminRole {
  if (overrideRole) return overrideRole;
  if (!profile) return 'readonly_analyst';
  if (isSuperAdminRole(profile)) return 'super_admin';
  const role = getStaffRole(profile);
  if (role in CRM_ROLE_PERMISSIONS) return role as CrmAdminRole;
  return 'readonly_analyst';
}

export function hasCrmPermission(role: CrmAdminRole, permission: CrmPermission): boolean {
  const allowed = CRM_ROLE_PERMISSIONS[role];
  return Array.isArray(allowed) && allowed.includes(permission);
}

export function maskEmail(email?: string | null): string {
  if (!email || !email.trim()) return '';
  const parts = email.trim().split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  if (local.length <= 2) return `${local.slice(0, 1)}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone?: string | null): string | null {
  if (!phone || !phone.trim()) return null;
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

// ============================================================================
// 2. PAGINATED STUDENT DIRECTORY (SWR CACHE + IN-FLIGHT DEDUP + SLIM FALLBACK)
// ============================================================================

export interface StudentDirectoryResult {
  students: StudentDirectoryRow[];
  total: number;
  page: number;
  pageSize: number;
  piiMasked: boolean;
  error?: string;
}

interface DirectoryCacheEntry {
  result: StudentDirectoryResult;
  fetchedAt: number;
}

const DIRECTORY_SESSION_KEY_PREFIX = 'disha_crm_dir_v1:';
const DIRECTORY_FRESH_TTL_MS = 2 * 60 * 1000; // 2 min fresh
const DIRECTORY_STALE_TTL_MS = 15 * 60 * 1000; // 15 min stale-while-revalidate
const DIRECTORY_RPC_TIMEOUT_MS = 6_500;
const DIRECTORY_FALLBACK_TIMEOUT_MS = 6_000;

const SLIM_PROFILE_COLUMNS =
  'id,display_name,email,phone,created_at,last_active_at,updated_at,blocked,status,target_exam,is_premium,premium_plan_id,premium_plan,premium_until,vip_expiry,suspicious_flag,deletion_status,role,staff_role,streak_days,signup_platform';

const directoryCache = new Map<string, DirectoryCacheEntry>();
const inFlightDirectoryRequests = new Map<string, Promise<StudentDirectoryResult>>();

const STUDENT_360_CACHE_TTL_MS = 5 * 60 * 1000;
const student360Cache = new Map<string, { data: Student360Profile; fetchedAt: number }>();

function buildDirectoryCacheKey(query: StudentDirectoryQuery, role: CrmAdminRole): string {
  return [
    role,
    (query.search || '').trim().toLowerCase(),
    query.status || 'all',
    query.membership || 'all',
    query.exam || 'all',
    query.platform || 'all',
    query.sortBy || 'created_at',
    query.sortDir || 'desc',
    query.page || 1,
    query.pageSize || 50,
  ].join('|');
}

function isDefaultFirstPageQuery(query: StudentDirectoryQuery): boolean {
  return (
    !(query.search || '').trim() &&
    (query.status || 'all') === 'all' &&
    (query.membership || 'all') === 'all' &&
    (query.exam || 'all') === 'all' &&
    (query.platform || 'all') === 'all' &&
    (query.sortBy || 'created_at') === 'created_at' &&
    (query.sortDir || 'desc') === 'desc' &&
    (query.page || 1) === 1
  );
}

function readDirectorySessionCache(role: CrmAdminRole, key: string): DirectoryCacheEntry | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${DIRECTORY_SESSION_KEY_PREFIX}${role}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key?: string; entry?: DirectoryCacheEntry };
    if (parsed?.key !== key || !parsed.entry?.result || !Array.isArray(parsed.entry.result.students)) {
      return null;
    }
    if (Date.now() - parsed.entry.fetchedAt > DIRECTORY_STALE_TTL_MS) {
      sessionStorage.removeItem(`${DIRECTORY_SESSION_KEY_PREFIX}${role}`);
      return null;
    }
    return parsed.entry;
  } catch {
    return null;
  }
}

function writeDirectoryCache(query: StudentDirectoryQuery, role: CrmAdminRole, key: string, result: StudentDirectoryResult): void {
  const entry: DirectoryCacheEntry = { result, fetchedAt: Date.now() };
  // Keep in-memory cache bounded to 25 filter/page combinations
  if (directoryCache.size >= 25 && !directoryCache.has(key)) {
    const oldestKey = directoryCache.keys().next().value;
    if (oldestKey) directoryCache.delete(oldestKey);
  }
  directoryCache.set(key, entry);

  if (isDefaultFirstPageQuery(query) && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(`${DIRECTORY_SESSION_KEY_PREFIX}${role}`, JSON.stringify({ key, entry }));
    } catch {
      // Ignore quota/storage errors
    }
  }
}

/**
 * Returns a cached directory snapshot synchronously so the UI can paint rows
 * immediately (0ms) while revalidating in the background.
 */
export function getCachedStudentDirectory(
  query: StudentDirectoryQuery,
  role: CrmAdminRole = 'super_admin'
): { result: StudentDirectoryResult; isFresh: boolean } | null {
  if (!hasCrmPermission(role, 'view_student_data')) return null;
  const key = buildDirectoryCacheKey(query, role);
  let entry = directoryCache.get(key) || null;
  if (!entry && isDefaultFirstPageQuery(query)) {
    entry = readDirectorySessionCache(role, key);
    if (entry) directoryCache.set(key, entry);
  }
  if (!entry) return null;
  const age = Date.now() - entry.fetchedAt;
  if (age > DIRECTORY_STALE_TTL_MS) {
    directoryCache.delete(key);
    return null;
  }
  return { result: entry.result, isFresh: age <= DIRECTORY_FRESH_TTL_MS };
}

export function invalidateStudentDirectoryCache(): void {
  directoryCache.clear();
  if (typeof sessionStorage !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(DIRECTORY_SESSION_KEY_PREFIX)) toRemove.push(k);
      }
      toRemove.forEach((k) => sessionStorage.removeItem(k));
    } catch {}
  }
}

export function getCachedStudent360Profile(
  userId: string,
  role: CrmAdminRole = 'super_admin'
): Student360Profile | null {
  if (!userId || !hasCrmPermission(role, 'view_student_data')) return null;
  const cached = student360Cache.get(`${role}:${userId}`);
  if (!cached) return null;
  if (Date.now() - cached.fetchedAt > STUDENT_360_CACHE_TTL_MS) {
    student360Cache.delete(`${role}:${userId}`);
    return null;
  }
  return cached.data;
}

export function invalidateStudent360Cache(userId?: string): void {
  if (!userId) {
    student360Cache.clear();
    return;
  }
  for (const key of Array.from(student360Cache.keys())) {
    if (key.endsWith(`:${userId}`)) student360Cache.delete(key);
  }
}

/**
 * Warms page 1 of the student directory on idle while Admin is on another pillar.
 */
export function prefetchDefaultStudentDirectory(role: CrmAdminRole = 'super_admin'): void {
  if (isTestEnv() || !isSupabaseConfigured() || !hasCrmPermission(role, 'view_student_data')) return;
  const defaultQuery: StudentDirectoryQuery = {
    search: '',
    status: 'all',
    membership: 'all',
    exam: 'all',
    platform: 'all',
    sortBy: 'created_at',
    sortDir: 'desc',
    page: 1,
    pageSize: 50,
  };
  const cached = getCachedStudentDirectory(defaultQuery, role);
  if (cached?.isFresh) return;
  void searchStudentDirectory(defaultQuery, role).catch(() => {});
}

export async function searchStudentDirectory(
  query: StudentDirectoryQuery,
  role: CrmAdminRole = 'super_admin'
): Promise<StudentDirectoryResult> {
  const canViewPii = hasCrmPermission(role, 'view_pii');
  if (!hasCrmPermission(role, 'view_student_data')) {
    return { students: [], total: 0, page: query.page, pageSize: query.pageSize, piiMasked: true };
  }

  if (isTestEnv() || !isSupabaseConfigured()) {
    return { students: [], total: 0, page: query.page, pageSize: query.pageSize, piiMasked: !canViewPii };
  }

  const cacheKey = buildDirectoryCacheKey(query, role);
  const existingInFlight = inFlightDirectoryRequests.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const requestPromise = (async (): Promise<StudentDirectoryResult> => {
    let rpcErrorMsg: string | undefined;
    try {
      const rpcResult: any = await withTimeout(
        supabase.rpc('crm_search_students', {
          p_search: query.search || '',
          p_status: query.status || 'all',
          p_membership: query.membership || 'all',
          p_exam: query.exam || 'all',
          p_sort_by: query.sortBy || 'created_at',
          p_sort_dir: query.sortDir || 'desc',
          p_page: query.page || 1,
          p_page_size: query.pageSize || 25,
          p_platform: query.platform || 'all',
        }),
        DIRECTORY_RPC_TIMEOUT_MS
      );
      if (!rpcResult) {
        rpcErrorMsg = 'Student search RPC timed out; trying fast direct query.';
        console.warn('[CRM] crm_search_students RPC timed out, attempting slim fallback');
      } else {
        const { data, error } = rpcResult;

        if (!error && data && Array.isArray((data as any).students)) {
          const rows: StudentDirectoryRow[] = (data as any).students.map((r: any) => ({
            id: r.id,
            displayName: r.display_name || 'Aspirant',
            email: canViewPii ? (r.email || '') : maskEmail(r.email),
            phone: canViewPii ? (r.phone || null) : maskPhone(r.phone),
            piiMasked: !canViewPii || Boolean(r.pii_masked),
            registrationDate: r.registration_date,
            lastActiveAt: r.last_active_at || r.registration_date,
            accountStatus: r.account_status || 'active',
            targetExam: r.target_exam || 'Competitive Exams',
            isPremium: Boolean(r.is_premium),
            premiumPlan: r.premium_plan || 'free',
            subscriptionExpiry: r.subscription_expiry || null,
            suspiciousFlag: Boolean(r.suspicious_flag),
            deletionStatus: r.deletion_status || 'none',
            role: r.role || 'student',
            staffRole: r.staff_role || 'student',
            streakDays: Number(r.streak_days || 0),
            signupPlatform:
              r.signup_platform === 'android' || r.signup_platform === 'web'
                ? r.signup_platform
                : 'unknown',
          }));
          const okResult: StudentDirectoryResult = {
            students: rows,
            total: Number((data as any).total || rows.length),
            page: Number((data as any).page || query.page),
            pageSize: Number((data as any).page_size || query.pageSize),
            piiMasked: !canViewPii || Boolean((data as any).pii_masked),
          };
          writeDirectoryCache(query, role, cacheKey, okResult);
          return okResult;
        }
        if (error) {
          rpcErrorMsg = error.message;
          console.warn('[CRM] crm_search_students RPC fallback:', error.message);
        }
      }
    } catch (err: any) {
      rpcErrorMsg = err?.message;
    }

    // Slim direct profiles fallback when RPC is missing, errors, or times out
    try {
      const offset = (Math.max(1, query.page) - 1) * query.pageSize;
      const sortCol = query.sortBy === 'last_active' ? 'last_active_at' : 'created_at';
      let q = supabase
        .from('profiles')
        .select(SLIM_PROFILE_COLUMNS, { count: 'exact' })
        .order(sortCol, { ascending: query.sortDir === 'asc', nullsFirst: false })
        .range(offset, offset + query.pageSize - 1);

      if (query.search?.trim()) {
        const orFilter = buildIlikeOrFilter(['display_name', 'email', 'phone', 'target_exam'], query.search);
        if (orFilter) q = q.or(orFilter);
      }
      if (query.exam && query.exam !== 'all') {
        q = q.ilike('target_exam', `%${query.exam}%`);
      }
      if (query.status === 'active') {
        q = q.eq('blocked', false);
      } else if (query.status === 'blocked') {
        q = q.eq('blocked', true);
      } else if (query.status === 'restricted') {
        q = q.gt('account_restricted_until', new Date().toISOString());
      } else if (query.status === 'suspicious') {
        q = q.eq('suspicious_flag', true);
      } else if (query.status === 'deletion_requested') {
        q = q.in('deletion_status', ['requested', 'processing']);
      }
      if (query.membership === 'premium') {
        q = q.eq('is_premium', true);
      } else if (query.membership === 'expiring_7d') {
        const nowIso = new Date().toISOString();
        const sevenDaysIso = new Date(Date.now() + 7 * 86400_000).toISOString();
        q = q.eq('is_premium', true).gte('premium_until', nowIso).lte('premium_until', sevenDaysIso);
      } else if (query.membership === 'expired') {
        q = q.eq('is_premium', false).lte('premium_until', new Date().toISOString());
      } else if (query.membership === 'free') {
        q = q.eq('is_premium', false);
      }
      if (query.platform === 'android' || query.platform === 'web') {
        q = q.eq('signup_platform', query.platform);
      } else if (query.platform === 'unknown') {
        q = q.or('signup_platform.is.null,signup_platform.eq.unknown');
      }

      const fallbackResult: any = await withTimeout(q, DIRECTORY_FALLBACK_TIMEOUT_MS);
      if (!fallbackResult) {
        return {
          students: [],
          total: 0,
          page: query.page,
          pageSize: query.pageSize,
          piiMasked: !canViewPii,
          error: rpcErrorMsg || 'Student search timed out. Please check your connection and try again.',
        };
      }
      const { data, count, error } = fallbackResult;
      if (error) {
        console.warn('[CRM] profiles fallback error:', error.message);
        return {
          students: [],
          total: 0,
          page: query.page,
          pageSize: query.pageSize,
          piiMasked: !canViewPii,
          error: error.message || rpcErrorMsg,
        };
      }
      if (Array.isArray(data)) {
        if (data.length === 0 && offset === 0) {
          const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          if (!sessionData?.session?.user) {
            return {
              students: [],
              total: 0,
              page: query.page,
              pageSize: query.pageSize,
              piiMasked: !canViewPii,
              error: 'Cloud session missing or expired — please sign in with your Admin account to load student records.',
            };
          }
        }
        const mapped: StudentDirectoryRow[] = data.map((r: any) => ({
          id: r.id,
          displayName: r.display_name || 'Aspirant',
          email: canViewPii ? (r.email || '') : maskEmail(r.email),
          phone: canViewPii ? (r.phone || null) : maskPhone(r.phone),
          piiMasked: !canViewPii,
          registrationDate: r.created_at,
          lastActiveAt: r.last_active_at || r.updated_at || r.created_at,
          accountStatus: r.blocked ? 'blocked' : (r.status || 'active'),
          targetExam: r.target_exam || 'Competitive Exams',
          isPremium: Boolean(r.is_premium),
          premiumPlan: r.premium_plan_id || r.premium_plan || 'free',
          subscriptionExpiry: r.premium_until || r.vip_expiry || null,
          suspiciousFlag: Boolean(r.suspicious_flag),
          deletionStatus: r.deletion_status || 'none',
          role: r.role || 'student',
          staffRole: r.staff_role || 'student',
          streakDays: Number(r.streak_days || 0),
          signupPlatform:
            r.signup_platform === 'android' || r.signup_platform === 'web'
              ? r.signup_platform
              : 'unknown',
        }));
        const fallbackOk: StudentDirectoryResult = {
          students: mapped,
          total: count || mapped.length,
          page: query.page,
          pageSize: query.pageSize,
          piiMasked: !canViewPii,
        };
        writeDirectoryCache(query, role, cacheKey, fallbackOk);
        return fallbackOk;
      }
    } catch (err: any) {
      return {
        students: [],
        total: 0,
        page: query.page,
        pageSize: query.pageSize,
        piiMasked: !canViewPii,
        error: err?.message || rpcErrorMsg,
      };
    }

    return { students: [], total: 0, page: query.page, pageSize: query.pageSize, piiMasked: !canViewPii };
  })().finally(() => {
    inFlightDirectoryRequests.delete(cacheKey);
  });

  inFlightDirectoryRequests.set(cacheKey, requestPromise);
  return requestPromise;
}

// ============================================================================
// 3. 14-SECTION 360° STUDENT PROFILE (REAL DB DATA ONLY)
// ============================================================================

const mapSupportTicketRow = (t: any): StudentSupportTicket => ({
  id: String(t.id),
  ticketNumber: t.ticketNumber || t.ticket_number || '',
  userId: t.userId ?? t.user_id ?? null,
  userEmail: t.userEmail ?? t.user_email ?? null,
  userName: t.userName ?? t.user_name ?? null,
  source: t.source || 'in_app',
  linkedContactId: t.linkedContactId ?? t.linked_contact_id ?? null,
  linkedReportId: t.linkedReportId ?? t.linked_report_id ?? null,
  category: t.category || 'other',
  priority: t.priority || 'normal',
  status: t.status || 'open',
  subject: t.subject || '',
  description: t.description || '',
  assignedTo: t.assignedTo ?? t.assigned_to ?? null,
  assignedToEmail: t.assignedToEmail ?? t.assigned_to_email ?? null,
  firstResponseAt: t.firstResponseAt ?? t.first_response_at ?? null,
  resolvedAt: t.resolvedAt ?? t.resolved_at ?? null,
  resolutionNotes: t.resolutionNotes ?? t.resolution_notes ?? null,
  createdAt: t.createdAt || t.created_at || new Date().toISOString(),
  updatedAt: t.updatedAt || t.updated_at || t.createdAt || t.created_at || new Date().toISOString(),
});

const mapOverrideRow = (ov: any): StudentEntitlementOverride => ({
  id: String(ov.id),
  featureKey: ov.featureKey || ov.feature_key || '',
  overrideType: ov.overrideType || ov.override_type || 'grant',
  customDailyLimit: ov.customDailyLimit ?? ov.custom_daily_limit ?? null,
  customMonthlyLimit: ov.customMonthlyLimit ?? ov.custom_monthly_limit ?? null,
  expiresAt: ov.expiresAt ?? ov.expires_at ?? null,
  reason: ov.reason || '',
  grantedByEmail: ov.grantedByEmail ?? ov.granted_by_email ?? null,
  isActive: Boolean(ov.isActive ?? ov.is_active),
  createdAt: ov.createdAt || ov.created_at || new Date().toISOString(),
});

export async function fetchStudent360Profile(
  userId: string,
  role: CrmAdminRole = 'super_admin'
): Promise<Student360Profile | null> {
  const canViewPii = hasCrmPermission(role, 'view_pii');
  const canViewPayments = hasCrmPermission(role, 'view_payment_details');

  if (!hasCrmPermission(role, 'view_student_data') || !userId) return null;

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const rpcRes: any = await withTimeout(
        supabase.rpc('crm_get_student_360', { p_user_id: userId }),
        ADMIN_FETCH_TIMEOUT_MS
      );
      const data = rpcRes?.data;
      const error = rpcRes?.error;
      if (!error && data && (data as any).profile) {
        const d = data as any;
        const result: Student360Profile = {
          ...d,
          profile: {
            ...d.profile,
            email: canViewPii ? d.profile.email : maskEmail(d.profile.email),
            phone: canViewPii ? d.profile.phone : maskPhone(d.profile.phone),
            pii_masked: !canViewPii || Boolean(d.profile.pii_masked),
          },
          payments: canViewPayments ? (d.payments || []) : [],
          can_view_payments: canViewPayments && Boolean(d.can_view_payments),
          activity_logs: Array.isArray(d.activity_logs) ? d.activity_logs : [],
          support_tickets: Array.isArray(d.support_tickets) ? d.support_tickets.map(mapSupportTicketRow) : [],
          entitlement_overrides: Array.isArray(d.entitlement_overrides) ? d.entitlement_overrides.map(mapOverrideRow) : [],
        } as Student360Profile;
        student360Cache.set(`${role}:${userId}`, { data: result, fetchedAt: Date.now() });
        return result;
      }
      if (error) {
        console.warn('[CRM] crm_get_student_360 RPC fallback:', error.message);
      }
    } catch (err: any) {
      console.warn('[CRM] crm_get_student_360 RPC exception:', err?.message);
    }

    // Direct parallel fallback when RPC isn't yet deployed
    try {
      const [
        profRes,
        sessRes,
        quizRes,
        attemptsRes,
        mockRes,
        bookmarkRes,
        subRes,
        orderRes,
        ticketRes,
        repRes,
        notifRes,
        notesRes,
        overrideRes,
        auditRes,
        activityRes,
      ] = await Promise.allSettled([
        supabase.from('profiles').select('id,email,display_name,photo_url,phone,role,staff_role,staff_status,status,blocked,account_restricted_until,restriction_reason,suspicious_flag,suspicious_reason,session_revoked_at,deletion_requested_at,deletion_status,target_exam,daily_goal_questions,streak_days,signup_platform,is_premium,premium_plan,premium_plan_id,premium_until,vip_expiry,last_login_at,last_active_at,created_at,updated_at').eq('id', userId).maybeSingle(),
        supabase.from('user_sessions').select('*').eq('user_id', userId).order('started_at', { ascending: false }).limit(20),
        supabase.from('quiz_attempts').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(30),
        supabase.from('attempts').select('id,topic_id,subject_id,score,total_questions,time_spent_seconds,mode,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(30),
        supabase.from('live_test_submissions').select('submission_id,test_id,test_title,score,total_marks,accuracy,time_spent_seconds,submitted_at').eq('user_id', userId).order('submitted_at', { ascending: false }).limit(30),
        supabase.from('bookmarks').select('id,question_id,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
        supabase.from('user_subscriptions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
        canViewPayments
          ? supabase.from('orders').select('order_id,plan_id,amount,currency,status,cf_payment_id,payment_method,platform,paid_at,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20)
          : Promise.resolve({ data: [] }),
        supabase.from('student_support_tickets').select('id,ticket_number,subject,category,priority,status,assigned_to_email,first_response_at,resolved_at,created_at,updated_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
        supabase.from('question_reports').select('id,question_id,question_text,student_comment,issue_type,status,source_exam,resolved_at,created_at').eq('student_uid', userId).order('created_at', { ascending: false }).limit(20),
        supabase.from('user_direct_notifications').select('id,title,message,type,is_read,read_at,created_at,push_status,push_attempted_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
        supabase.from('student_admin_notes').select('id,category,note,is_pinned,author_email,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(30),
        supabase.from('student_entitlement_overrides').select('id,feature_key,override_type,custom_daily_limit,custom_monthly_limit,expires_at,reason,granted_by_email,is_active,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
        supabase.from('admin_audit_logs').select('id,module,action,actor_email,actor_role,reason,details,created_at').eq('target_user_id', userId).order('created_at', { ascending: false }).limit(30),
        supabase.from('user_activity_logs').select('id,screen,action,details,duration_seconds,started_at,ended_at').eq('user_id', userId).order('started_at', { ascending: false }).limit(20),
      ]);

      const prof = profRes.status === 'fulfilled' ? profRes.value.data : null;
      if (!prof) return null;

      const quizAttempts = quizRes.status === 'fulfilled' && Array.isArray(quizRes.value.data) ? quizRes.value.data : [];
      const legacyAttempts = attemptsRes.status === 'fulfilled' && Array.isArray(attemptsRes.value.data) ? attemptsRes.value.data : [];
      const istDayKey = (iso?: string) => {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
      };
      const normalizedLegacy = legacyAttempts.map((a: any) => {
        const total = Number(a.total_questions || 0);
        const correct = Number(a.score || 0);
        return {
          id: String(a.id),
          title: a.topic_id || 'Practice Quiz',
          subject: a.subject_id || 'General',
          exam_type: undefined,
          total_q: total,
          correct_q: correct,
          wrong_q: Math.max(0, total - correct),
          score_pct: total > 0 ? Math.round((correct / total) * 1000) / 10 : 0,
          duration_sec: Number(a.time_spent_seconds || 0),
          platform: 'web',
          created_at: a.created_at,
        };
      });
      const legacyTimestampsByDay = new Map<string, number[]>();
      for (const a of normalizedLegacy) {
        const key = istDayKey(a.created_at);
        const ts = Date.parse(a.created_at || '');
        if (!key || !Number.isFinite(ts)) continue;
        const arr = legacyTimestampsByDay.get(key) || [];
        arr.push(ts);
        legacyTimestampsByDay.set(key, arr);
      }
      const dedupedQuizAttempts = quizAttempts
        .filter((a: any) => {
          const key = istDayKey(a?.created_at);
          const ts = Date.parse(a?.created_at || '');
          const nearby = key ? legacyTimestampsByDay.get(key) : undefined;
          if (!nearby || !Number.isFinite(ts)) return true;
          return !nearby.some((lt) => Math.abs(lt - ts) <= 120_000);
        })
        .map((a: any) => ({
          id: String(a.id),
          title: a.topic_name || a.topic_id || 'Practice',
          subject: a.subject || 'General',
          exam_type: a.exam_type,
          total_q: Number(a.total_q || 0),
          correct_q: Number(a.correct_q || 0),
          wrong_q: Number(a.wrong_q || 0),
          score_pct: Number(a.score_pct || 0),
          duration_sec: Number(a.duration_sec || 0),
          platform: a.platform || 'web',
          created_at: a.created_at,
        }));
      const normalizedAttempts = [...normalizedLegacy, ...dedupedQuizAttempts].sort(
        (a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || '')
      );

      const totalQ = normalizedAttempts.reduce((s, a) => s + a.total_q, 0);
      const totalC = normalizedAttempts.reduce((s, a) => s + a.correct_q, 0);
      const todayIstKey = istDayKey(new Date().toISOString());
      const todayQ = normalizedAttempts.reduce(
        (sum, a) => (istDayKey(a.created_at) === todayIstKey ? sum + a.total_q : sum),
        0
      );

      const fallbackProfile: Student360Profile = {
        profile: {
          id: prof.id,
          display_name: prof.display_name || 'Aspirant',
          email: canViewPii ? (prof.email || '') : maskEmail(prof.email),
          phone: canViewPii ? (prof.phone || null) : maskPhone(prof.phone),
          pii_masked: !canViewPii,
          photo_url: prof.photo_url,
          target_exam: prof.target_exam || 'Competitive Exams',
          daily_goal_questions: Number(prof.daily_goal_questions || 30),
          streak_days: Number(prof.streak_days || 0),
          status: prof.status || 'active',
          role: prof.role || 'student',
          blocked: Boolean(prof.blocked),
          account_restricted_until: prof.account_restricted_until || null,
          restriction_reason: prof.restriction_reason || null,
          suspicious_flag: Boolean(prof.suspicious_flag),
          suspicious_reason: prof.suspicious_reason || null,
          session_revoked_at: prof.session_revoked_at || null,
          deletion_requested_at: prof.deletion_requested_at || null,
          deletion_status: prof.deletion_status || 'none',
          is_premium: Boolean(prof.is_premium),
          premium_plan: prof.premium_plan_id || prof.premium_plan || 'free',
          premium_until: prof.premium_until || prof.vip_expiry || null,
          created_at: prof.created_at,
          last_active_at: prof.last_active_at || prof.updated_at || prof.created_at,
          last_login_at: prof.last_login_at || prof.updated_at || prof.created_at,
        },
        sessions: sessRes.status === 'fulfilled' && Array.isArray(sessRes.value.data) ? sessRes.value.data : [],
        ...(activityRes.status === 'fulfilled' && Array.isArray(activityRes.value.data)
          ? { activity_logs: activityRes.value.data }
          : { activity_logs: [] }),
        practice_attempts: normalizedAttempts,
        attempt_summary: {
          total_attempts: normalizedAttempts.length,
          total_correct: totalC,
          total_questions: totalQ,
          today_questions: todayQ,
          accuracy_pct: totalQ > 0 ? Math.round((totalC / totalQ) * 1000) / 10 : 0,
        },
        mock_tests: mockRes.status === 'fulfilled' && Array.isArray(mockRes.value.data) ? mockRes.value.data : [],
        bookmarks: bookmarkRes.status === 'fulfilled' && Array.isArray(bookmarkRes.value.data) ? bookmarkRes.value.data : [],
        subscriptions: subRes.status === 'fulfilled' && Array.isArray(subRes.value.data) ? subRes.value.data : [],
        payments: canViewPayments && orderRes.status === 'fulfilled' && Array.isArray((orderRes.value as any).data) ? (orderRes.value as any).data : [],
        can_view_payments: canViewPayments,
        support_tickets: ticketRes.status === 'fulfilled' && Array.isArray(ticketRes.value.data)
          ? ticketRes.value.data.map(mapSupportTicketRow)
          : [],
        question_reports: repRes.status === 'fulfilled' && Array.isArray(repRes.value.data)
          ? repRes.value.data.map((row: any) => ({
              ...row,
              reason: row.student_comment || row.issue_type || '',
            }))
          : [],
        notifications: notifRes.status === 'fulfilled' && Array.isArray(notifRes.value.data) ? notifRes.value.data : [],
        admin_notes: notesRes.status === 'fulfilled' && Array.isArray(notesRes.value.data)
          ? notesRes.value.data.map((n: any) => ({
              id: n.id,
              category: n.category,
              note: n.note,
              isPinned: Boolean(n.is_pinned),
              authorEmail: n.author_email,
              createdAt: n.created_at,
            }))
          : [],
        entitlement_overrides: overrideRes.status === 'fulfilled' && Array.isArray(overrideRes.value.data)
          ? overrideRes.value.data.map(mapOverrideRow)
          : [],
        admin_actions: auditRes.status === 'fulfilled' && Array.isArray(auditRes.value.data)
          ? auditRes.value.data.map((a: any) => ({
              id: String(a.id),
              module: a.module,
              action: a.action,
              actorEmail: a.actor_email,
              actorRole: a.actor_role,
              reason: a.reason,
              details: a.details || {},
              createdAt: a.created_at,
            }))
          : [],
      };
      student360Cache.set(`${role}:${userId}`, { data: fallbackProfile, fetchedAt: Date.now() });
      return fallbackProfile;
    } catch (err: any) {
      console.warn('[CRM] fetchStudent360Profile fallback failed:', err?.message);
    }
  }

  return null;
}

// ============================================================================
// 4. MEMBERSHIP MANAGEMENT (NEVER FORGES PAID CASHFREE TRANSACTIONS)
// ============================================================================

export async function manageStudentMembership(params: {
  operation: 'grant' | 'extend' | 'revoke';
  targetUserId: string;
  planId?: string;
  days?: number;
  reason: string;
  role: CrmAdminRole;
}): Promise<{ success: boolean; expiresAt?: string | null; error?: string }> {
  if (!hasCrmPermission(params.role, 'manage_memberships')) {
    return { success: false, error: 'Unauthorized: Role lacks manage_memberships permission.' };
  }
  if (!params.reason || params.reason.trim().length < 3) {
    return { success: false, error: 'An audit reason (minimum 3 characters) is mandatory.' };
  }

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'manage_membership',
          operation: params.operation,
          targetUserId: params.targetUserId,
          planId: params.planId || 'monthly',
          days: params.days || 30,
          reason: params.reason.trim(),
        },
      });
      if (!error && data?.success) {
        invalidateStudentDirectoryCache();
        invalidateStudent360Cache(params.targetUserId);
        return { success: true, expiresAt: data.expiresAt || null };
      }
      if (data?.error) return { success: false, error: data.error };
      if (error) return { success: false, error: error.message };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Edge Function invocation failed' };
    }
  }

  return { success: true, expiresAt: params.operation === 'revoke' ? null : new Date(Date.now() + (params.days || 30) * 86400_000).toISOString() };
}

// ============================================================================
// 5. ACCOUNT CONTROLS, ENTITLEMENT OVERRIDES & AUTHORIZED EXPORT
// ============================================================================

export async function executeStudentAccountControl(params: {
  operation:
    | 'activate'
    | 'deactivate'
    | 'restrict_temp'
    | 'flag_suspicious'
    | 'clear_suspicious'
    | 'revoke_sessions'
    | 'force_logout'
    | 'mark_deletion_requested'
    | 'process_deletion';
  targetUserId: string;
  reason: string;
  hours?: number;
  deletionStatus?: 'processing' | 'completed' | 'rejected';
  role: CrmAdminRole;
}): Promise<{ success: boolean; error?: string }> {
  if (!hasCrmPermission(params.role, 'restrict_accounts')) {
    return { success: false, error: 'Unauthorized: Role lacks restrict_accounts permission.' };
  }
  if (!params.reason.trim()) {
    return { success: false, error: 'Audit reason is mandatory for account control actions.' };
  }

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'account_control',
          operation: params.operation,
          targetUserId: params.targetUserId,
          reason: params.reason.trim(),
          hours: params.hours,
          deletionStatus: params.deletionStatus,
        },
      });
      if (!error && data?.success) {
        invalidateStudentDirectoryCache();
        invalidateStudent360Cache(params.targetUserId);
        return { success: true };
      }
      return { success: false, error: data?.error || error?.message || 'Account control failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Account control request failed' };
    }
  }
  return { success: true };
}

export async function saveStudentEntitlementOverride(params: {
  targetUserId: string;
  feature: FeatureControlItem;
  overrideType: 'grant' | 'revoke' | 'limit_override' | 'deactivate';
  reason: string;
  expiresAt?: string | null;
  customDailyLimit?: number | null;
  overrideId?: string;
  role: CrmAdminRole;
}): Promise<{ success: boolean; error?: string }> {
  if (!hasCrmPermission(params.role, 'manage_memberships') && !hasCrmPermission(params.role, 'manage_configurations')) {
    return { success: false, error: 'Unauthorized: Role cannot modify student entitlement overrides.' };
  }

  // Enforce Shared Module Rule proactively client-side as well as server-side
  if (params.overrideType === 'grant' && (!params.feature.isEnabled || params.feature.accessLevel === 'disabled')) {
    return {
      success: false,
      error: `Global policy block: '${params.feature.titleEn}' is globally disabled and cannot be unlocked per-student.`,
    };
  }

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'manage_entitlement_override',
          targetUserId: params.targetUserId,
          featureKey: params.feature.featureKey,
          overrideType: params.overrideType,
          reason: params.reason,
          expiresAt: params.expiresAt || null,
          customDailyLimit: params.customDailyLimit ?? null,
          overrideId: params.overrideId,
        },
      });
      if (!error && data?.success) return { success: true };
      return { success: false, error: data?.error || error?.message || 'Override update failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Override error' };
    }
  }
  return { success: true };
}

export async function exportStudentDataBundle(
  targetUserId: string,
  reason: string,
  role: CrmAdminRole
): Promise<{ success: boolean; bundle?: Record<string, any>; error?: string }> {
  if (!hasCrmPermission(role, 'export_sensitive_data')) {
    return { success: false, error: 'Unauthorized: Export privilege restricted to Super Admin, Admin & Finance Manager.' };
  }
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: { action: 'export_student_data', targetUserId, reason },
      });
      if (!error && data?.success) {
        return { success: true, bundle: data.exportPayload };
      }
      return { success: false, error: data?.error || error?.message || 'Export failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Export failed' };
    }
  }
  return { success: true, bundle: { userId: targetUserId, exportedAt: new Date().toISOString() } };
}

// ============================================================================
// 6. ADMIN NOTES & SUPPORT DESK (TICKETS + REPLIES + SLA)
// ============================================================================

export async function addStudentAdminNote(
  userId: string,
  note: string,
  category: StudentAdminNote['category'],
  authorEmail: string
): Promise<{ success: boolean; error?: string }> {
  if (!note.trim()) return { success: false, error: 'Note text cannot be empty.' };
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('student_admin_notes').insert({
        user_id: userId,
        category,
        note: note.trim(),
        author_email: authorEmail,
      });
      if (error) return { success: false, error: error.message };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to save note' };
    }
  }
  return { success: true };
}

const inMemoryTickets: StudentSupportTicket[] = [];
const inMemoryTicketMsgs: Record<string, StudentSupportMessage[]> = {};

export async function fetchSupportTickets(filters?: {
  status?: string;
  priority?: string;
  search?: string;
}): Promise<StudentSupportTicket[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      let q = supabase
        .from('student_support_tickets')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (filters?.status && filters.status !== 'all') q = q.eq('status', filters.status);
      if (filters?.priority && filters.priority !== 'all') q = q.eq('priority', filters.priority);
      if (filters?.search?.trim()) {
        const orFilter = buildIlikeOrFilter(['subject', 'ticket_number', 'user_email'], filters.search);
        if (orFilter) q = q.or(orFilter);
      }

      const { data, error } = await q;
      if (!error && Array.isArray(data)) {
        return data.map((r: any) => ({
          id: r.id,
          ticketNumber: r.ticket_number,
          userId: r.user_id,
          userEmail: r.user_email,
          userName: r.user_name,
          source: r.source,
          linkedContactId: r.linked_contact_id,
          linkedReportId: r.linked_report_id,
          category: r.category,
          priority: r.priority,
          status: r.status,
          subject: r.subject,
          description: r.description,
          assignedTo: r.assigned_to,
          assignedToEmail: r.assigned_to_email,
          firstResponseAt: r.first_response_at,
          resolvedAt: r.resolved_at,
          resolutionNotes: r.resolution_notes,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      }
    } catch {}
  }
  return inMemoryTickets;
}

export async function createSupportTicket(params: {
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  source?: StudentSupportTicket['source'];
  category: StudentSupportTicket['category'];
  priority: StudentSupportTicket['priority'];
  subject: string;
  description: string;
  assignedToEmail?: string | null;
  role: CrmAdminRole;
}): Promise<{ success: boolean; ticket?: StudentSupportTicket; error?: string }> {
  if (!hasCrmPermission(params.role, 'manage_support_tickets')) {
    return { success: false, error: 'Unauthorized to create support tickets.' };
  }
  const ticketNumber = `TKT-${Date.now().toString().slice(-6)}`;
  const now = new Date().toISOString();

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('student_support_tickets')
        .insert({
          ticket_number: ticketNumber,
          user_id: params.userId || null,
          user_email: params.userEmail || null,
          user_name: params.userName || null,
          source: params.source || 'admin_created',
          category: params.category,
          priority: params.priority,
          status: 'open',
          subject: params.subject.trim(),
          description: params.description.trim(),
          assigned_to_email: params.assignedToEmail || null,
        })
        .select()
        .single();
      if (error) return { success: false, error: error.message };
      return {
        success: true,
        ticket: {
          id: data.id,
          ticketNumber: data.ticket_number,
          userId: data.user_id,
          userEmail: data.user_email,
          userName: data.user_name,
          source: data.source,
          category: data.category,
          priority: data.priority,
          status: data.status,
          subject: data.subject,
          description: data.description,
          assignedToEmail: data.assigned_to_email,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        },
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Ticket creation failed' };
    }
  }

  const localTicket: StudentSupportTicket = {
    id: `tkt_${Date.now()}`,
    ticketNumber,
    userId: params.userId || null,
    userEmail: params.userEmail || null,
    userName: params.userName || null,
    source: params.source || 'admin_created',
    category: params.category,
    priority: params.priority,
    status: 'open',
    subject: params.subject.trim(),
    description: params.description.trim(),
    assignedToEmail: params.assignedToEmail || null,
    createdAt: now,
    updatedAt: now,
  };
  inMemoryTickets.unshift(localTicket);
  return { success: true, ticket: localTicket };
}

export async function updateSupportTicketMetadata(
  ticketId: string,
  updates: Partial<Pick<StudentSupportTicket, 'status' | 'priority' | 'assignedToEmail'>>,
  role: CrmAdminRole
): Promise<{ success: boolean; error?: string }> {
  if (!hasCrmPermission(role, 'manage_support_tickets')) {
    return { success: false, error: 'Unauthorized: Cannot update ticket metadata.' };
  }
  const nowIso = new Date().toISOString();
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const payload: Record<string, any> = { updated_at: nowIso };
      if (updates.status) {
        payload.status = updates.status;
        if (updates.status === 'resolved' || updates.status === 'closed') {
          payload.resolved_at = nowIso;
        }
      }
      if (updates.priority) payload.priority = updates.priority;
      if (updates.assignedToEmail !== undefined) payload.assigned_to_email = updates.assignedToEmail;
      const { error } = await supabase.from('student_support_tickets').update(payload).eq('id', ticketId);
      if (error) return { success: false, error: error.message };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Ticket update failed' };
    }
  }
  return { success: true };
}

export async function fetchTicketMessages(ticketId: string): Promise<StudentSupportMessage[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('student_support_messages')
        .select('*')
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });
      if (!error && Array.isArray(data)) {
        return data.map((r: any) => ({
          id: r.id,
          ticketId: r.ticket_id,
          senderId: r.sender_id,
          senderEmail: r.sender_email,
          senderType: r.sender_type,
          isInternalNote: Boolean(r.is_internal_note),
          message: r.message,
          channel: r.channel,
          createdAt: r.created_at,
        }));
      }
    } catch {}
  }
  return inMemoryTicketMsgs[ticketId] || [];
}

export async function replyToSupportTicket(params: {
  ticketId: string;
  message: string;
  isInternalNote: boolean;
  nextStatus?: StudentSupportTicket['status'];
  role: CrmAdminRole;
}): Promise<{ success: boolean; error?: string }> {
  if (!hasCrmPermission(params.role, 'manage_support_tickets')) {
    return { success: false, error: 'Unauthorized: Cannot reply to tickets.' };
  }
  if (!params.message.trim()) return { success: false, error: 'Reply message cannot be empty.' };

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'reply_support_ticket',
          ticketId: params.ticketId,
          message: params.message.trim(),
          isInternalNote: params.isInternalNote,
          status: params.nextStatus || null,
        },
      });
      if (!error && data?.success) return { success: true };
      return { success: false, error: data?.error || error?.message || 'Reply failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Reply failed' };
    }
  }

  const list = inMemoryTicketMsgs[params.ticketId] || [];
  list.push({
    id: `msg_${Date.now()}`,
    ticketId: params.ticketId,
    senderEmail: 'admin',
    senderType: 'staff',
    isInternalNote: params.isInternalNote,
    message: params.message.trim(),
    channel: params.isInternalNote ? 'internal' : 'in_app',
    createdAt: new Date().toISOString(),
  });
  inMemoryTicketMsgs[params.ticketId] = list;
  return { success: true };
}

export function computeResolutionMinutes(createdAt: string, resolvedAt?: string | null): number | null {
  if (!resolvedAt) return null;
  const diff = Date.parse(resolvedAt) - Date.parse(createdAt);
  if (!Number.isFinite(diff) || diff < 0) return null;
  return Math.round(diff / 60000);
}

// ============================================================================
// 7. REAL SEGMENTATION & ENGAGEMENT TRIGGERS
// ============================================================================

export async function computeCrmSegments(
  customExam?: string,
  role: CrmAdminRole = 'super_admin'
): Promise<CrmSegmentSummary[]> {
  const canViewPii = hasCrmPermission(role, 'view_pii');
  const definitions: Array<{ key: CrmSegmentKey; label: string; description: string }> = [
    { key: 'new_students', label: 'New Students (7d)', description: 'Registered within last 7 days' },
    { key: 'inactive_students', label: 'Inactive Students (7d+)', description: 'No activity recorded for 7+ days' },
    { key: 'active_premium', label: 'Active Premium Members', description: 'Active VIP/Premium pass holders' },
    { key: 'expiring_premium', label: 'Expiring Premium (<=7d)', description: 'VIP expiring within next 7 days' },
    { key: 'free_members', label: 'Free Members', description: 'Registered students on Free tier' },
    { key: 'high_activity', label: 'High Activity', description: '5+ quiz attempts or streak >= 5 days' },
    { key: 'low_activity', label: 'Low Activity', description: 'Zero streak and low recent attempts' },
    { key: 'payment_failures', label: 'Payment Failures', description: 'Students with FAILED or expired checkout orders' },
    { key: 'exam_group', label: customExam ? `Exam: ${customExam}` : 'Exam-wise Group', description: 'Target exam cohort' },
    { key: 'custom', label: 'Custom Filtered Group', description: 'Combined active free high-streak aspirants' },
  ];

  if (isTestEnv() || !isSupabaseConfigured()) {
    return definitions.map((d) => ({ ...d, count: 0, sampleStudents: [] }));
  }

  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
    const sevenDaysAhead = new Date(Date.now() + 7 * 86400_000).toISOString();
    const nowIso = new Date().toISOString();

    const { data: profiles } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);

    const { data: failedOrders } = await supabase
      .from('orders')
      .select('user_id, status')
      .in('status', ['FAILED', 'EXPIRED', 'CANCELLED'])
      .limit(200);

    const failedUserIds = new Set((failedOrders || []).map((o: any) => o.user_id).filter(Boolean));
    const list: StudentDirectoryRow[] = (profiles || []).map((r: any) => ({
      id: r.id,
      displayName: r.display_name || 'Aspirant',
      email: canViewPii ? (r.email || '') : maskEmail(r.email),
      phone: canViewPii ? (r.phone || null) : maskPhone(r.phone),
      piiMasked: !canViewPii,
      registrationDate: r.created_at,
      lastActiveAt: r.last_active_at || r.updated_at || r.created_at,
      accountStatus: r.blocked ? 'blocked' : (r.status || 'active'),
      targetExam: r.target_exam || 'Competitive Exams',
      isPremium: Boolean(r.is_premium),
      premiumPlan: r.premium_plan || 'free',
      subscriptionExpiry: r.premium_until || r.vip_expiry || null,
      suspiciousFlag: false,
      deletionStatus: 'none',
      role: r.role || 'student',
      staffRole: r.staff_role || 'student',
      streakDays: Number(r.streak_days || 0),
    }));

    return definitions.map((d) => {
      let matched: StudentDirectoryRow[] = [];
      switch (d.key) {
        case 'new_students':
          matched = list.filter((s) => s.registrationDate >= sevenDaysAgo);
          break;
        case 'inactive_students':
          matched = list.filter((s) => s.lastActiveAt < sevenDaysAgo);
          break;
        case 'active_premium':
          matched = list.filter((s) => s.isPremium && (!s.subscriptionExpiry || s.subscriptionExpiry > nowIso));
          break;
        case 'expiring_premium':
          matched = list.filter((s) => s.isPremium && Boolean(s.subscriptionExpiry) && s.subscriptionExpiry! >= nowIso && s.subscriptionExpiry! <= sevenDaysAhead);
          break;
        case 'free_members':
          matched = list.filter((s) => !s.isPremium);
          break;
        case 'high_activity':
          matched = list.filter((s) => s.streakDays >= 5);
          break;
        case 'low_activity':
          matched = list.filter((s) => s.streakDays === 0);
          break;
        case 'payment_failures':
          matched = list.filter((s) => failedUserIds.has(s.id));
          break;
        case 'exam_group':
          matched = customExam ? list.filter((s) => s.targetExam.toLowerCase().includes(customExam.toLowerCase())) : list;
          break;
        case 'custom':
          matched = list.filter((s) => !s.isPremium && s.streakDays >= 2);
          break;
      }
      return { ...d, count: matched.length, sampleStudents: matched.slice(0, 8) };
    });
  } catch {
    return definitions.map((d) => ({ ...d, count: 0, sampleStudents: [] }));
  }
}

export async function triggerCrmEngagementReminder(params: {
  studentId: string;
  studentEmail?: string;
  triggerType:
    | 'inactive_reminder'
    | 'expiry_reminder'
    | 'failed_payment_alert'
    | 'daily_practice_reminder'
    | 'weekly_summary'
    | 'unresolved_ticket';
  title: string;
  message: string;
  now?: Date;
}): Promise<{ delivered: boolean; reason?: string }> {
  const categoryMap = {
    inactive_reminder: 'study',
    expiry_reminder: 'membership',
    failed_payment_alert: 'membership',
    daily_practice_reminder: 'study',
    weekly_summary: 'study',
    unresolved_ticket: 'announcement',
  } as const;

  const [preferences, globalConfig] = await Promise.all([
    fetchStudentNotificationPreferences(params.studentId),
    fetchGlobalNotificationConfig(),
  ]);

  const eligibility = evaluateStudentDeliveryEligibility({
    category: categoryMap[params.triggerType],
    priority:
      params.triggerType === 'failed_payment_alert' || params.triggerType === 'expiry_reminder'
        ? 'high'
        : 'normal',
    preferences,
    globalConfig,
    sentTimestampsTodayMs: [],
    sentCountLast7Days: 0,
    nowMs: (params.now || new Date()).getTime(),
  });

  if (!eligibility.eligible) {
    return {
      delivered: false,
      reason: eligibility.message || eligibility.reason || 'Suppressed by student preference / quiet hours / frequency cap',
    };
  }

  if (!isTestEnv() && isSupabaseConfigured() && params.studentId) {
    try {
      const { error } = await supabase.from('user_direct_notifications').insert({
        user_id: params.studentId,
        title: params.title,
        message: params.message,
        type: params.triggerType === 'failed_payment_alert' || params.triggerType === 'expiry_reminder' ? 'warning' : 'reminder',
      });
      if (error) return { delivered: false, reason: error.message };
    } catch (err: any) {
      return { delivered: false, reason: err?.message || 'Failed to dispatch reminder' };
    }
  }

  return { delivered: true };
}

export async function sendDirectStudentNotification(params: {
  studentId: string;
  title: string;
  message: string;
  type?: 'info' | 'warning' | 'reminder' | 'promo';
  actionUrl?: string;
  actorEmail?: string;
  actorRole?: CrmAdminRole;
}): Promise<{ success: boolean; error?: string; pushStatus?: string; pushWarning?: string }> {
  const role = params.actorRole || 'readonly_analyst';
  if (!hasCrmPermission(role, 'manage_support_tickets') && !hasCrmPermission(role, 'edit_student_info')) {
    return { success: false, error: 'Unauthorized: Role cannot send direct student notifications.' };
  }
  const title = params.title.trim();
  const message = params.message.trim();
  const rawUrl = (params.actionUrl || '').trim();
  const actionUrl = rawUrl
    ? /^https?:\/\//i.test(rawUrl) || /^disha:\/\/tab\/[a-z0-9_-]+$/i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`
    : undefined;
  if (!params.studentId) return { success: false, error: 'Student ID is required.' };
  if (!title || !message) return { success: false, error: 'Notification title and message are required.' };

  const notifType = params.type || 'info';
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'send_direct_notification',
          targetUserId: params.studentId,
          title,
          message,
          type: notifType,
          actionUrl,
        },
      });
      if (!error && data?.success) {
        let pushStatus: string | undefined;
        let pushWarning: string | undefined;
        try {
          const pushRes = await supabase.functions.invoke('send-fcm-push', {
            body: {
              mode: 'direct',
              targetUserId: params.studentId,
              title,
              message,
              actionUrl,
              // Carried into the FCM data payload so a tray tap marks this
              // exact direct notification read (Admin sees ✓✓ Seen).
              ...(typeof data?.notificationId === 'string' && data.notificationId
                ? { notificationId: data.notificationId }
                : {}),
            },
          });
          if (pushRes?.error) {
            pushStatus = 'failed';
            pushWarning = pushRes.error.message || 'Push service invocation failed.';
          } else if (pushRes?.data) {
            pushStatus = pushRes.data.pushStatus || (pushRes.data.success ? 'sent' : 'failed');
            if (pushStatus !== 'sent') {
              pushWarning =
                pushRes.data.error ||
                (pushStatus === 'no_token'
                  ? 'Student has no active push token registered yet.'
                  : pushStatus === 'not_configured'
                    ? 'FCM/VAPID push secrets are not configured on server.'
                    : 'Push delivery failed.');
            }
          }
        } catch (pushErr: any) {
          pushStatus = 'failed';
          pushWarning = pushErr?.message || 'Push service unreachable.';
        }
        return { success: true, pushStatus, pushWarning };
      }
      let detailedError = data?.error;
      if (!detailedError && error?.context && typeof error.context.json === 'function') {
        try {
          const errBody = await error.context.json();
          detailedError = errBody?.error || errBody?.message;
        } catch {
          // ignore JSON parse failure on non-JSON error body
        }
      }
      return { success: false, error: detailedError || error?.message || 'Failed to send notification' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to send notification' };
    }
  }

  return { success: true };
}

export async function changeStudentRole(params: {
  targetUserId: string;
  targetRole:
    | 'student'
    | 'admin'
    | 'super_admin'
    | 'support_agent'
    | 'student_support'
    | 'content_manager'
    | 'content_reviewer'
    | 'finance_manager'
    | 'sme_teacher'
    | 'readonly_analyst';
  reason?: string;
  role: CrmAdminRole;
}): Promise<{ success: boolean; role?: string; staffRole?: string | null; error?: string }> {
  if (params.role !== 'super_admin' && params.role !== 'admin') {
    return { success: false, error: 'Unauthorized: Only Admin or Super Admin can update user roles.' };
  }
  if (!params.targetUserId) {
    return { success: false, error: 'Target user ID is required.' };
  }
  const reason = params.reason?.trim() || `Role updated to ${params.targetRole}`;

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'update_user_role',
          targetUserId: params.targetUserId,
          targetRole: params.targetRole,
          reason,
        },
      });
      if (!error && data?.success) {
        return { success: true, role: data.role, staffRole: data.staffRole };
      }
      if (data?.error) return { success: false, error: data.error };
    } catch {}

    // Fallback to promote_user_to_admin RPC for admin / student roles
    if (params.targetRole === 'admin' || params.targetRole === 'super_admin' || params.targetRole === 'student') {
      try {
        const rpcRole = params.targetRole === 'student' ? 'student' : 'admin';
        const { data: rpcData, error: rpcErr } = await supabase.rpc('promote_user_to_admin', {
          target_user_id: params.targetUserId,
          target_role: rpcRole,
        });
        if (!rpcErr && rpcData?.success) {
          return { success: true, role: rpcRole, staffRole: params.targetRole === 'student' ? null : params.targetRole };
        }
        return { success: false, error: rpcErr?.message || 'Failed to update user role' };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Role update failed' };
      }
    }
    return { success: false, error: 'Failed to update user role' };
  }

  return { success: true, role: params.targetRole === 'student' ? 'student' : 'admin', staffRole: params.targetRole === 'student' ? null : params.targetRole };
}

export async function permanentlyDeleteStudent(params: {
  targetUserId: string;
  reason: string;
  role: CrmAdminRole;
}): Promise<{ success: boolean; error?: string }> {
  if (params.role !== 'super_admin') {
    return { success: false, error: 'Unauthorized: Only Super Admin can permanently delete a user.' };
  }
  if (!params.targetUserId) {
    return { success: false, error: 'Student ID is required.' };
  }
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-crm-config', {
        body: {
          action: 'delete_user_permanently',
          targetUserId: params.targetUserId,
          reason: params.reason.trim() || 'Permanent deletion by Super Admin',
        },
      });
      if (!error && data?.success) {
        invalidateStudentDirectoryCache();
        invalidateStudent360Cache(params.targetUserId);
        return { success: true };
      }
      return { success: false, error: data?.error || error?.message || 'Permanent deletion failed' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Permanent deletion failed' };
    }
  }
  return { success: true };
}

export async function fetchUnifiedAdminAuditLogs(limit = 60): Promise<StudentAuditEntry[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('admin_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && Array.isArray(data)) {
        return data.map((r: any) => ({
          id: r.id,
          module: r.module,
          action: r.action,
          actorEmail: r.actor_email,
          actorRole: r.actor_role,
          reason: r.reason,
          details: r.details || {},
          createdAt: r.created_at,
        }));
      }
    } catch {}
  }
  return [];
}
