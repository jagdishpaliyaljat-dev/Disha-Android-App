import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Crown,
  ShieldAlert,
  RefreshCw,
  LogOut,
  Ban,
  CheckCircle2,
  Bell,
  Trash2,
  Send,
  BarChart3,
  ClipboardCheck,
  Clock,
  Link as LinkIcon,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Copy,
  Mail,
  Smartphone,
  ShieldCheck,
  Hash,
} from 'lucide-react';
import { CrmAdminRole, Student360Profile } from '../../../types/studentCrm';
import {
  fetchStudent360Profile,
  getCachedStudent360Profile,
  manageStudentMembership,
  executeStudentAccountControl,
  sendDirectStudentNotification,
  permanentlyDeleteStudent,
  hasCrmPermission,
} from '../../../services/admin/studentCrmService';
import { CardGridSkeleton } from '../AdminSkeletonLoaders';
import { triggerAdminToast } from '../../../utils/adminToast';
import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import {
  NOTIFICATION_DESTINATION_GROUPS,
  TapActionTarget,
  buildNotificationDeepLink,
} from '../../../utils/notificationDestinations';
import { DirectPushStatusChip } from '../DirectPushStatusChip';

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
  return Number.isFinite(ts) ? new Date(ts).toLocaleDateString("en-IN") : '—';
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
  adminId?: string;
  adminEmail: string;
  onBack: () => void;
}

type ProfileSectionTab = 'overview' | 'actions';
type DirectNotifType = 'reminder' | 'info' | 'warning' | 'promo';

const NOTIF_TYPE_OPTIONS: { id: DirectNotifType; label: string }[] = [
  { id: 'reminder', label: 'Reminder' },
  { id: 'info', label: 'Info' },
  { id: 'warning', label: 'Warning' },
  { id: 'promo', label: 'Offer' },
];

