import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone,
  Layers,
  Clock,
  KeyRound,
  Gift,
  Shield,
  TrendingUp,
  Terminal,
  Save,
  RefreshCw,
  FlaskConical,
  BellRing,
  Activity,
  UserCog,
  Lock,
  Power,
} from 'lucide-react';
import {
  AdMobConfig,
  AdminAdMobRole,
} from '../../types/admob';
import {
  loadAdMobConfig,
  saveAdMobConfig,
  fetchAdMobConfigFromCloud,
  setEmergencyKillSwitch,
} from '../../utils/admobService';
import {
  getAdminAdMobPermissions,
  saveVersionedAdMobConfig,
  evaluateAndFetchSmartAlerts,
} from '../../services/payment/adOptimizationService';
import { triggerHaptic } from '../../utils/audioFeedback';
import { triggerAdminToast } from '../../utils/adminToast';

// Sub-tabs
import { AdMobOverviewTab } from './admob/AdMobOverviewTab';
import { AdMobScreenPlacementsTab } from './admob/AdMobScreenPlacementsTab';
import { AdMobFrequencyLimitsTab } from './admob/AdMobFrequencyLimitsTab';
import { AdMobUnitIdsTab } from './admob/AdMobUnitIdsTab';
import { AdMobRewardedEconomyTab } from './admob/AdMobRewardedEconomyTab';
import { AdMobPrivacyComplianceTab } from './admob/AdMobPrivacyComplianceTab';
import { AdMobAnalyticsTab } from './admob/AdMobAnalyticsTab';
import { AdMobTestConsoleTab } from './admob/AdMobTestConsoleTab';
import { AdMobOptimizationSuiteTab } from './admob/AdMobOptimizationSuiteTab';
import { AdMobExperimentsTab } from './admob/AdMobExperimentsTab';
import { AdMobSmartAlertsTab } from './admob/AdMobSmartAlertsTab';
import { AdMobGovernanceTab } from './admob/AdMobGovernanceTab';

interface AdminAdMobControlSectionProps {
  adminEmail?: string;
  adminRole?: AdminAdMobRole;
}

type AdMobSubTab =
  | 'overview'
  | 'optimization'
  | 'screens'
  | 'frequency'
  | 'experiments'
  | 'alerts'
  | 'units'
  | 'rewards'
  | 'privacy'
  | 'analytics'
  | 'governance'
  | 'console';

type AdMobGroup = 'setup' | 'controls' | 'insights' | 'safety';

const TAB_GROUPS: Array<{
  id: AdMobGroup;
  label: string;
  tabs: Array<{ id: AdMobSubTab; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    id: 'setup',
    label: 'Setup',
    tabs: [
      { id: 'overview', label: 'Overview', icon: Megaphone },
      { id: 'units', label: 'Unit IDs', icon: KeyRound },
      { id: 'screens', label: 'Placements', icon: Layers },
    ],
  },
  {
    id: 'controls',
    label: 'Controls',
    tabs: [
      { id: 'frequency', label: 'Frequency', icon: Clock },
      { id: 'rewards', label: 'Rewards', icon: Gift },
      { id: 'optimization', label: 'Optimize', icon: Activity },
    ],
  },
  {
    id: 'insights',
    label: 'Insights',
    tabs: [
      { id: 'analytics', label: 'Analytics', icon: TrendingUp },
      { id: 'alerts', label: 'Alerts', icon: BellRing },
      { id: 'experiments', label: 'A/B Tests', icon: FlaskConical },
    ],
  },
  {
    id: 'safety',
    label: 'Safety',
    tabs: [
      { id: 'privacy', label: 'Privacy', icon: Shield },
      { id: 'governance', label: 'Versions', icon: UserCog },
      { id: 'console', label: 'Test Console', icon: Terminal },
    ],
  },
];

