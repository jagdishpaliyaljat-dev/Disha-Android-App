import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Send,
  CheckCircle2,
  XCircle,
  Eye,
  MousePointer,
  Clock,
  RefreshCw,
  Radio,
  Smartphone,
  Mail,
  Bell,
  FileText,
  Sparkles,
  Activity,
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
import { triggerHaptic } from '../../../utils/audioFeedback';

interface NotificationDashboardTabProps {
  onNewCampaign?: () => void;
  onOpenTemplates?: () => void;
  onOpenAI?: () => void;
  onViewLogs?: () => void;
}

export const NotificationDashboardTab: React.FC<NotificationDashboardTabProps> = ({
  onNewCampaign,
  onOpenTemplates,
  onOpenAI,
  onViewLogs,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<NotificationAnalyticsSummary | null>(null);
  const [campaigns, setCampaigns] = useState<NotificationCampaign[]>([]);
  const [capabilities, setCapabilities] = useState<Record<
    NotificationChannel,
    ChannelCapabilityStatus
  > | null>(null);

  const loadData = async (cat: string) => {
    setLoading(true);
    const [ana, list, caps] = await Promise.all([
      fetchNotificationDashboardAnalytics(cat),
      fetchCampaigns(),
      fetchChannelCapabilities(),
    ]);
    setSummary(ana);
    setCampaigns(list);
    setCapabilities(caps);
    setLoading(false);
  };

  useEffect(() => {
    loadData(category);
  }, [category]);

  return (
    <div className="space-y-6">
      {/* 1. FILTER & REFRESH HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <BarChart3 className="w-4 h-4 text-disha-purple" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">श्रेणी फ़िल्टर:</span>
          {['all', 'study', 'revision', 'test', 'exam', 'membership', 'offer'].map((cat) => (
            <button
              key={cat}
              onClick={() => {
                triggerHaptic('light');
                setCategory(cat);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition-ui cursor-pointer ${
                category === cat
                  ? 'bg-disha-purple text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <button
          onClick={() => loadData(category)}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          रिफ्रेश
        </button>
      </div>

      {/* 1b. QUICK ACTIONS */}
      {(onNewCampaign || onOpenTemplates || onOpenAI || onViewLogs) && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            { label: 'New Campaign', desc: 'Compose aur bhejo', icon: Send, action: onNewCampaign, primary: true },
            { label: 'Templates', desc: 'Ready-made messages', icon: FileText, action: onOpenTemplates },
            { label: 'AI Suggest', desc: 'Smart campaign idea', icon: Sparkles, action: onOpenAI },
            { label: 'Delivery Logs', desc: 'Sent / failed / suppressed', icon: Activity, action: onViewLogs },
          ]
            .filter((a) => a.action)
            .map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.label}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    a.action?.();
                  }}
                  className={`text-left rounded-[20px] border p-3.5 cursor-pointer transition-ui active:scale-[0.98] ${
                    a.primary
                      ? 'bg-disha-purple border-disha-purple-deep text-white shadow-xs'
                      : 'bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 hover:border-disha-purple/50'
                  }`}
                >
                  <Icon className={`w-4 h-4 mb-1.5 ${a.primary ? 'text-white' : 'text-disha-purple dark:text-disha-purple-light'}`} aria-hidden="true" />
                  <span className={`block text-xs font-black ${a.primary ? 'text-white' : 'text-slate-900 dark:text-white'}`}>{a.label}</span>
                  <span className={`block text-[10px] font-medium ${a.primary ? 'text-white/80' : 'text-slate-400'}`}>{a.desc}</span>
                </button>
              );
            })}
        </div>
      )}

      {/* 2. KPI SUMMARY GRID */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>कुल भेजे गए (Sent)</span>
            <Send className="w-4 h-4 text-disha-purple" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {summary?.totalSent.toLocaleString('en-IN') || 0}
          </div>
          <div className="text-[10px] text-slate-400">
            Scheduled: {summary?.activeScheduledCount || 0} • Pending: {summary?.pendingCampaignsCount || 0}
          </div>
        </div>

        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>सफल डिलीवरी (Delivered)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {summary?.totalDelivered.toLocaleString('en-IN') || 0}
          </div>
          <div className="text-[10px] text-rose-500 font-bold">
            Failed: {summary?.totalFailed || 0}
          </div>
        </div>

        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>पढ़े गए (Read vs Unread)</span>
            <Eye className="w-4 h-4 text-disha-purple" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {summary?.totalRead.toLocaleString('en-IN') || 0}
          </div>
          <div className="text-[10px] text-slate-400">
            Unread: {summary?.totalUnread.toLocaleString('en-IN') || 0}
          </div>
        </div>

        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Click-Through Rate (CTR)</span>
            <MousePointer className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
            {summary?.ctrPercent.toFixed(1) || '0.0'}%
          </div>
          <div className="text-[10px] text-slate-400">
            Clicks: {summary?.totalClicked.toLocaleString('en-IN') || 0}
          </div>
        </div>
      </div>

      {/* 3. VERIFIED CHANNEL CAPABILITIES STATUS */}
      {capabilities && (
        <div className="p-5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
            चैनल क्षमता व कॉन्फ़िगरेशन स्थिति (Honest Channel Delivery Status)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { id: 'in_app' as NotificationChannel, name: 'In-App Inbox', icon: Bell },
              { id: 'web_push' as NotificationChannel, name: 'Web Push (PWA)', icon: Radio },
              { id: 'android_push' as NotificationChannel, name: 'Android Push (FCM)', icon: Smartphone },
              { id: 'email' as NotificationChannel, name: 'Email Channel', icon: Mail },
            ].map((ch) => {
              const cap = capabilities[ch.id];
              const stat = summary?.channelStats[ch.id];
              const Icon = ch.icon;
              return (
                <div
                  key={ch.id}
                  className={`p-3.5 rounded-[20px] border space-y-1.5 ${
                    cap.configured
                      ? 'bg-emerald-500/5 border-emerald-500/20'
                      : 'bg-slate-50 dark:bg-ink-800/40 border-slate-200 dark:border-ink-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-disha-purple" />
                      {ch.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[9px] font-black rounded-full ${
                        cap.configured
                          ? 'bg-emerald-600 text-white'
                          : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {cap.configured ? 'Ready' : 'Not Configured'}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500">{cap.label}</p>
                  <div className="text-[10px] font-mono text-slate-600 dark:text-slate-300 pt-1">
                    Sent: {stat?.sent || 0} • Deliv: {stat?.delivered || 0} • Fail: {stat?.failed || 0}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. RECENT CAMPAIGNS PERFORMANCE TABLE */}
      <div className="p-5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
          अभियान-वार डिलीवरी रिपोर्ट (Campaign Analytics)
        </h4>

        {campaigns.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            अभी कोई अभियान नहीं बनाया गया है। "Campaign Manager" टैब से नया अभियान बनाएं।
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-400 uppercase">
                  <th className="py-2.5 px-3">अभियान नाम</th>
                  <th className="py-2.5 px-3">स्थिति</th>
                  <th className="py-2.5 px-3 text-right">Sent</th>
                  <th className="py-2.5 px-3 text-right">Delivered</th>
                  <th className="py-2.5 px-3 text-right">Read</th>
                  <th className="py-2.5 px-3 text-right">Clicked</th>
                  <th className="py-2.5 px-3 text-right">CTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {campaigns.slice(0, 15).map((c) => {
                  const ctr = c.deliveredCount > 0 ? ((c.clickCount / c.deliveredCount) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                        <div>{c.name}</div>
                        <div className="text-[10px] text-slate-400">{c.hindiTitle}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{c.sentCount}</td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-600">{c.deliveredCount}</td>
                      <td className="py-3 px-3 text-right font-mono text-disha-purple">{c.readCount}</td>
                      <td className="py-3 px-3 text-right font-mono text-amber-600">{c.clickCount}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold">{ctr}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