export const StudentProfile360View: React.FC<Props> = ({
  studentId,
  role,
  adminId = '',
  adminEmail,
  onBack,
}) => {
  const cachedProfile = React.useMemo(
    () =>
      typeof getCachedStudent360Profile === 'function'
        ? getCachedStudent360Profile(studentId, role)
        : null,
    [studentId, role]
  );
  const [data, setData] = useState<Student360Profile | null>(cachedProfile);
  const [loading, setLoading] = useState(!cachedProfile);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileSectionTab>('overview');
  const [resolvedAdminId, setResolvedAdminId] = useState<string>(adminId);

  // Membership form state
  const [planId, setPlanId] = useState('monthly');
  const [days, setDays] = useState(30);
  const [memberReason, setMemberReason] = useState('');

  // Account Control state
  const [controlReason, setControlReason] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Direct Notification state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifTapTarget, setNotifTapTarget] = useState<TapActionTarget>('none');
  const [notifActionUrl, setNotifActionUrl] = useState('');
  const [showActionUrl, setShowActionUrl] = useState(false);
  const [notifType, setNotifType] = useState<DirectNotifType>('reminder');
  const [showNotifHistory, setShowNotifHistory] = useState(false);

  const canManageMembership = hasCrmPermission(role, 'manage_memberships');
  const canRestrict = hasCrmPermission(role, 'restrict_accounts');
  const isSuperAdminRole = role === 'super_admin';

  useEffect(() => {
    if (adminId) {
      setResolvedAdminId(adminId);
      return;
    }
    if (!isSupabaseConfigured()) return;
    let active = true;
    supabase.auth
      .getUser()
      .then(({ data: authData }: { data: { user?: { id?: string } | null } }) => {
        if (active && authData?.user?.id) {
          setResolvedAdminId(authData.user.id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [adminId]);

  const handleCopy = async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard?.writeText(value);
      triggerAdminToast(`${label} copied`, 'success');
    } catch {
      triggerAdminToast(`Could not copy ${label}`, 'error');
    }
  };

  const load360 = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoading((prev) => (!data ? true : prev));
    }
    try {
      const profile360 = await fetchStudent360Profile(studentId, role);
      if (profile360) {
        setData(profile360);
      } else if (!data) {
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached =
      typeof getCachedStudent360Profile === 'function'
        ? getCachedStudent360Profile(studentId, role)
        : null;
    if (cached) {
      setData(cached);
      setLoading(false);
      void load360({ silent: true });
    } else {
      setLoading(true);
      void load360();
    }
  }, [studentId, role]);

  // Live direct-notification read receipts: when the student taps the card,
  // is_read flips in Supabase — update the Read/Seen chip instantly.
  useEffect(() => {
    if (!studentId || !isSupabaseConfigured()) return;
    const channel = supabase
      .channel(`crm360-direct-${studentId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'user_direct_notifications', filter: `user_id=eq.${studentId}` },
        (payload: any) => {
          const row = payload.new;
          if (!row?.id) return;
          setData((prev) => {
            if (!prev) return prev;
            let touched = false;
            const notifications = prev.notifications.map((n) => {
              if (n.id !== row.id) return n;
              touched = true;
              return {
                ...n,
                is_read: Boolean(row.is_read),
                read_at: row.read_at ?? n.read_at,
                push_status: row.push_status ?? n.push_status,
                push_attempted_at: row.push_attempted_at ?? n.push_attempted_at,
              };
            });
            return touched ? { ...prev, notifications } : prev;
          });
        }
      )
      .subscribe();
    return () => {
      try {
        void supabase.removeChannel(channel);
      } catch {}
    };
  }, [studentId]);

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
    const resolvedUrl = buildNotificationDeepLink(notifTapTarget, notifActionUrl);
    if (notifTapTarget === 'custom_url' && notifActionUrl.trim() && !resolvedUrl) {
      triggerAdminToast('Enter a valid https:// URL.', 'error');
      return;
    }
    setBusy(true);
    const res = await sendDirectStudentNotification({
      studentId,
      title: notifTitle,
      message: notifMessage,
      type: notifType,
      actionUrl: resolvedUrl,
      actorEmail: adminEmail,
      actorRole: role,
    });
    setBusy(false);
    if (res.success) {
      setNotifTitle('');
      setNotifMessage('');
      setNotifTapTarget('none');
      setNotifActionUrl('');
      setShowActionUrl(false);
      await load360();
      if ((res as any).pushWarning || (res as any).pushStatus === 'failed') {
        triggerAdminToast(
          (res as any).pushWarning || 'Saved to inbox, but push delivery reported a warning.',
          'warning'
        );
      } else {
        triggerAdminToast('Notification sent to student inbox.', 'success');
      }
    } else {
      triggerAdminToast(res.error || 'Failed to send notification', 'error');
    }
  };

  const handleMembershipAction = async (operation: 'grant' | 'extend' | 'revoke') => {
    const safeDays = Math.min(3650, Math.max(1, Math.round(Number(days) || 30)));
    const effectiveReason = memberReason.trim() || `Admin manual membership ${operation}`;
    setBusy(true);
    const res = await manageStudentMembership({
      operation,
      targetUserId: studentId,
      planId,
      days: safeDays,
      reason: effectiveReason,
      role,
    });
    setBusy(false);
    if (res.success) {
      setMemberReason('');
      await load360();
      triggerAdminToast(`Membership ${operation} completed.`, 'success');
    } else {
      triggerAdminToast(res.error || 'Membership update failed', 'error');
    }
  };

  const handleAccountControl = async (operation: 'activate' | 'deactivate' | 'force_logout') => {
    if (operation === 'deactivate' || operation === 'force_logout') {
      const msg =
        operation === 'deactivate'
          ? 'Block this student account? They will be unable to access the app until unblocked.'
          : 'Force logout this student from all active devices/sessions?';
      if (typeof window !== 'undefined' && !window.confirm(msg)) {
        return;
      }
    }
    const effectiveReason = controlReason.trim() || `Admin account control: ${operation}`;
    setBusy(true);
    const res = await executeStudentAccountControl({
      operation,
      targetUserId: studentId,
      reason: effectiveReason,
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

  if (loading && !data) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="h-9 px-3 rounded-xl bg-[#F1EFEA] text-xs font-bold text-[#4A4A46] cursor-pointer"
          >
            Back
          </button>
          <span className="text-xs font-medium text-[#AAA8A1]">Loading profile...</span>
        </div>
        <CardGridSkeleton count={4} cols={2} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-12 text-center space-y-3">
        <p className="text-xs text-[#B8422B] font-bold">Student profile could not be loaded or unauthorized.</p>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void load360()}
            className="px-4 py-2.5 rounded-xl bg-[#111110] text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2.5 rounded-xl bg-[#E8E5DF] text-xs font-bold cursor-pointer"
          >
            Back to Directory
          </button>
        </div>
      </div>
    );
  }

  const p = data.profile;
  const studentName = (p.display_name || 'Student').trim();

  const readymadeTemplates: {
    label: string;
    type: DirectNotifType;
    title: string;
    msg: string;
  }[] = [
    {
      label: '🎉 VIP Active',
      type: 'info',
      title: 'VIP Access Activate Ho Gaya! 🎉',
      msg: `Namaste ${studentName}, aapka Disha PYQ VIP pass activate ho gaya hai. Ab sabhi Mock Tests aur ad-free PYQ practice enjoy karein!`,
    },
    {
      label: '⏳ VIP Renew',
      type: 'warning',
      title: 'VIP Pass Renew Karein',
      msg: `Namaste ${studentName}, aapka VIP pass expire hone wala hai. Bina rukawat Mock Tests aur PYQs ke liye aaj hi renew karein.`,
    },
    {
      label: '📚 Practice',
      type: 'reminder',
      title: 'Aaj ka PYQ Set Baaki Hai!',
      msg: `Hi ${studentName}, apni taiyari jaari rakhein! Aaj kam se kam 25 PYQ questions zaroor solve karein.`,
    },
    {
      label: '✅ Support Done',
      type: 'info',
      title: 'Aapki Query Solve Ho Gayi Hai',
      msg: `Namaste ${studentName}, aapki samasya team ne check karke solve kar di hai. App reopen karke check karein.`,
    },
    {
      label: '⚠️ Warning',
      type: 'warning',
      title: 'Account Notice',
      msg: `Namaste ${studentName}, aapke account par unusual activity dekhi gayi hai. Kripya app guidelines follow karein.`,
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* 1. MINIMALIST PROFILE HEADER */}
      <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to student directory"
              className="w-10 h-10 rounded-xl border-[0.75px] border-[#E8E5DF] hover:bg-[#F1EFEA] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-10 h-10 rounded-full bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center font-black text-sm shrink-0">
              {studentName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-sm sm:text-base font-black text-[#111110] truncate">
                  {studentName}
                </h3>
                {p.role && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${
 p.role === 'super_admin' || p.role === 'admin'
 ? 'bg-[#EAF2EF] text-[#0E5A46]'
 : 'bg-[#F1EFEA] text-[#4A4A46]'
 }`}
                  >
                    {p.role.replace('_', ' ')}
                  </span>
                )}
                {p.is_premium && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FBF2E1] text-[#9E6312] text-[10px] font-black shrink-0">
                    VIP ({p.premium_plan})
                  </span>
                )}
                {p.blocked && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FCEEEB] text-[#B8422B] text-[10px] font-black shrink-0">
                    BLOCKED
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-[#0E5A46] mt-0.5">
                Last Open: {formatLastOpenSafe(p.last_active_at)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void load360({ silent: Boolean(data) })}
            aria-label="Refresh profile"
            className="h-10 px-3 rounded-xl bg-[#EAF2EF] text-[#0E5A46] text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        {/* Complete User / Admin Identity Block (Never Truncated) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-[#F1EFEA]">
          <div className="p-2.5 rounded-xl bg-[#FAF9F7] flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#AAA8A1] uppercase flex items-center gap-1">
                <Hash className="w-3 h-3 shrink-0" /> User / Admin ID
              </p>
              <p className="text-[11px] font-mono font-bold text-[#111110] break-all mt-0.5" data-testid="profile360-user-id">
                {p.id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('User ID', p.id)}
              aria-label="Copy User ID"
              className="w-7 h-7 rounded-lg border-[0.75px] border-[#E8E5DF] hover:bg-[#E8E5DF] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#7D7C76]" />
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-[#FAF9F7] flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#AAA8A1] uppercase flex items-center gap-1">
                <Mail className="w-3 h-3 shrink-0" /> Email
              </p>
              <p className="text-[11px] font-bold text-[#111110] break-all mt-0.5" data-testid="profile360-user-email">
                {p.email || 'No email'}
              </p>
            </div>
            {p.email && (
              <button
                type="button"
                onClick={() => handleCopy('Email', p.email)}
                aria-label="Copy User Email"
                className="w-7 h-7 rounded-lg border-[0.75px] border-[#E8E5DF] hover:bg-[#E8E5DF] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#7D7C76]" />
              </button>
            )}
          </div>

          <div className="p-2.5 rounded-xl bg-[#FAF9F7] flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#AAA8A1] uppercase flex items-center gap-1">
                <Smartphone className="w-3 h-3 shrink-0" /> Mobile
              </p>
              <p className="text-[11px] font-bold text-[#111110] break-all mt-0.5" data-testid="profile360-user-phone">
                {p.phone || 'Not provided'}
              </p>
            </div>
            {p.phone && (
              <button
                type="button"
                onClick={() => handleCopy('Mobile', p.phone || '')}
                aria-label="Copy User Mobile"
                className="w-7 h-7 rounded-lg border-[0.75px] border-[#E8E5DF] hover:bg-[#E8E5DF] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#7D7C76]" />
              </button>
            )}
          </div>
        </div>

        {/* Admin Operator Strip — Always Shows Signed-in Admin ID & Email */}
        <div
          className="p-2.5 rounded-xl bg-[#EAF2EF] border border-[#0E5A46]/15 flex flex-wrap items-center justify-between gap-2 text-[11px]"
          data-testid="profile360-admin-operator"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <span className="inline-flex items-center gap-1 font-black text-[#0E5A46] uppercase tracking-wider text-[10px] shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" /> Admin ({role.replace('_', ' ')})
            </span>
            <span className="inline-flex items-center gap-1 text-[#4A4A46] font-semibold break-all">
              <span>Email: {adminEmail || '—'}</span>
              {adminEmail && (
                <button
                  type="button"
                  onClick={() => handleCopy('Admin Email', adminEmail)}
                  aria-label="Copy Admin Email"
                  className="p-1 rounded hover:bg-[#EAF2EF] cursor-pointer"
                >
                  <Copy className="w-3 h-3 text-[#0E5A46]" />
                </button>
              )}
            </span>
            <span className="inline-flex items-center gap-1 text-[#4A4A46] font-mono break-all">
              <span>ID: {resolvedAdminId || '—'}</span>
              {resolvedAdminId && (
                <button
                  type="button"
                  onClick={() => handleCopy('Admin ID', resolvedAdminId)}
                  aria-label="Copy Admin ID"
                  className="p-1 rounded hover:bg-[#EAF2EF] cursor-pointer"
                >
                  <Copy className="w-3 h-3 text-[#0E5A46]" />
                </button>
              )}
            </span>
          </div>
        </div>

        {/* 2-Card Fundamental Metric Strip */}
        <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#F1EFEA]">
          <div className="p-2.5 rounded-xl bg-[#FAF9F7]">
            <p className="text-[10px] font-bold text-[#AAA8A1] uppercase">Questions Solved</p>
            <p className="text-xs sm:text-sm font-black mt-0.5 tabular-nums text-[#111110]">
              Today: {(data.attempt_summary as any).today_questions ?? 0} <span className="text-[#AAA8A1] font-semibold">•</span> Total: {data.attempt_summary.total_questions}
            </p>
            <p className="text-[10px] text-[#7D7C76]">
              {data.attempt_summary.total_correct} correct ({data.attempt_summary.accuracy_pct}%)
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#FAF9F7]">
            <p className="text-[10px] font-bold text-[#AAA8A1] uppercase">Account &amp; VIP</p>
            <p className="text-xs sm:text-sm font-black mt-0.5 truncate text-[#111110]">
              {p.blocked ? 'Blocked' : 'Active'} • {p.is_premium ? `VIP (${p.premium_plan})` : 'Free'}
            </p>
            <p className="text-[10px] text-[#7D7C76]">
              {p.is_premium && p.premium_until ? `Exp: ${formatDateSafe(p.premium_until)}` : 'No active pass'}
            </p>
          </div>
        </div>
      </div>

      {/* 2. CLEAN 2-COLUMN SEGMENTED NAV */}
      <div className="grid grid-cols-2 gap-1.5 bg-white border-[0.75px] border-[#E8E5DF] p-1.5 rounded-2xl">
        {[
          { id: 'overview' as ProfileSectionTab, label: 'Overview', icon: BarChart3 },
          { id: 'actions' as ProfileSectionTab, label: 'Actions', icon: SlidersHorizontal },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
 isActive
 ? 'bg-[#111110] text-white'
 : 'text-[#4A4A46] hover:bg-[#FAF9F7]'
 }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. OVERVIEW TAB: MOCK TESTS & RECENT ACTIVITY */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {/* Recent Mock Tests */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[#0E5A46]" /> Recent Mock Tests ({data.mock_tests.length})
            </h4>
            {data.mock_tests.length === 0 ? (
              <p className="text-xs text-[#AAA8A1] py-4 text-center">No mock tests attempted yet.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-1.5 pr-0.5">
                {data.mock_tests.slice(0, 8).map((mt, idx) => (
                  <div
                    key={`${mt.test_title}-${mt.submitted_at || idx}`}
                    className="p-2.5 rounded-xl bg-[#FAF9F7] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold truncate">{mt.test_title}</span>
                    <span className="text-[11px] font-black text-[#0E5A46] shrink-0 tabular-nums">
                      {mt.score}/{mt.total_marks} ({mt.accuracy}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent App Activity */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#0E5A46]" /> Recent App Activity
            </h4>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
              {!Array.isArray(data.activity_logs) || data.activity_logs.length === 0 ? (
                <p className="text-xs text-[#AAA8A1] py-4 text-center">No recent in-app activity recorded yet.</p>
              ) : (
                data.activity_logs.slice(0, 10).map((act) => {
                  const secs = Number(act.duration_seconds || 0);
                  const durText =
                    secs >= 60
                      ? `${Math.floor(secs / 60)}m ${secs % 60}s`
                      : secs > 0
                      ? `${secs}s`
                      : 'Active';
                  return (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#FAF9F7] text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#111110] truncate">
                          {act.screen} <span className="font-medium text-[#7D7C76]">• {act.action}</span>
                        </p>
                        {act.details && (
                          <p className="text-[11px] text-[#7D7C76] truncate">{act.details}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-[#EAF2EF] text-[#0E5A46] font-bold text-[10px] tabular-nums">
                          {durText}
                        </span>
                        <p className="text-[10px] text-[#AAA8A1] mt-0.5 tabular-nums">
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

      {/* 4. ACTIONS TAB: VIP + DIRECT NOTIFICATION + ACCOUNT CONTROLS */}
      {activeTab === 'actions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {/* CARD 1: VIP MEMBERSHIP */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-2">
              <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#9E6312]" /> VIP Membership
              </h4>
              <span className="text-[10px] font-bold text-[#AAA8A1]">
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
                className="min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs font-bold"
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
                className="min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs font-mono"
              />
            </div>

            <input
              type="text"
              disabled={!canManageMembership || busy}
              value={memberReason}
              onChange={(e) => setMemberReason(e.target.value)}
              placeholder="Reason (e.g. Support grant, Scholarship)..."
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs"
            />

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!canManageMembership || busy}
                onClick={() => handleMembershipAction('grant')}
                className="min-h-[40px] py-2 rounded-xl bg-[#0E5A46] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Grant VIP
              </button>
              <button
                type="button"
                disabled={!canManageMembership || busy}
                onClick={() => handleMembershipAction('extend')}
                className="min-h-[40px] py-2 rounded-xl bg-[#111110] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Extend +{days}d
              </button>
              <button
                type="button"
                disabled={!canManageMembership || busy}
                onClick={() => handleMembershipAction('revoke')}
                className="min-h-[40px] py-2 rounded-xl bg-[#B8422B] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Revoke
              </button>
            </div>
          </div>

          {/* CARD 2: DIRECT NOTIFICATION (WITH READYMADE TEMPLATES + COLLAPSIBLE HISTORY) */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-2">
              <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Send className="w-4 h-4 text-[#0E5A46]" /> Direct Notification
              </h4>
              <span className="text-[10px] font-bold text-[#0E5A46]">Inbox + Push</span>
            </div>

            {/* Readymade Templates (1-Tap Fill) */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase text-[#AAA8A1]">Readymade Templates</p>
              <div className="flex flex-wrap gap-1.5">
                {readymadeTemplates.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      setNotifType(tpl.type);
                      setNotifTitle(tpl.title);
                      setNotifMessage(tpl.msg);
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#F1EFEA] text-[11px] font-bold text-[#4A4A46] hover:bg-[#EAF2EF] active:scale-95 transition-transform cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 1-Tap Type Pills */}
            <div className="grid grid-cols-4 gap-1.5">
              {NOTIF_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNotifType(opt.id)}
                  className={`min-h-[34px] py-1.5 px-2 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
 notifType === opt.id
 ? 'bg-[#EAF2EF] border-[#0E5A46] text-[#0E5A46]'
 : 'border-[#E8E5DF] text-[#7D7C76]'
 }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              placeholder="Notification title..."
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs"
            />

            <textarea
              rows={3}
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder={`Write personal message for ${studentName}...`}
              className="w-full px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs"
            />

            {showActionUrl ? (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <select
                    value={notifTapTarget}
                    onChange={(e) => {
                      const next = e.target.value as TapActionTarget;
                      setNotifTapTarget(next);
                      if (next !== 'custom_url') setNotifActionUrl('');
                    }}
                    aria-label="Open app page on notification tap"
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs"
                  >
                    <option value="none">No action (open app)</option>
                    {NOTIFICATION_DESTINATION_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.items.map((item) => (
                          <option key={item.key} value={item.key}>
                            {item.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="custom_url">Custom Website URL (https://...)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifTapTarget('none');
                      setNotifActionUrl('');
                      setShowActionUrl(false);
                    }}
                    className="min-h-[40px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] text-[11px] font-bold text-[#7D7C76] cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                {notifTapTarget === 'custom_url' && (
                  <input
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={notifActionUrl}
                    onChange={(e) => setNotifActionUrl(e.target.value)}
                    placeholder="https://t.me/... or t.me/..."
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs"
                  />
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowActionUrl(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0E5A46] cursor-pointer py-1"
              >
                <LinkIcon className="w-3.5 h-3.5" /> + Add Landing Page / Link (Optional)
              </button>
            )}

            <button
              type="button"
              disabled={busy || !notifTitle.trim() || !notifMessage.trim()}
              onClick={handleSendDirectNotification}
              className="w-full min-h-[42px] py-2.5 rounded-xl bg-[#111110] hover:bg-[#111110] disabled:opacity-40 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busy ? 'Sending...' : 'Send Notification'}</span>
            </button>

            {/* Collapsible Sent History */}
            <div className="pt-2 border-t border-[#F1EFEA]">
              <button
                type="button"
                onClick={() => setShowNotifHistory((prev) => !prev)}
                className="w-full flex items-center justify-between py-1.5 text-xs font-bold text-[#4A4A46] cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#9E6312]" />
                  Sent History ({data.notifications.length})
                </span>
                {showNotifHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showNotifHistory && (
                <div className="mt-2 max-h-56 overflow-y-auto space-y-2 text-xs">
                  {data.notifications.length === 0 ? (
                    <p className="text-[#AAA8A1] text-[11px] py-3 text-center">
                      No direct notifications sent yet.
                    </p>
                  ) : (
                    data.notifications.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-xl bg-[#FAF9F7] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold truncate">{n.title}</p>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
 n.is_read
 ? 'bg-[#EAF2EF] text-[#0E5A46]'
 : 'bg-[#FBF2E1] text-[#9E6312]'
 }`}
                          >
                            {n.is_read ? '✓✓ Seen' : '⏳ Sent'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#4A4A46] line-clamp-2">{n.message}</p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[#AAA8A1]">
                          <span>{new Date(n.created_at).toLocaleString('en-IN')}</span>
                          <DirectPushStatusChip status={n.push_status} />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* CARD 3: ACCOUNT CONTROLS (MINIMAL SAFETY) */}
          <div className="lg:col-span-2 bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-2">
              <h4 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#B8422B]" /> Account Controls
              </h4>
              <span className="text-[10px] font-bold uppercase text-[#7D7C76]">
                Status: {p.blocked ? 'BLOCKED' : p.status}
              </span>
            </div>

            <input
              type="text"
              disabled={!canRestrict || busy}
              value={controlReason}
              onChange={(e) => setControlReason(e.target.value)}
              placeholder="Audit reason (e.g. Spam, User request)..."
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canRestrict || busy}
                onClick={() => handleAccountControl(p.blocked ? 'activate' : 'deactivate')}
                className="min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                {p.blocked ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0E5A46]" />
                ) : (
                  <Ban className="w-3.5 h-3.5 text-[#B8422B]" />
                )}
                <span>{p.blocked ? 'Unblock Account' : 'Block Account'}</span>
              </button>

              <button
                type="button"
                disabled={!canRestrict || busy}
                onClick={() => handleAccountControl('force_logout')}
                className="min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <LogOut className="w-3.5 h-3.5 text-[#9E6312]" /> Force Logout
              </button>

              {isSuperAdminRole && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDeleteConfirmText('');
                    setShowDeleteModal(true);
                  }}
                  className="sm:col-span-2 min-h-[42px] px-3 py-2.5 rounded-xl bg-[#B8422B] hover:bg-[#B8422B] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Permanent Delete User (Super Admin)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUPER ADMIN PERMANENT DELETE MODAL */}
      {showDeleteModal && isSuperAdminRole && (
        <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-[#111110]/30 md:backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white border border-[#EBC8C0] rounded-[20px] p-5 space-y-4">
            <div className="flex items-center gap-2.5 text-[#B8422B]">
              <div className="w-10 h-10 rounded-xl bg-[#FCEEEB] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-[#111110]">Permanently Delete User?</h4>
                <p className="text-[11px] text-[#7D7C76]">
                  {p.display_name || p.email || studentId}
                </p>
              </div>
            </div>

            <p className="text-xs text-[#4A4A46] leading-relaxed">
              This action is irreversible and will permanently delete this user profile and directory record.
            </p>

            <div>
              <label className="block text-[11px] font-bold text-[#7D7C76] mb-1">
                Type <span className="text-[#B8422B] font-black">DELETE</span> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
                placeholder="DELETE"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs font-bold text-center focus:outline-none focus:ring-2 focus:ring-[#B8422B]"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 min-h-[40px] py-2 rounded-xl border-[0.75px] border-[#E8E5DF] text-xs font-bold text-[#4A4A46] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText !== 'DELETE' || busy}
                onClick={handlePermanentDelete}
                className="flex-1 min-h-[40px] py-2 rounded-xl bg-[#B8422B] hover:bg-[#B8422B] disabled:opacity-40 text-white text-xs font-black cursor-pointer"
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
