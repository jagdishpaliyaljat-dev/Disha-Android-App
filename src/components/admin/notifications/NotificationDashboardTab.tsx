import React, { useState, useEffect } from 'react';
import {
  Send,
  CheckCircle2,
  Eye,
  MousePointer,
  Radio,
  Smartphone,
  Mail,
  Bell,
} from 'lucide-react';
import {
  NotificationAnalyticsSummary,
  NotificationCampaign,
  NotificationChannel,
  ChannelCapabilityStatus,
} from '../../../types/smartNotifications';
import {
  fetchNotificationDashboardAnalytics,
  fetchCampaigns,
  fetchChannelCapabilities,
} from '../../../services/notifications/smartNotificationService';

interface NotificationDashboardTabProps {
  onNewCampaign?: () => void;
  onViewLogs?: () => void;
}

const CHANNEL_ROWS: Array<{
  id: NotificationChannel;
  name: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'in_app', name: 'In-App Inbox', icon: Bell },
  { id: 'web_push', name: 'Web Push (PWA)', icon: Radio },
  { id: 'android_push', name: 'Android Push (FCM)', icon: Smartphone },
  { id: 'email', name: 'Email Channel', icon: Mail },
];

export const NotificationDashboardTab: React.FC<NotificationDashboardTabProps> = ({
  onNewCampaign,
  onViewLogs,
}) => {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<NotificationAnalyticsSummary | null>(null);
  const [campaigns, setCampaigns] = useState<NotificationCampaign[]>([]);
  const [capabilities, setCapabilities] = useState<Record<
    NotificationChannel,
    ChannelCapabilityStatus
  > | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [ana, list, caps] = await Promise.all([
        fetchNotificationDashboardAnalytics('all'),
        fetchCampaigns(),
        fetchChannelCapabilities(),
      ]);
      if (cancelled) return;
      setSummary(ana);
      setCampaigns(list);
      setCapabilities(caps);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const kpis = [
    {
      label: 'कुल भेजे गए',
      value: (summary?.totalSent || 0).toLocaleString('en-IN'),
      sub: `Scheduled: ${summary?.activeScheduledCount || 0} • Pending: ${summary?.pendingCampaignsCount || 0}`,
      icon: Send,
      valueCls: 'text-slate-900 dark:text-white',
    },
    {
      label: 'सफल डिलीवरी',
      value: (summary?.totalDelivered || 0).toLocaleString('en-IN'),
      sub: `Failed: ${summary?.totalFailed || 0}`,
      icon: CheckCircle2,
      valueCls: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'पढ़े गए',
      value: (summary?.totalRead || 0).toLocaleString('en-IN'),
      sub: `Unread: ${summary?.totalUnread || 0}`,
      icon: Eye,
      valueCls: 'text-slate-900 dark:text-white',
    },
    {
      label: 'Click-Through (CTR)',
      value: `${(summary?.ctrPercent || 0).toFixed(1)}%`,
      sub: `Clicks: ${summary?.totalClicked || 0}`,
      icon: MousePointer,
      valueCls: 'text-amber-600 dark:text-amber-400',
    },
  ];

  return (
    <div className="space-y-3">
      {/* KPI SUMMARY GRID (the single KPI location — hub strip removed) */}
      <div className="grid grid-cols-2 gap-2.5" aria-label="Notification overview">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className="p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>{k.label}</span>
                <Icon className="w-4 h-4 text-disha-purple shrink-0" aria-hidden="true" />
              </div>
              <div className={`text-xl font-black ${k.valueCls}`}>
                {loading ? '—' : k.value}
              </div>
              <div className="text-[10px] text-slate-400">{loading ? '' : k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* QUICK ACTIONS (only wired actions — Templates/AI were dead props) */}
      {(onNewCampaign || onViewLogs) && (
        <div className="grid grid-cols-2 gap-2.5">
          {onNewCampaign && (
            <button
              type="button"
              onClick={onNewCampaign}
              className="min-h-[48px] text-left rounded-[20px] border p-3.5 cursor-pointer bg-disha-purple border-disha-purple-deep text-white active:scale-[0.98] transition-ui"
            >
              <span className="flex items-center gap-1.5 text-xs font-black">
                <Send className="w-4 h-4" aria-hidden="true" /> New Campaign
              </span>
              <span className="block text-[10px] font-medium text-white/80 mt-0.5">
                Compose करके भेजें
              </span>
            </button>
          )}
          {onViewLogs && (
            <button
              type="button"
              onClick={onViewLogs}
              className="min-h-[48px] text-left rounded-[20px] border p-3.5 cursor-pointer bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 active:scale-[0.98] transition-ui"
            >
              <span className="flex items-center gap-1.5 text-xs font-black text-slate-900 dark:text-white">
                <Eye className="w-4 h-4 text-disha-purple" aria-hidden="true" /> Delivery Logs
              </span>
              <span className="block text-[10px] font-medium text-slate-400 mt-0.5">
                Sent / failed / suppressed
              </span>
            </button>
          )}
        </div>
      )}

      {/* CHANNEL STATUS — compact rows, no wide cards */}
      {capabilities && (
        <div className="p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-2">
          <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
            चैनल स्थिति (Channel Status)
          </h4>
          <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {CHANNEL_ROWS.map((ch) => {
              const cap = capabilities[ch.id];
              const stat = summary?.channelStats[ch.id];
              const Icon = ch.icon;
              return (
                <div key={ch.id} className="py-2 flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 text-disha-purple shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {ch.name}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {cap.label} · Sent {stat?.sent || 0} · Deliv: {stat?.delivered || 0} · Fail:{' '}
                      {stat?.failed || 0}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-1 text-[9px] font-black rounded-full shrink-0 ${
                      cap.configured
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {cap.configured ? 'Ready' : 'Not Configured'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* RECENT CAMPAIGNS — cards instead of a wide table */}
      <div className="p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-2.5">
        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
          अभियान प्रदर्शन (Campaign Analytics)
        </h4>

        {loading ? (
          <p className="text-xs text-slate-500 py-4 text-center">लोड हो रहा है…</p>
        ) : campaigns.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            अभी कोई अभियान नहीं बनाया गया है। "Campaigns" टैब से नया अभियान बनाएं।
          </p>
        ) : (
          campaigns.slice(0, 15).map((c) => {
            const ctr = c.deliveredCount > 0 ? ((c.clickCount / c.deliveredCount) * 100).toFixed(1) : '0.0';
            return (
              <div
                key={c.id}
                className="border border-slate-100 dark:border-slate-700/60 rounded-2xl p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {c.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{c.hindiTitle}</div>
                  </div>
                  <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light shrink-0">
                    {c.status}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1 text-center">
                  {[
                    { label: 'Sent', value: c.sentCount },
                    { label: 'Delivered', value: c.deliveredCount },
                    { label: 'Read', value: c.readCount },
                    { label: 'Clicked', value: c.clickCount },
                    { label: 'CTR', value: `${ctr}%` },
                  ].map((s) => (
                    <div key={s.label} className="min-w-0">
                      <div className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 truncate">
                        {s.value}
                      </div>
                      <div className="text-[9px] font-bold uppercase text-slate-400 truncate">
                        {s.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
