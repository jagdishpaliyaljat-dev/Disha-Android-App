import React, { useState, useMemo, useRef, useEffect } from "react";
import { motion } from "motion/react";
import { staggerItemCapped, pressSpring } from "../utils/motionPresets";
import { AppNotification, ActiveTab, MCQSession } from "../types";
import { ConfirmDialog } from "./admin/ConfirmDialog";
import {
  Bell,
  CheckCheck,
  Trash2,
  BookOpen,
  Brain,
  Award,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ChevronRight,
  BellRing,
  Volume2,
  Calendar,
  X,
  Smartphone,
  ExternalLink,
  RefreshCw,
  BadgeCheck,
} from "lucide-react";
import { AppIcon } from "./ui/AppIcon";
import {
  NotificationSettings,
  loadNotificationSettings,
  saveNotificationSettings,
  getNotificationExternalUrl,
  openExternalNotificationLink,
  addDirectDeletedId
} from "../utils/notificationsStorage";
import {
  getNotificationPermission,
  requestNotificationPermission,
  triggerLocalNotification,
  syncWebPushSubscription
} from "../utils/webPushService";

import {
  getNotificationActionLabel,
  resolveNotificationActionKey,
} from "../utils/notificationDestinations";

interface NotificationsPageProps {
  notifications: AppNotification[];
  onUpdateNotifications: (notifications: AppNotification[]) => void;
  onRefresh?: () => Promise<void>;
  onBack: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenTarget?: (target: string) => void;
  onStartSession?: (session: MCQSession) => void;
  onOpenFullExam?: () => void;
}

type FilterCategory = "all" | "unread" | "study" | "exam";

