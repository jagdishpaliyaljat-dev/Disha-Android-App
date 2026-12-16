import React, { useState, useEffect } from 'react';
import { Sliders, Moon, Save } from 'lucide-react';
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

const inputCls =
  'w-full min-h-[48px] px-3 py-2.5 rounded-xl text-base sm:text-sm font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700';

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

  if (!cfg)
    return (
      <div className="p-6 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-center text-xs text-slate-500">
        लोड हो रहा है…
      </div>
    );

  return (
    <div className="space-y-3 pb-24 lg:pb-3">
      <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-4">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-disha-purple" aria-hidden="true" />
            फ्रीक्वेंसी कैप एवं Quiet Hours
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            छात्रों को अत्यधिक या गलत समय पर नोटिफिकेशन भेजने से रोकने की सीमाएँ।
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-black text-slate-700 dark:text-slate-200 block mb-1.5">
              अधिकतम नोटिफिकेशन / छात्र / दिन
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="15"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.maxPerStudentPerDay}
              onChange={(e) => setCfg({ ...cfg, maxPerStudentPerDay: Number(e.target.value) })}
              className={inputCls}
            />
          </div>

          <div>
            <label className="text-xs font-black text-slate-700 dark:text-slate-200 block mb-1.5">
              अधिकतम नोटिफिकेशन / छात्र / सप्ताह
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="3"
              max="50"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.maxPerStudentPerWeek}
              onChange={(e) => setCfg({ ...cfg, maxPerStudentPerWeek: Number(e.target.value) })}
              className={inputCls}
            />
          </div>

          <div>
            <label className="text-xs font-black text-slate-700 dark:text-slate-200 block mb-1.5">
              दो नोटिफिकेशन के बीच न्यूनतम अंतर (मिनट)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="15"
              max="720"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.minGapMinutes}
              onChange={(e) => setCfg({ ...cfg, minGapMinutes: Number(e.target.value) })}
              className={inputCls}
            />
          </div>
        </div>

        {/* Quiet Hours */}
        <div className="p-3.5 rounded-[20px] bg-disha-purple/5 border border-disha-purple/20 space-y-3">
          <div className="flex items-center gap-3">
            <Moon className="w-5 h-5 text-disha-purple shrink-0" aria-hidden="true" />
            <div>
              <h5 className="text-xs font-black text-slate-900 dark:text-white">
                रात्रि शांत समय (Quiet Hours — {cfg.timezone})
              </h5>
              <p className="text-[11px] text-slate-500">
                इस अवधि में अध्ययन नोटिफिकेशन अपने-आप रुक जाते हैं।
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="time"
              aria-label="Quiet hours start"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.quietHoursStart}
              onChange={(e) => setCfg({ ...cfg, quietHoursStart: e.target.value })}
              className="flex-1 min-w-0 min-h-[48px] px-2.5 rounded-xl text-base sm:text-sm font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <span className="text-xs font-bold text-slate-400">से</span>
            <input
              type="time"
              aria-label="Quiet hours end"
              disabled={!perms.canModifyGlobalSettings}
              value={cfg.quietHoursEnd}
              onChange={(e) => setCfg({ ...cfg, quietHoursEnd: e.target.value })}
              className="flex-1 min-w-0 min-h-[48px] px-2.5 rounded-xl text-base sm:text-sm font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <button
            type="button"
            disabled={!perms.canModifyGlobalSettings}
            aria-pressed={cfg.quietHoursEnabled}
            onClick={() => setCfg({ ...cfg, quietHoursEnabled: !cfg.quietHoursEnabled })}
            className={`w-full min-h-[48px] px-3 rounded-xl text-xs font-black cursor-pointer ${
              cfg.quietHoursEnabled ? 'bg-disha-purple text-white' : 'bg-slate-200 text-slate-600'
            }`}
          >
            {cfg.quietHoursEnabled ? 'Quiet Hours: ON' : 'Quiet Hours: OFF'}
          </button>
        </div>
      </div>

      {/* Sticky save bar — sits above the admin mobile bottom nav on small screens */}
      {perms.canModifyGlobalSettings && (
        <div className="fixed left-0 right-0 bottom-[84px] lg:bottom-0 z-30 px-3 pb-[env(safe-area-inset-bottom,0px)] pointer-events-none">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="pointer-events-auto w-full lg:w-auto lg:ml-auto min-h-[52px] px-5 rounded-2xl text-sm font-black bg-disha-purple hover:bg-disha-purple-deep text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-lg active:scale-[0.98]"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            {saving ? 'सेव हो रहा है…' : 'नियम सेव करें'}
          </button>
        </div>
      )}
    </div>
  );
};
