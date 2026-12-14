import React, { useState, useEffect } from 'react';
import {
  Users,
  Filter,
  Sparkles,
  RefreshCw,
  Send,
  Database,
} from 'lucide-react';
import {
  StudentSegmentType,
  SegmentEstimateResult,
  NotificationCampaign,
} from '../../../types/smartNotifications';
import { estimateSegmentAudience } from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface StudentSegmentationTabProps {
  onCreateCampaignWithSegment: (draft: Partial<NotificationCampaign>) => void;
}

const SEGMENTS: Array<{ id: StudentSegmentType; label: string; desc: string }> = [
  { id: 'all', label: 'सभी पंजीकृत छात्र', desc: 'All registered student accounts' },
  { id: 'new_users', label: 'नए छात्र (< 7 दिन)', desc: 'Recently joined within 7 days' },
  { id: 'active_users', label: 'सक्रिय छात्र (Active 3d)', desc: 'Practiced or logged in recently' },
  { id: 'inactive_users', label: 'निष्क्रिय छात्र (Inactive)', desc: 'Have not opened app for N days' },
  { id: 'free_users', label: 'फ्री छात्र (Free Plan)', desc: 'Eligible for upgrade & value alerts' },
  { id: 'premium_users', label: 'सक्रिय VIP सदस्य', desc: 'Active paid subscribers' },
  { id: 'expiring_premium', label: 'समाप्त होने वाले VIP (< 5d)', desc: 'VIP expiring within next 5 days' },
  { id: 'expired_premium', label: 'एक्सपायर्ड VIP सदस्य', desc: 'Membership already expired' },
];

export const StudentSegmentationTab: React.FC<StudentSegmentationTabProps> = ({
  onCreateCampaignWithSegment,
}) => {
  const [segmentType, setSegmentType] = useState<StudentSegmentType>('all');
  const [targetExam, setTargetExam] = useState('all');
  const [inactiveDays, setInactiveDays] = useState(7);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SegmentEstimateResult | null>(null);

  const runEstimate = async () => {
    setLoading(true);
    const res = await estimateSegmentAudience({ segmentType, targetExam, inactiveDays });
    setResult(res);
    setLoading(false);
  };

  useEffect(() => {
    runEstimate();
  }, [segmentType, targetExam, inactiveDays]);

  return (
    <div className="space-y-6">
      {/* 1. LIVE AUDIENCE ESTIMATE BANNER */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-disha-purple/10 to-emerald-500/10 border border-disha-purple/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-3.5 rounded-[20px] bg-disha-purple text-white shadow-md">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {loading ? 'गणना हो रही है...' : `${result?.estimatedCount ?? 0} वास्तविक छात्र`}
              </h3>
              <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center gap-1">
                <Database className="w-3 h-3" />
                {result?.source === 'supabase_rpc' ? 'Live Supabase Query' : 'Local Mode'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              चयनित सेगमेंट के अंतर्गत वास्तविक `profiles` डेटा से प्राप्त सटीक छात्र संख्या।
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={runEstimate}
            disabled={loading}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => {
              triggerHaptic('medium');
              onCreateCampaignWithSegment({
                name: `Segment Campaign: ${segmentType}`,
                targetSegment: { segmentType, targetExam, inactiveDays },
                estimatedAudience: result?.estimatedCount || 0,
              });
            }}
            className="px-4 py-2.5 rounded-xl text-xs font-black bg-disha-purple hover:bg-disha-purple text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            इस सेगमेंट पर अभियान बनाएं
          </button>
        </div>
      </div>

      {/* 2. SEGMENT CARDS GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {SEGMENTS.map((seg) => (
          <button
            key={seg.id}
            onClick={() => {
              triggerHaptic('light');
              setSegmentType(seg.id);
            }}
            className={`p-4 rounded-[20px] border text-left transition-[border-color,background-color,box-shadow,transform] cursor-pointer ${
              segmentType === seg.id
                ? 'bg-disha-purple/10 border-disha-purple shadow-xs'
                : 'bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 hover:border-slate-300'
            }`}
          >
            <div className="text-xs font-black text-slate-900 dark:text-white">{seg.label}</div>
            <p className="text-[10px] text-slate-500 mt-1">{seg.desc}</p>
          </button>
        ))}
      </div>

      {/* 3. ADDITIONAL COMBINATION FILTERS */}
      <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-black text-slate-700 dark:text-slate-200 block mb-1.5 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-disha-purple" />
            लक्ष्य परीक्षा फ़िल्टर (Target Exam)
          </label>
          <select
            value={targetExam}
            onChange={(e) => setTargetExam(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="all">सभी परीक्षाएं (All Rajasthan Exams)</option>
            <option value="RAS">RPSC RAS</option>
            <option value="CET">Rajasthan CET</option>
            <option value="REET">REET / Teacher</option>
            <option value="Patwar">Patwar / VDO</option>
            <option value="Police">Rajasthan Police</option>
          </select>
        </div>

        <div>
          <label className="text-xs font-black text-slate-700 dark:text-slate-200 block mb-1.5">
            निष्क्रियता अवधि (Inactive Days Threshold): {inactiveDays} दिन
          </label>
          <input
            type="range"
            min="2"
            max="30"
            value={inactiveDays}
            onChange={(e) => setInactiveDays(Number(e.target.value))}
            disabled={segmentType !== 'inactive_users'}
            className="w-full accent-disha-purple disabled:opacity-40"
          />
        </div>
      </div>
    </div>
  );
};