export const AdminAdMobControlSection: React.FC<AdminAdMobControlSectionProps> = ({
  adminEmail = 'Admin',
  adminRole: initialRole = 'super_admin',
}) => {
  const [config, setConfig] = useState<AdMobConfig>(() => loadAdMobConfig());
  const [activeTab, setActiveTab] = useState<AdMobSubTab>('overview');
  const [adminRole, setAdminRole] = useState<AdminAdMobRole>(initialRole);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [openAlertsCount, setOpenAlertsCount] = useState(0);

  const perms = getAdminAdMobPermissions(adminRole);

  useEffect(() => {
    fetchAdMobConfigFromCloud().then((cloudCfg) => {
      setConfig(cloudCfg);
      evaluateAndFetchSmartAlerts(cloudCfg).then((alerts) => {
        setOpenAlertsCount(alerts.filter((a) => a.status === 'OPEN').length);
      });
    });
  }, []);

  const handleConfigChange = (updated: AdMobConfig) => {
    if (!perms.canEditPlacements && !perms.canEditFrequency) {
      triggerAdminToast('Your role does not have permission to modify AdMob configuration.', 'error');
      return;
    }
    setConfig(updated);
    saveAdMobConfig(updated);
  };

  const handleCloudSave = async () => {
    if (!perms.canEditPlacements && !perms.canEditFrequency) {
      triggerAdminToast(`Role '${adminRole}' is read-only for AdMob configs.`, 'error');
      return;
    }
    setSaving(true);
    triggerHaptic('medium');
    const res = await saveVersionedAdMobConfig(
      config,
      `Admin optimization update (${activeTab})`,
      adminEmail,
      adminRole
    );
    setSaving(false);
    if (res.success) {
      triggerAdminToast(
        `AdMob config v${res.versionNumber || ''} saved & synced to cloud.`,
        'success'
      );
      evaluateAndFetchSmartAlerts(config).then((alerts) => {
        setOpenAlertsCount(alerts.filter((a) => a.status === 'OPEN').length);
      });
    } else {
      triggerAdminToast(res.error || 'Saved locally. Supabase is offline.', 'warning');
    }
  };

  const handleCloudRefresh = async () => {
    setRefreshing(true);
    triggerHaptic('light');
    const latest = await fetchAdMobConfigFromCloud();
    setConfig(latest);
    setRefreshing(false);
    triggerAdminToast('Latest AdMob config loaded from Supabase.', 'info');
  };

  const handleKillSwitch = async (killed: boolean) => {
    if (!perms.canTriggerKillSwitch) {
      triggerAdminToast('Only Super Admin or Monetization Manager can toggle the Kill Switch.', 'error');
      return;
    }
    triggerHaptic('medium');
    await setEmergencyKillSwitch(killed, adminEmail);
    const updated = loadAdMobConfig();
    setConfig(updated);
    if (killed) {
      triggerAdminToast('Emergency Ad Kill Switch activated!', 'error');
    } else {
      triggerAdminToast('Emergency Kill Switch disabled. Ads resumed.', 'success');
    }
  };

  const activeGroup = useMemo(() => {
    return TAB_GROUPS.find((g) => g.tabs.some((t) => t.id === activeTab)) || TAB_GROUPS[0];
  }, [activeTab]);

  // Support role restriction: zero financial or ad unit visibility
  if (adminRole === 'support') {
    return (
      <div className="space-y-4">
        <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-center space-y-3">
          <Lock className="w-9 h-9 text-rose-500 mx-auto" />
          <h3 className="text-sm font-black text-rose-900 dark:text-rose-200">
            Restricted Access (Support Role)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Support role cannot view AdMob financial metrics or edit Ad Unit IDs.
          </p>
          <button
            onClick={() => setAdminRole('super_admin')}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] cursor-pointer"
          >
            Back to Super Admin Preview
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. MINIMALIST HEADER & ACTIONS */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-1.5">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  AdMob Manager
                </h2>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                    config.testMode
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                  }`}
                >
                  {config.testMode ? 'Test Mode' : 'Live'}
                </span>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 dark:bg-[#241D48] text-slate-600 dark:text-slate-300 uppercase">
                  {adminRole.replace('_', ' ')}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Unit IDs, placements, frequency caps &amp; monetization controls
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleCloudRefresh}
              disabled={refreshing}
              className="flex-1 sm:flex-none px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {(perms.canEditPlacements || perms.canEditFrequency) && (
              <button
                onClick={handleCloudSave}
                disabled={saving}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold bg-[#7045D8] hover:bg-[#5E35C5] text-white flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Syncing...' : 'Save & Sync'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Status Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-[#31275E]">
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Global Ads</p>
              <p className={`text-xs font-black ${config.emergencyKillSwitch || !config.enabled ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {config.emergencyKillSwitch ? 'Killed' : config.enabled ? 'Active' : 'Paused'}
              </p>
            </div>
            {perms.canTriggerKillSwitch && (
              <button
                type="button"
                onClick={() => handleKillSwitch(!config.emergencyKillSwitch)}
                title={config.emergencyKillSwitch ? 'Turn Google Ads ON' : 'Turn Google Ads OFF'}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-black flex items-center gap-1 cursor-pointer transition-colors ${
                  config.emergencyKillSwitch || !config.enabled
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-600'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{config.emergencyKillSwitch || !config.enabled ? 'OFF' : 'ON'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setActiveTab('units');
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] text-left hover:bg-slate-100 dark:hover:bg-[#241D48] transition-colors cursor-pointer"
          >
            <p className="text-[10px] font-bold uppercase text-slate-400">Unit IDs</p>
            <p className="text-xs font-black text-slate-800 dark:text-slate-100">Manage Keys &rarr;</p>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setActiveTab('alerts');
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] text-left hover:bg-slate-100 dark:hover:bg-[#241D48] transition-colors cursor-pointer"
          >
            <p className="text-[10px] font-bold uppercase text-slate-400">Open Alerts</p>
            <p className={`text-xs font-black ${openAlertsCount > 0 ? 'text-amber-600' : 'text-slate-800 dark:text-slate-100'}`}>
              {openAlertsCount} Active
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setActiveTab('analytics');
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#130E26] text-left hover:bg-slate-100 dark:hover:bg-[#241D48] transition-colors cursor-pointer"
          >
            <p className="text-[10px] font-bold uppercase text-slate-400">Revenue</p>
            <p className="text-xs font-black text-slate-800 dark:text-slate-100">View Analytics &rarr;</p>
          </button>
        </div>
      </div>

      {/* 2. ORGANIZED 4-GROUP SEGMENTED NAV + SUB-PILLS (ZERO HORIZONTAL OVERFLOW) */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-2xl p-2.5 space-y-2">
        <div className="grid grid-cols-4 gap-1.5 bg-slate-100 dark:bg-[#130E26] p-1 rounded-xl">
          {TAB_GROUPS.map((group) => {
            const isGroupActive = activeGroup.id === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  if (!isGroupActive) {
                    setActiveTab(group.tabs[0].id);
                  }
                }}
                className={`py-2 px-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  isGroupActive
                    ? 'bg-white dark:bg-[#241D48] text-[#7045D8] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {activeGroup.tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const badge = tab.id === 'alerts' && openAlertsCount > 0 ? ` (${openAlertsCount})` : '';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setActiveTab(tab.id);
                }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  isActive
                    ? 'bg-[#7045D8] text-white shadow-xs'
                    : 'bg-slate-50 dark:bg-[#130E26] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#241D48]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}{badge}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. SUB-TAB VIEW RENDER */}
      {activeTab === 'overview' && (
        <AdMobOverviewTab
          config={config}
          onChange={handleConfigChange}
          onKillSwitch={handleKillSwitch}
        />
      )}

      {activeTab === 'optimization' && (
        <AdMobOptimizationSuiteTab
          config={config}
          onChange={handleConfigChange}
          readOnly={!perms.canEditFrequency}
        />
      )}

      {activeTab === 'screens' && (
        <AdMobScreenPlacementsTab
          config={config}
          onChange={handleConfigChange}
          readOnly={!perms.canEditPlacements}
        />
      )}

      {activeTab === 'frequency' && (
        <AdMobFrequencyLimitsTab
          config={config}
          onChange={handleConfigChange}
        />
      )}

      {activeTab === 'experiments' && (
        <AdMobExperimentsTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          readOnly={!perms.canManageExperiments}
          onConfigPromoted={handleCloudRefresh}
        />
      )}

      {activeTab === 'alerts' && (
        <AdMobSmartAlertsTab
          config={config}
          adminEmail={adminEmail}
          readOnly={!perms.canManageAlerts}
        />
      )}

      {activeTab === 'units' && (
        perms.canEditUnitIds ? (
          <AdMobUnitIdsTab config={config} onChange={handleConfigChange} />
        ) : (
          <div className="p-6 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-xs font-bold text-amber-800 dark:text-amber-300">
            🔒 Ad Unit IDs में परिवर्तन केवल Super Admin भूमिका के लिए सुरक्षित है।
          </div>
        )
      )}

      {activeTab === 'rewards' && (
        <AdMobRewardedEconomyTab
          config={config}
          onChange={handleConfigChange}
        />
      )}

      {activeTab === 'privacy' && (
        <AdMobPrivacyComplianceTab
          config={config}
          onChange={handleConfigChange}
        />
      )}

      {activeTab === 'analytics' && <AdMobAnalyticsTab />}

      {activeTab === 'governance' && (
        <AdMobGovernanceTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          onRoleChange={setAdminRole}
          onRollbackApplied={handleCloudRefresh}
        />
      )}

      {activeTab === 'console' && <AdMobTestConsoleTab />}
    </div>
  );
};

export default AdminAdMobControlSection;
