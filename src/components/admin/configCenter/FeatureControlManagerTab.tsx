import React, { useState, useEffect } from 'react';
import { Sliders, Save, CheckCircle2, Clock, Lock, Calendar, AlertTriangle, RefreshCw } from 'lucide-react';
import { FeatureControlItem } from '../../../types/appConfigCenter';
import { fetchFeatureControlList, saveFeatureControlItem } from '../../../services/admin/appConfigCenterService';
import { triggerAdminToast } from '../../../utils/adminToast';

const EXAM_CHOICES = ['RPSC RAS', 'CET', 'REET', 'Patwar', 'Police SI', 'LDC', 'Junior Accountant', 'SSC CGL'];

interface Props {
  canEdit: boolean;
  adminEmail: string;
}

export const FeatureControlManagerTab: React.FC<Props> = ({ canEdit, adminEmail }) => {
  const [features, setFeatures] = useState<FeatureControlItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [configJsonText, setConfigJsonText] = useState<string>('{}');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const loadFeatures = async () => {
    setLoading(true);
    try {
      const list = await fetchFeatureControlList();
      setFeatures(list);
      if (list.length > 0 && !selectedKey) {
        setSelectedKey(list[0].featureKey);
        setConfigJsonText(JSON.stringify(list[0].featureConfig || {}, null, 2));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeatures();
  }, []);

  const selected = features.find((f) => f.featureKey === selectedKey) || features[0] || null;

  useEffect(() => {
    if (selected) {
      setConfigJsonText(JSON.stringify(selected.featureConfig || {}, null, 2));
      setJsonError(null);
    }
  }, [selected?.featureKey]);

  const updateSelected = (patch: Partial<FeatureControlItem>) => {
    if (!selected) return;
    setFeatures((prev) =>
      prev.map((f) => (f.featureKey === selected.featureKey ? { ...f, ...patch } : f))
    );
  };

  const toggleExam = (exam: string) => {
    if (!selected || !canEdit) return;
    const exists = selected.allowedExams.includes(exam);
    const next = exists
      ? selected.allowedExams.filter((x) => x !== exam)
      : [...selected.allowedExams, exam];
    updateSelected({ allowedExams: next });
  };

  const handleSave = async () => {
    if (!selected || !canEdit) return;
    let parsedConfig: Record<string, any> = selected.featureConfig || {};
    try {
      parsedConfig = JSON.parse(configJsonText || '{}');
      setJsonError(null);
    } catch {
      setJsonError('Invalid JSON inside Feature-Specific Config');
      return;
    }

    setSavingKey(selected.featureKey);
    const res = await saveFeatureControlItem(
      { ...selected, featureConfig: parsedConfig },
      adminEmail
    );
    setSavingKey(null);
    if (res.success) {
      triggerAdminToast(`Saved configuration for '${selected.titleEn}'`, 'success');
    } else {
      triggerAdminToast(res.error || 'Failed to save feature configuration', 'error');
    }
  };

  if (loading) {
    return <div className="py-10 text-center text-xs text-slate-400">Loading Feature Control Matrix...</div>;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Feature Selector List */}
      <div className="lg:col-span-5 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-4 space-y-2 max-h-[640px] overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#31275E]">
          <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#7045D8]" /> Controlled Modules ({features.length})
          </span>
          <button
            type="button"
            onClick={loadFeatures}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#241D48] text-slate-500 cursor-pointer"
            title="Refresh from Supabase"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {features.map((f) => {
          const isSelected = selected?.featureKey === f.featureKey;
          return (
            <button
              key={f.featureKey}
              type="button"
              onClick={() => setSelectedKey(f.featureKey)}
              className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                isSelected
                  ? 'bg-[#7045D8]/10 border-[#7045D8] text-slate-900 dark:text-white'
                  : 'bg-slate-50/70 dark:bg-[#130E26] border-slate-200/70 dark:border-[#31275E] hover:border-[#7045D8]/40'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-black truncate">{f.titleEn}</p>
                <p className="text-[10px] text-slate-500 font-mono truncate">{f.featureKey}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  f.accessLevel === 'premium'
                    ? 'bg-amber-500/15 text-amber-600'
                    : f.accessLevel === 'free'
                      ? 'bg-emerald-500/15 text-emerald-600'
                      : f.accessLevel === 'both'
                        ? 'bg-indigo-500/15 text-indigo-600'
                        : 'bg-rose-500/15 text-rose-600'
                }`}>
                  {f.accessLevel}
                </span>
                <span className={`w-2 h-2 rounded-full ${f.isEnabled ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Feature Detail Editor */}
      {selected && (
        <div className="lg:col-span-7 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-[#31275E] pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">{selected.titleEn}</h3>
              <p className="text-[11px] text-slate-500">{selected.titleHi} • <span className="font-mono">{selected.featureKey}</span></p>
            </div>
            <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={selected.isEnabled}
                onChange={(e) => updateSelected({ isEnabled: e.target.checked })}
                className="rounded accent-[#7045D8]"
              />
              <span className={selected.isEnabled ? 'text-emerald-600' : 'text-rose-600'}>
                {selected.isEnabled ? 'Feature Enabled' : 'Globally Disabled'}
              </span>
            </label>
          </div>

          {/* Access Tier & Limits */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                <Lock className="w-3 h-3" /> Access Policy
              </label>
              <select
                disabled={!canEdit}
                value={selected.accessLevel}
                onChange={(e) => updateSelected({ accessLevel: e.target.value as any })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
              >
                <option value="free">Free (All Students)</option>
                <option value="both">Both (Free Limited + VIP Unlimited)</option>
                <option value="premium">Premium Only (VIP)</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Free Daily Limit (Blank = Unlimited)</label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={selected.dailyLimit ?? ''}
                onChange={(e) => updateSelected({ dailyLimit: e.target.value === '' ? null : Number(e.target.value) })}
                placeholder="Unlimited"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Free Monthly Limit</label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={selected.monthlyLimit ?? ''}
                onChange={(e) => updateSelected({ monthlyLimit: e.target.value === '' ? null : Number(e.target.value) })}
                placeholder="Unlimited"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-mono"
              />
            </div>
          </div>

          {/* Exam-wise Availability */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase block mb-2">
              Exam-Wise Availability (Leave unchecked to allow ALL exams)
            </label>
            <div className="flex flex-wrap gap-2">
              {EXAM_CHOICES.map((exam) => {
                const active = selected.allowedExams.includes(exam);
                return (
                  <button
                    key={exam}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => toggleExam(exam)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#7045D8] text-white border-[#7045D8]'
                        : 'bg-slate-50 dark:bg-[#130E26] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#31275E]'
                    }`}
                  >
                    {exam}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scheduled Activation & Expiry */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Scheduled Activation (ISO / Optional)
              </label>
              <input
                type="datetime-local"
                disabled={!canEdit}
                value={selected.scheduledEnableAt ? selected.scheduledEnableAt.slice(0, 16) : ''}
                onChange={(e) =>
                  updateSelected({ scheduledEnableAt: e.target.value ? new Date(e.target.value).toISOString() : null })
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                <Clock className="w-3 h-3" /> Scheduled Deactivation (Optional)
              </label>
              <input
                type="datetime-local"
                disabled={!canEdit}
                value={selected.scheduledDisableAt ? selected.scheduledDisableAt.slice(0, 16) : ''}
                onChange={(e) =>
                  updateSelected({ scheduledDisableAt: e.target.value ? new Date(e.target.value).toISOString() : null })
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
              />
            </div>
          </div>

          {/* Maintenance & Lock Messages */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Maintenance Message (When Disabled)</label>
              <input
                type="text"
                disabled={!canEdit}
                value={selected.maintenanceMessage || ''}
                onChange={(e) => updateSelected({ maintenanceMessage: e.target.value || null })}
                placeholder="Shown when feature is paused..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase">Paywall / Limit Lock Message</label>
              <input
                type="text"
                disabled={!canEdit}
                value={selected.customLockMessage || ''}
                onChange={(e) => updateSelected({ customLockMessage: e.target.value || null })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
              />
            </div>
          </div>

          {/* Feature Specific JSON Config */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Feature-Specific Configuration (JSON)</label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={configJsonText}
              onChange={(e) => setConfigJsonText(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-mono"
            />
            {jsonError && (
              <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> {jsonError}
              </p>
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-[#31275E]">
            <button
              type="button"
              disabled={!canEdit || savingKey === selected.featureKey}
              onClick={handleSave}
              className="px-4 py-2.5 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
            >
              {savingKey === selected.featureKey ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Feature Policy to Supabase</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
