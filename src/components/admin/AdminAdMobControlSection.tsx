import React, { useState, useEffect } from 'react';
import {
  Power,
  RefreshCw,
  Save,
  Copy,
  Check,
  RotateCcw,
  Shield,
} from 'lucide-react';
import {
  AdMobConfig,
  AdMobPlatformUnits,
  AdminAdMobRole,
  ScreenId,
} from '../../types/admob';
import {
  loadAdMobConfig,
  saveAdMobConfig,
  fetchAdMobConfigFromCloud,
  syncAdMobConfigToCloud,
  setEmergencyKillSwitch,
  GOOGLE_TEST_AD_UNITS,
} from '../../utils/admobService';
import { saveVersionedAdMobConfig } from '../../services/payment/adOptimizationService';
import { triggerHaptic } from '../../utils/audioFeedback';
import { triggerAdminToast } from '../../utils/adminToast';

interface AdminAdMobControlSectionProps {
  adminEmail?: string;
  adminRole?: AdminAdMobRole;
}

type MinimalTab = 'overview' | 'units' | 'placements' | 'limits';

const TABS: Array<{ id: MinimalTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'units', label: 'Unit IDs' },
  { id: 'placements', label: 'Screens' },
  { id: 'limits', label: 'Limits' },
];

const SCREEN_LABELS: Record<ScreenId, string> = {
  home: 'Home',
  subjects: 'Subjects',
  chapters: 'Chapters',
  topics: 'Topics',
  pyq_practice: 'PYQ Exam (Locked)',
  mcq_practice: 'MCQ Exam (Locked)',
  test_result: 'Test Result',
  mistake_bank: 'Mistake Bank',
  bookmarks: 'Bookmarks',
  pdf_viewer: 'PDF Viewer',
};

const UNIT_FIELDS: Array<{ key: keyof AdMobPlatformUnits; label: string; hint: string }> = [
  { key: 'banner', label: 'Banner Unit ID', hint: 'Bottom or top strip ad' },
  { key: 'interstitial', label: 'Interstitial Unit ID', hint: 'Full-screen after quiz' },
  { key: 'rewarded', label: 'Rewarded Unit ID', hint: 'Optional unlock video' },
  { key: 'appOpen', label: 'App Open Unit ID', hint: 'Cold start / resume' },
  { key: 'native', label: 'Native Unit ID', hint: 'In-feed card ad' },
];

