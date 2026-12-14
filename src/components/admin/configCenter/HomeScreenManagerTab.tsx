import React, { useState, useEffect } from 'react';
import { Layout, ArrowUp, ArrowDown, Eye, EyeOff, Sparkles, Image as ImageIcon } from 'lucide-react';
import { AppConfigurationPayload, HomeSectionItem, HomeQuickActionItem } from '../../../types/appConfigCenter';
import { fetchAllBanners } from '../../../utils/bannerStorage';
import { AppBanner } from '../../../types';

const ALL_FEATURED_EXAMS = [
  'RPSC RAS',
  'CET',
  'REET',
  'Patwar',
  'Police SI',
  'LDC',
  'VDO',
  'Junior Accountant',
  'SSC CGL',
  'UPSC Prelims',
];

interface Props {
  draft: AppConfigurationPayload;
  onChange: (next: AppConfigurationPayload) => void;
  canEdit: boolean;
}

export const HomeScreenManagerTab: React.FC<Props> = ({ draft, onChange, canEdit }) => {
  const [banners, setBanners] = useState<AppBanner[]>([]);

  useEffect(() => {
    fetchAllBanners().then(setBanners).catch(() => {});
  }, []);

  const sections = [...(draft.homeScreen?.sections || [])].sort((a, b) => a.order - b.order);
  const quickActions = [...(draft.homeScreen?.quickActions || [])].sort((a, b) => a.order - b.order);

  const moveSection = (idx: number, dir: -1 | 1) => {
    if (!canEdit) return;
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const temp = next[idx];
    next[idx] = next[target];
    next[target] = temp;
    const reindexed: HomeSectionItem[] = next.map((s, i) => ({ ...s, order: i + 1 }));
    onChange({ ...draft, homeScreen: { ...draft.homeScreen, sections: reindexed } });
  };

  const toggleSection = (id: string) => {
    if (!canEdit) return;
    const next = sections.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s));
    onChange({ ...draft, homeScreen: { ...draft.homeScreen, sections: next } });
  };

  const toggleQuickAction = (id: string) => {
    if (!canEdit) return;
    const next: HomeQuickActionItem[] = quickActions.map((q) =>
      q.id === id ? { ...q, enabled: !q.enabled } : q
    );
    onChange({ ...draft, homeScreen: { ...draft.homeScreen, quickActions: next } });
  };

  const toggleExam = (exam: string) => {
    if (!canEdit) return;
    const cur = draft.homeScreen.featuredExams || [];
    const next = cur.includes(exam) ? cur.filter((x) => x !== exam) : [...cur, exam];
    onChange({ ...draft, homeScreen: { ...draft.homeScreen, featuredExams: next } });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Configuration Controls */}
      <div className="lg:col-span-7 space-y-5">
        {/* Section Visibility & Ordering */}
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-ink-600 pb-3">
            <Layout className="w-4 h-4 text-disha-purple" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Home Sections Visibility &amp; Ordering</h3>
          </div>
          {sections.map((sec, idx) => (
            <div
              key={sec.id}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-disha-purple/15 text-disha-purple text-[11px] font-black flex items-center justify-center">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{sec.label}</p>
                  <p className="text-[10px] font-mono text-slate-500">{sec.id}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!canEdit || idx === 0}
                  onClick={() => moveSection(idx, -1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-ink-600 disabled:opacity-30 cursor-pointer"
                  title="Move Up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canEdit || idx === sections.length - 1}
                  onClick={() => moveSection(idx, 1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-ink-600 disabled:opacity-30 cursor-pointer"
                  title="Move Down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => toggleSection(sec.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    sec.enabled
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {sec.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{sec.enabled ? 'Visible' : 'Hidden'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Quick Actions & Featured Exams */}
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-5 space-y-4">
          <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">Quick 2x2 Matrix Actions</h4>
          <div className="grid grid-cols-2 gap-2.5">
            {quickActions.map((qa) => (
              <button
                key={qa.id}
                type="button"
                disabled={!canEdit}
                onClick={() => toggleQuickAction(qa.id)}
                className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                  qa.enabled
                    ? 'bg-disha-purple/10 border-disha-purple/40 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-ink-900 border-slate-200 dark:border-ink-600 text-slate-400'
                }`}
              >
                <span className="text-xs font-bold">{qa.label}</span>
                <span className="text-[10px] font-black uppercase">{qa.enabled ? 'ON' : 'OFF'}</span>
              </button>
            ))}
          </div>

          <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider pt-2">
            Featured Exams Highlighted on Home
          </h4>
          <div className="flex flex-wrap gap-2">
            {ALL_FEATURED_EXAMS.map((exam) => {
              const active = (draft.homeScreen.featuredExams || []).includes(exam);
              return (
                <button
                  key={exam}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => toggleExam(exam)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-ui cursor-pointer ${
                    active
                      ? 'bg-disha-purple text-white border-disha-purple'
                      : 'bg-slate-50 dark:bg-ink-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-ink-600'
                  }`}
                >
                  {exam}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Pre-Publish Mobile Home Preview */}
      <div className="lg:col-span-5 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-ink-600 pb-3">
          <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-disha-purple" /> Pre-Publish Home Screen Preview
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600">
            DRAFT PREVIEW
          </span>
        </div>

        <div className="border-4 border-slate-800 rounded-3xl p-3.5 bg-[#F8FAFC] dark:bg-ink-900 space-y-2.5 max-h-[540px] overflow-y-auto">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-ink-600">
            <span className="text-xs font-black text-disha-purple">{draft.branding.appName}</span>
            <span className="text-[10px] text-slate-500">{draft.branding.defaultLanguage.toUpperCase()}</span>
          </div>

          {draft.announcement.enabled && draft.announcement.message && (
            <div className="p-2.5 rounded-xl bg-disha-purple/15 text-[11px] font-bold text-slate-800 dark:text-slate-100">
              {draft.announcement.title}: {draft.announcement.message}
            </div>
          )}

          {sections
            .filter((s) => s.enabled)
            .map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-slate-800 dark:text-white">{s.label}</span>
                  <span className="text-[9px] font-mono text-slate-400">#{s.order}</span>
                </div>
                {s.id === 'hero_banners' && (
                  <p className="text-[10px] text-slate-500 flex items-center gap-1">
                    <ImageIcon className="w-3 h-3" /> Active Promotional Banners: {banners.filter((b) => b.isActive).length}
                  </p>
                )}
                {s.id === 'prep_overview' && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {quickActions
                      .filter((q) => q.enabled)
                      .map((q) => (
                        <div key={q.id} className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-ink-700 text-[10px] font-bold">
                          {q.label}
                        </div>
                      ))}
                  </div>
                )}
                {s.id === 'featured_exams' && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(draft.homeScreen.featuredExams || []).map((ex) => (
                      <span key={ex} className="px-2 py-0.5 rounded bg-disha-purple/10 text-disha-purple text-[10px] font-bold">
                        {ex}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