export const NotificationsPage: React.FC<NotificationsPageProps> = ({
  notifications,
  onUpdateNotifications,
  onRefresh,
  onBack,
  onNavigateTab,
  onOpenTarget,
  onStartSession,
  onOpenFullExam,
}) => {
  const [activeFilter, setActiveFilter] = useState<FilterCategory>("all");
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settings, setSettings] = useState<NotificationSettings>(() => loadNotificationSettings());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);
  const [pushPermission, setPushPermission] = useState<string>(() => getNotificationPermission());
  const [isTestingPush, setIsTestingPush] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Automatically fetch latest broadcasts when entering page
  React.useEffect(() => {
    onRefresh?.().catch(() => {});
  }, [onRefresh]);

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (onRefresh) {
        await onRefresh();
      }
      showToast("सूचनाएं ताज़ा हो गईं");
    } catch {
      showToast("क्लाउड से सिंक नहीं हो सका");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleEnablePush = async () => {
    const res = await requestNotificationPermission();
    setPushPermission(res);
    if (res === "granted") {
      syncWebPushSubscription(null).catch(() => {});
      showToast("Push notifications enabled!");
    } else if (res === "denied") {
      showToast("Notifications blocked in browser settings.");
    }
  };

  const handleTestPush = async () => {
    setIsTestingPush(true);
    const ok = await triggerLocalNotification({
      title: "Disha PYQ — Test Alert",
      body: "Background push notification service is active!",
      url: "/",
      tag: "test-push",
    });
    setIsTestingPush(false);
    if (ok) {
      showToast("Test notification sent!");
    } else {
      showToast("Please grant notification permission first.");
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    // Audit P2: clear any pending timer so rapid toasts don't cut each
    // other off early, and never set state after unmount.
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2800);
  };

  // Filtered notifications
  const filteredNotifications = useMemo(() => {
    return notifications.filter((notif) => {
      if (activeFilter === "unread") return !notif.read;
      if (activeFilter === "study") return notif.category === "study";
      if (activeFilter === "exam") return notif.category === "exam";
      return true;
    });
  }, [notifications, activeFilter]);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.read).length;
  }, [notifications]);

  // Mark single notification as read
  const handleMarkAsRead = (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (target && !target.read) {
      const updated = notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      );
      onUpdateNotifications(updated);

      if (id.startsWith("direct_")) {
        import("../utils/directNotificationService").then(({ markDirectNotificationAsRead }) => {
          markDirectNotificationAsRead(id).catch(() => {});
        });
      }
    }
  };

  // Mark all as read
  const handleMarkAllAsRead = () => {
    if (unreadCount === 0) return;
    const updated = notifications.map((n) => ({ ...n, read: true }));
    onUpdateNotifications(updated);
    // Direct notifications must also flip in Supabase, otherwise Admin keeps
    // seeing them as "Sent" even though the student marked all as read.
    const unreadDirect = notifications.filter((n) => n.id.startsWith("direct_") && !n.read);
    if (unreadDirect.length > 0) {
      import("../utils/directNotificationService").then(({ markDirectNotificationAsRead }) => {
        unreadDirect.forEach((n) => {
          markDirectNotificationAsRead(n.id).catch(() => {});
        });
      });
    }
    showToast("All marked as read");
  };

  // Delete notification
  const handleDeleteNotification = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = notifications.filter((n) => n.id !== id);
    onUpdateNotifications(updated);
    // Tombstone direct ids so the next cloud sync does not resurrect them.
    if (id.startsWith("direct_")) {
      addDirectDeletedId(id);
    }
    showToast("Notification removed");
  };

  // Clear all notifications
  const handleClearAll = () => {
    if (notifications.length === 0) return;
    setShowClearConfirm(true);
  };

  const confirmClearAll = () => {
    notifications.forEach((n) => {
      if (n.id.startsWith("direct_")) addDirectDeletedId(n.id);
    });
    onUpdateNotifications([]);
    setShowClearConfirm(false);
    showToast("All notifications cleared");
  };

  // Save settings locally + sync to Supabase notification_student_preferences
  const handleToggleSetting = (key: keyof NotificationSettings) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    saveNotificationSettings(next);

    import("../services/notifications/smartNotificationService").then(
      ({ saveStudentNotificationPreferences, DEFAULT_STUDENT_PREFERENCES }) => {
        import("../utils/userProfileStorage").then(({ loadUserProfile }) => {
          const prof = loadUserProfile();
          saveStudentNotificationPreferences(
            {
              ...DEFAULT_STUDENT_PREFERENCES,
              studyReminders: next.studyReminders,
              revisionReminders: next.revisionReminders,
              examAnnouncements: next.examUpdates,
              testNotifications: next.testNotifications,
              membershipAlerts: next.membershipAlerts,
              promotionalOffers: next.promotionalOffers,
              optedOutAll: next.optedOutAll,
            },
            prof?.id || (prof as any)?.uid
          ).catch(() => {});
        });
      }
    );
  };

  const handleTimeChange = (time: string) => {
    const next = { ...settings, reminderTime: time };
    setSettings(next);
    saveNotificationSettings(next);
  };

  // Perform notification action
  const handleAction = (notif: AppNotification) => {
    handleMarkAsRead(notif.id);

    const externalUrl = getNotificationExternalUrl(notif);
    if (externalUrl) {
      void openExternalNotificationLink(externalUrl);
      return;
    }

    const targetKey = resolveNotificationActionKey(notif.actionType, notif.actionData);
    if (targetKey && onOpenTarget) {
      onOpenTarget(targetKey);
      return;
    }

    if (notif.actionType === "open_tab" && notif.actionData?.tab) {
      if (typeof notif.actionData.tab === "string" && /^https?:\/\//i.test(notif.actionData.tab)) {
        void openExternalNotificationLink(notif.actionData.tab);
        return;
      }
      onNavigateTab(notif.actionData.tab);
      return;
    }

    if (notif.actionType === "open_practice") {
      onNavigateTab("topics");
      return;
    }

    if (notif.actionType === "start_test") {
      onNavigateTab("live_tests");
      return;
    }

    if (notif.actionType === "open_full_exam") {
      onOpenFullExam?.();
      return;
    }

    if (notif.actionType === "open_session" && onStartSession) {
      const source = notif.actionData?.source || "due-today";
      onStartSession({
        title: notif.actionData?.sessionTitle || "Practice Session",
        source: source,
        questionIds: [],
      });
      return;
    }
  };

  // Format relative time with friendly mobile brevity
  const formatTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays === 1) return "Yesterday";
      return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    } catch {
      return "Recent";
    }
  };

  // Meta badge and color configuration
  const getCategoryMeta = (category: AppNotification["category"]) => {
    switch (category) {
      case "study":
        return {
          icon: Brain,
          bg: "bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light border-disha-purple/20 dark:border-disha-purple-light/30",
          tag: "Study",
        };
      case "exam":
        return {
          icon: BookOpen,
          bg: "bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/25 dark:border-amber-500/35",
          tag: "Exam",
        };
      case "achievement":
        return {
          icon: Award,
          bg: "bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
          tag: "Milestone",
        };
      case "system":
      default:
        return {
          icon: Sparkles,
          bg: "bg-slate-900/5 dark:bg-white/10 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-ink-600",
          tag: "System",
        };
    }
  };

  return (
    <div
      id="notifications-page"
      className="min-h-[100dvh] bg-disha-bg-light dark:bg-ink-900 flex flex-col transition-colors selection:bg-disha-purple selection:text-white"
    >
      {/* Toast Notification Popup */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-sm bg-slate-900 dark:bg-ink-800 text-white text-xs font-semibold px-4 py-3 rounded-[20px] shadow-xl border border-slate-700/50 dark:border-ink-600 animate-in fade-in slide-in-from-top-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 truncate">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -my-2 rounded-xl text-slate-300 hover:text-white transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Dismiss toast"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MOBILE-OPTIMIZED TOP APP BAR */}
      <header className="sticky top-0 z-30 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 pt-[env(safe-area-inset-top,0px)] transition-colors shadow-card">
        <div className="px-3.5 sm:px-5 py-2.5">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          {/* Back button with 44px touch target */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              id="notif-back-btn"
              aria-label="Back to previous screen"
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200/80 dark:hover:bg-ink-600 text-slate-900 dark:text-slate-50 flex items-center justify-center transition-transform active:scale-95 shrink-0 border border-slate-200 dark:border-ink-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
            </button>

            <div className="truncate">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 tracking-tight leading-tight truncate">
                  Notifications
                </h1>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-disha-purple text-white leading-tight shadow-sm shrink-0">
                    {unreadCount}
                  </span>
                )}
              </div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Exam alerts &amp; mock updates
              </p>
            </div>
          </div>

          {/* Action buttons with minimum 44px touch targets */}
          <div className="flex items-center gap-1 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                id="notif-mark-all-read-btn"
                title="Mark all as read"
                aria-label="Mark all as read"
                className="w-11 h-11 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-colors relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <CheckCheck className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              id="notif-refresh-btn"
              title="Refresh Notifications"
              aria-label="Refresh notifications from cloud"
              className="w-11 h-11 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple disabled:opacity-50"
            >
              <RefreshCw className={`w-5 h-5 ${isRefreshing ? "animate-spin text-disha-purple" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              id="notif-settings-btn"
              title="Notification Settings"
              aria-label="Open notification settings"
              className="w-11 h-11 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <AppIcon name="settings" size={22} />
            </button>
          </div>
        </div>

        {/* TOUCH-FRIENDLY HORIZONTAL FILTER PILLS */}
        <div className="max-w-4xl mx-auto mt-2.5">
          <div className="scroll-snap-row flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              id="notif-filter-all"
              className={`scroll-snap-item min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-ui flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                activeFilter === "all"
                  ? "bg-disha-purple text-white shadow-card ring-2 ring-disha-purple/25"
                  : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600"
              }`}
            >
              <span>All</span>
              <span className="text-xs px-1.5 py-0.2 rounded-md bg-black/10 dark:bg-white/10 font-semibold">
                {notifications.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter("unread")}
              id="notif-filter-unread"
              className={`scroll-snap-item min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-ui flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                activeFilter === "unread"
                  ? "bg-disha-purple text-white shadow-card ring-2 ring-disha-purple/25"
                  : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600"
              }`}
            >
              <span>Unread</span>
              {unreadCount > 0 ? (
                <span className="w-2 h-2 rounded-full bg-amber-400" />
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter("study")}
              id="notif-filter-study"
              className={`scroll-snap-item min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-ui flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                activeFilter === "study"
                  ? "bg-disha-purple text-white shadow-card ring-2 ring-disha-purple/25"
                  : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600"
              }`}
            >
              <AppIcon name="ai-radar" size={14} className="shrink-0" />
              <span>Study</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilter("exam")}
              id="notif-filter-exam"
              className={`scroll-snap-item min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-ui flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                activeFilter === "exam"
                  ? "bg-disha-purple text-white shadow-card ring-2 ring-disha-purple/25"
                  : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Exam</span>
            </button>
          </div>
        </div>
        </div>
      </header>

      {/* MAIN FEED: outer App.tsx owns <main> and bottom-nav clearance */}
      <div className="flex-1 px-3.5 sm:px-4 py-3 max-w-4xl mx-auto w-full space-y-3">
        {/* MOBILE UTILITY BAR */}
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1 pt-1">
          <span className="font-semibold text-xs">
            {filteredNotifications.length} {filteredNotifications.length === 1 ? "notification" : "notifications"}
          </span>
          <div className="flex items-center gap-3">
            {notifications.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleClearAll}
                  id="notif-clear-all-btn"
                  className="inline-flex items-center min-h-[44px] px-2 -my-1 text-rose-500 dark:text-rose-400 font-bold text-xs active:underline cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-md"
                >
                  Clear All
                </button>
              </>
            )}
          </div>
        </div>

        {/* NOTIFICATIONS LIST */}
        {filteredNotifications.length === 0 ? (
          <div className="text-center py-14 px-4 bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 shadow-card mt-2">
            <div className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light flex items-center justify-center mx-auto mb-3.5 border border-slate-200 dark:border-ink-600">
              <Bell className="w-8 h-8 stroke-[1.8]" />
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              No Notifications
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1.5 leading-relaxed">
              {activeFilter === "unread"
                ? "You have caught up with all notifications! You will be alerted when new updates arrive."
                : "No active notifications currently."}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              {activeFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setActiveFilter("all")}
                  className="min-h-[44px] px-4 py-2 bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 text-xs font-bold rounded-xl transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  View All
                </button>
              )}
            </div>
          </div>
        ) : (
          <motion.div
            className="space-y-3"
            initial="hidden"
            animate="show"
          >
          {filteredNotifications.map((item, idx) => {
            const meta = getCategoryMeta(item.category);
            const Icon = meta.icon;
            const externalUrl = getNotificationExternalUrl(item);
            const hasAction = Boolean(externalUrl || (item.actionType && item.actionType !== "none"));

            return (
              <motion.div
                key={item.id}
                custom={idx}
                variants={staggerItemCapped}
                whileTap={{ scale: 0.99 }}
                transition={pressSpring}
                id={`notification-card-${item.id}`}
                onClick={() => handleMarkAsRead(item.id)}
                className={`${idx >= 8 ? "cv-auto " : ""}relative rounded-[20px] p-3.5 sm:p-4 transition-colors border select-none ${
                  !item.read
                    ? "bg-white dark:bg-ink-800 border-disha-purple/35 dark:border-disha-purple-light/40 shadow-xs ring-1 ring-disha-purple/15"
                    : "bg-white dark:bg-ink-800/75 border-slate-200 dark:border-ink-600 hover:bg-white dark:hover:bg-ink-800"
                }`}
              >
                {/* Mobile Unread Indicator */}
                {!item.read && (
                  <span className="absolute top-3.5 right-3.5 w-2.5 h-2.5 rounded-full bg-disha-purple ring-4 ring-disha-purple/20" />
                )}

                <div className="flex items-start gap-3">
                  {/* Category icon */}
                  <div
                    className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${meta.bg}`}
                  >
                    <Icon className="w-5 h-5 stroke-[2]" />
                  </div>

                  {/* Body Content */}
                  <div className="flex-1 min-w-0 pr-2">
                    {/* Category tag & relative timestamp */}
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600">
                        {meta.tag}
                      </span>
                      {item.id.startsWith("direct_") && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-bold rounded-md bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light border border-disha-purple/20 dark:border-disha-purple-light/30">
                          <BadgeCheck className="w-3 h-3" />
                          Disha Admin
                        </span>
                      )}
                      <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 font-medium">
                        <Clock className="w-3 h-3" />
                        {formatTime(item.timestamp)}
                      </span>
                    </div>

                    {/* Notification Title */}
                    <h4
                      className={`text-sm leading-snug break-words ${
                        !item.read
                          ? "text-slate-900 dark:text-slate-50 font-bold"
                          : "text-slate-600 dark:text-slate-300 font-semibold"
                      }`}
                    >
                      {item.title || item.hindiTitle}
                    </h4>

                    {/* Message Body */}
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed break-words line-clamp-2 font-hindi">
                      {item.message || item.hindiMessage}
                    </p>

                    {/* Minimal Inline Action Link */}
                    {hasAction && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAction(item);
                          }}
                          className="inline-flex items-center min-h-[44px] px-1 -my-2 gap-1.5 text-xs font-bold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer group transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-md"
                        >
                          {externalUrl && <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                          <span>
                            {externalUrl
                              ? "Open Link"
                              : item.actionType === "open_session"
                              ? "Start Practice"
                              : item.actionType === "open_full_exam"
                              ? "Take Mock Test"
                              : getNotificationActionLabel(
                                  resolveNotificationActionKey(item.actionType, item.actionData)
                                )}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 44px Touch Target Delete Button */}
                  <button
                    type="button"
                    onClick={(e) => handleDeleteNotification(item.id, e)}
                    title="Delete Notification"
                    aria-label="Delete Notification"
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--disha-text-muted)] hover:text-rose-500 active:bg-rose-50 dark:active:bg-rose-950/40 active:text-rose-600 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            );
          })}
          </motion.div>
        )}
      </div>

      {/* MOBILE-FIRST BOTTOM SHEET FOR SETTINGS */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/80 md:backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-disha-bg-light dark:bg-ink-900 rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200 dark:border-ink-600 w-full sm:max-w-md max-h-[90dvh] overflow-y-auto p-5 pb-[calc(env(safe-area-inset-bottom)+5.5rem)] sm:pb-5 shadow-2xl animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-95"
          >
            {/* Mobile Sheet Drag Indicator Pill */}
            <div className="sm:hidden w-12 h-1.5 bg-slate-300 dark:bg-ink-600 rounded-full mx-auto mb-3" />

            <div className="flex items-center justify-between border-b border-slate-200 dark:border-ink-600 pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center">
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    Notification Settings
                  </h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Preferences &amp; Reminder Schedule
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center border border-slate-200 dark:border-ink-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Daily Study Reminders with 44px min row */}
              <label className="flex items-center justify-between p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 cursor-pointer active:bg-slate-50 dark:active:bg-ink-700 transition-colors">
                <div className="flex items-center gap-3 pr-2">
                  <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                      Daily Study Reminder
                    </h5>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Spaced repetition and daily goal alerts
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.studyReminders}
                  onChange={() => handleToggleSetting("studyReminders")}
                  className="w-5 h-5 accent-disha-purple rounded-md cursor-pointer shrink-0"
                />
              </label>

              {/* Time Picker Sub-row */}
              {settings.studyReminders && (
                <div className="flex items-center justify-between px-3.5 py-3 rounded-[20px] bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-50">
                    Reminder Time:
                  </span>
                  <input
                    type="time"
                    value={settings.reminderTime}
                    onChange={(e) => handleTimeChange(e.target.value)}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-xs font-semibold text-slate-900 dark:text-slate-50 focus:outline-hidden focus:ring-2 focus:ring-disha-purple"
                  />
                </div>
              )}

              {/* Exam Updates */}
              <label className="flex items-center justify-between p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 cursor-pointer active:bg-slate-50 dark:active:bg-ink-700 transition-colors">
                <div className="flex items-center gap-3 pr-2">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                      Exam &amp; Syllabus Alerts
                    </h5>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Latest syllabus updates and question bank additions
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.examUpdates}
                  onChange={() => handleToggleSetting("examUpdates")}
                  className="w-5 h-5 accent-disha-purple rounded-md cursor-pointer shrink-0"
                />
              </label>

              {/* Revision Reminders */}
              <label className="flex items-center justify-between p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 cursor-pointer">
                <div className="pr-2">
                  <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                    Revision Reminders (रिवीज़न अलर्ट)
                  </h5>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Due-today &amp; Mistake Bank revision reminders
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.revisionReminders}
                  onChange={() => handleToggleSetting("revisionReminders")}
                  className="w-5 h-5 accent-disha-purple rounded-md cursor-pointer shrink-0"
                />
              </label>

              {/* Test Notifications */}
              <label className="flex items-center justify-between p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 cursor-pointer">
                <div className="pr-2">
                  <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                    Mock Test &amp; Live Challenge Alerts
                  </h5>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Daily challenge &amp; incomplete mock test alerts
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.testNotifications}
                  onChange={() => handleToggleSetting("testNotifications")}
                  className="w-5 h-5 accent-disha-purple rounded-md cursor-pointer shrink-0"
                />
              </label>

              {/* Promotional Offers Opt-Out */}
              <label className="flex items-center justify-between p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 cursor-pointer">
                <div className="pr-2">
                  <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                    Promotional Offers &amp; Discounts
                  </h5>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    VIP coupon campaigns (essential payment alerts stay active)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.promotionalOffers}
                  onChange={() => handleToggleSetting("promotionalOffers")}
                  className="w-5 h-5 accent-disha-purple rounded-md cursor-pointer shrink-0"
                />
              </label>

              {/* Sound Enabled */}
              <label className="flex items-center justify-between p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 cursor-pointer active:bg-slate-50 dark:active:bg-ink-700 transition-colors">
                <div className="flex items-center gap-3 pr-2">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100/70 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Volume2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                      Sound Effects
                    </h5>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Play audio chime when alerts arrive
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={() => handleToggleSetting("soundEnabled")}
                  className="w-5 h-5 accent-disha-purple rounded-md cursor-pointer shrink-0"
                />
              </label>

              {/* Web Push Notifications (Service Worker / Device Alert) */}
              <div className="p-3.5 rounded-[20px] bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/25">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 pr-2">
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                        System Push Notifications
                        <span className={`text-xs px-1.5 py-0.2 rounded font-bold uppercase ${
                          pushPermission === "granted"
                            ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                            : pushPermission === "denied"
                            ? "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300"
                            : "bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300"
                        }`}>
                          {pushPermission === "granted" ? "Active" : pushPermission === "denied" ? "Blocked" : "Disabled"}
                        </span>
                      </h5>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Receive exam alerts &amp; mock test reminders when app is closed
                      </p>
                    </div>
                  </div>
                  {pushPermission !== "granted" ? (
                    <button
                      type="button"
                      onClick={handleEnablePush}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold shrink-0 transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      Enable
                    </button>
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  )}
                </div>

                {pushPermission === "granted" && (
                  <div className="mt-3 pt-2.5 border-t border-disha-purple/20 flex justify-end">
                    <button
                      type="button"
                      onClick={handleTestPush}
                      disabled={isTestingPush}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      {isTestingPush ? "Sending Test..." : "Send Test Notification"}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Save Button for Mobile Thumb Reach */}
            <div className="mt-5 pt-3 border-t border-slate-200 dark:border-ink-600">
              <button
                type="button"
                onClick={() => {
                  setShowSettingsModal(false);
                  showToast("Settings saved successfully");
                }}
                className="w-full min-h-[44px] py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold rounded-xl transition-ui duration-180 shadow-sm active:scale-[0.99] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Save &amp; Done
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={showClearConfirm}
        title="Clear Notifications"
        message="Are you sure you want to clear all notifications?"
        confirmText="Clear All"
        onConfirm={confirmClearAll}
        onClose={() => setShowClearConfirm(false)}
      />
    </div>
  );
};
