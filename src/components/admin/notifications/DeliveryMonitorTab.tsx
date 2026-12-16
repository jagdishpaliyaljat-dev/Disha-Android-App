import React, { useState, useEffect } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { NotificationQueueItem, NotificationChannel } from '../../../types/smartNotifications';
import { fetchDeliveryQueueLogs } from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';

const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  in_app: 'App के अंदर',
  web_push: 'Browser Push',
  android_push: 'Android Push',
  email: 'Email',
};

const FILTERS = ['ALL', 'DELIVERED', 'FAILED', 'SUPPRESSED', 'QUEUED'] as const;

export const DeliveryMonitorTab: React.FC = () => {
  const [items, setItems] = useState<NotificationQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  // Failed-first: on mobile the admin mainly needs to see what did not go out.
  const [statusFilter, setStatusFilter] = useState<string>('FAILED');

  const loadQueue = async () => {
    setLoading(true);
    const list = await fetchDeliveryQueueLogs(80);
    setItems(list);
    setLoading(false);
  };

  useEffect(() => {
    loadQueue();
  }, []);

  const filtered =
    statusFilter === 'ALL'
      ? items
      : statusFilter === 'SUPPRESSED'
      ? items.filter((i) => i.status.startsWith('SUPPRESSED'))
      : items.filter((i) => i.status === statusFilter);

  return (
    <div className="space-y-3">
      <div className="p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-disha-purple" aria-hidden="true" />
            डिलीवरी लॉग्स
          </span>
          <button
            onClick={loadQueue}
            disabled={loading}
            className="min-h-[44px] px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            रिफ्रेश
          </button>
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5" role="group" aria-label="Log status filter">
          {FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              aria-pressed={statusFilter === st}
              onClick={() => {
                triggerHaptic('light');
                setStatusFilter(st);
              }}
              className={`min-h-[44px] px-3.5 rounded-xl text-[11px] font-black cursor-pointer shrink-0 ${
                statusFilter === st
                  ? 'bg-disha-purple text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="p-6 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 py-8 text-center text-xs text-slate-500">
          डिलीवरी लॉग्स लोड हो रहे हैं…
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-6 rounded-[20px] bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 py-8 text-center text-xs text-slate-500">
          इस फ़िल्टर के लिए कोई लॉग नहीं मिला।
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((q) => (
            <div
              key={q.id}
              className="p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {q.payload?.title || 'Notification'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {CHANNEL_LABELS[q.channel] || q.channel} · प्रयास: {q.attemptCount}
                  </div>
                </div>
                <span
                  className={`px-2 py-1 text-[9px] font-black rounded-full shrink-0 ${
                    q.status === 'DELIVERED'
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : q.status === 'FAILED'
                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {q.status}
                </span>
              </div>
              {q.errorMessage && <div className="text-[11px] text-rose-500">{q.errorMessage}</div>}
              <div className="text-[10px] text-slate-400">
                {new Date(q.createdAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
