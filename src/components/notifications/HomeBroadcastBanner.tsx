import React, { useState, useEffect } from 'react';
import { Megaphone, X, AlertCircle } from 'lucide-react';
import { AppNotification, ActiveTab } from '../../types';
import { openExternalNotificationLink } from '../../utils/notificationsStorage';

interface HomeBroadcastBannerProps {
  notifications: AppNotification[];
  onNavigateTab: (tab: ActiveTab) => void;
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
    if (activeBroadcast.actionType === 'open_link' && activeBroadcast.actionData?.url) {
      openExternalNotificationLink(activeBroadcast.actionData.url);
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
      onClick={handleAction}
      className={`relative w-full rounded-xl px-3 py-2.5 transition-ui cursor-pointer shadow-sm overflow-hidden ${
        isUrgent
          ? 'bg-gradient-to-r from-rose-500/15 via-rose-500/10 to-amber-500/10 border border-rose-500/30 dark:border-rose-500/20'
          : 'bg-gradient-to-r from-disha-purple/15 via-purple-500/10 to-indigo-500/10 border border-disha-purple/30 dark:border-disha-purple/20'
      }`}
    >
      <div className="flex items-start gap-2">
        <div
          className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
            isUrgent
              ? 'bg-rose-500 text-white shadow-xs shadow-rose-500/20'
              : 'bg-disha-purple text-white shadow-xs shadow-disha-purple/20'
          }`}
        >
          {isUrgent ? <AlertCircle className="w-3.5 h-3.5" /> : <Megaphone className="w-3.5 h-3.5" />}
        </div>

        <div className="flex-1 min-w-0 pr-5">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0 rounded-full leading-snug ${
                isUrgent
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                  : 'bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light'
              }`}
            >
              {isUrgent ? 'ज़रूरी सूचना • Urgent' : 'घोषणा • Broadcast'}
            </span>
          </div>
          <h4 className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5 leading-tight truncate">
            {activeBroadcast.title || activeBroadcast.hindiTitle}
          </h4>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1 leading-snug">
            {activeBroadcast.message || activeBroadcast.hindiMessage}
          </p>
        </div>

        <button
          onClick={handleDismiss}
          className="absolute top-2 right-2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          title="Dismiss"
          aria-label="Dismiss banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
