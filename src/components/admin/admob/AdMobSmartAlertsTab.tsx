import React, { useState, useEffect } from 'react';
import {
  BellRing,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  Check,
  ShieldCheck,
} from 'lucide-react';
import {
  AdMobConfig,
  AdMobSmartAlert,
  SmartAlertStatus,
} from '../../../types/admob';
import {
  evaluateAndFetchSmartAlerts,
  updateSmartAlertStatus,
} from '../../../services/payment/adOptimizationService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface AdMobSmartAlertsTabProps {
  config: AdMobConfig;
  adminEmail?: string;
  readOnly?: boolean;
}

export const AdMobSmartAlertsTab: React.FC<AdMobSmartAlertsTabProps> = ({
  config,
  adminEmail = 'admin',
  readOnly = false,
}) => {
  const [alerts, setAlerts] = useState<AdMobSmartAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const scanAlerts = async () => {
    setLoading(true);
    const list = await evaluateAndFetchSmartAlerts(config);
    setAlerts(list);
    setLoading(false);
  };

  useEffect(() => {
    scanAlerts();
  }, [config]);

  const handleStatusChange = async (id: string, status: SmartAlertStatus) => {
    if (readOnly) return;
    triggerHaptic('light');
    await updateSmartAlertStatus(id, status, adminEmail);
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status, acknowledgedBy: adminEmail } : a))
    );
    triggerAdminToast(`अलर्ट स्थिति अपडेट की गई: ${status}`, 'info');
  };

  const openAlertsCount = alerts.filter((a) => a.status === 'OPEN').length;

  return (
    <div className="space-y-6">
      {/* 1. HEADER & RESCAN BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div className="flex items-center gap-3">
          <div
            className={`p-3 rounded-[20px] text-white ${
              openAlertsCount > 0 ? 'bg-rose-600 shadow-md shadow-rose-600/20' : 'bg-emerald-600'
            }`}
          >
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              स्मार्ट विज्ञापन अलर्ट सेंटिनल (Smart Ad Alerts)
              {openAlertsCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-rose-500 text-white">
                  {openAlertsCount} सक्रिय चेतावनी
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              कमाई में गिरावट, eCPM में कमी, कम Fill Rate, Request Error और पॉलिसी त्रुटियों का स्वचालित स्कैनर।
            </p>
          </div>
        </div>

        <button
          onClick={scanAlerts}
          disabled={loading}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-[#7045D8] hover:bg-[#5E35C5] text-white flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          अभी स्कैन करें (Run Audit)
        </button>
      </div>

      {/* 2. ALERTS LIST OR ALL-CLEAR STATE */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">सिस्टम का विश्लेषण हो रहा है...</div>
      ) : alerts.length === 0 ? (
        <div className="p-8 rounded-3xl bg-emerald-500/5 border border-emerald-500/20 text-center space-y-2">
          <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto" />
          <h4 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
            सभी AdMob प्रणालियां पूर्णतः स्वस्थ हैं!
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            वर्तमान में कोई राजस्व गिरावट, कम Fill Rate, या कॉन्फ़िगरेशन त्रुटि नहीं पाई गई है। सभी छात्र-सुरक्षा नियम सक्रिय हैं।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className={`p-5 rounded-3xl border transition-all space-y-3 ${
                alert.status === 'RESOLVED'
                  ? 'bg-slate-50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-800 opacity-60'
                  : alert.severity === 'CRITICAL'
                  ? 'bg-rose-500/10 border-rose-500/30'
                  : alert.severity === 'HIGH'
                  ? 'bg-amber-500/10 border-amber-500/30'
                  : 'bg-white dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-xl shrink-0 mt-0.5 ${
                      alert.severity === 'CRITICAL'
                        ? 'bg-rose-600 text-white'
                        : alert.severity === 'HIGH'
                        ? 'bg-amber-500 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {alert.severity === 'CRITICAL' ? (
                      <ShieldAlert className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </div>

                  <div>
                    <div className="flex items-center flex-wrap gap-2">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">
                        {alert.title}
                      </h4>
                      <span className="px-2 py-0.5 text-[9px] font-black rounded bg-slate-900/10 dark:bg-white/10 uppercase">
                        {alert.severity}
                      </span>
                      <span className="px-2 py-0.5 text-[9px] font-bold rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {alert.alertType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {alert.description}
                    </p>
                    {(alert.metricValue || alert.thresholdValue) && (
                      <div className="flex items-center gap-3 text-[11px] font-mono pt-1.5 text-slate-500">
                        <span>Current: <strong className="text-rose-600 dark:text-rose-400">{alert.metricValue}</strong></span>
                        <span>Threshold: <strong>{alert.thresholdValue}</strong></span>
                      </div>
                    )}
                  </div>
                </div>

                {!readOnly && alert.status !== 'RESOLVED' && (
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
                    {alert.status === 'OPEN' && (
                      <button
                        onClick={() => handleStatusChange(alert.id, 'ACKNOWLEDGED')}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        Acknowledge
                      </button>
                    )}
                    <button
                      onClick={() => handleStatusChange(alert.id, 'RESOLVED')}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Resolve
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
