import React, { useState, useEffect } from 'react';
import {
  Zap,
  BookOpen,
  Award,
  Crown,
  Sparkles,
  Clock,
  CheckCircle2,
  Power,
} from 'lucide-react';
import {
  NotificationAutomationRule,
  AutomationGroup,
  NotificationAdminRole,
} from '../../../types/smartNotifications';
import {
  fetchAutomationRules,
  updateAutomationRule,
} from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface AutomationRulesTabProps {
  adminEmail?: string;
  adminRole?: NotificationAdminRole;
  readOnly?: boolean;
}

const GROUPS: Array<{ id: AutomationGroup | 'all'; label: string; icon: any }> = [
  { id: 'all', label: 'सभी नियम (All Rules)', icon: Zap },
  { id: 'study_revision', label: 'अध्ययन व रिवीज़न', icon: BookOpen },
  { id: 'exam_prep', label: 'परीक्षा तैयारी', icon: Award },
  { id: 'membership', label: 'सदस्यता व पेमेंट', icon: Crown },
  { id: 'engagement', label: 'छात्र सहभागिता', icon: Sparkles },
];

export const AutomationRulesTab: React.FC<AutomationRulesTabProps> = ({
  adminEmail = 'admin',
  adminRole = 'super_admin',
  readOnly = false,
}) => {
  const [rules, setRules] = useState<NotificationAutomationRule[]>([]);
  const [activeGroup, setActiveGroup] = useState<AutomationGroup | 'all'>('all');
  const [loading, setLoading] = useState(true);

  const loadRules = async () => {
    setLoading(true);
    const list = await fetchAutomationRules();
    setRules(list);
    setLoading(false);
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleToggle = async (rule: NotificationAutomationRule) => {
    if (readOnly) return;
    triggerHaptic('medium');
    const nextEnabled = !rule.isEnabled;
    const res = await updateAutomationRule(
      rule.ruleKey,
      { isEnabled: nextEnabled },
      adminEmail,
      adminRole
    );
    if (res.success) {
      setRules((prev) =>
        prev.map((r) => (r.ruleKey === rule.ruleKey ? { ...r, isEnabled: nextEnabled } : r))
      );
      triggerAdminToast(
        `${rule.name} ${nextEnabled ? 'सक्रिय (Enabled)' : 'बंद (Disabled)'} किया गया`,
        nextEnabled ? 'success' : 'info'
      );
    } else {
      triggerAdminToast(res.error || 'Permission denied', 'error');
    }
  };

  const handleCooldownChange = async (rule: NotificationAutomationRule, hours: number) => {
    if (readOnly) return;
    const res = await updateAutomationRule(
      rule.ruleKey,
      { cooldownHours: hours },
      adminEmail,
      adminRole
    );
    if (res.success) {
      setRules((prev) =>
        prev.map((r) => (r.ruleKey === rule.ruleKey ? { ...r, cooldownHours: hours } : r))
      );
    }
  };

  const filtered =
    activeGroup === 'all' ? rules : rules.filter((r) => r.groupName === activeGroup);

  return (
    <div className="space-y-6">
      {/* GROUP FILTER PILLS */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {GROUPS.map((g) => {
          const Icon = g.icon;
          return (
            <button
              key={g.id}
              onClick={() => {
                triggerHaptic('light');
                setActiveGroup(g.id);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeGroup === g.id
                  ? 'bg-[#7045D8] text-white'
                  : 'bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {g.label}
            </button>
          );
        })}
      </div>

      {/* RULES LIST */}
      {loading ? (
        <div className="p-6 text-center text-xs text-slate-500">स्वचालन नियम लोड हो रहे हैं...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((rule) => (
            <div
              key={rule.ruleKey}
              className={`p-4 rounded-3xl border transition-ui space-y-3 ${
                rule.isEnabled
                  ? 'bg-white dark:bg-[#1B1536] border-emerald-500/30 shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black text-slate-900 dark:text-white">{rule.name}</h4>
                    <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-[#7045D8]/10 text-[#7045D8] uppercase">
                      {rule.priority}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {rule.description}
                  </p>
                </div>

                <button
                  disabled={readOnly}
                  onClick={() => handleToggle(rule)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer shrink-0 flex items-center gap-1 ${
                    rule.isEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Power className="w-3 h-3" />
                  {rule.isEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {rule.scheduleTime ? `Time: ${rule.scheduleTime} IST` : 'Event-Triggered'}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Cooldown:</span>
                  <select
                    disabled={readOnly}
                    value={rule.cooldownHours}
                    onChange={(e) => handleCooldownChange(rule, Number(e.target.value))}
                    className="px-2 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value={0}>0h (Immediate)</option>
                    <option value={12}>12h</option>
                    <option value={24}>24h</option>
                    <option value={48}>48h</option>
                    <option value={72}>72h</option>
                    <option value={168}>1 Week</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
