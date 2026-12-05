import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Crown,
  CreditCard,
  ShieldAlert,
  ShieldCheck,
  Download,
  RefreshCw,
  LogOut,
  Ban,
  CheckCircle2,
  Bookmark,
  Bell,
  FileWarning,
  StickyNote,
  Key,
  Trash2,
  Send,
  Target,
  BarChart3,
  ClipboardCheck,
  Clock,
} from 'lucide-react';
import { CrmAdminRole, Student360Profile, StudentAdminNote } from '../../../types/studentCrm';
import { FeatureControlItem } from '../../../types/appConfigCenter';
import {
  fetchStudent360Profile,
  manageStudentMembership,
  executeStudentAccountControl,
  addStudentAdminNote,
  saveStudentEntitlementOverride,
  exportStudentDataBundle,
  sendDirectStudentNotification,
  permanentlyDeleteStudent,
  changeStudentRole,
  hasCrmPermission,
} from '../../../services/admin/studentCrmService';
import { fetchFeatureControlList } from '../../../services/admin/appConfigCenterService';
import { triggerAdminToast } from '../../../utils/adminToast';

const PLAN_DEFAULT_DAYS: Record<string, number> = {
  trial_weekly: 7,
  monthly: 30,
  quarterly: 90,
  yearly: 365,
  lifetime: 3650,
};

const formatDateSafe = (val?: string | null): string => {
  if (!val) return '—';
  const ts = Date.parse(val);
  return Number.isFinite(ts) ? new Date(ts).toLocaleDateString() : '—';
};

const formatLastOpenSafe = (val?: string | null): string => {
  if (!val) return 'Never';
  const ts = Date.parse(val);
  if (!Number.isFinite(ts)) return 'Never';

  const diffMs = Math.max(0, Date.now() - ts);
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  let relative = '';
  if (diffMins < 2) relative = 'Just now';
  else if (diffMins < 60) relative = `${diffMins}m ago`;
  else if (diffHours < 24) relative = `${diffHours}h ago`;
  else if (diffDays < 7) relative = `${diffDays}d ago`;

  const formatted = new Date(ts).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return relative ? `${relative} (${formatted})` : formatted;
};

interface Props {
  studentId: string;
  role: CrmAdminRole;
  adminEmail: string;
  onBack: () => void;
}

type ProfileSectionTab = 'overview' | 'notify' | 'access' | 'ledger';

