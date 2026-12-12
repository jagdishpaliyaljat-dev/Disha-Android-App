import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Activity,
  Cpu,
  Users,
  BarChart3,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import {
  AdMobConfig,
  AdMobAdvancedAnalyticsSummary,
} from '../../../types/admob';
import { fetchAdvancedAdOptimizationAnalytics } from '../../../services/payment/adOptimizationService';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface AdMobOptimizationSuiteTabProps {
  config: AdMobConfig;
  onChange: (updated: AdMobConfig) => void;
  readOnly?: boolean;
}

export const AdMobOptimizationSuiteTab: React.FC<AdMobOptimizationSuiteTabProps> = ({
  config,
  onChange,
  readOnly = false,
}) => {
  const [periodDays, setPeriodDays] = useState<number>(7);
  const [loading, setLoading] = useState<boolean>(true);
  const [intel, setIntel] = useState<AdMobAdvancedAnalyticsSummary | null>(null);

  const loadIntel = async (days: number) => {
    setLoading(true);
    try {
      const res = await fetchAdvancedAdOptimizationAnalytics(days);
      setIntel(res);
    } catch {
      // handled in service
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIntel(periodDays);
  }, [periodDays]);

  const handleToggleGuardrail = (field: 'activityBasedThrottling' | 'suppressOnCheckout') => {
    if (readOnly) return;
    triggerHaptic('light');
    onChange({
      ...config,
      frequencyControl: {
        ...config.frequencyControl,
        [field]: !(config.frequencyControl?.[field] ?? true),
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. PERIOD SELECTOR BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#7045D8]" />
            राजस्व अनुकूलन एवं टेलीमेट्री विश्लेषण (Revenue Optimization Engine)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            प्लेसमेंट-वाइज eCPM, Fill Rate, Request Failure विश्लेषण और अनुमानित रेवेन्यू फॉरकास्ट।
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {[
              { days: 1, label: 'दैनिक (1D)' },
              { days: 7, label: 'साप्ताहिक (7D)' },
              { days: 30, label: 'मासिक (30D)' },
            ].map((p) => (
              <button
                key={p.days}
                onClick={() => {
                  triggerHaptic('light');
                  setPeriodDays(p.days);
                }}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  periodDays === p.days
                    ? 'bg-white dark:bg-[#251D4A] text-[#7045D8] dark:text-[#A78BFA] shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => loadIntel(periodDays)}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. FORECAST, ARPU & FREE/VIP SPLIT CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Estimated Revenue Forecast */}
        <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-500/10 to-teal-500/5 border border-emerald-500/20 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-emerald-700 dark:text-emerald-300">
              रेवेन्यू फॉरकास्ट (Estimated Only)
            </span>
            <span
              className={`px-2 py-0.5 text-[10px] font-black rounded-full inline-flex items-center gap-0.5 ${
                (intel?.forecast.growthTrendPercent ?? 0) >= 0
                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-500/20 text-rose-800 dark:text-rose-200'
              }`}
            >
              {(intel?.forecast.growthTrendPercent ?? 0) >= 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : (
                <ArrowDownRight className="w-3 h-3" />
              )}
              {Math.abs(intel?.forecast.growthTrendPercent ?? 0).toFixed(1)}%
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <div className="text-[10px] text-slate-500 font-bold">अगले 7 दिन (अनुमानित)</div>
              <div className="text-lg font-black text-slate-900 dark:text-white">
                ₹{intel?.forecast.next7DaysEstimatedInr.toFixed(0) || '0'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 font-bold">अगले 30 दिन (अनुमानित)</div>
              <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                ₹{intel?.forecast.next30DaysEstimatedInr.toFixed(0) || '0'}
              </div>
            </div>
          </div>
          <p className="text-[10px] text-slate-500 italic">
            * {intel?.forecast.methodologyLabel || 'Moving average estimate'}
          </p>
        </div>

        {/* Free vs Premium Distribution & Ad ARPU */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-slate-500">
              Free बनाम VIP छात्र अनुपात
            </span>
            <Users className="w-4 h-4 text-purple-500" />
          </div>

          <div className="flex items-baseline justify-between pt-1">
            <div>
              <div className="text-lg font-black text-slate-900 dark:text-white">
                {intel?.userDistribution.freeRatioPercent.toFixed(1) || '87.0'}% Free
              </div>
              <div className="text-[10px] text-slate-500">
                {intel?.userDistribution.activeFreeUsers || 0} Free / {intel?.userDistribution.activePremiumUsers || 0} VIP
              </div>
            </div>
            <div className="text-right">
              <div className="text-sm font-black text-[#7045D8] dark:text-[#A78BFA]">
                ₹{intel?.userDistribution.estimatedArpuFreeInr.toFixed(2) || '0.00'}
              </div>
              <div className="text-[10px] text-slate-500">Ad ARPU / Free छात्र</div>
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div
              className="bg-[#7045D8] h-full"
              style={{ width: `${intel?.userDistribution.freeRatioPercent || 87}%` }}
            />
            <div className="bg-amber-400 h-full flex-1" />
          </div>
        </div>

        {/* Fill Rate & Latency Health */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-slate-500">
              SDK Fill Rate & Load Speed
            </span>
            <Activity className="w-4 h-4 text-blue-500" />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60">
              <div className="text-[10px] text-slate-500">Fill Rate</div>
              <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                {intel?.telemetryTotals.fillRatePercent.toFixed(1) || '96.0'}%
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60">
              <div className="text-[10px] text-slate-500">Show Rate</div>
              <div className="text-sm font-black text-blue-600 dark:text-blue-400">
                {intel?.telemetryTotals.showRatePercent.toFixed(1) || '94.0'}%
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60">
              <div className="text-[10px] text-slate-500">Avg Load</div>
              <div className="text-sm font-black text-slate-800 dark:text-slate-200">
                {intel?.telemetryTotals.avgLatencyMs || 420}ms
              </div>
            </div>
          </div>
          <div className="text-[10px] text-slate-500 flex justify-between pt-0.5">
            <span>No-Fill: {intel?.telemetryTotals.failedNoFill || 0}</span>
            <span>Network: {intel?.telemetryTotals.failedNetwork || 0}</span>
            <span>Timeout: {intel?.telemetryTotals.failedTimeout || 0}</span>
          </div>
        </div>
      </div>

      {/* 3. PLACEMENT-WISE PERFORMANCE COMPARISON */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#7045D8]" />
          स्क्रीन प्लेसमेंट प्रदर्शन तुलना (Placement Revenue Comparison)
        </h4>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-400 uppercase">
                <th className="py-2.5 px-3">प्लेसमेंट स्क्रीन</th>
                <th className="py-2.5 px-3 text-right">इंप्रेशन</th>
                <th className="py-2.5 px-3 text-right">क्लिक्स</th>
                <th className="py-2.5 px-3 text-right">Fill Rate</th>
                <th className="py-2.5 px-3 text-right">Show Rate</th>
                <th className="py-2.5 px-3 text-right">eCPM (₹)</th>
                <th className="py-2.5 px-3 text-right">अनुमानित कमाई (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {intel?.placementBreakdown.map((p) => (
                <tr key={p.screenId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-3 font-bold text-slate-900 dark:text-white capitalize">
                    {p.screenId.replace('_', ' ')}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600 dark:text-slate-300">
                    {p.impressions.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600 dark:text-slate-300">
                    {p.clicks}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                    {p.fillRatePercent.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-blue-600 dark:text-blue-400">
                    {p.showRatePercent.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                    ₹{p.ecpmInr.toFixed(1)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-black text-emerald-600 dark:text-emerald-400">
                    ₹{p.revenueInr.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. SMART STUDENT EXPERIENCE GUARDRAILS */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          स्मार्ट छात्र अनुभव सुरक्षा नियम (Smart Guardrails)
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-[20px] bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black text-slate-900 dark:text-white">
                Activity-Based Ad Throttling
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                लगातार उच्च स्ट्रीक वाले सक्रिय छात्रों के लिए विज्ञापन आवृत्ति स्वतः कम रखें।
              </p>
            </div>
            <button
              disabled={readOnly}
              onClick={() => handleToggleGuardrail('activityBasedThrottling')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer shrink-0 ${
                config.frequencyControl?.activityBasedThrottling !== false
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
              }`}
            >
              {config.frequencyControl?.activityBasedThrottling !== false ? 'सक्रिय (ON)' : 'बंद'}
            </button>
          </div>

          <div className="p-4 rounded-[20px] bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black text-slate-900 dark:text-white">
                Checkout & Payment Suppression
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                पेवॉल और Cashfree पेमेंट स्क्रीन पर सभी विज्ञापन 100% बंद रखें।
              </p>
            </div>
            <button
              disabled={readOnly}
              onClick={() => handleToggleGuardrail('suppressOnCheckout')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer shrink-0 ${
                config.frequencyControl?.suppressOnCheckout !== false
                  ? 'bg-emerald-600 text-white'
                  : 'bg-rose-600 text-white'
              }`}
            >
              {config.frequencyControl?.suppressOnCheckout !== false ? 'सुरक्षित (ON)' : 'असुरक्षित (OFF)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
