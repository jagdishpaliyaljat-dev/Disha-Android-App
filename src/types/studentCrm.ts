/**
 * DISHA PYQ — Student Relationship Manager (Student CRM) Types
 */

export type CrmAdminRole =
  | 'super_admin'
  | 'admin'
  | 'student_support'
  | 'support_agent'
  | 'finance_manager'
  | 'content_manager'
  | 'content_reviewer'
  | 'sme_teacher'
  | 'readonly_analyst';

export type CrmPermission =
  | 'view_student_data'
  | 'view_pii'
  | 'edit_student_info'
  | 'manage_memberships'
  | 'view_payment_details'
  | 'manage_configurations'
  | 'publish_global_changes'
  | 'restrict_accounts'
  | 'export_sensitive_data'
  | 'manage_support_tickets'
  | 'emergency_kill_switch';

export interface StudentDirectoryRow {
  id: string;
  displayName: string;
  email: string;
  phone: string | null;
  piiMasked: boolean;
  registrationDate: string;
  lastActiveAt: string;
  accountStatus: 'active' | 'inactive' | 'blocked' | 'restricted' | string;
  targetExam: string;
  isPremium: boolean;
  premiumPlan: string;
  subscriptionExpiry: string | null;
  suspiciousFlag: boolean;
  deletionStatus: 'none' | 'requested' | 'processing' | 'completed' | 'rejected' | string;
  role: string;
  staffRole: string;
  streakDays: number;
  signupPlatform?: 'android' | 'web' | 'unknown';
}

export interface StudentDirectoryQuery {
  search: string;
  status: 'all' | 'active' | 'blocked' | 'restricted' | 'suspicious' | 'deletion_requested';
  membership: 'all' | 'premium' | 'expiring_7d' | 'expired' | 'free';
  exam: string;
  platform?: 'all' | 'android' | 'web' | 'unknown';
  sortBy: 'created_at' | 'last_active' | 'name';
  sortDir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface StudentSessionItem {
  id: string;
  session_id: string;
  platform: string;
  app_version?: string | null;
  started_at: string;
  ended_at?: string | null;
  duration_sec?: number | null;
  pages_visited?: number;
  events_count?: number;
}

export interface StudentPracticeAttemptItem {
  id: string;
  title: string;
  subject: string;
  exam_type?: string | null;
  total_q: number;
  correct_q: number;
  wrong_q: number;
  score_pct: number;
  duration_sec: number;
  platform: string;
  created_at: string;
}

export interface StudentMockTestItem {
  submission_id: string;
  test_id: string;
  test_title: string;
  score: number;
  total_marks: number;
  accuracy: number;
  time_spent_seconds: number;
  submitted_at: string;
}

export interface StudentBookmarkItem {
  id: string;
  question_id: string;
  created_at: string;
}

export interface StudentSubscriptionItem {
  id: string;
  plan_id: string;
  order_id: string | null;
  status: string;
  starts_at: string;
  expires_at: string | null;
  created_at: string;
}

export interface StudentPaymentItem {
  order_id: string;
  plan_id: string;
  amount: number;
  currency: string;
  status: string;
  cf_payment_id: string | null;
  payment_method: string | null;
  platform: string;
  paid_at: string | null;
  created_at: string;
}

export interface StudentSupportTicket {
  id: string;
  ticketNumber: string;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  source: 'in_app' | 'contact_message' | 'question_report' | 'payment_issue' | 'admin_created';
  linkedContactId?: string | null;
  linkedReportId?: string | null;
  category: 'general' | 'technical' | 'payment' | 'content_error' | 'account' | 'deletion';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_student' | 'resolved' | 'closed';
  subject: string;
  description: string;
  assignedTo?: string | null;
  assignedToEmail?: string | null;
  firstResponseAt?: string | null;
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentSupportMessage {
  id: string;
  ticketId: string;
  senderId?: string | null;
  senderEmail?: string | null;
  senderType: 'student' | 'staff' | 'system';
  isInternalNote: boolean;
  message: string;
  channel: string;
  createdAt: string;
}

export interface StudentAdminNote {
  id: string;
  category: 'general' | 'billing' | 'support' | 'risk' | 'academic';
  note: string;
  isPinned: boolean;
  authorEmail: string | null;
  createdAt: string;
}

export interface StudentEntitlementOverride {
  id: string;
  featureKey: string;
  overrideType: 'grant' | 'revoke' | 'limit_override';
  customDailyLimit: number | null;
  customMonthlyLimit: number | null;
  expiresAt: string | null;
  reason: string;
  grantedByEmail: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface StudentAuditEntry {
  id: string;
  module: string;
  action: string;
  actorEmail: string;
  actorRole: string;
  reason?: string | null;
  details?: Record<string, any>;
  createdAt: string;
}

export interface StudentActivityLogItem {
  id: string;
  screen: string;
  action: string;
  details?: string | null;
  duration_seconds: number;
  started_at: string;
  ended_at?: string | null;
}

export interface Student360Profile {
  profile: {
    id: string;
    display_name: string;
    email: string;
    phone: string | null;
    pii_masked: boolean;
    photo_url?: string | null;
    target_exam: string;
    daily_goal_questions: number;
    streak_days: number;
    status: string;
    role?: string;
    blocked: boolean;
    account_restricted_until: string | null;
    restriction_reason: string | null;
    suspicious_flag: boolean;
    suspicious_reason: string | null;
    session_revoked_at: string | null;
    deletion_requested_at: string | null;
    deletion_status: string;
    is_premium: boolean;
    premium_plan: string;
    premium_until: string | null;
    created_at: string;
    last_active_at: string;
    last_login_at: string;
  };
  sessions: StudentSessionItem[];
  activity_logs?: StudentActivityLogItem[];
  practice_attempts: StudentPracticeAttemptItem[];
  attempt_summary: {
    total_attempts: number;
    total_correct: number;
    total_questions: number;
    today_questions?: number;
    accuracy_pct: number;
  };
  mock_tests: StudentMockTestItem[];
  bookmarks: StudentBookmarkItem[];
  subscriptions: StudentSubscriptionItem[];
  payments: StudentPaymentItem[];
  can_view_payments: boolean;
  support_tickets: StudentSupportTicket[];
  question_reports: Array<{
    id: string;
    question_id: string;
    question_text?: string;
    reason: string;
    status: string;
    source_exam?: string | null;
    resolved_at?: string | null;
    created_at: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    is_read: boolean;
    read_at: string | null;
    created_at: string;
    push_status?: string | null;
    push_attempted_at?: string | null;
  }>;
  admin_notes: StudentAdminNote[];
  entitlement_overrides: StudentEntitlementOverride[];
  admin_actions: StudentAuditEntry[];
}

export type CrmSegmentKey =
  | 'new_students'
  | 'inactive_students'
  | 'active_premium'
  | 'expiring_premium'
  | 'free_members'
  | 'high_activity'
  | 'low_activity'
  | 'payment_failures'
  | 'exam_group'
  | 'custom';

export interface CrmSegmentSummary {
  key: CrmSegmentKey;
  label: string;
  description: string;
  count: number;
  sampleStudents: StudentDirectoryRow[];
}
