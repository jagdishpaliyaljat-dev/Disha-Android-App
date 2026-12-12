import React, { useState, useEffect } from 'react';
import { Users, RefreshCw, Bell, ShieldCheck, Eye } from 'lucide-react';
import { CrmAdminRole, CrmSegmentSummary } from '../../../types/studentCrm';
import { computeCrmSegments, triggerCrmEngagementReminder } from '../../../services/admin/studentCrmService';
import { triggerAdminToast } from '../../../utils/adminToast';

interface Props {
  role: CrmAdminRole;
  onSelectStudent: (studentId: string) => void;
}

export const SegmentsAutomationTab: React.FC<Props> = ({ role, onSelectStudent }) => {
  const [segments, setSegments] = useState<CrmSegmentSummary[]>([]);
  const [examFilter, setExamFilter] = useState('RPSC RAS');
  const [loading, setLoading] = useState(true);
  const [selectedSegKey, setSelectedSegKey] = useState<string>('new_students');

  // Engagement Trigger Composer
  const [triggerType, setTriggerType] = useState<
    'inactive_reminder' | 'expiry_reminder' | 'failed_payment_alert' | 'daily_practice_reminder' | 'weekly_summary' | 'unresolved_ticket'
  >('inactive_reminder');
  const [title, setTitle] = useState('अपनी तैयारी की लय वापस पाएं!');
  const [message, setMessage] = useState('आज 20 महत्वपूर्ण PYQ प्रश्न हल करके अपनी रैंक मजबूत करें।');
  const [dispatching, setDispatching] = useState(false);

  const loadSegments = async () => {
    setLoading(true);
    try {
      const list = await computeCrmSegments(examFilter, role);
      setSegments(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSegments();
  }, [examFilter, role]);

  const activeSeg = segments.find((s) => s.key === selectedSegKey) || segments[0];

  const handleDispatchSample = async () => {
    if (!activeSeg || activeSeg.sampleStudents.length === 0) {
      triggerAdminToast('No students matched in this segment right now.', 'info');
      return;
    }
    setDispatching(true);
    let sent = 0;
    let suppressed = 0;
    for (const st of activeSeg.sampleStudents.slice(0, 5)) {
      const res = await triggerCrmEngagementReminder({
        studentId: st.id,
        studentEmail: st.email.includes('*') ? undefined : st.email,
        triggerType,
        title,
        message,
      });
      if (res.delivered) sent++;
      else suppressed++;
    }
    setDispatching(false);
    triggerAdminToast(
      `Automation Run: ${sent} sent cleanly, ${suppressed} suppressed by quiet hours / opt-out / cap.`,
      'info'
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-[#7045D8]" /> Live Student Segmentation (10 Cohorts)
          </h3>
          <p className="text-[11px] text-slate-500">Computed directly from Supabase profiles, streaks, subscriptions &amp; payment orders.</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
          >
            <option value="RPSC RAS">RPSC RAS Cohort</option>
            <option value="CET">CET Cohort</option>
            <option value="REET">REET Cohort</option>
            <option value="Patwar">Patwar Cohort</option>
            <option value="Police SI">Police SI Cohort</option>
          </select>
          <button
            type="button"
            onClick={loadSegments}
            className="p-2 rounded-xl border border-slate-200 dark:border-[#31275E] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Segment Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {segments.map((seg) => (
          <button
            key={seg.key}
            type="button"
            onClick={() => setSelectedSegKey(seg.key)}
            className={`text-left p-4 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer ${
              selectedSegKey === seg.key
                ? 'bg-[#7045D8]/10 border-[#7045D8]'
                : 'bg-white dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E]'
            }`}
          >
            <p className="text-[11px] font-black text-slate-900 dark:text-white">{seg.label}</p>
            <p className="text-2xl font-black text-[#7045D8] mt-1 tabular-nums">{seg.count}</p>
            <p className="text-[10px] text-slate-500 mt-1 line-clamp-2">{seg.description}</p>
          </button>
        ))}
      </div>

      {/* Segment Sample + Engagement Trigger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-3">
          <h4 className="text-xs font-black uppercase text-slate-500">
            Matched Aspirants Preview — {activeSeg?.label || ''}
          </h4>
          {!activeSeg || activeSeg.sampleStudents.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No matching students currently in this cohort.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {activeSeg.sampleStudents.map((st) => (
                <div
                  key={st.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold">{st.displayName}</p>
                    <p className="text-[10px] text-slate-500">{st.targetExam} • Streak {st.streakDays}d</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectStudent(st.id)}
                    className="px-2.5 py-1 rounded-lg bg-[#7045D8]/10 text-[#7045D8] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase text-slate-500 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#7045D8]" /> Engagement Automation Trigger
            </h4>
            <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Quiet Hours &amp; Opt-Out Guarded
            </span>
          </div>

          <select
            value={triggerType}
            onChange={(e) => setTriggerType(e.target.value as any)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
          >
            <option value="inactive_reminder">Inactive Student Reminder</option>
            <option value="expiry_reminder">Premium Expiry Reminder</option>
            <option value="failed_payment_alert">Failed Payment Recovery Alert</option>
            <option value="daily_practice_reminder">Daily Practice Reminder</option>
            <option value="weekly_summary">Weekly Performance Summary</option>
            <option value="unresolved_ticket">Unresolved Support Ticket Follow-up</option>
          </select>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Notification Title"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
          />
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Notification Message"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />

          <button
            type="button"
            disabled={dispatching}
            onClick={handleDispatchSample}
            className="w-full py-2.5 rounded-xl bg-[#7045D8] text-white text-xs font-black cursor-pointer disabled:opacity-50"
          >
            {dispatching ? 'Dispatching...' : `Trigger Engagement Batch (${activeSeg?.label || 'Segment'})`}
          </button>
        </div>
      </div>
    </div>
  );
};
