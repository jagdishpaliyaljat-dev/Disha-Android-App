import React, { useState, useEffect } from 'react';
import { Settings, Sliders, Layout, Rocket, RefreshCw, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../../../types';
import { AppConfigurationPayload, AppConfigurationVersionRecord, EmergencyKillSwitches } from '../../../types/appConfigCenter';
import {
  DEFAULT_APP_CONFIGURATION,
  fetchLiveAppConfiguration,
  fetchDraftAppConfiguration,
  fetchConfigurationVersions,
  saveOrPublishAppConfiguration,
  rollbackAppConfigurationVersion,
  toggleEmergencyKillSwitch,
  invalidateConfigCache,
} from '../../../services/admin/appConfigCenterService';
import { resolveCrmRole, hasCrmPermission } from '../../../services/admin/studentCrmService';
import { triggerAdminToast } from '../../../utils/adminToast';
import { GlobalSettingsTab } from './GlobalSettingsTab';
import { FeatureControlManagerTab } from './FeatureControlManagerTab';
import { HomeScreenManagerTab } from './HomeScreenManagerTab';
import { VersionPublishingTab } from './VersionPublishingTab';

interface Props {
  userProfile?: UserProfile | null;
  adminEmail?: string;
}

export const AppConfigurationHub: React.FC<Props> = ({ userProfile, adminEmail = 'admin' }) => {
  const role = resolveCrmRole(userProfile);
  const canManage = hasCrmPermission(role, 'manage_configurations');
  const canPublish = hasCrmPermission(role, 'publish_global_changes');
  const canKillSwitch = hasCrmPermission(role, 'emergency_kill_switch');

  const [activeTab, setActiveTab] = useState<'global' | 'features' | 'home' | 'publishing'>('global');
  const [live, setLive] = useState<AppConfigurationPayload>(DEFAULT_APP_CONFIGURATION);
  const [draft, setDraft] = useState<AppConfigurationPayload>(DEFAULT_APP_CONFIGURATION);
  const [versions, setVersions] = useState<AppConfigurationVersionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [liveCfg, draftCfg, verList] = await Promise.all([
        fetchLiveAppConfiguration(true),
        fetchDraftAppConfiguration(),
        fetchConfigurationVersions(),
      ]);
      setLive(liveCfg);
      setDraft(draftCfg);
      setVersions(verList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveOrPublish = async (mode: 'draft' | 'publish' | 'schedule', notes: string, scheduledFor?: string) => {
    setBusy(true);
    const res = await saveOrPublishAppConfiguration({
      mode,
      config: draft,
      releaseNotes: notes,
      scheduledFor: scheduledFor || null,
      actorEmail: adminEmail,
    });
    setBusy(false);

    if (res.success && res.config) {
      if (mode === 'publish') {
        setLive(res.config);
        setDraft(res.config);
      } else {
        setDraft(res.config);
      }
      await fetchConfigurationVersions().then(setVersions);
      triggerAdminToast(
        mode === 'publish' ? 'Global Configuration published live!' : mode === 'schedule' ? 'Release scheduled!' : 'Draft saved!',
        'success'
      );
    } else {
      triggerAdminToast(res.error || 'Operation failed', 'error');
    }
  };

  const handleRollback = async (versionId: string, reason: string) => {
    setBusy(true);
    const res = await rollbackAppConfigurationVersion(versionId, reason, adminEmail);
    setBusy(false);
    if (res.success && res.config) {
      setLive(res.config);
      setDraft(res.config);
      await fetchConfigurationVersions().then(setVersions);
      triggerAdminToast('Rolled back live configuration cleanly!', 'success');
    } else {
      triggerAdminToast(res.error || 'Rollback failed', 'error');
    }
  };

  const handleKillSwitch = async (key: keyof EmergencyKillSwitches | 'maintenance_mode', enabled: boolean, reason: string) => {
    setBusy(true);
    const res = await toggleEmergencyKillSwitch(key, enabled, reason);
    setBusy(false);
    if (res.success && res.config) {
      setLive(res.config);
      setDraft(res.config);
      triggerAdminToast(`${key} is now ${enabled ? 'ACTIVE' : 'OFF'}`, 'success');
    } else {
      triggerAdminToast(res.error || 'Kill switch failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-black text-slate-900 dark:text-white">App Configuration Center</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 text-[10px] font-black font-mono">
              Live v{live.versionNumber}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-[#7045D8]" />
            <span>Role: <strong className="uppercase">{role}</strong> • Cache Key: <span className="font-mono">{live.cacheVersion}</span></span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              invalidateConfigCache();
              loadAll();
              triggerAdminToast('Configuration cache invalidated & synced from cloud', 'info');
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#241D48]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync &amp; Bust Cache</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] overflow-x-auto no-scrollbar">
        {[
          { id: 'global', label: 'Global Settings', icon: Settings },
          { id: 'features', label: 'Feature Control Matrix', icon: Sliders },
          { id: 'home', label: 'Home Screen Manager', icon: Layout },
          { id: 'publishing', label: 'Versions, Kill Switch & Rollback', icon: Rocket },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                activeTab === tab.id
                  ? 'bg-[#7045D8] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs font-bold text-slate-400">Loading App Configuration Center...</div>
      ) : (
        <>
          {activeTab === 'global' && (
            <GlobalSettingsTab draft={draft} onChange={setDraft} canEdit={canManage} />
          )}
          {activeTab === 'features' && (
            <FeatureControlManagerTab canEdit={canManage} adminEmail={adminEmail} />
          )}
          {activeTab === 'home' && (
            <HomeScreenManagerTab draft={draft} onChange={setDraft} canEdit={canManage} />
          )}
          {activeTab === 'publishing' && (
            <VersionPublishingTab
              draft={draft}
              live={live}
              versions={versions}
              canManage={canManage}
              canPublish={canPublish}
              canKillSwitch={canKillSwitch}
              busy={busy}
              onChangeDraft={setDraft}
              onSaveDraft={(n) => handleSaveOrPublish('draft', n)}
              onPublishNow={(n) => handleSaveOrPublish('publish', n)}
              onSchedulePublish={(n, dt) => handleSaveOrPublish('schedule', n, dt)}
              onRollback={handleRollback}
              onKillSwitch={handleKillSwitch}
            />
          )}
        </>
      )}
    </div>
  );
};