const TogglePill: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}> = ({ checked, onChange, disabled, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => {
      triggerHaptic('light');
      onChange(!checked);
    }}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
      checked ? 'bg-disha-purple' : 'bg-slate-300 dark:bg-slate-700'
    }`}
    aria-label={label || 'Toggle'}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

export const AdminAdMobControlSection: React.FC<AdminAdMobControlSectionProps> = ({
  adminEmail = 'Admin',
  adminRole = 'super_admin',
}) => {
  const [config, setConfig] = useState<AdMobConfig>(() => loadAdMobConfig());
  const [activeTab, setActiveTab] = useState<MinimalTab>('overview');
  const [platform, setPlatform] = useState<'android' | 'ios'>('android');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    fetchAdMobConfigFromCloud({ force: true }).then((cloudCfg) => {
      setConfig(cloudCfg);
    });
  }, []);

  const updateConfig = (updated: AdMobConfig) => {
    setConfig(updated);
    saveAdMobConfig(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    triggerHaptic('medium');
    try {
      saveAdMobConfig(config);

      const res = await saveVersionedAdMobConfig(
        config,
        `AdMob update (${activeTab})`,
        adminEmail,
        adminRole
      );

      if (res.success) {
        triggerAdminToast('AdMob settings saved & synced.', 'success');
        return;
      }

      // Fallback to direct cloud sync (admin_save_admob_config RPC / app_settings upsert)
      const fallbackOk = await syncAdMobConfigToCloud(config, adminEmail);
      if (fallbackOk) {
        triggerAdminToast('AdMob settings saved & synced.', 'success');
      } else {
        triggerAdminToast(res.error || 'Saved locally. Cloud sync failed.', 'warning');
      }
    } catch (err: any) {
      triggerAdminToast(err?.message || 'Failed to save AdMob settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    triggerHaptic('light');
    try {
      const latest = await fetchAdMobConfigFromCloud({ force: true });
      setConfig(latest);
      triggerAdminToast('Synced latest AdMob settings.', 'info');
    } catch (err: any) {
      triggerAdminToast(err?.message || 'Failed to sync AdMob settings.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleGlobalPower = async () => {
    const turningOff = config.enabled && !config.emergencyKillSwitch;
    triggerHaptic('medium');
    const optimistic = {
      ...config,
      enabled: !turningOff,
      emergencyKillSwitch: turningOff,
    };
    setConfig(optimistic);
    try {
      const synced = await setEmergencyKillSwitch(turningOff, adminEmail);
      if (!synced) {
        triggerAdminToast(
          'Saved locally, but Supabase cloud sync failed. Please check internet & click Save.',
          'warning'
        );
        return;
      }
      triggerAdminToast(
        turningOff ? 'All ads paused.' : 'All ads resumed.',
        turningOff ? 'warning' : 'success'
      );
    } catch (err: any) {
      triggerAdminToast(err?.message || 'Failed to toggle AdMob status.', 'error');
    }
  };

  const handleCopy = (val: string, key: string) => {
    triggerHaptic('light');
    if (navigator?.clipboard && val) {
      navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
      triggerAdminToast('Copied to clipboard', 'info');
    }
  };

  const handleUnitChange = (format: keyof AdMobPlatformUnits, value: string) => {
    const trimmed = value.trim();
    const nextUnits = {
      ...config.adUnits,
      [platform]: {
        ...config.adUnits[platform],
        [format]: trimmed,
      },
    };
    const legacyPatch: Partial<AdMobConfig> = {};
    if (platform === 'android' && (config as any)[format]) {
      (legacyPatch as any)[format] = {
        ...(config as any)[format],
        adUnitId: trimmed,
      };
    }
    updateConfig({
      ...config,
      adUnits: nextUnits,
      ...legacyPatch,
    });
  };

  const handleResetTestIds = () => {
    triggerHaptic('medium');
    updateConfig({
      ...config,
      testMode: true,
      appId: GOOGLE_TEST_AD_UNITS.appId,
      iosAppId: GOOGLE_TEST_AD_UNITS.iosAppId,
      adUnits: {
        android: { ...GOOGLE_TEST_AD_UNITS.android },
        ios: { ...GOOGLE_TEST_AD_UNITS.ios },
      },
      banner: { ...config.banner, adUnitId: GOOGLE_TEST_AD_UNITS.banner },
      interstitial: { ...config.interstitial, adUnitId: GOOGLE_TEST_AD_UNITS.interstitial },
      rewarded: { ...config.rewarded, adUnitId: GOOGLE_TEST_AD_UNITS.rewarded },
      appOpen: { ...config.appOpen, adUnitId: GOOGLE_TEST_AD_UNITS.appOpen },
      pdfRewarded: { ...config.pdfRewarded, adUnitId: GOOGLE_TEST_AD_UNITS.rewarded },
      nativeInFeed: { ...config.nativeInFeed, adUnitId: GOOGLE_TEST_AD_UNITS.native },
    });
    triggerAdminToast('Reset to Google official Test IDs.', 'info');
  };

  const adsActive = config.enabled && !config.emergencyKillSwitch;
  const platformUnits = config.adUnits?.[platform] || GOOGLE_TEST_AD_UNITS[platform];
  const isTestBanner =
    platformUnits.banner === GOOGLE_TEST_AD_UNITS[platform].banner;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* MINIMAL HEADER */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  AdMob
                </h2>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                    adsActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {adsActive ? 'Active' : 'Paused'}
                </span>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                    config.testMode
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-disha-purple/15 text-disha-purple-deep dark:text-[#C4B5FD]'
                  }`}
                >
                  {config.testMode ? 'Test' : 'Live'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Simple ad &amp; unit ID controls
              </p>
            </div>

            <button
              type="button"
              onClick={handleGlobalPower}
              title={adsActive ? 'Pause all ads' : 'Resume ads'}
              className={`sm:hidden px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                adsActive
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-600'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{adsActive ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGlobalPower}
              className={`hidden sm:flex px-3 py-2 rounded-xl text-xs font-bold border items-center gap-1.5 cursor-pointer transition-colors ${
                adsActive
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-600 hover:bg-rose-500/20'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{adsActive ? 'Ads ON' : 'Ads OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex-1 sm:flex-none px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-ink-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-700 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold bg-disha-purple hover:bg-disha-purple text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        </div>

        {/* SINGLE-ROW 4-TAB BAR */}
        <div className="grid grid-cols-4 gap-1.5 bg-slate-100 dark:bg-ink-900 p-1 rounded-xl mt-4">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setActiveTab(tab.id);
                }}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Quick Toggles */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] divide-y divide-slate-100 dark:divide-ink-600">
            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Test Mode</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Keep ON while testing to avoid AdMob policy issues
                </p>
              </div>
              <TogglePill
                checked={config.testMode}
                label="Test Mode"
                onChange={(val) => updateConfig({ ...config, testMode: val })}
              />
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Ad-Free for Premium Users
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hide all ads for active paid subscribers
                </p>
              </div>
              <TogglePill
                checked={config.premiumUsersExempt}
                label="Ad-Free for Premium Users"
                onChange={(val) =>
                  updateConfig({
                    ...config,
                    premiumUsersExempt: val,
                    targetAudience: val ? 'free_only' : 'all',
                  })
                }
              />
            </div>
          </div>

          {/* Ad Formats */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Ad Formats
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                {isTestBanner ? 'Using Test Banner' : 'Custom Banner ID'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Banner */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200/70 dark:border-ink-600 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Banner</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sticky screen strip
                    </p>
                  </div>
                  <TogglePill
                    checked={config.formats.banner.enabled}
                    label="Banner Ads"
                    onChange={(val) =>
                      updateConfig({
                        ...config,
                        formats: {
                          ...config.formats,
                          banner: { ...config.formats.banner, enabled: val },
                        },
                        banner: { ...config.banner, enabled: val },
                      })
                    }
                  />
                </div>
                {config.formats.banner.enabled && (
                  <div className="flex gap-1.5 pt-1">
                    {(['BOTTOM_CENTER', 'TOP_CENTER'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() =>
                          updateConfig({
                            ...config,
                            formats: {
                              ...config.formats,
                              banner: { ...config.formats.banner, position: pos },
                            },
                          })
                        }
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          config.formats.banner.position === pos
                            ? 'bg-disha-purple text-white'
                            : 'bg-white dark:bg-ink-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600'
                        }`}
                      >
                        {pos === 'BOTTOM_CENTER' ? 'Bottom' : 'Top'}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Interstitial */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200/70 dark:border-ink-600 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Interstitial</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Full-screen after test
                  </p>
                </div>
                <TogglePill
                  checked={config.formats.interstitial.enabled}
                  label="Interstitial Ads"
                  onChange={(val) =>
                    updateConfig({
                      ...config,
                      formats: { ...config.formats, interstitial: { enabled: val } },
                      interstitial: { ...config.interstitial, enabled: val },
                    })
                  }
                />
              </div>

              {/* Rewarded */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200/70 dark:border-ink-600 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Rewarded</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Watch video to unlock
                  </p>
                </div>
                <TogglePill
                  checked={config.formats.rewarded.enabled}
                  label="Rewarded Ads"
                  onChange={(val) =>
                    updateConfig({
                      ...config,
                      formats: { ...config.formats, rewarded: { enabled: val } },
                      rewarded: { ...config.rewarded, enabled: val },
                      pdfRewarded: { ...config.pdfRewarded, enabled: val },
                    })
                  }
                />
              </div>

              {/* App Open */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200/70 dark:border-ink-600 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">App Open</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Shown on app launch
                  </p>
                </div>
                <TogglePill
                  checked={config.formats.appOpen.enabled}
                  label="App Open Ads"
                  onChange={(val) =>
                    updateConfig({
                      ...config,
                      formats: {
                        ...config.formats,
                        appOpen: { ...config.formats.appOpen, enabled: val },
                      },
                      appOpen: { ...config.appOpen, enabled: val },
                    })
                  }
                />
              </div>

              {/* Native */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200/70 dark:border-ink-600 flex items-center justify-between sm:col-span-2">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Native In-Feed</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Blends inside chapter &amp; topic lists
                  </p>
                </div>
                <TogglePill
                  checked={config.formats.native.enabled}
                  label="Native Ads"
                  onChange={(val) =>
                    updateConfig({
                      ...config,
                      formats: {
                        ...config.formats,
                        native: { ...config.formats.native, enabled: val },
                      },
                      nativeInFeed: { ...config.nativeInFeed, enabled: val },
                    })
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: UNIT IDS */}
      {activeTab === 'units' && (
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex bg-slate-100 dark:bg-ink-900 p-1 rounded-xl self-start">
              {(['android', 'ios'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setPlatform(p);
                  }}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer transition-colors ${
                    platform === p
                      ? 'bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetTestIds}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-700 inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Test IDs</span>
            </button>
          </div>

          {/* App ID */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {platform === 'android' ? 'Android App ID' : 'iOS App ID'}
              </label>
              <span className="text-[11px] text-slate-400">ca-app-pub-...~...</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={platform === 'android' ? config.appId : config.iosAppId || ''}
                onChange={(e) =>
                  updateConfig(
                    platform === 'android'
                      ? { ...config, appId: e.target.value.trim() }
                      : { ...config, iosAppId: e.target.value.trim() }
                  )
                }
                placeholder="ca-app-pub-xxxxxxxxxxxxxxxx~yyyyyyyyyy"
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-900 dark:text-white focus:outline-none focus:border-disha-purple"
              />
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    platform === 'android' ? config.appId : config.iosAppId || '',
                    'appId'
                  )
                }
                className="px-3 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Copy App ID"
              >
                {copiedKey === 'appId' ? (
                  <Check className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Ad Unit IDs */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-ink-600">
            {UNIT_FIELDS.map(({ key, label, hint }) => {
              const val = platformUnits[key] || '';
              const isTest = val === GOOGLE_TEST_AD_UNITS[platform][key];
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {label}
                    </label>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isTest
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {isTest ? 'Test ID' : 'Live ID'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => handleUnitChange(key, e.target.value)}
                      placeholder={hint}
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-900 dark:text-white focus:outline-none focus:border-disha-purple"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(val, key)}
                      className="px-3 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 cursor-pointer"
                      aria-label={`Copy ${label}`}
                    >
                      {copiedKey === key ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: SCREENS */}
      {activeTab === 'placements' && (
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] divide-y divide-slate-100 dark:divide-ink-600">
          {(Object.keys(SCREEN_LABELS) as ScreenId[]).map((screenId) => {
            const locked = screenId === 'pyq_practice' || screenId === 'mcq_practice';
            const placement = config.screenPlacements[screenId] || { enabled: false };
            const updateScreen = (patch: Partial<typeof placement>) => {
              if (locked) return;
              updateConfig({
                ...config,
                screenPlacements: {
                  ...config.screenPlacements,
                  [screenId]: { ...placement, ...patch },
                },
              });
            };

            return (
              <div
                key={screenId}
                className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-center justify-between sm:justify-start gap-3">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {SCREEN_LABELS[screenId]}
                  </span>
                  <TogglePill
                    checked={!locked && !!placement.enabled}
                    disabled={locked}
                    label={SCREEN_LABELS[screenId]}
                    onChange={(val) => updateScreen({ enabled: val })}
                  />
                </div>

                {!locked && placement.enabled && (
                  <div className="flex items-center gap-1.5">
                    {(['banner', 'native', 'interstitial'] as const).map((fmt) => {
                      const active = !!placement[fmt];
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            triggerHaptic('light');
                            updateScreen({ [fmt]: !active });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer transition-colors ${
                            active
                              ? 'bg-disha-purple text-white'
                              : 'bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {fmt}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: LIMITS & PRIVACY */}
      {activeTab === 'limits' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[
              {
                key: 'minInterstitialIntervalSeconds' as const,
                label: 'Interstitial Cooldown (sec)',
                min: 30,
              },
              {
                key: 'quizzesPerInterstitial' as const,
                label: 'Quizzes per Interstitial',
                min: 1,
              },
              {
                key: 'maxInterstitialsPerDay' as const,
                label: 'Max Interstitials / Day',
                min: 1,
              },
              {
                key: 'maxTotalAdsPerDay' as const,
                label: 'Max Total Ads / Day',
                min: 1,
              },
              {
                key: 'appOpenCooldownHours' as const,
                label: 'App Open Cooldown (hours)',
                min: 1,
              },
            ].map(({ key, label, min }) => (
              <div key={key} className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {label}
                </label>
                <input
                  type="number"
                  min={min}
                  value={config.frequencyControl[key]}
                  onChange={(e) => {
                    const num = Math.max(min, Number(e.target.value) || min);
                    updateConfig({
                      ...config,
                      frequencyControl: { ...config.frequencyControl, [key]: num },
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl text-sm font-bold bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-900 dark:text-white focus:outline-none focus:border-disha-purple"
                />
              </div>
            ))}
          </div>

          {/* Video Notes Coin Economy */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Video Notes Coin Economy
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                YouTube Video Notes के लिए शुरुआती कॉइन्स, Ad रिवॉर्ड और प्रति कॉइन मिनट कंट्रोल करें
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {[
                { key: 'newUserCoins' as const, label: 'New User Coins', min: 0, fallback: 10 },
                { key: 'coinsPerRewardedAd' as const, label: 'Coins / Full Video Ad', min: 1, fallback: 5 },
                { key: 'minutesPerCoin' as const, label: 'Minutes / 1 Coin', min: 1, fallback: 10 },
              ].map(({ key, label, min, fallback }) => {
                const currentCoinsCfg = config.videoNotesCoins || {
                  newUserCoins: 10,
                  coinsPerRewardedAd: 5,
                  minutesPerCoin: 10,
                };
                return (
                  <div key={key} className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {label}
                    </label>
                    <input
                      type="number"
                      min={min}
                      value={currentCoinsCfg[key] ?? fallback}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        const num = Number.isFinite(parsed) ? Math.max(min, parsed) : fallback;
                        updateConfig({
                          ...config,
                          videoNotesCoins: {
                            ...currentCoinsCfg,
                            [key]: num,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl text-sm font-bold bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-900 dark:text-white focus:outline-none focus:border-disha-purple"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] divide-y divide-slate-100 dark:divide-ink-600">
            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-disha-purple shrink-0" />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Hide Ads on Checkout
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Never show ads during payment flow
                  </p>
                </div>
              </div>
              <TogglePill
                checked={config.frequencyControl.suppressOnCheckout !== false}
                label="Hide Ads on Checkout"
                onChange={(val) =>
                  updateConfig({
                    ...config,
                    frequencyControl: { ...config.frequencyControl, suppressOnCheckout: val },
                  })
                }
              />
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Non-Personalized Ads Only
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Disable interest-based ad targeting
                </p>
              </div>
              <TogglePill
                checked={config.privacyCompliance.nonPersonalizedAdsOnly}
                label="Non-Personalized Ads"
                onChange={(val) =>
                  updateConfig({
                    ...config,
                    privacyCompliance: {
                      ...config.privacyCompliance,
                      nonPersonalizedAdsOnly: val,
                    },
                  })
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAdMobControlSection;
