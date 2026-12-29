import React, { useState, useEffect } from 'react';
import { Megaphone, X, AlertCircle } from 'lucide-react';
import { AppNotification, ActiveTab } from '../../types';
import { getNotificationExternalUrl, openExternalNotificationLink } from '../../utils/notificationsStorage';

import { resolveNotificationActionKey } from '../../utils/notificationDestinations';

interface HomeBroadcastBannerProps {
  notifications: AppNotification[];
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenTarget?: (target: string) => void;
  onOpenNotifications: () => void;
}

const DISMISSED_BROADCASTS_KEY = 'disha_dismissed_home_broadcasts_v1';
const FIRST_SEEN_BROADCASTS_KEY = 'disha_home_broadcast_first_seen_v1';
const HOME_BANNER_TTL_MS = 5 * 60 * 1000; // 5 minutes

function loadFirstSeenMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FIRST_SEEN_BROADCASTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export const HomeBroadcastBanner: React.FC<HomeBroadcastBannerProps> = ({
  notifications,
  onNavigateTab,
  onOpenTarget,
  onOpenNotifications,
}) => {
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_BROADCASTS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Find latest active broadcast notification that isn't dismissed and hasn't expired (5 min window)
  const activeBroadcast = React.useMemo(() => {
    const firstSeenMap = loadFirstSeenMap();
    return notifications.find((n) => {
      const isBroadcast = n.id.startsWith('bcast_') || (n.priority as any) === 'urgent' || n.priority === 'high';
      if (!isBroadcast || dismissedIds.includes(n.id)) return false;

      const firstSeen = firstSeenMap[n.id];
      if (typeof firstSeen === 'number' && nowMs - firstSeen >= HOME_BANNER_TTL_MS) {
        return false;
      }
      return true;
    });
  }, [notifications, dismissedIds, nowMs]);

  // Record first-seen timestamp and schedule auto-hide after 5 minutes
  useEffect(() => {
    if (!activeBroadcast) return;
    const map = loadFirstSeenMap();
    const now = Date.now();
    if (typeof map[activeBroadcast.id] !== 'number') {
      map[activeBroadcast.id] = now;
      try {
        // Keep only recent 50 entries to avoid unbounded localStorage growth
        const entries = Object.entries(map).slice(-50);
        localStorage.setItem(FIRST_SEEN_BROADCASTS_KEY, JSON.stringify(Object.fromEntries(entries)));
      } catch {}
    }
    const firstSeen = map[activeBroadcast.id];
    const remaining = Math.max(0, HOME_BANNER_TTL_MS - (now - firstSeen));
    const timer = setTimeout(() => {
      setNowMs(Date.now());
    }, remaining + 50);
    return () => clearTimeout(timer);
  }, [activeBroadcast]);

  if (!activeBroadcast) return null;

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = [...dismissedIds, activeBroadcast.id].slice(-100);
    setDismissedIds(next);
    try {
      localStorage.setItem(DISMISSED_BROADCASTS_KEY, JSON.stringify(next));
    } catch {}
  };

  const handleAction = () => {
    const externalUrl = getNotificationExternalUrl(activeBroadcast);
    if (externalUrl) {
      void openExternalNotificationLink(externalUrl);
      return;
    }
    const targetKey = resolveNotificationActionKey(
      activeBroadcast.actionType,
      activeBroadcast.actionData
    );
    if (targetKey) {
      if (onOpenTarget) {
        onOpenTarget(targetKey);
      } else if (activeBroadcast.actionData?.tab) {
        onNavigateTab(activeBroadcast.actionData.tab as ActiveTab);
      } else if (activeBroadcast.actionType === 'start_test') {
        onNavigateTab('live_tests');
      } else if (activeBroadcast.actionType === 'open_practice') {
        onNavigateTab('topics');
      }
      return;
    }
    if (activeBroadcast.actionType === 'start_test' || activeBroadcast.actionType === 'open_tab') {
      const tab = activeBroadcast.actionData?.tab || 'live_tests';
      onNavigateTab(tab as ActiveTab);
      return;
    }
    if (activeBroadcast.actionType === 'open_practice') {
      onNavigateTab('topics');
      return;
    }
    onOpenNotifications();
  };

  const isUrgent = (activeBroadcast.priority as any) === 'urgent' || activeBroadcast.priority === 'high';

  return (
    <div
      className={`relative w-full rounded-xl transition-ui shadow-sm overflow-hidden ${
        isUrgent
          ? 'bg-gradient-to-r from-rose-500/15 via-rose-500/10 to-amber-500/10 border border-rose-500/30 dark:border-rose-500/20'
          : 'bg-gradient-to-r from-disha-purple/15 via-purple-500/10 to-indigo-500/10 border border-disha-purple/30 dark:border-disha-purple/20'
      }`}
    >
      <button
        type="button"
        onClick={handleAction}
        className="w-full text-left px-3 py-2.5 pr-12 flex items-start gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-disha-purple"
      >
        <div
          className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
            isUrgent
              ? 'bg-rose-500 text-white shadow-xs shadow-rose-500/20'
              : 'bg-disha-purple text-white shadow-xs shadow-disha-purple/20'
          }`}
        >
          {isUrgent ? <AlertCircle className="w-4 h-4" /> : <Megaphone className="w-4 h-4" />}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full leading-tight ${
                isUrgent
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200'
                  : 'bg-disha-purple/15 text-disha-purple-deep dark:bg-disha-purple/30 dark:text-disha-purple-light'
              }`}
            >
              {isUrgent ? 'Urgent Notice' : 'Announcement'}
            </span>
          </div>
          <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1 leading-tight truncate">
            {activeBroadcast.title || activeBroadcast.hindiTitle}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1 leading-snug">
            {activeBroadcast.message || activeBroadcast.hindiMessage}
          </p>
        </div>
      </button>

      <button
        type="button"
        onClick={handleDismiss}
        className="absolute top-1 right-1 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
        title="Dismiss"
        aria-label="Dismiss banner"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