export const StudentProfile360View: React.FC<Props> = ({ studentId, role, adminEmail, onBack }) => {
  const [data, setData] = useState<Student360Profile | null>(null);
  const [features, setFeatures] = useState<FeatureControlItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileSectionTab>('overview');

  // Membership form state
  const [planId, setPlanId] = useState('monthly');
  const [days, setDays] = useState(30);
  const [memberReason, setMemberReason] = useState('');

  // Account Control state
  const [controlReason, setControlReason] = useState('');
  const [tempHours, setTempHours] = useState(24);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Direct Notification state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifActionUrl, setNotifActionUrl] = useState('');
  const [notifType, setNotifType] = useState<'info' | 'warning' | 'reminder' | 'promo'>('reminder');

  // Override state
  const [overrideFeatureKey, setOverrideFeatureKey] = useState('');
  const [overrideType, setOverrideType] = useState<'grant' | 'revoke'>('grant');
  const [overrideReason, setOverrideReason] = useState('');

  // Admin Note state
  const [noteText, setNoteText] = useState('');
  const [noteCategory, setNoteCategory] = useState<StudentAdminNote['category']>('general');

  const canManageMembership = hasCrmPermission(role, 'manage_memberships');
  const canManageOverrides = canManageMembership || hasCrmPermission(role, 'manage_configurations');
  const canRestrict = hasCrmPermission(role, 'restrict_accounts');
  const canExport = hasCrmPermission(role, 'export_sensitive_data');
  const canViewPayments = hasCrmPermission(role, 'view_payment_details');
  const isSuperAdminRole = role === 'super_admin';

  const load360 = async () => {
    setLoading(true);
    try {
      const [profile360, featList] = await Promise.all([
        fetchStudent360Profile(studentId, role),
        fetchFeatureControlList(),
      ]);
      setData(profile360);
      setFeatures(featList);
      if (featList.length > 0 && !overrideFeatureKey) {
        setOverrideFeatureKey(featList[0].featureKey);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load360();
  }, [studentId, role]);

  const handlePermanentDelete = async () => {
    if (!isSuperAdminRole || deleteConfirmText !== 'DELETE') return;
    setBusy(true);
    try {
      const res = await permanentlyDeleteStudent({
        targetUserId: studentId,
        reason: controlReason.trim() || 'Permanent deletion by Super Admin',
        role,
      });
      if (!res.success) {
        triggerAdminToast(res.error || 'Failed to delete user', 'error');
        return;
      }
      triggerAdminToast('User permanently deleted', 'success');
      setShowDeleteModal(false);
      onBack();
    } catch (err: any) {
      triggerAdminToast(err?.message || 'Failed to delete user', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendDirectNotification = async () => {
    if (!notifTitle.trim() || !notifMessage.trim()) {
      triggerAdminToast('Enter both notification title and message.', 'error');
      return;
    }
    setBusy(true);
    const res = await sendDirectStudentNotification({
      studentId,
      title: notifTitle,
      message: notifMessage,
      type: notifType,
      actionUrl: notifActionUrl.trim() || undefined,
      actorEmail: adminEmail,
      actorRole: role,
    });
    setBusy(false);
    if (res.success) {
      setNotifTitle('');
      setNotifMessage('');
      setNotifActionUrl('');
      await load360();
      triggerAdminToast('Notification sent to student inbox.', 'success');
    } else {
      triggerAdminToast(res.error || 'Failed to send notification', 'error');
    }
  };

  const handleMembershipAction = async (operation: 'grant' | 'extend' | 'revoke') => {
    const effectiveReason = memberReason.trim() || `Admin manual membership ${operation}`;
    setBusy(true);
    const res = await manageStudentMembership({
      operation,
      targetUserId: studentId,
      planId,
      days,
      reason: effectiveReason,
      role,
    });
    setBusy(false);
    if (res.success) {
      setMemberReason('');
      await load360();
      triggerAdminToast(`Membership ${operation} completed & audited.`, 'success');
    } else {
      triggerAdminToast(res.error || 'Membership update failed', 'error');
    }
  };

  const handleAccountControl = async (
    operation:
      | 'activate'
      | 'deactivate'
      | 'restrict_temp'
      | 'flag_suspicious'
      | 'clear_suspicious'
      | 'force_logout'
      | 'mark_deletion_requested'
  ) => {
    const effectiveReason = controlReason.trim() || `Admin account control: ${operation}`;
    setBusy(true);
    const res = await executeStudentAccountControl({
      operation,
      targetUserId: studentId,
      reason: effectiveReason,
      hours: tempHours,
      role,
    });
    setBusy(false);
    if (res.success) {
      setControlReason('');
      await load360();
      triggerAdminToast(`Account action '${operation}' recorded.`, 'success');
    } else {
      triggerAdminToast(res.error || 'Account control failed', 'error');
    }
  };

  const handleRoleUpdate = async (
    targetRole: 'student' | 'admin' | 'super_admin' | 'support_agent' | 'content_manager' | 'finance_manager'
  ) => {
    setBusy(true);
    const res = await changeStudentRole({
      targetUserId: studentId,
      targetRole,
      reason: controlReason.trim() || `Role updated to ${targetRole}`,
      role,
    });
    setBusy(false);
    if (res.success) {
      await load360();
      triggerAdminToast(`User role updated to ${targetRole.toUpperCase()}`, 'success');
    } else {
      triggerAdminToast(res.error || 'Failed to update user role', 'error');
    }
  };

  const handleOverride = async () => {
    const feat = features.find((f) => f.featureKey === overrideFeatureKey);
    if (!feat) {
      triggerAdminToast('Select a feature first.', 'error');
      return;
    }
    const effectiveReason = overrideReason.trim() || 'Admin entitlement override';
    setBusy(true);
    const res = await saveStudentEntitlementOverride({
      targetUserId: studentId,
      feature: feat,
      overrideType,
      reason: effectiveReason,
      role,
    });
    setBusy(false);
    if (res.success) {
      setOverrideReason('');
      await load360();
      triggerAdminToast('Individual entitlement override updated.', 'success');
    } else {
      triggerAdminToast(res.error || 'Override blocked', 'error');
    }
  };

  const handleDeactivateOverride = async (overrideId: string, featureKey: string) => {
    const feat = features.find((f) => f.featureKey === featureKey) || {
      featureKey,
      titleEn: featureKey,
      isEnabled: true,
      accessLevel: 'free' as const,
    };
    setBusy(true);
    const res = await saveStudentEntitlementOverride({
      targetUserId: studentId,
      feature: feat as FeatureControlItem,
      overrideType: 'deactivate',
      overrideId,
      reason: 'Admin deactivated individual override',
      role,
    });
    setBusy(false);
    if (res.success) {
      await load360();
      triggerAdminToast('Feature override deactivated.', 'success');
    } else {
      triggerAdminToast(res.error || 'Failed to deactivate override', 'error');
    }
  };

  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    setBusy(true);
    const res = await addStudentAdminNote(studentId, noteText, noteCategory, adminEmail);
    setBusy(false);
    if (res.success) {
      setNoteText('');
      await load360();
      triggerAdminToast('Admin note added to student timeline.', 'success');
    } else {
      triggerAdminToast(res.error || 'Failed to add note', 'error');
    }
  };

  const handleExport = async () => {
    setBusy(true);
    const res = await exportStudentDataBundle(studentId, 'Admin CRM authorized data export', role);
    setBusy(false);
    if (res.success && res.bundle) {
      const blob = new Blob([JSON.stringify(res.bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `disha_student_${studentId.slice(0, 8)}_export.json`;
      a.click();
      URL.revokeObjectURL(url);
      triggerAdminToast('Sanitized student export downloaded & audited.', 'success');
    } else {
      triggerAdminToast(res.error || 'Export denied', 'error');
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin inline mr-2" /> Loading Student Profile...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-12 text-center space-y-3">
        <p className="text-xs text-rose-500 font-bold">Student profile could not be loaded or unauthorized.</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-[#241D48] text-xs font-bold cursor-pointer"
        >
          Back to Directory
        </button>
      </div>
    );
  }

  const p = data.profile;

  return (
    <div className="space-y-4">
      {/* 1. MINIMALIST PROFILE HEADER */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to student directory"
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-[#31275E] hover:bg-slate-100 dark:hover:bg-[#241D48] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-10 h-10 rounded-full bg-[#7045D8]/15 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center font-black text-sm shrink-0">
              {(p.display_name || 'S').trim().charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                  {p.display_name}
                </h3>
                {p.is_premium && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-black shrink-0">
                    VIP ({p.premium_plan})
                  </span>
                )}
                {p.blocked && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 text-[10px] font-black shrink-0">
                    BLOCKED
                  </span>
                )}
                {p.suspicious_flag && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 text-[10px] font-black shrink-0">
                    SUSPICIOUS
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {p.email || 'No email'} {p.phone ? `• ${p.phone}` : ''} • <span className="font-mono">{p.id.slice(0, 8)}</span>
              </p>
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                Last App Open: {formatLastOpenSafe(p.last_active_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canExport && (
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="flex-1 sm:flex-none h-9 px-3 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#241D48]"
              >
                <Download className="w-3.5 h-3.5" /> Export
              </button>
            )}
            <button
              type="button"
              onClick={load360}
              className="flex-1 sm:flex-none h-9 px-3 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* 4-Metric Quick Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-[#31275E]">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
            <p className="text-[10px] font-bold text-slate-400 uppercase">Questions Attempted</p>
            <p className="text-sm font-black mt-0.5 tabular-nums text-slate-900 dark:text-white">
              Today: {(data.attempt_summary as any).today_questions ?? 0} <span className="text-slate-400 font-semibold">•</span> Lifetime: {data.attempt_summary.total_questions}
            </p>
            <p className="text-[10px] text-slate-500">
              {data.attempt_summary.total_correct} correct ({data.attempt_summary.accuracy_pct}%)
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
            <p className="text-[10px] font-bold text-slate-400 uppercase">MCQ Sets &amp; Tests</p>
            <p className="text-sm font-black mt-0.5 tabular-nums text-slate-900 dark:text-white">
              {data.attempt_summary.total_attempts} Sets • {data.mock_tests.length} Mock
            </p>
            <p className="text-[10px] text-slate-500">Streak: {p.streak_days}d</p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
            <p className="text-[10px] font-bold text-slate-400 uppercase">Target Exam</p>
            <p className="text-sm font-black mt-0.5 truncate text-slate-900 dark:text-white">{p.target_exam}</p>
            <p className="text-[10px] text-slate-500">Goal: {p.daily_goal_questions} Qs/day</p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
            <p className="text-[10px] font-bold text-slate-400 uppercase">Saved &amp; Support</p>
            <p className="text-sm font-black mt-0.5 tabular-nums text-slate-900 dark:text-white">
              {data.bookmarks.length} Saved • {data.support_tickets.length} Tkt
            </p>
            <p className="text-[10px] text-slate-500">Last Open: {formatLastOpenSafe(p.last_active_at)}</p>
          </div>
        </div>
      </div>

      {/* 2. CLEAN 4-COLUMN SEGMENTED NAV */}
      <div className="grid grid-cols-4 gap-1.5 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] p-1.5 rounded-2xl">
        {[
          { id: 'overview' as ProfileSectionTab, label: 'Overview', icon: BarChart3 },
          { id: 'notify' as ProfileSectionTab, label: 'Notify', icon: Bell },
          { id: 'access' as ProfileSectionTab, label: 'Access & VIP', icon: Crown },
          { id: 'ledger' as ProfileSectionTab, label: 'Ledger', icon: CreditCard },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#7045D8] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#241D48]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. OVERVIEW TAB: MCQ, MOCK TESTS & ACTIVITY */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[#7045D8]" /> Practice &amp; Test Breakdown
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Total Questions Solved</span>
                <p className="text-base font-black mt-0.5 tabular-nums">{data.attempt_summary.total_questions}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Correct Answers</span>
                <p className="text-base font-black mt-0.5 tabular-nums text-emerald-600 dark:text-emerald-400">
                  {data.attempt_summary.total_correct} ({data.attempt_summary.accuracy_pct}%)
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">MCQ Practice Sessions</span>
                <p className="text-base font-black mt-0.5 tabular-nums">{data.attempt_summary.total_attempts}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Mock Tests Completed</span>
                <p className="text-base font-black mt-0.5 tabular-nums">{data.mock_tests.length}</p>
              </div>
            </div>

            {data.mock_tests.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#31275E]">
                <p className="text-[10px] font-black uppercase text-slate-400">Recent Mock Tests</p>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {data.mock_tests.slice(0, 8).map((mt, idx) => (
                    <div
                      key={`${mt.test_title}-${mt.submitted_at || idx}`}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] flex items-center justify-between text-xs"
                    >
                      <span className="font-bold truncate">{mt.test_title}</span>
                      <span className="text-[11px] font-black text-[#7045D8] shrink-0 ml-2">
                        {mt.score}/{mt.total_marks} ({mt.accuracy}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <FileWarning className="w-4 h-4 text-rose-500" /> Objections &amp; Saved Bookmarks
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Question Reports</span>
                <p className="text-base font-black mt-0.5 tabular-nums">{data.question_reports.length}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Saved Bookmarks</span>
                <p className="text-base font-black mt-0.5 tabular-nums">{data.bookmarks.length}</p>
              </div>
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1.5 text-xs">
              {data.question_reports.length === 0 ? (
                <p className="text-slate-400 text-[11px] py-4 text-center">No question objections submitted.</p>
              ) : (
                data.question_reports.slice(0, 10).map((r) => (
                  <div key={r.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                    <p className="font-bold truncate">{r.reason}</p>
                    <p className="text-[10px] text-slate-400">
                      {r.status} • {new Date(r.created_at).toLocaleDateString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#7045D8]" /> Recent App Activity (Screen, Duration &amp; Action)
            </h4>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {(!Array.isArray((data as any).activity_logs) || (data as any).activity_logs.length === 0) ? (
                <p className="text-xs text-slate-400">No recent in-app activity recorded yet.</p>
              ) : (
                (data as any).activity_logs.map((act: any) => {
                  const secs = Number(act.duration_seconds || 0);
                  const durText =
                    secs >= 60
                      ? `${Math.floor(secs / 60)}m ${secs % 60}s`
                      : secs > 0
                      ? `${secs}s`
                      : 'Active / <1s';
                  return (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {act.screen} <span className="font-medium text-slate-500">• {act.action}</span>
                        </p>
                        {act.details && (
                          <p className="text-[11px] text-slate-500 truncate">{act.details}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] font-bold text-[10px] tabular-nums">
                          {durText}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                          {formatLastOpenSafe(act.started_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. NOTIFY TAB: PER-USER DIRECT NOTIFICATION */}
      {activeTab === 'notify' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Send className="w-4 h-4 text-[#7045D8]" /> Send Notification to {p.display_name}
              </h4>
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Direct Inbox</span>
            </div>

            {/* 1-Tap Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  label: 'Practice Reminder',
                  type: 'reminder' as const,
                  title: 'Daily Practice Target Waiting!',
                  msg: `Hi ${p.display_name}, complete your ${p.target_exam} PYQ set today to keep your streak alive.`,
                },
                {
                  label: 'VIP Renewal',
                  type: 'warning' as const,
                  title: 'VIP Access Update',
                  msg: 'Check your Disha PYQ VIP status for uninterrupted mock tests and ad-free study.',
                },
                {
                  label: 'Support Reply',
                  type: 'info' as const,
                  title: 'Update from Disha Support',
                  msg: 'Your recent query has been reviewed by our team. Open the app to continue studying.',
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setNotifType(preset.type);
                    setNotifTitle(preset.title);
                    setNotifMessage(preset.msg);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#241D48] text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-[#7045D8]/15 cursor-pointer"
                >
                  + {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={notifType}
                onChange={(e) => setNotifType(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
              >
                <option value="reminder">Reminder</option>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="promo">Offer / Promo</option>
              </select>
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Notification title..."
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
              />
            </div>

            <textarea
              rows={3}
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder={`Write personal message for ${p.display_name}...`}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />

            <input
              type="url"
              value={notifActionUrl}
              onChange={(e) => setNotifActionUrl(e.target.value)}
              placeholder="Social media / External link (Optional, e.g. https://t.me/... or https://youtube.com/...)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />

            <button
              type="button"
              disabled={busy || !notifTitle.trim() || !notifMessage.trim()}
              onClick={handleSendDirectNotification}
              className="w-full py-2.5 rounded-xl bg-[#7045D8] hover:bg-[#5E35C5] disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busy ? 'Sending...' : 'Send Direct Notification'}</span>
            </button>
          </div>

          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-amber-500" /> Direct Inbox History ({data.notifications.length})
            </h4>
            <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
              {data.notifications.length === 0 ? (
                <p className="text-slate-400 text-[11px] py-6 text-center">
                  No direct notifications sent to this user yet.
                </p>
              ) : (
                data.notifications.map((n) => (
                  <div key={n.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold truncate">{n.title}</p>
                      <span
                        className={`text-[10px] font-black shrink-0 ${
                          n.is_read ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {n.is_read ? 'Read' : 'Unread'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{n.message}</p>
                    <p className="text-[10px] text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#7045D8]" /> Recent App Activity (Screen, Duration &amp; Action)
            </h4>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {(!Array.isArray((data as any).activity_logs) || (data as any).activity_logs.length === 0) ? (
                <p className="text-xs text-slate-400">No recent in-app activity recorded yet.</p>
              ) : (
                (data as any).activity_logs.map((act: any) => {
                  const secs = Number(act.duration_seconds || 0);
                  const durText =
                    secs >= 60
                      ? `${Math.floor(secs / 60)}m ${secs % 60}s`
                      : secs > 0
                      ? `${secs}s`
                      : 'Active / <1s';
                  return (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {act.screen} <span className="font-medium text-slate-500">• {act.action}</span>
                        </p>
                        {act.details && (
                          <p className="text-[11px] text-slate-500 truncate">{act.details}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] font-bold text-[10px] tabular-nums">
                          {durText}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                          {formatLastOpenSafe(act.started_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. ACCESS & VIP TAB */}
      {activeTab === 'access' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Manual Membership Management */}
          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#31275E] pb-2">
              <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-amber-500" /> VIP Membership
              </h4>
              <span className="text-[10px] font-bold text-slate-400">
                {p.premium_until ? `Exp: ${formatDateSafe(p.premium_until)}` : 'No expiry'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                disabled={!canManageMembership || busy}
                value={planId}
                onChange={(e) => {
                  const nextPlan = e.target.value;
                  setPlanId(nextPlan);
                  if (PLAN_DEFAULT_DAYS[nextPlan]) {
                    setDays(PLAN_DEFAULT_DAYS[nextPlan]);
                  }
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
              >
                <option value="trial_weekly">Trial Weekly (7d)</option>
                <option value="monthly">Monthly Pass</option>
                <option value="quarterly">Quarterly Pass</option>
                <option value="yearly">Yearly Super Pass</option>
                <option value="lifetime">Lifetime VIP</option>
              </select>
              <input
                type="number"
                min={1}
                max={3650}
                disabled={!canManageMembership || busy}
                value={days || ''}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setDays(Number.isFinite(val) ? val : 0);
                }}
                onBlur={() => {
                  if (!days || days < 1) setDays(PLAN_DEFAULT_DAYS[planId] || 30);
                }}
                placeholder="Days"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-mono"
              />
            </div>

            <input
              type="text"
              disabled={!canManageMembership || busy}
              value={memberReason}
              onChange={(e) => setMemberReason(e.target.value)}
              placeholder="Audit reason (e.g. Scholarship, Support grant)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!canManageMembership || busy}
                onClick={() => handleMembershipAction('grant')}
                className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Grant VIP
              </button>
              <button
                type="button"
                disabled={!canManageMembership || busy}
                onClick={() => handleMembershipAction('extend')}
                className="py-2 rounded-xl bg-[#7045D8] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Extend +{days}d
              </button>
              <button
                type="button"
                disabled={!canManageMembership || busy}
                onClick={() => handleMembershipAction('revoke')}
                className="py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Revoke VIP
              </button>
            </div>

            {/* Per-student Feature Override */}
            <div className="pt-3 border-t border-slate-100 dark:border-[#31275E] space-y-2">
              <h5 className="text-[11px] font-black uppercase text-slate-500 flex items-center gap-1">
                <Key className="w-3.5 h-3.5" /> Feature Override
              </h5>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={overrideFeatureKey}
                  onChange={(e) => setOverrideFeatureKey(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
                >
                  {features.map((f) => (
                    <option key={f.featureKey} value={f.featureKey}>
                      {f.titleEn} {!f.isEnabled ? '(Globally OFF)' : ''}
                    </option>
                  ))}
                </select>
                <select
                  value={overrideType}
                  onChange={(e) => setOverrideType(e.target.value as any)}
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
                >
                  <option value="grant">Grant Exception</option>
                  <option value="revoke">Revoke / Lock</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Override reason..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
                />
                <button
                  type="button"
                  disabled={!canManageOverrides || busy}
                  onClick={handleOverride}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black cursor-pointer disabled:opacity-40"
                >
                  Apply
                </button>
              </div>
              {data.entitlement_overrides.filter((ov) => ov.isActive).length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {data.entitlement_overrides
                    .filter((ov) => ov.isActive)
                    .map((ov) => (
                      <div
                        key={ov.id}
                        className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">
                            {ov.featureKey} •{' '}
                            <span className={ov.overrideType === 'grant' ? 'text-emerald-600' : 'text-rose-600'}>
                              {ov.overrideType.toUpperCase()}
                            </span>
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">{ov.reason}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!canManageOverrides || busy}
                          onClick={() => handleDeactivateOverride(ov.id, ov.featureKey)}
                          className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 font-bold text-[10px] shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Account Security Controls */}
          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#31275E] pb-2">
              <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-500" /> Account Controls
              </h4>
              <span className="text-[10px] font-bold uppercase text-slate-500">
                Status: {p.blocked ? 'BLOCKED' : p.status}
              </span>
            </div>

            <input
              type="text"
              disabled={!canRestrict || busy}
              value={controlReason}
              onChange={(e) => setControlReason(e.target.value)}
              placeholder="Mandatory audit reason (e.g. Spam, User request)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canRestrict || busy}
                onClick={() => handleAccountControl(p.blocked ? 'activate' : 'deactivate')}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                {p.blocked ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Ban className="w-3.5 h-3.5 text-rose-500" />
                )}
                <span>{p.blocked ? 'Reactivate' : 'Block / Deactivate'}</span>
              </button>

              <button
                type="button"
                disabled={!canRestrict || busy}
                onClick={() => handleAccountControl('force_logout')}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <LogOut className="w-3.5 h-3.5 text-amber-500" /> Revoke Sessions
              </button>

              <div className="col-span-2 flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={tempHours}
                  onChange={(e) => setTempHours(Number(e.target.value) || 24)}
                  className="w-20 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={!canRestrict || busy}
                  onClick={() => handleAccountControl('restrict_temp')}
                  className="flex-1 px-3 py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  Temp Restrict ({tempHours}h)
                </button>
                <button
                  type="button"
                  disabled={!canRestrict || busy}
                  onClick={() => handleAccountControl(p.suspicious_flag ? 'clear_suspicious' : 'flag_suspicious')}
                  className="px-3 py-2 rounded-xl bg-rose-500/15 text-rose-600 text-xs font-bold cursor-pointer disabled:opacity-40"
                >
                  {p.suspicious_flag ? 'Clear Flag' : 'Flag Risk'}
                </button>
              </div>

              <button
                type="button"
                disabled={!canRestrict || busy}
                onClick={() => handleAccountControl('mark_deletion_requested')}
                className="col-span-2 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Log Deletion Request ({p.deletion_status})
              </button>

              {isSuperAdminRole && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDeleteConfirmText('');
                    setShowDeleteModal(true);
                  }}
                  className="col-span-2 px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Permanent Delete User (Super Admin)</span>
                </button>
              )}
            </div>

            {/* Role & Admin Access Promotion */}
            {(isSuperAdminRole || role === 'admin') && (
              <div className="pt-3 border-t border-slate-100 dark:border-[#31275E] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#7045D8]" /> Role & Admin Access
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] uppercase">
                    Current: {p.role || 'student'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRoleUpdate('admin')}
                    className="px-3 py-2 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold cursor-pointer disabled:opacity-40 transition-colors"
                  >
                    Promote to Admin
                  </button>
                  {isSuperAdminRole && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRoleUpdate('super_admin')}
                      className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40 transition-colors"
                    >
                      Make Super Admin
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRoleUpdate('support_agent')}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#241D48] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    Support Agent
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRoleUpdate('content_manager')}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#241D48] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    Content Manager
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRoleUpdate('student')}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    Set as Student
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. LEDGER & NOTES TAB */}
      {activeTab === 'ledger' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#7045D8]" /> Verified Cashfree Payment Ledger
            </h4>
            {!canViewPayments ? (
              <p className="text-xs text-slate-400 italic py-4">Payment details hidden for role ({role}).</p>
            ) : data.payments.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">No Cashfree/UPI orders recorded for this student.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {data.payments.map((pay) => (
                  <div
                    key={pay.order_id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold font-mono">{pay.order_id}</p>
                      <p className="text-[10px] text-slate-500">
                        Plan: {pay.plan_id} • {pay.payment_method || 'Cashfree'} • {new Date(pay.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-black">₹{pay.amount}</p>
                      <span className={`text-[10px] font-black ${pay.status === 'PAID' ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {pay.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <StickyNote className="w-4 h-4 text-amber-500" /> Staff Notes &amp; Audit Trail
            </h4>
            <div className="flex gap-2">
              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
              >
                <option value="general">General</option>
                <option value="billing">Billing</option>
                <option value="support">Support</option>
                <option value="risk">Risk</option>
                <option value="academic">Academic</option>
              </select>
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add internal staff CRM note..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleAddNote}
                className="px-3 py-2 rounded-xl bg-[#7045D8] text-white text-xs font-bold cursor-pointer"
              >
                Add
              </button>
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto">
              {data.admin_notes.map((n) => (
                <div
                  key={n.id}
                  className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs"
                >
                  <span className="text-[10px] font-black uppercase text-amber-600">[{n.category}]</span> {n.note}
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {n.authorEmail} • {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
              {data.admin_actions.map((a) => (
                <div
                  key={a.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-xs"
                >
                  <p className="font-bold">
                    {a.action} ({a.module})
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{a.reason}</p>
                  <p className="text-[10px] text-slate-400">
                    {a.actorEmail} • {new Date(a.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
              {data.admin_notes.length === 0 && data.admin_actions.length === 0 && (
                <p className="text-xs text-slate-400 py-3 text-center">No staff notes or audit actions logged yet.</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#7045D8]" /> Recent App Activity (Screen, Duration &amp; Action)
            </h4>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {(!Array.isArray((data as any).activity_logs) || (data as any).activity_logs.length === 0) ? (
                <p className="text-xs text-slate-400">No recent in-app activity recorded yet.</p>
              ) : (
                (data as any).activity_logs.map((act: any) => {
                  const secs = Number(act.duration_seconds || 0);
                  const durText =
                    secs >= 60
                      ? `${Math.floor(secs / 60)}m ${secs % 60}s`
                      : secs > 0
                      ? `${secs}s`
                      : 'Active / <1s';
                  return (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {act.screen} <span className="font-medium text-slate-500">• {act.action}</span>
                        </p>
                        {act.details && (
                          <p className="text-[11px] text-slate-500 truncate">{act.details}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] font-bold text-[10px] tabular-nums">
                          {durText}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                          {formatLastOpenSafe(act.started_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUPER ADMIN PERMANENT DELETE MODAL */}
      {showDeleteModal && isSuperAdminRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white dark:bg-[#1B1536] border border-rose-200 dark:border-rose-900/50 rounded-2xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white">Permanently Delete User?</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {p.display_name || p.email || studentId}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This action is irreversible and will permanently delete this user profile and directory record.
            </p>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                Type <span className="text-rose-600 font-black">DELETE</span> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
                placeholder="DELETE"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold text-center focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText !== 'DELETE' || busy}
                onClick={handlePermanentDelete}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-black cursor-pointer"
              >
                {busy ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
