import React, { useState } from 'react';
import {
  Smartphone,
  Globe,
  Rocket,
  RotateCcw,
  History,
  ShieldAlert,
  Clock,
  Save,
  CheckCircle2,
  Power,
} from 'lucide-react';
import {
  AppConfigurationPayload,
  AppConfigurationVersionRecord,
  EmergencyKillSwitches,
  PlatformVersionConfig,
} from '../../../types/appConfigCenter';
import { CURRENT_APP_VERSION } from '../../../utils/versionUtils';

interface Props {
  draft: AppConfigurationPayload;
  live: AppConfigurationPayload;
  versions: AppConfigurationVersionRecord[];
  canManage: boolean;
  canPublish: boolean;
  canKillSwitch: boolean;
  busy: boolean;
  onChangeDraft: (next: AppConfigurationPayload) => void;
  onSaveDraft: (notes: string) => void;
  onPublishNow: (notes: string) => void;
  onSchedulePublish: (notes: string, scheduledFor: string) => void;
  onRollback: (versionId: string, reason: string) => void;
  onKillSwitch: (key: keyof EmergencyKillSwitches | 'maintenance_mode', enabled: boolean, reason: string) => void;
}

export const VersionPublishingTab: React.FC<Props> = ({
  draft,
  live,
  versions,
  canManage,
  canPublish,
  canKillSwitch,
  busy,
  onChangeDraft,
  onSaveDraft,
  onPublishNow,
  onSchedulePublish,
  onRollback,
  onKillSwitch,
}) => {
  const [releaseNotes, setReleaseNotes] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [confirmPublish, setConfirmPublish] = useState(false);

  const updatePlatformVer = (platform: 'android' | 'web', patch: Partial<PlatformVersionConfig>) => {
    onChangeDraft({
      ...draft,
      versions: {
        ...draft.versions,
        [platform]: {
          ...draft.versions[platform],
          ...patch,
        },
      },
    });
  };

  const hasUnpublishedDiff = JSON.stringify({ ...draft, versionNumber: 0, cacheVersion: '', updatedAt: '' }) !==
    JSON.stringify({ ...live, versionNumber: 0, cacheVersion: '', updatedAt: '' });

  const renderPlatformCard = (platform: 'android' | 'web', title: string, icon: React.ReactNode) => {
    const cfg = draft.versions[platform];
    return (
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#31275E] pb-2.5">
          <div className="flex items-center gap-2">
            {icon}
            <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">{title}</h4>
          </div>
          <label className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManage}
              checked={cfg.forceUpdate}
              onChange={(e) => updatePlatformVer(platform, { forceUpdate: e.target.checked })}
              className="rounded accent-rose-600"
            />
            <span className={cfg.forceUpdate ? 'text-rose-600 font-black' : 'text-slate-500'}>Mandatory Update</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase">Min Supported Version</label>
            <input
              type="text"
              disabled={!canManage}
              value={cfg.minSupportedVersion}
              onChange={(e) => updatePlatformVer(platform, { minSupportedVersion: e.target.value.trim() })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-mono font-bold"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase">Latest Release Version</label>
            <input
              type="text"
              disabled={!canManage}
              value={cfg.latestVersion}
              onChange={(e) => updatePlatformVer(platform, { latestVersion: e.target.value.trim() })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-mono font-bold"
            />
          </div>
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">Update Announcement Title</label>
          <input
            type="text"
            disabled={!canManage}
            value={cfg.updateTitle}
            onChange={(e) => updatePlatformVer(platform, { updateTitle: e.target.value })}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase">Store / Update URL</label>
          <input
            type="url"
            disabled={!canManage}
            value={cfg.downloadUrl}
            onChange={(e) => updatePlatformVer(platform, { downloadUrl: e.target.value })}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Android & Web Version Compatibility Matrix */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-500">
          Current Running Client Build: <span className="font-mono text-emerald-600 font-black">v{CURRENT_APP_VERSION}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderPlatformCard('android', 'Android APK / Play Store Version Rules', <Smartphone className="w-4 h-4 text-emerald-500" />)}
        {renderPlatformCard('web', 'Web & PWA Version Rules', <Globe className="w-4 h-4 text-indigo-500" />)}
      </div>

      {/* 2. Emergency Kill Switches (Instant Live Guardrails) */}
      <div className="bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 rounded-[20px] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-600" />
          <h4 className="text-xs font-black text-rose-800 dark:text-rose-200 uppercase tracking-wider">
            Emergency Kill Switches (Immediate Live Enforcement)
          </h4>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { key: 'maintenance_mode' as const, label: 'Global Maintenance Gate', active: live.maintenance.enabled },
            { key: 'disablePayments' as const, label: 'Pause New Checkouts', active: live.killSwitches.disablePayments },
            { key: 'disableAllAds' as const, label: 'Kill All AdMob Placements', active: live.killSwitches.disableAllAds },
            { key: 'disableAITutor' as const, label: 'Pause Disha AI Tutor', active: live.killSwitches.disableAITutor },
            { key: 'disableLiveBattles' as const, label: 'Pause 1v1 Live Battles', active: live.killSwitches.disableLiveBattles },
            { key: 'globalReadOnlyMode' as const, label: 'Read-Only Safe Mode', active: live.killSwitches.globalReadOnlyMode },
          ].map((sw) => (
            <button
              key={sw.key}
              type="button"
              disabled={!canKillSwitch || busy}
              onClick={() => onKillSwitch(sw.key, !sw.active, `Emergency toggle: ${sw.label}`)}
              className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer disabled:opacity-50 ${
                sw.active
                  ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                  : 'bg-white dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E] text-slate-800 dark:text-slate-100'
              }`}
            >
              <span className="text-xs font-bold">{sw.label}</span>
              <span className="flex items-center gap-1 text-[10px] font-black uppercase">
                <Power className="w-3 h-3" /> {sw.active ? 'ACTIVE' : 'OFF'}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Draft / Schedule / Publish Controls */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
            Publish &amp; Schedule Center
          </h4>
          {hasUnpublishedDiff && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 text-[10px] font-black">
              Unpublished Draft Changes Ready
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Release Notes / Audit Summary</label>
            <input
              type="text"
              disabled={!canManage}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="Describe what changed (e.g. Enabled CET featured section)..."
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Schedule Activation (Optional)</label>
            <input
              type="datetime-local"
              disabled={!canPublish}
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={!canManage || busy}
            onClick={() => onSaveDraft(releaseNotes || 'Saved draft configuration')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>

          {scheduledFor && (
            <button
              type="button"
              disabled={!canPublish || busy}
              onClick={() => onSchedulePublish(releaseNotes || 'Scheduled release', new Date(scheduledFor).toISOString())}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Clock className="w-3.5 h-3.5" /> Schedule Publish
            </button>
          )}

          {!confirmPublish ? (
            <button
              type="button"
              disabled={!canPublish || busy}
              onClick={() => setConfirmPublish(true)}
              className="px-4 py-2.5 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Rocket className="w-3.5 h-3.5" /> Publish Global Config
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-[#7045D8]/10 px-3 py-1.5 rounded-xl border border-[#7045D8]/30">
              <span className="text-[11px] font-bold text-[#7045D8]">Confirm live rollout?</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmPublish(false);
                  onPublishNow(releaseNotes || 'Published configuration snapshot');
                }}
                className="px-3 py-1 rounded-lg bg-[#7045D8] text-white text-xs font-black cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmPublish(false)}
                className="px-2 py-1 text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. Version History & Instant Rollback */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-[#31275E] pb-2.5">
          <History className="w-4 h-4 text-[#7045D8]" />
          <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
            Configuration Version History &amp; Rollback
          </h4>
        </div>

        {versions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No version snapshots recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {versions.map((ver) => (
              <div
                key={ver.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E]"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black font-mono">v{ver.versionNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      ver.status === 'published'
                        ? 'bg-emerald-500/15 text-emerald-600'
                        : ver.status === 'scheduled'
                          ? 'bg-amber-500/15 text-amber-600'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}>
                      {ver.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    {ver.releaseNotes || 'Configuration snapshot'} • {ver.publishedByEmail || ver.createdByEmail || 'admin'}
                  </p>
                </div>

                {ver.status !== 'published' ? (
                  <button
                    type="button"
                    disabled={!canPublish || busy}
                    onClick={() => onRollback(ver.id, `Admin rollback to v${ver.versionNumber}`)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Rollback
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Live
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
