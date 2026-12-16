import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Moon,
  Clock,
  Save,
} from 'lucide-react';
import {
  GlobalNotificationConfig,
  NotificationAdminRole,
} from '../../../types/smartNotifications';
import {
  fetchGlobalNotificationConfig,
  saveGlobalNotificationConfig,
  getNotificationAdminPermissions,
} from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface NotificationGovernanceTabProps {
  adminEmail?: string;
  adminRole: NotificationAdminRole;
}

export const NotificationGovernanceTab: React.FC<NotificationGovernanceTabProps> = ({
  adminEmail = 'admin',
  adminRole,
}) => {
  const [cfg, setCfg] = useState<GlobalNotificationConfig | null>(null);
  const [saving, setSaving] = useState(false);

  const perms = getNotificationAdminPermissions(adminRole);

  useEffect(() => {
    fetchGlobalNotificationConfig().then(setCfg);
  }, []);

  const handleSave = async () => {
    if (!cfg || !perms.canModifyGlobalSettings) {
      triggerAdminToast('केवल Super Admin ग्लोबल नियम बदल सकते हैं', 'error');
      return;
    }
    setSaving(true);
    triggerHaptic('medium');
    const res = await saveGlobalNotificationConfig(cfg, adminEmail, adminRole);
    setSaving(false);
    if (res.success) {
      triggerAdminToast('फ्रीक्वेंसी कैप एवं Quiet Hours नियम क्लाउड पर सेव हो गए!', 'success');
    } else {
      triggerAdminToast(res.error || 'सेव करने में त्रुटि', 'error');
    }
  };

  if (!cfg) return <div className="p-6 text-center text-xs text-slate-500">लोड हो रहा है...</div>;

  return (
    <div className="space-y-6">
      {/* 1. FREQUENCY LIMITS & QUIET HOURS SETTINGS */}
      <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-disha-purple" />
              ग्लोबल फ्रीक्वेंसी कैप एवं Quiet Hours नियंत्रण
            </h3>
            <p className="text-xs text-slate-500">
              छात्रों को अत्यधिक या अनुचित समय पर नोटिफिकेशन भेजने से रोकने हेतु अनिवार्य सीमाएं।
            </p>
          </div>
          {perms.canModifyGlobalSettings && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-black bg-disha-purple hover:bg-disha-purple text-white flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'सेव हो रहा है...' : 'नियम सेव करें'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-[20px] bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-ink-600 space-y-2">
            <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
              अधिकतम दैनिक नोटिफिकेशन / छात्र
            </label>
            <input
              type="number"
              min="1"
              max="15"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.maxPerStudentPerDay}
              onChange={(e) => setCfg({ ...cfg, maxPerStudentPerDay: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="p-4 rounded-[20px] bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-ink-600 space-y-2">
            <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
              अधिकतम साप्ताहिक नोटिफिकेशन / छात्र
            </label>
            <input
              type="number"
              min="3"
              max="50"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.maxPerStudentPerWeek}
              onChange={(e) => setCfg({ ...cfg, maxPerStudentPerWeek: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="p-4 rounded-[20px] bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-ink-600 space-y-2">
            <label className="text-xs font-black text-slate-700 dark:text-slate-200 block">
              दो नोटिफिकेशन के बीच न्यूनतम अंतराल (Minutes)
            </label>
            <input
              type="number"
              min="15"
              max="720"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.minGapMinutes}
              onChange={(e) => setCfg({ ...cfg, minGapMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>
        </div>

        {/* Quiet Hours */}
        <div className="p-4 rounded-[20px] bg-disha-purple/5 border border-disha-purple/20 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
          <div className="md:col-span-2 flex items-center gap-3">
            <Moon className="w-5 h-5 text-disha-purple shrink-0" />
            <div>
              <h5 className="text-xs font-black text-slate-900 dark:text-white">
                रात्रि शांत समय (Quiet Hours — {cfg.timezone})
              </h5>
              <p className="text-[11px] text-slate-500">
                इस अवधि में प्रमोशनल/अध्ययन नोटिफिकेशन स्वतः रोके जाते हैं।
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="time"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.quietHoursStart}
              onChange={(e) => setCfg({ ...cfg, quietHoursStart: e.target.value })}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <span className="text-xs font-bold text-slate-400">to</span>
            <input
              type="time"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.quietHoursEnd}
              onChange={(e) => setCfg({ ...cfg, quietHoursEnd: e.target.value })}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <button
            disabled={!perms.canModifyGlobalSettings}
            onClick={() => setCfg({ ...cfg, quietHoursEnabled: !cfg.quietHoursEnabled })}
            className={`px-3 py-2 rounded-xl text-xs font-black cursor-pointer ${
              cfg.quietHoursEnabled ? 'bg-disha-purple text-white' : 'bg-slate-200 text-slate-600'
            }`}
          >
            {cfg.quietHoursEnabled ? 'Quiet Hours: ON' : 'Quiet Hours: OFF'}
          </button>
        </div>
      </div>
    </div>
  );
};
