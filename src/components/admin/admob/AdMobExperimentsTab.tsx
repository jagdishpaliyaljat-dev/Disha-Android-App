import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Plus,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Users,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import {
  AdMobExperiment,
  AdminAdMobRole,
  ExperimentType,
} from '../../../types/admob';
import {
  fetchAdMobExperiments,
  saveAdMobExperiment,
  approveExperimentWinner,
  rollbackExperiment,
} from '../../../services/payment/adOptimizationService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface AdMobExperimentsTabProps {
  adminEmail?: string;
  adminRole?: AdminAdMobRole;
  readOnly?: boolean;
  onConfigPromoted?: () => void;
}

export const AdMobExperimentsTab: React.FC<AdMobExperimentsTabProps> = ({
  adminEmail = 'admin',
  adminRole = 'super_admin',
  readOnly = false,
  onConfigPromoted,
}) => {
  const [experiments, setExperiments] = useState<AdMobExperiment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreator, setShowCreator] = useState(false);

  // New Experiment form state
  const [name, setName] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [expType, setExpType] = useState<ExperimentType>('frequency');
  const [segment, setSegment] = useState('free_users_all');
  const [splitPct, setSplitPct] = useState(50);
  const [variantALabel, setVariantALabel] = useState('Control (180s Cooldown)');
  const [variantBLabel, setVariantBLabel] = useState('Challenger (150s Cooldown)');
  const [variantBInterval, setVariantBInterval] = useState(150);

  const loadData = async () => {
    setLoading(true);
    const list = await fetchAdMobExperiments();
    setExperiments(list);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!name.trim() || !hypothesis.trim()) {
      triggerAdminToast('प्रयोग का नाम और परिकल्पना (Hypothesis) भरें', 'warning');
      return;
    }
    triggerHaptic('medium');

    const variantBConfig =
      expType === 'frequency'
        ? { frequencyControl: { minInterstitialIntervalSeconds: variantBInterval } }
        : expType === 'placement'
        ? { screenPlacements: { chapters: { enabled: true, native: true, banner: true } } }
        : { formats: { native: { enabled: true, feedInterval: 5 } } };

    const res = await saveAdMobExperiment(
      {
        name: name.trim(),
        hypothesis: hypothesis.trim(),
        experimentType: expType,
        targetSegment: segment,
        trafficSplitPercent: splitPct,
        variantALabel,
        variantBLabel,
        variantAConfig: {},
        variantBConfig,
      },
      adminEmail,
      adminRole
    );

    if (res.success) {
      triggerAdminToast('नया A/B प्रयोग सफलतापूर्वक शुरू किया गया!', 'success');
      setShowCreator(false);
      setName('');
      setHypothesis('');
      loadData();
    } else {
      triggerAdminToast(res.error || 'प्रयोग शुरू करने में विफल', 'error');
    }
  };

  const handlePromote = async (expId: string, winner: 'A' | 'B') => {
    if (readOnly) return;
    triggerHaptic('medium');
    const res = await approveExperimentWinner(expId, winner, adminEmail, adminRole);
    if (res.success) {
      triggerAdminToast(`Variant ${winner} को लाइव कॉन्फ़िगरेशन में लागू किया गया!`, 'success');
      loadData();
      if (onConfigPromoted) onConfigPromoted();
    } else {
      triggerAdminToast(res.error || 'Winner promotion failed', 'error');
    }
  };

  const handleRollback = async (expId: string) => {
    if (readOnly) return;
    triggerHaptic('medium');
    const res = await rollbackExperiment(expId, adminEmail, adminRole);
    if (res.success) {
      triggerAdminToast('प्रयोग रोलबैक (Rolled Back) कर दिया गया', 'info');
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. POLICY & HEADER BANNER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-500/20">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-[20px] bg-indigo-600 text-white shrink-0">
            <FlaskConical className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              Ad Performance A/B Experiments
              <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                Policy Compliant
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              प्लेसमेंट, फ्रीक्वेंसी और फॉर्मेट का सुरक्षित A/B परीक्षण करें और छात्र ड्रॉप-ऑफ की निगरानी करें।
            </p>
          </div>
        </div>

        {!readOnly && (
          <button
            onClick={() => setShowCreator(!showCreator)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#7045D8] hover:bg-[#5E35C5] text-white flex items-center gap-1.5 shadow-md shadow-[#7045D8]/20 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            {showCreator ? 'फॉर्म बंद करें' : 'नया A/B प्रयोग'}
          </button>
        )}
      </div>

      {/* 2. CREATE EXPERIMENT FORM */}
      {showCreator && !readOnly && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-[#7045D8]/30 shadow-md space-y-4"
        >
          <h4 className="text-xs font-black text-[#7045D8] dark:text-[#A78BFA] uppercase tracking-wider">
            नया A/B प्रयोग कॉन्फ़िगरेशन
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">प्रयोग का नाम</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="उदा. Test Result Interstitial Interval 150s vs 180s"
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">प्रकार (Experiment Type)</label>
              <select
                value={expType}
                onChange={(e) => setExpType(e.target.value as ExperimentType)}
                className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="frequency">Frequency A/B Testing</option>
                <option value="placement">Placement A/B Testing</option>
                <option value="format">Ad Format Comparison</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="text-[11px] font-bold text-slate-500 block mb-1">परिकल्पना (Hypothesis)</label>
              <input
                type="text"
                required
                value={hypothesis}
                onChange={(e) => setHypothesis(e.target.value)}
                placeholder="उदा. 150s अंतराल से छात्र ड्रॉप-ऑफ बढ़ाए बिना eCPM में 12% सुधार होगा।"
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">Variant A (Control Label)</label>
              <input
                type="text"
                value={variantALabel}
                onChange={(e) => setVariantALabel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">Variant B (Challenger Label)</label>
              <input
                type="text"
                value={variantBLabel}
                onChange={(e) => setVariantBLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">
                ट्रैफ़िक विभाजन (% Variant B): {splitPct}%
              </label>
              <input
                type="range"
                min="10"
                max="90"
                step="10"
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                className="w-full accent-[#7045D8]"
              />
            </div>

            {expType === 'frequency' && (
              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  Variant B Interstitial Cooldown (Seconds)
                </label>
                <input
                  type="number"
                  min="90"
                  max="600"
                  value={variantBInterval}
                  onChange={(e) => setVariantBInterval(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
            >
              रद्द करें
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-black bg-[#7045D8] text-white hover:bg-[#5E35C5] cursor-pointer"
            >
              प्रयोग शुरू करें (Launch A/B Test)
            </button>
          </div>
        </form>
      )}

      {/* 3. EXPERIMENTS LIST */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">लोड हो रहा है...</div>
      ) : experiments.length === 0 ? (
        <div className="p-8 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-center space-y-2">
          <FlaskConical className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-black text-slate-700 dark:text-slate-300">
            कोई सक्रिय या ऐतिहासिक A/B प्रयोग नहीं मिला
          </p>
          <p className="text-xs text-slate-500">
            विज्ञापन राजस्व व छात्र अनुभव तुलना हेतु नया A/B प्रयोग शुरू करें।
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {experiments.map((exp) => (
            <div
              key={exp.id}
              className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      {exp.name}
                    </h4>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-black rounded-full ${
                        exp.status === 'RUNNING'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : exp.status === 'COMPLETED'
                          ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                          : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {exp.status}
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 dark:bg-slate-800 text-slate-500 uppercase">
                      {exp.experimentType}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{exp.hypothesis}</p>
                </div>

                {!readOnly && exp.status === 'RUNNING' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handlePromote(exp.id, 'A')}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500/10 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Keep Control (A)
                    </button>
                    <button
                      onClick={() => handlePromote(exp.id, 'B')}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Variant B
                    </button>
                    <button
                      onClick={() => handleRollback(exp.id)}
                      className="p-1.5 rounded-xl border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      title="Rollback Experiment"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* A vs B Metrics Comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-[20px] bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/60 space-y-1">
                  <div className="flex items-center justify-between text-xs font-black text-slate-700 dark:text-slate-200">
                    <span>Variant A: {exp.variantALabel}</span>
                    <span className="text-[10px] text-slate-400">{100 - exp.trafficSplitPercent}% Traffic</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 pt-1">
                    <span>Impr: {exp.variantAImpressions}</span>
                    <span>Rev: ₹{exp.variantARevenueInr.toFixed(2)}</span>
                    <span>Drop-off: {exp.studentDropoffA}%</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-[20px] bg-[#7045D8]/5 border border-[#7045D8]/20 space-y-1">
                  <div className="flex items-center justify-between text-xs font-black text-[#7045D8] dark:text-[#A78BFA]">
                    <span>Variant B: {exp.variantBLabel}</span>
                    <span className="text-[10px]">{exp.trafficSplitPercent}% Traffic</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                    <span>Impr: {exp.variantBImpressions}</span>
                    <span>Rev: ₹{exp.variantBRevenueInr.toFixed(2)}</span>
                    <span>Drop-off: {exp.studentDropoffB}%</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
