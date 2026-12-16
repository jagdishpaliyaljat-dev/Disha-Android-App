import React, { useState, useEffect } from 'react';
import {
  Activity,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { NotificationQueueItem } from '../../../types/smartNotifications';
import { fetchDeliveryQueueLogs } from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';

export const DeliveryMonitorTab: React.FC = () => {
  const [items, setItems] = useState<NotificationQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <Activity className="w-4 h-4 text-disha-purple" />
          <span className="text-xs font-black text-slate-900 dark:text-white mr-2">
            डिलीवरी क्यू एवं विफलता लॉग्स
          </span>
          {['ALL', 'DELIVERED', 'FAILED', 'SUPPRESSED', 'QUEUED'].map((st) => (
            <button
              key={st}
              onClick={() => {
                triggerHaptic('light');
                setStatusFilter(st);
              }}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                statusFilter === st
                  ? 'bg-disha-purple text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          onClick={loadQueue}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          रिफ्रेश
        </button>
      </div>

      <div className="p-5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">डिलीवरी लॉग्स लोड हो रहे हैं...</div>
        ) : filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            चयनित फ़िल्टर के लिए कोई डिलीवरी लॉग नहीं मिला।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-400 uppercase">
                  <th className="py-2.5 px-3">चैनल / वैरिएंट</th>
                  <th className="py-2.5 px-3">स्थिति</th>
                  <th className="py-2.5 px-3">शीर्षक / संदेश</th>
                  <th className="py-2.5 px-3">प्रयास / त्रुटि</th>
                  <th className="py-2.5 px-3 text-right">समय</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-3">
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {q.channel}
                      </span>
                      <span className="ml-1.5 px-1.5 py-0.5 text-[9px] rounded bg-purple-500/10 text-purple-600 font-black">
                        Var {q.variantKey}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 text-[9px] font-black rounded-full ${
                          q.status === 'DELIVERED'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : q.status === 'FAILED'
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-xs">
                        {q.payload?.title || 'Notification'}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono truncate max-w-xs">
                        Idemp: {q.idempotencyKey}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-[11px] font-mono">Attempts: {q.attemptCount}</span>
                      {q.errorMessage && (
                        <div className="text-[10px] text-rose-500 mt-0.5">{q.errorMessage}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-[10px] text-slate-400 font-mono">
                      {new Date(q.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
