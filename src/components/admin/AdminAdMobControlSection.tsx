import React, { useState, useEffect } from 'react';
import {
  Power,
  RefreshCw,
  Save,
  Copy,
  Check,
  ClipboardPaste,
  RotateCcw,
  Shield,
} from 'lucide-react';
import { Switch } from '../ui/Switch';
import {
  AdMobConfig,
  AdMobPlatformUnits,
  AdminAdMobRole,
  RewardType,
  ScreenId,
} from '../../types/admob';
import {
  ADMOB_UX_PRESETS,
  applyAdMobUxPreset,
  loadAdMobConfig,
  saveAdMobConfig,
  fetchAdMobConfigFromCloud,
  syncAdMobConfigToCloud,
  setEmergencyKillSwitch,
  getAdMobDiagnosticSnapshot,
  triggerR2ConfigPublish,
  clearAdMobErrorLog,
  GOOGLE_TEST_AD_UNITS,
} from '../../utils/admobService';
import { saveVersionedAdMobConfig } from '../../services/payment/adOptimizationService';
import { triggerHaptic } from '../../utils/audioFeedback';
import { triggerAdminToast } from '../../utils/adminToast';

interface AdminAdMobControlSectionProps {
  adminEmail?: string;
  adminRole?: AdminAdMobRole;
}

type MinimalTab = 'overview' | 'units' | 'placements' | 'video_notes' | 'limits';

const TABS: Array<{ id: MinimalTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'units', label: 'Unit IDs' },
  { id: 'placements', label: 'Screens' },
  { id: 'video_notes', label: 'Video Notes' },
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
  ai_video_notes: 'AI Video Notes (YouTube)',
  current_affairs: 'Current Affairs / News',
};

const SCREEN_UX_HINTS: Record<ScreenId, string> = {
  home: 'Best: Sticky bottom banner only',
  subjects: 'Best: Off (not mapped in current banner shell)',
  chapters: 'Best: Subtle house promo card every 8 items (not AdMob Native)',
  topics: 'Best: Subtle house promo card every 8 items (not AdMob Native)',
  pyq_practice: 'Always zero ads during live practice',
  mcq_practice: 'Always zero ads during active exam',
  test_result: 'Interstitial after quiz (banner not mapped in overlay shell)',
  mistake_bank: 'Best: Off or sticky banner (mapped in current shell)',
  bookmarks: 'Zero-ad in current shell (banner toggle inactive)',
  pdf_viewer: 'Opt-in rewarded download only (banner hidden while PDF open)',
  ai_video_notes: 'Best: Rewarded coins only (full tab available)',
  current_affairs: 'Best: Off (clean reading flow)',
};

const REWARDED_PERK_META: Array<{ key: Exclude<RewardType, 'video_notes_coins'>; label: string; hint: string }> = [
  { key: 'ai_doubts', label: 'Disha AI Doubts', hint: 'Bonus doubts per rewarded ad' },
  { key: 'pdf_download', label: 'PDF Download', hint: 'Free PDF unlocks per ad' },
  { key: 'mock_test_pass', label: 'Mock Test Pass', hint: 'Passes unlocked per ad' },
  { key: 'ad_free_hour', label: 'Ad-Free Hour', hint: 'Hours granted per ad' },
];

const UNIT_FIELDS: Array<{ key: keyof AdMobPlatformUnits; label: string; hint: string }> = [
  { key: 'banner', label: 'Banner Unit ID', hint: 'AdMob format: Banner (bottom/top strip)' },
  { key: 'interstitial', label: 'Interstitial Unit ID', hint: 'AdMob format: Interstitial (after quiz / full-screen)' },
  { key: 'rewarded', label: 'Rewarded Unit ID', hint: 'AdMob format: Rewarded (NOT Rewarded Interstitial!)' },
  { key: 'appOpen', label: 'App Open Unit ID', hint: 'AdMob format: App open (cold start / resume)' },
  { key: 'native', label: 'Native Unit ID', hint: 'AdMob format: Native advanced (in-feed card)' },
];

const TogglePill: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}> = ({ checked, onChange, disabled, label }) => (
  <Switch
    checked={checked}
    onChange={onChange}
    disabled={disabled}
    label={label || 'Toggle'}
    size="sm"
    variant="admin"
  />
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
  const [publishingR2, setPublishingR2] = useState(false);
  const [r2LastUpdated, setR2LastUpdated] = useState<string | null>(null);
  const [errorClearTick, setErrorClearTick] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const checkR2AdMobTimestamp = React.useCallback(async () => {
    try {
      const { getR2PublicSetting } = await import('../../utils/r2PublicConfig');
      const r2Cfg = await getR2PublicSetting<any>('admob_config', { force: true });
      setR2LastUpdated(typeof r2Cfg?.lastUpdated === 'string' ? r2Cfg.lastUpdated : null);
    } catch {
      setR2LastUpdated(null);
    }
  }, []);

  useEffect(() => {
    fetchAdMobConfigFromCloud({ force: true }).then((cloudCfg) => {
      setConfig(cloudCfg);
    });
    void checkR2AdMobTimestamp();
  }, [checkR2AdMobTimestamp]);

  const saveDraftTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDraftRef = React.useRef<AdMobConfig | null>(null);

  const clearPendingDraft = React.useCallback(() => {
    if (saveDraftTimerRef.current) {
      clearTimeout(saveDraftTimerRef.current);
      saveDraftTimerRef.current = null;
    }
    pendingDraftRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (saveDraftTimerRef.current) {
        clearTimeout(saveDraftTimerRef.current);
        saveDraftTimerRef.current = null;
      }
      if (pendingDraftRef.current) {
        saveAdMobConfig(pendingDraftRef.current);
        pendingDraftRef.current = null;
      }
    };
  }, []);

  const updateConfig = (updated: AdMobConfig) => {
    setConfig(updated);
    pendingDraftRef.current = updated;
    if (saveDraftTimerRef.current) clearTimeout(saveDraftTimerRef.current);
    saveDraftTimerRef.current = setTimeout(() => {
      saveDraftTimerRef.current = null;
      pendingDraftRef.current = null;
      saveAdMobConfig(updated);
    }, 300);
  };

  const handleSave = async () => {
    const configToSave = pendingDraftRef.current ?? config;
    clearPendingDraft();
    setSaving(true);
    triggerHaptic('medium');
    try {
      saveAdMobConfig(configToSave);

      const res = await saveVersionedAdMobConfig(
        configToSave,
        `AdMob update (${activeTab})`,
        adminEmail,
        adminRole
      );

      let cloudOk = res.success;
      if (!cloudOk) {
        // Fallback to direct cloud sync (admin_save_admob_config RPC / app_settings upsert)
        cloudOk = await syncAdMobConfigToCloud(configToSave, adminEmail);
      }

      if (!cloudOk) {
        triggerAdminToast(res.error || 'Saved locally. Cloud sync failed.', 'warning');
        return;
      }

      const r2Res = await triggerR2ConfigPublish();
      if (r2Res.ok) {
        triggerAdminToast('AdMob saved & R2 publish started (live in 2–5 min).', 'success');
      } else {
        triggerAdminToast(
          `Saved to Supabase, but R2 publish failed: ${r2Res.error || 'unknown error'}`,
          'warning'
        );
      }
      void checkR2AdMobTimestamp();
    } catch (err: any) {
      triggerAdminToast(err?.message || 'Failed to save AdMob settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishR2 = async () => {
    if (publishingR2) return;
    setPublishingR2(true);
    triggerHaptic('medium');
    try {
      const r2Res = await triggerR2ConfigPublish();
      if (r2Res.ok) {
        triggerAdminToast(r2Res.message || 'R2 publish started (live in 2–5 min).', 'success');
      } else {
        triggerAdminToast(r2Res.error || 'Failed to trigger R2 publish.', 'warning');
      }
    } finally {
      setPublishingR2(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    triggerHaptic('light');
    try {
      const latest = await fetchAdMobConfigFromCloud({ force: true });
      clearPendingDraft();
      setConfig(latest);
      await checkR2AdMobTimestamp();
      triggerAdminToast('Synced latest AdMob settings.', 'info');
    } catch (err: any) {
      triggerAdminToast(err?.message || 'Failed to sync AdMob settings.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleGlobalPower = async () => {
    const base = pendingDraftRef.current ?? config;
    clearPendingDraft();
    const turningOff = base.enabled && !base.emergencyKillSwitch;
    triggerHaptic('medium');
    const optimistic = {
      ...base,
      enabled: !turningOff,
      emergencyKillSwitch: turningOff,
    };
    setConfig(optimistic);
    saveAdMobConfig(optimistic);
    try {
      const synced = await setEmergencyKillSwitch(turningOff, adminEmail);
      if (!synced) {
        triggerAdminToast(
          'Saved locally, but Supabase cloud sync failed. Please check internet & click Save.',
          'warning'
        );
        return;
      }
      const r2Res = await triggerR2ConfigPublish();
      if (r2Res.ok) {
        triggerAdminToast(
          turningOff ? 'All ads paused & R2 publish started.' : 'All ads resumed & R2 publish started.',
          turningOff ? 'warning' : 'success'
        );
      } else {
        triggerAdminToast(
          `${turningOff ? 'Ads paused' : 'Ads resumed'} in Supabase; R2 publish pending.`,
          'warning'
        );
      }
      void checkR2AdMobTimestamp();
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

  const handlePaste = async (onValue: (val: string) => void, label: string) => {
    triggerHaptic('light');
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = String(text || '').trim();
      if (!cleaned) {
        triggerAdminToast('Clipboard is empty', 'warning');
        return;
      }
      onValue(cleaned);
      triggerAdminToast(`${label} pasted — click Save to apply`, 'success');
    } catch {
      triggerAdminToast('Clipboard access blocked — long-press input to paste', 'warning');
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
    if (platform === 'android') {
      if ((config as any)[format]) {
        (legacyPatch as any)[format] = {
          ...(config as any)[format],
          adUnitId: trimmed,
        };
      }
      if (format === 'rewarded') {
        legacyPatch.pdfRewarded = {
          ...(config.pdfRewarded || { enabled: true }),
          adUnitId: trimmed,
        };
      }
      if (format === 'native') {
        legacyPatch.nativeInFeed = {
          ...(config.nativeInFeed || { enabled: true }),
          adUnitId: trimmed,
        };
      }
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
      <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-[#111110] tracking-tight">
                  AdMob
                </h2>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
 adsActive
 ? 'bg-[#EAF2EF] text-[#093E30]'
 : 'bg-[#FCEEEB] text-[#B8422B]'
 }`}
                >
                  {adsActive ? 'Ads On' : 'Ads Off'}
                </span>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                    config.testMode
                      ? 'bg-[#FBF2E1] text-[#9E6312]'
                      : 'bg-[#F1EFEA] text-[#4A4A46]'
                  }`}
                >
                  {config.testMode ? 'Test IDs' : 'Live IDs'}
                </span>
              </div>
              <p className="text-xs text-[#7D7C76] mt-0.5">
                Simple ad &amp; unit ID controls
              </p>
            </div>

            <button
              type="button"
              onClick={handleGlobalPower}
              title={adsActive ? 'Pause all ads' : 'Resume ads'}
              className={`sm:hidden px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
 adsActive
 ? 'bg-[#EAF2EF] border-[#C9DDD5] text-[#093E30]'
 : 'bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B]'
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
 ? 'bg-[#EAF2EF] border-[#C9DDD5] text-[#093E30] hover:bg-[#EAF2EF]'
 : 'bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B] hover:bg-[#FCEEEB]'
 }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{adsActive ? 'Ads ON' : 'Ads OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex-1 sm:flex-none px-3 py-2 rounded-xl text-xs font-bold bg-[#F1EFEA] text-[#4A4A46] hover:bg-[#E8E5DF] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold bg-[#111110] hover:bg-[#111110] text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        </div>

        {/* 5-TAB BAR (wraps cleanly on narrow mobile so Unit IDs is never hidden) */}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 bg-[#F1EFEA] p-1 rounded-xl mt-4">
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
                className={`shrink-0 whitespace-nowrap py-2 px-3 sm:px-2 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
 active
 ? 'bg-white text-[#0E5A46]'
 : 'text-[#7D7C76] hover:text-[#111110]'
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
          {/* 1-Click UX Presets */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                Quick UX Presets
              </h3>
              <span className="text-[11px] font-semibold text-[#7D7C76]">
                Click Save after choosing
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {ADMOB_UX_PRESETS.map((preset) => {
                const isSelected = config.frequencyControl?.activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('medium');
                      updateConfig(applyAdMobUxPreset(config, preset.id));
                      triggerAdminToast(`Applied "${preset.label}" preset. Click Save to sync.`, 'info');
                    }}
                    className={`p-3 rounded-xl border-[0.75px] text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EAF2EF] border-[#0E5A46] text-[#093E30]'
                        : 'bg-[#FAF9F7] border-[#E8E5DF] text-[#111110] hover:border-[#0E5A46]/50'
                    }`}
                  >
                    <p className="text-xs font-black flex items-center justify-between gap-1">
                      <span>{preset.label}</span>
                      {preset.id === 'gentle' && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-[#0E5A46]">
                          Recommended
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#7D7C76] mt-1 leading-snug">
                      {preset.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('medium');
                updateConfig({
                  ...config,
                  enabled: true,
                  emergencyKillSwitch: false,
                  coldStartOnly: {
                    ...(config.coldStartOnly || {
                      minDaysSinceRegistration: 0,
                      fallbackToInterstitial: true,
                    }),
                    enabled: false,
                    suppressOtherAutoAds: false,
                    allowOnlyVideoNotesAds: false,
                    minDaysSinceRegistration: 0,
                  },
                  formats: {
                    banner: { ...config.formats.banner, enabled: true },
                    interstitial: { ...config.formats.interstitial, enabled: true },
                    rewarded: { ...config.formats.rewarded, enabled: true },
                    appOpen: {
                      ...config.formats.appOpen,
                      enabled: true,
                      showOnColdStart: true,
                      showOnResume: true,
                    },
                    native: { ...config.formats.native, enabled: true },
                  },
                  banner: { ...config.banner, enabled: true, showOnHome: true, showOnResults: true },
                  interstitial: { ...config.interstitial, enabled: true },
                  rewarded: { ...config.rewarded, enabled: true },
                  appOpen: {
                    ...config.appOpen,
                    enabled: true,
                    showOnColdStart: true,
                    showOnResume: true,
                  },
                  pdfRewarded: {
                    ...(config.pdfRewarded || { adUnitId: config.adUnits.android.rewarded }),
                    enabled: true,
                  },
                  nativeInFeed: {
                    ...(config.nativeInFeed || {
                      adUnitId: config.adUnits.android.native,
                      feedInterval: 8,
                    }),
                    enabled: true,
                    showInTopics: true,
                    showInChapters: true,
                  },
                  videoNotesCoins: {
                    newUserCoins: 10,
                    coinsPerRewardedAd: 5,
                    minutesPerCoin: 10,
                    requireCoins: true,
                    dailyRewardedLimit: 8,
                    ...(config.videoNotesCoins || {}),
                    rewardedEnabled: true,
                    interstitialOnGenerate: true,
                  },
                  frequencyControl: {
                    ...config.frequencyControl,
                    newUserGraceSessions: 0,
                  },
                  screenPlacements: {
                    ...config.screenPlacements,
                    home: { enabled: true, banner: true, interstitial: false, native: false },
                    subjects: { enabled: true, banner: true, interstitial: false, native: true },
                    chapters: { enabled: true, banner: true, interstitial: false, native: true },
                    topics: { enabled: true, banner: true, interstitial: false, native: true },
                    test_result: { enabled: true, banner: true, interstitial: true, native: true },
                    mistake_bank: { enabled: true, banner: true, interstitial: false, native: false },
                    bookmarks: { enabled: true, banner: true, interstitial: false, native: false },
                    pdf_viewer: { enabled: true, banner: false, interstitial: false, native: false },
                    ai_video_notes: { enabled: true, banner: true, interstitial: true, native: false },
                    current_affairs: { enabled: true, banner: true, interstitial: false, native: false },
                    // Keep active exams locked zero-ad for student safety & AdMob policy
                    pyq_practice: { enabled: true, banner: false, interstitial: false, native: false },
                    mcq_practice: { enabled: true, banner: false, interstitial: false, native: false },
                  },
                });
                triggerAdminToast('All ads turned ON (exam screens stay ad-free). Click Save to apply!', 'success');
              }}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-[#0E5A46] hover:bg-[#093E30] text-white cursor-pointer transition-colors"
            >
              Turn All Ads ON (Disable Cold-Start Lock &amp; Grace)
            </button>
          </div>

          {/* Live Ad & Coin Health Check */}
          {(() => {
            void errorClearTick;
            const diag = getAdMobDiagnosticSnapshot('home', false);
            const cloudTs = config.lastUpdated ? Date.parse(config.lastUpdated) : 0;
            const r2Ts = r2LastUpdated ? Date.parse(r2LastUpdated) : 0;
            const isR2Behind =
              Number.isFinite(cloudTs) &&
              cloudTs > 0 &&
              (!Number.isFinite(r2Ts) || r2Ts <= 0 || cloudTs - r2Ts > 60_000);
            return (
              <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#0E5A46]" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#111110]">
                      Live Ad &amp; Coin Health Check (Free User Preview)
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isR2Behind && (
                      <button
                        type="button"
                        onClick={handlePublishR2}
                        disabled={publishingR2}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF6E7] text-[#8A5A00] border border-[#EED9A5] cursor-pointer"
                      >
                        {publishingR2 ? 'Publishing...' : 'Publish R2'}
                      </button>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        diag.enabled && !diag.emergencyKillSwitch && !diag.disableAllAdsKillSwitch
                          ? 'bg-[#E6F4EF] text-[#0E5A46]'
                          : 'bg-[#FBEAE7] text-[#B8422B]'
                      }`}
                    >
                      {diag.emergencyKillSwitch || diag.disableAllAdsKillSwitch
                        ? 'Kill Switch ON'
                        : !diag.enabled
                          ? 'Master OFF'
                          : diag.testMode
                            ? 'Config Active (Test)'
                            : 'Config Active (Live)'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70">
                    <p className="text-[11px] text-[#7D7C76]">Platform</p>
                    <p className="font-bold text-[#111110] mt-0.5">
                      {diag.platform === 'native' ? 'Native Android/iOS' : 'Web / PWA'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70">
                    <p className="text-[11px] text-[#7D7C76]">Ads Today</p>
                    <p className="font-bold text-[#111110] mt-0.5 tabular-nums">
                      {diag.dailyTotalUsed} / {diag.maxTotalPerDay || '∞'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70">
                    <p className="text-[11px] text-[#7D7C76]">Grace / Launches</p>
                    <p className="font-bold text-[#111110] mt-0.5 tabular-nums">
                      {diag.gracePeriod
                        ? `Grace (${diag.graceSessionsRemaining} left)`
                        : `Active (#${diag.appLaunchCount})`}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70">
                    <p className="text-[11px] text-[#7D7C76]">R2 CDN Config</p>
                    <p className={`font-bold mt-0.5 ${isR2Behind ? 'text-[#9E6312]' : 'text-[#0E5A46]'}`}>
                      {r2LastUpdated ? (isR2Behind ? 'Behind Supabase' : 'Synced') : 'Unknown'}
                    </p>
                  </div>
                </div>
                {(() => {
                  const units = config.adUnits?.android || {};
                  const groups = new Map<string, string[]>();
                  for (const fmt of ['banner', 'interstitial', 'rewarded', 'appOpen', 'native'] as const) {
                    const id = String(units[fmt] || '').trim();
                    if (!id) continue;
                    const arr = groups.get(id) || [];
                    arr.push(fmt);
                    groups.set(id, arr);
                  }
                  const dupes = Array.from(groups.entries()).filter(([, list]) => list.length > 1);
                  if (dupes.length === 0) return null;
                  return (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-medium text-[#8A5A00] bg-[#FDF6E7] border border-[#EED9A5] rounded-xl px-3 py-2 break-words [overflow-wrap:anywhere]">
                      <span className="min-w-0 flex-1">
                        Duplicate Android Ad Unit ID detected:{' '}
                        {dupes.map(([id, list], i) => (
                          <span key={id}>
                            {i > 0 ? ' · ' : ''}
                            <strong className="font-bold">{list.join(' + ')}</strong> share{' '}
                            <code className="font-mono text-[10.5px]">{id}</code>
                          </span>
                        ))}
                        . Each format needs its own separate Ad Unit ID in AdMob Console.
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('units')}
                        className="shrink-0 self-start sm:self-center px-2.5 py-1 rounded-lg bg-white border border-[#EED9A5] font-bold text-[#8A5A00] cursor-pointer"
                      >
                        Unit IDs खोलें →
                      </button>
                    </div>
                  );
                })()}
                {diag.lastAdError && (
                  <div className="flex items-start justify-between gap-2 text-[11px] font-medium text-[#B8422B] bg-[#FCEEEB] border border-[#EBC8C0] rounded-xl px-3 py-2">
                    <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                      Last SDK Error ({diag.lastAdError.format}
                      {diag.lastAdError.code !== undefined ? ` #${diag.lastAdError.code}` : ''}):{' '}
                      {diag.lastAdError.message}
                      {diag.lastAdError.adUnitId ? ` [${diag.lastAdError.adUnitId}]` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearAdMobErrorLog();
                        setErrorClearTick((t) => t + 1);
                      }}
                      className="shrink-0 underline font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
                {diag.blockedReason && (
                  <p className="text-[11px] font-medium text-[#8A5A00] bg-[#FDF6E7] border border-[#EED9A5] rounded-xl px-3 py-2 break-words">
                    Note: {diag.blockedReason}
                  </p>
                )}
              </div>
            );
          })()}

          {/* Quick Toggles */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] divide-y divide-[#F1EFEA]">
            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-[#111110]">Test Mode</p>
                <p className="text-xs text-[#7D7C76]">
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
                <p className="text-sm font-bold text-[#111110]">
                  Ad-Free for Premium Users
                </p>
                <p className="text-xs text-[#7D7C76]">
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

          {/* Cold-Start-Only Full-Screen Ad Policy */}
          {(() => {
            const coldStart = {
              enabled: false,
              minDaysSinceRegistration: 4,
              fallbackToInterstitial: true,
              suppressOtherAutoAds: true,
              allowOnlyVideoNotesAds: true,
              ...(config.coldStartOnly || {}),
            };
            const updateColdStart = (patch: Partial<typeof coldStart>) => {
              updateConfig({
                ...config,
                coldStartOnly: {
                  ...coldStart,
                  ...patch,
                },
              });
            };
            const waitDays = Math.max(0, Math.floor(Number(coldStart.minDaysSinceRegistration ?? 4)));
            return (
              <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-black text-[#111110]">
                        Cold-Start Full-Screen Ad Policy
                      </h3>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                          coldStart.enabled && adsActive
                            ? 'bg-[#EAF2EF] text-[#093E30]'
                            : 'bg-[#F1EFEA] text-[#7D7C76]'
                        }`}
                      >
                        {coldStart.enabled && adsActive ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-xs text-[#7D7C76] mt-0.5">
                      Show one full-screen ad only when user opens the app after closing it completely; optionally allow only YouTube Video Notes ads.
                    </p>
                  </div>
                  <TogglePill
                    checked={Boolean(coldStart.enabled)}
                    label="Full-Screen Ad Only on App Open"
                    onChange={(val) => updateColdStart({ enabled: val })}
                  />
                </div>

                {coldStart.enabled && (
                  <div className="space-y-3 pt-2 border-t border-[#F1EFEA]">
                    <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#111110]">
                          Days After Registration
                        </p>
                        <p className="text-[11px] text-[#7D7C76] mt-0.5">
                          {waitDays === 0
                            ? 'Shows from Day 1 (no waiting period)'
                            : `First ${waitDays} day${waitDays === 1 ? '' : 's'} ad-free · Shows from Day ${waitDays + 1} onwards`}
                        </p>
                      </div>
                      <label className="flex items-center gap-2 shrink-0 text-xs font-bold text-[#4A4A46]">
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={waitDays}
                          onChange={(e) => {
                            const parsed = Number(e.target.value);
                            const nextDays = Number.isFinite(parsed)
                              ? Math.max(0, Math.min(365, Math.floor(parsed)))
                              : 4;
                            updateColdStart({ minDaysSinceRegistration: nextDays });
                          }}
                          className="w-20 px-3 py-1.5 rounded-xl text-sm font-bold text-center bg-white border-[0.75px] border-[#E8E5DF] text-[#111110] focus:outline-none focus:border-[#0E5A46]"
                        />
                        <span>days</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-[#111110]">
                            Fallback to Interstitial
                          </p>
                          <p className="text-[11px] text-[#7D7C76]">
                            Use Interstitial if App Open fails to load/show
                          </p>
                        </div>
                        <TogglePill
                          checked={coldStart.fallbackToInterstitial !== false}
                          label="Fallback to Interstitial"
                          onChange={(val) => updateColdStart({ fallbackToInterstitial: val })}
                        />
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-[#111110]">
                            Block All Other Auto Ads
                          </p>
                          <p className="text-[11px] text-[#7D7C76]">
                            Hide Banner, Quiz Interstitial, Resume &amp; Native cards
                          </p>
                        </div>
                        <TogglePill
                          checked={coldStart.suppressOtherAutoAds !== false}
                          label="Block All Other Auto Ads"
                          onChange={(val) => updateColdStart({ suppressOtherAutoAds: val })}
                        />
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between gap-3 sm:col-span-2">
                        <div>
                          <p className="text-sm font-bold text-[#111110]">
                            Only YouTube Video Notes Ads Allowed
                          </p>
                          <p className="text-[11px] text-[#7D7C76]">
                            Turns off Disha AI, PDF &amp; other rewarded ads (PDF downloads free). Only Cold-Start + Video Notes tab ads stay active.
                          </p>
                        </div>
                        <TogglePill
                          checked={coldStart.allowOnlyVideoNotesAds !== false}
                          label="Only YouTube Video Notes Ads Allowed"
                          onChange={(val) => updateColdStart({ allowOnlyVideoNotesAds: val })}
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-2 text-[11px] font-medium text-[#093E30] bg-[#EAF2EF] border border-[#C9DDD5] rounded-xl px-3 py-2">
                      <Shield className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0E5A46]" />
                      <span>
                        {coldStart.allowOnlyVideoNotesAds !== false
                          ? 'Active mode: Only Cold-Start Full-Screen Ad (after waiting days) + YouTube Video Notes ads run across the app. All other ads stay OFF. Click Save to sync & publish live to R2.'
                          : 'Once shown on cold start, zero auto ads appear until the user fully closes and reopens the app. Click Save to sync & publish live to R2.'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Ad Formats */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                  Ad Formats
                </h3>
                {adsActive && config.coldStartOnly?.enabled && config.coldStartOnly?.suppressOtherAutoAds !== false && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#FDF6E7] text-[#8A5A00] border border-[#EED9A5]">
                    {config.coldStartOnly?.allowOnlyVideoNotesAds !== false
                      ? 'Only Cold-Start + Video Notes ads active'
                      : 'Banner / Interstitial / Native overridden by Cold-Start Policy'}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold text-[#AAA8A1]">
                {isTestBanner ? 'Using Test Banner' : 'Live Banner ID'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-start">
              {/* Banner */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#111110]">Banner</p>
                    <p className="text-[11px] text-[#7D7C76]">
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
 ? 'bg-[#111110] text-white'
 : 'bg-white text-[#4A4A46] border-[0.75px] border-[#E8E5DF]'
 }`}
                      >
                        {pos === 'BOTTOM_CENTER' ? 'Bottom' : 'Top'}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Interstitial */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-[#111110]">Interstitial</p>
                  <p className="text-[11px] text-[#7D7C76]">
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
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-[#111110]">Rewarded</p>
                  <p className="text-[11px] text-[#7D7C76]">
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
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#111110]">App Open</p>
                    <p className="text-[11px] text-[#7D7C76]">
                      Never shown over exams or checkout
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
                {config.formats.appOpen.enabled && (
                  <div className="flex gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !(config.formats.appOpen.showOnColdStart ?? true);
                        updateConfig({
                          ...config,
                          formats: {
                            ...config.formats,
                            appOpen: { ...config.formats.appOpen, showOnColdStart: next },
                          },
                          appOpen: { ...config.appOpen, showOnColdStart: next },
                        });
                      }}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        config.formats.appOpen.showOnColdStart ?? true
                          ? 'bg-[#111110] text-white'
                          : 'bg-white text-[#4A4A46] border-[0.75px] border-[#E8E5DF]'
                      }`}
                    >
                      Cold Start
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !(config.formats.appOpen.showOnResume ?? false);
                        updateConfig({
                          ...config,
                          formats: {
                            ...config.formats,
                            appOpen: { ...config.formats.appOpen, showOnResume: next },
                          },
                          appOpen: { ...config.appOpen, showOnResume: next },
                        });
                      }}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        config.formats.appOpen.showOnResume
                          ? 'bg-[#111110] text-white'
                          : 'bg-white text-[#4A4A46] border-[0.75px] border-[#E8E5DF]'
                      }`}
                    >
                      On Resume
                    </button>
                  </div>
                )}
              </div>

              {/* Native */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:col-span-2">
                <div>
                  <p className="text-sm font-bold text-[#111110]">Native In-Feed (House Promo)</p>
                  <p className="text-[11px] text-[#7D7C76]">
                    In-app house promo card inside chapter &amp; topic lists (not Google AdMob Native)
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {config.formats.native.enabled && (
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#4A4A46]">
                      <span>Every</span>
                      <input
                        type="number"
                        min={4}
                        max={20}
                        value={config.formats.native.feedInterval ?? 8}
                        onChange={(e) => {
                          const num = Math.max(4, Math.min(20, Number(e.target.value) || 8));
                          updateConfig({
                            ...config,
                            formats: {
                              ...config.formats,
                              native: { ...config.formats.native, feedInterval: num },
                            },
                            nativeInFeed: { ...config.nativeInFeed, feedInterval: num },
                          });
                        }}
                        className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center bg-white border-[0.75px] border-[#E8E5DF] text-[#111110]"
                      />
                      <span>items</span>
                    </label>
                  )}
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
        </div>
      )}

      {/* TAB 2: UNIT IDS */}
      {activeTab === 'units' && (
        <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex bg-[#F1EFEA] p-1 rounded-xl self-start">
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
 ? 'bg-white text-[#0E5A46]'
 : 'text-[#7D7C76]'
 }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetTestIds}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#F1EFEA] text-[#4A4A46] hover:bg-[#E8E5DF] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Test IDs</span>
            </button>
          </div>

          {/* App ID */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#4A4A46]">
                {platform === 'android' ? 'Android App ID' : 'iOS App ID'}
              </label>
              <span className="text-[11px] text-[#AAA8A1]">ca-app-pub-...~...</span>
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
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl text-xs font-mono bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-[#111110] focus:outline-none focus:border-[#0E5A46]"
              />
              <button
                type="button"
                onClick={() =>
                  void handlePaste(
                    (val) =>
                      updateConfig(
                        platform === 'android'
                          ? { ...config, appId: val }
                          : { ...config, iosAppId: val }
                      ),
                    platform === 'android' ? 'Android App ID' : 'iOS App ID'
                  )
                }
                className="px-3 rounded-xl bg-[#EAF2EF] border-[0.75px] border-[#C5DDD5] text-[#0E5A46] cursor-pointer"
                aria-label="Paste App ID"
                title="Paste App ID"
              >
                <ClipboardPaste className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    platform === 'android' ? config.appId : config.iosAppId || '',
                    'appId'
                  )
                }
                className="px-3 rounded-xl bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] cursor-pointer"
                aria-label="Copy App ID"
              >
                {copiedKey === 'appId' ? (
                  <Check className="w-4 h-4 text-[#0E5A46]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Ad Unit IDs (all 5 formats) */}
          <div className="space-y-3.5 pt-2 border-t border-[#F1EFEA]">
            {UNIT_FIELDS.map(({ key, label, hint }) => {
              const val = (platformUnits[key] || '').trim();
              const isTest = val === GOOGLE_TEST_AD_UNITS[platform][key];
              const sharedWith = val
                ? UNIT_FIELDS.filter((f) => f.key !== key && (platformUnits[f.key] || '').trim() === val).map((f) => f.label)
                : [];
              const isDuplicate = sharedWith.length > 0;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <label className="text-xs font-bold text-[#4A4A46] block">
                        {label}
                      </label>
                      <span className="text-[10.5px] text-[#7D7C76] block">
                        {hint}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isDuplicate
                          ? 'bg-[#FCEEEB] text-[#B8422B]'
                          : isTest
                            ? 'bg-[#FBF2E1] text-[#9E6312]'
                            : 'bg-[#EAF2EF] text-[#093E30]'
                      }`}
                    >
                      {isDuplicate ? 'Duplicate ID' : isTest ? 'Test ID' : 'Live ID'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => handleUnitChange(key, e.target.value)}
                      placeholder="ca-app-pub-xxxxxxxxxxxxxxxx/yyyyyyyyyy"
                      className={`flex-1 min-w-0 px-3 py-2.5 rounded-xl text-xs font-mono bg-[#FAF9F7] border-[0.75px] text-[#111110] focus:outline-none ${
                        isDuplicate
                          ? 'border-[#DC2626] focus:border-[#DC2626]'
                          : 'border-[#E8E5DF] focus:border-[#0E5A46]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => void handlePaste((text) => handleUnitChange(key, text), label)}
                      className="px-3 rounded-xl bg-[#EAF2EF] border-[0.75px] border-[#C5DDD5] text-[#0E5A46] cursor-pointer"
                      aria-label={`Paste ${label}`}
                      title={`Paste ${label}`}
                    >
                      <ClipboardPaste className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(val, key)}
                      className="px-3 rounded-xl bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] cursor-pointer"
                      aria-label={`Copy ${label}`}
                    >
                      {copiedKey === key ? (
                        <Check className="w-4 h-4 text-[#0E5A46]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {isDuplicate && (
                    <p className="text-[10.5px] font-medium text-[#B8422B]">
                      Same ID is also used by {sharedWith.join(', ')} — AdMob will reject it with &ldquo;Ad unit doesn&apos;t match format&rdquo;. Create a separate {label} unit in AdMob Console.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Video Notes Optional Custom Override Unit IDs (also consolidated right here) */}
          {platform === 'android' && (() => {
            const vnCoins = {
              newUserCoins: 10,
              coinsPerRewardedAd: 5,
              minutesPerCoin: 10,
              requireCoins: true,
              rewardedEnabled: true,
              interstitialOnGenerate: false,
              dailyRewardedLimit: 0,
              rewardedAdUnitId: '',
              interstitialAdUnitId: '',
              ...(config.videoNotesCoins || {}),
            };
            const updateVnUnit = (key: 'rewardedAdUnitId' | 'interstitialAdUnitId', nextVal: string) => {
              updateConfig({
                ...config,
                videoNotesCoins: {
                  ...vnCoins,
                  [key]: nextVal.trim(),
                },
              });
            };
            return (
              <div className="space-y-3 pt-3 border-t border-dashed border-[#E8E5DF]">
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                    Video Notes Custom Unit IDs (Optional)
                  </p>
                  <p className="text-[10.5px] text-[#7D7C76] mt-0.5">
                    Blank chhodne par upar ke global Rewarded / Interstitial Unit IDs use honge.
                  </p>
                </div>
                {([
                  { key: 'rewardedAdUnitId' as const, label: 'Video Notes Rewarded Unit ID', hint: 'AdMob format: Rewarded (coins unlock)' },
                  { key: 'interstitialAdUnitId' as const, label: 'Video Notes Interstitial Unit ID', hint: 'AdMob format: Interstitial (after generate)' },
                ]).map(({ key, label, hint }) => (
                  <div key={key} className="space-y-1">
                    <label className="text-xs font-bold text-[#4A4A46] block">{label}</label>
                    <span className="text-[10.5px] text-[#7D7C76] block">{hint}</span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={vnCoins[key] || ''}
                        onChange={(e) => updateVnUnit(key, e.target.value)}
                        placeholder="ca-app-pub-xxxxxxxxxxxxxxxx/yyyyyyyyyy (blank = global)"
                        className="flex-1 min-w-0 px-3 py-2.5 rounded-xl text-xs font-mono bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-[#111110] focus:outline-none focus:border-[#0E5A46]"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePaste((text) => updateVnUnit(key, text), label)}
                        className="px-3 rounded-xl bg-[#EAF2EF] border-[0.75px] border-[#C5DDD5] text-[#0E5A46] cursor-pointer"
                        aria-label={`Paste ${label}`}
                        title={`Paste ${label}`}
                      >
                        <ClipboardPaste className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 3: SCREENS */}
      {activeTab === 'placements' && (
        <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] divide-y divide-[#F1EFEA]">
          {(Object.keys(SCREEN_LABELS) as ScreenId[]).map((screenId) => {
            const locked = screenId === 'pyq_practice' || screenId === 'mcq_practice';
            const placement = config.screenPlacements[screenId] || { enabled: false };
            const updateScreen = (patch: Partial<typeof placement>) => {
              if (locked) return;
              const nextVideoNotesCoins =
                screenId === 'ai_video_notes' && typeof patch.interstitial === 'boolean'
                  ? {
                      newUserCoins: 10,
                      coinsPerRewardedAd: 5,
                      minutesPerCoin: 10,
                      ...(config.videoNotesCoins || {}),
                      interstitialOnGenerate: patch.interstitial,
                    }
                  : config.videoNotesCoins;
              updateConfig({
                ...config,
                screenPlacements: {
                  ...config.screenPlacements,
                  [screenId]: { ...placement, ...patch },
                },
                ...(nextVideoNotesCoins ? { videoNotesCoins: nextVideoNotesCoins } : {}),
              });
            };

            return (
              <div
                key={screenId}
                className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-center justify-between sm:justify-start gap-3">
                  <div>
                    <span className="text-sm font-bold text-[#111110] block">
                      {SCREEN_LABELS[screenId]}
                    </span>
                    <span className="text-[11px] text-[#7D7C76] block">
                      {SCREEN_UX_HINTS[screenId]}
                    </span>
                  </div>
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
 ? 'bg-[#111110] text-white'
 : 'bg-[#F1EFEA] text-[#7D7C76]'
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
          <div className="p-3.5 sm:p-4 bg-[#FAF9F7] rounded-b-[20px] flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-[#0E5A46] shrink-0 mt-0.5" />
            <p className="text-[11px] text-[#4A4A46] leading-relaxed">
              <strong className="text-[#111110]">Always Zero-Ad Focus Zones:</strong> Active Exams, Live Battle, Login, Pricing, Checkout, Payment Return, Admin Panel &amp; Legal pages can never show ads.
            </p>
          </div>
        </div>
      )}

      {/* TAB 4: VIDEO NOTES (YOUTUBE LINK -> NOTES) FULL ADS CONTROL */}
      {activeTab === 'video_notes' && (() => {
        const vnPlacement = config.screenPlacements.ai_video_notes || {
          enabled: true,
          banner: false,
          native: false,
          interstitial: false,
        };
        const vnCoins = {
          newUserCoins: 10,
          coinsPerRewardedAd: 5,
          minutesPerCoin: 10,
          requireCoins: true,
          rewardedEnabled: true,
          interstitialOnGenerate: false,
          dailyRewardedLimit: config.rewardedConfig?.rewards?.video_notes_coins?.dailyLimit ?? 0,
          rewardedAdUnitId: '',
          interstitialAdUnitId: '',
          ...(config.videoNotesCoins || {}),
        };
        const updateVnPlacement = (patch: Partial<typeof vnPlacement>) => {
          updateConfig({
            ...config,
            screenPlacements: {
              ...config.screenPlacements,
              ai_video_notes: { ...vnPlacement, ...patch },
            },
          });
        };
        const updateVnCoins = (patch: Partial<typeof vnCoins>) => {
          const nextVn = { ...vnCoins, ...patch };
          const existingReward = config.rewardedConfig.rewards.video_notes_coins || {
            labelHi: '5 वीडियो नोट्स कॉइन्स',
            amount: 5,
            dailyLimit: 8,
          };
          updateConfig({
            ...config,
            videoNotesCoins: nextVn,
            rewardedConfig: {
              ...config.rewardedConfig,
              rewards: {
                ...config.rewardedConfig.rewards,
                video_notes_coins: {
                  ...existingReward,
                  amount: nextVn.coinsPerRewardedAd,
                  dailyLimit: nextVn.dailyRewardedLimit ?? existingReward.dailyLimit,
                  labelHi: `${nextVn.coinsPerRewardedAd} वीडियो नोट्स कॉइन्स`,
                },
              },
            },
          });
        };

        return (
          <div className="space-y-4">
            {/* Master & Coin Mode Toggles */}
            <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] divide-y divide-[#F1EFEA]">
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-[#111110]">
                      YouTube Video Notes Ads
                    </p>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                        vnPlacement.enabled && adsActive
                          ? 'bg-[#EAF2EF] text-[#093E30]'
                          : 'bg-[#FCEEEB] text-[#B8422B]'
                      }`}
                    >
                      {vnPlacement.enabled && adsActive ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7D7C76] mt-0.5">
                    Master switch for all ads on the YouTube Video Link → Notes page
                  </p>
                </div>
                <TogglePill
                  checked={!!vnPlacement.enabled}
                  label="YouTube Video Notes Ads"
                  onChange={(val) => updateVnPlacement({ enabled: val })}
                />
              </div>

              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-[#111110]">
                      Require Coins to Generate
                    </p>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                        vnCoins.requireCoins !== false
                          ? 'bg-[#FBF2E1] text-[#9E6312]'
                          : 'bg-[#EAF2EF] text-[#093E30]'
                      }`}
                    >
                      {vnCoins.requireCoins !== false ? 'Coins ON' : 'Free Mode'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7D7C76] mt-0.5">
                    Turn OFF to let students generate Video Notes free (no coin wall)
                  </p>
                </div>
                <TogglePill
                  checked={vnCoins.requireCoins !== false}
                  label="Require Coins to Generate"
                  onChange={(val) => updateVnCoins({ requireCoins: val })}
                />
              </div>
            </div>

            {/* Per-Format Controls */}
            <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                  Video Notes Ad Formats
                </h3>
                {!vnPlacement.enabled && (
                  <span className="text-[11px] font-semibold text-[#B8422B]">
                    Paused by master switch
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#111110]">Banner Ad</p>
                    <p className="text-[11px] text-[#7D7C76]">Sticky strip on Video Notes tab</p>
                  </div>
                  <TogglePill
                    checked={!!vnPlacement.banner}
                    disabled={!vnPlacement.enabled}
                    label="Video Notes Banner Ad"
                    onChange={(val) => updateVnPlacement({ banner: val })}
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#111110]">Rewarded Video (+Coins)</p>
                    <p className="text-[11px] text-[#7D7C76]">Watch ad to earn notes coins</p>
                  </div>
                  <TogglePill
                    checked={vnCoins.rewardedEnabled !== false}
                    disabled={!vnPlacement.enabled}
                    label="Video Notes Rewarded Ad"
                    onChange={(val) => updateVnCoins({ rewardedEnabled: val })}
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#111110]">Interstitial After Generate</p>
                    <p className="text-[11px] text-[#7D7C76]">Full-screen ad when notes finish</p>
                  </div>
                  <TogglePill
                    checked={!!vnPlacement.interstitial && !!vnCoins.interstitialOnGenerate}
                    disabled={!vnPlacement.enabled}
                    label="Video Notes Interstitial Ad"
                    onChange={(val) => {
                      updateConfig({
                        ...config,
                        screenPlacements: {
                          ...config.screenPlacements,
                          ai_video_notes: { ...vnPlacement, interstitial: val },
                        },
                        videoNotesCoins: { ...vnCoins, interstitialOnGenerate: val },
                      });
                    }}
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#111110]">Native Ad Placement</p>
                    <p className="text-[11px] text-[#7D7C76]">Allow native ads inside saved notes</p>
                  </div>
                  <TogglePill
                    checked={!!vnPlacement.native}
                    disabled={!vnPlacement.enabled}
                    label="Video Notes Native Ad"
                    onChange={(val) => updateVnPlacement({ native: val })}
                  />
                </div>
              </div>
            </div>

            {/* Coin Economy & Daily Limit */}
            <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                  Coins &amp; Daily Limits
                </h3>
                <p className="text-xs text-[#7D7C76] mt-0.5">
                  Starter coins, coins per ad, cost per video minute, and daily rewarded limit
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: 'newUserCoins' as const, label: 'Starter Coins', min: 0, fallback: 10 },
                  { key: 'coinsPerRewardedAd' as const, label: 'Coins / Full Ad', min: 1, fallback: 5 },
                  { key: 'minutesPerCoin' as const, label: 'Minutes / 1 Coin', min: 1, fallback: 10 },
                  { key: 'dailyRewardedLimit' as const, label: 'Max Ads / Day (0 = Unlimited)', min: 0, fallback: 0 },
                ].map(({ key, label, min, fallback }) => (
                  <div key={key} className="space-y-1">
                    <label className="text-xs font-bold text-[#4A4A46]">{label}</label>
                    <input
                      type="number"
                      min={min}
                      value={vnCoins[key] ?? fallback}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        const num = Number.isFinite(parsed) ? Math.max(min, parsed) : fallback;
                        updateVnCoins({ [key]: num });
                      }}
                      className="w-full px-3 py-2 rounded-xl text-sm font-bold bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-[#111110] focus:outline-none focus:border-[#0E5A46]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Optional Custom Ad Unit IDs (Video Notes Only) */}
            <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                  Custom Ad Unit IDs (Optional)
                </h3>
                <p className="text-xs text-[#7D7C76] mt-0.5">
                  Leave blank to use global Unit IDs. Applies in Live mode only (Test Mode always uses Google Test IDs).
                </p>
              </div>
              <div className="space-y-3">
                {[
                  {
                    key: 'rewardedAdUnitId' as const,
                    label: 'Video Notes Rewarded Unit ID',
                    placeholder: 'ca-app-pub-xxxxxxxxxxxxxxxx/yyyyyyyyyy (blank = global)',
                  },
                  {
                    key: 'interstitialAdUnitId' as const,
                    label: 'Video Notes Interstitial Unit ID',
                    placeholder: 'ca-app-pub-xxxxxxxxxxxxxxxx/yyyyyyyyyy (blank = global)',
                  },
                ].map(({ key, label, placeholder }) => (
                  <div key={key} className="space-y-1">
                    <label className="text-xs font-bold text-[#4A4A46]">{label}</label>
                    <input
                      type="text"
                      value={vnCoins[key] || ''}
                      onChange={(e) => updateVnCoins({ [key]: e.target.value.trim() })}
                      placeholder={placeholder}
                      className="w-full px-3 py-2.5 rounded-xl text-xs font-mono bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-[#111110] focus:outline-none focus:border-[#0E5A46]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 5: LIMITS & PRIVACY */}
      {activeTab === 'limits' && (
        <div className="space-y-4">
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                Frequency &amp; UX Safety Caps
              </h3>
              <p className="text-xs text-[#7D7C76] mt-0.5">
                Protects students from spammy back-to-back ads and first-day popups
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {[
                { key: 'minInterstitialIntervalSeconds' as const, label: 'Interstitial Cooldown (sec)', min: 30, fallback: 300 },
                { key: 'quizzesPerInterstitial' as const, label: 'Quizzes per Interstitial', min: 1, fallback: 3 },
                { key: 'maxInterstitialsPerSession' as const, label: 'Max Interstitials / Session', min: 0, fallback: 2 },
                { key: 'maxInterstitialsPerDay' as const, label: 'Max Interstitials / Day', min: 0, fallback: 4 },
                { key: 'maxTotalAdsPerDay' as const, label: 'Max Total Ads / Day', min: 1, fallback: 20 },
                { key: 'maxRewardedAdsPerDay' as const, label: 'Max Rewarded Ads / Day', min: 0, fallback: 8 },
                { key: 'cooldownBetweenAdsSeconds' as const, label: 'Cooldown Between Any Ads (sec)', min: 0, fallback: 90 },
                { key: 'appOpenCooldownHours' as const, label: 'App Open Cooldown (hours)', min: 1, fallback: 6 },
                { key: 'newUserGraceSessions' as const, label: 'New-User Grace Sessions', min: 0, fallback: 2 },
                { key: 'resultInterstitialDelayMs' as const, label: 'Result Interstitial Delay (ms)', min: 0, fallback: 1500 },
              ].map(({ key, label, min, fallback }) => (
                <div key={key} className="space-y-1">
                  <label className="text-xs font-bold text-[#4A4A46]">
                    {label}
                  </label>
                  <input
                    type="number"
                    min={min}
                    value={config.frequencyControl[key] ?? fallback}
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      const num = Number.isFinite(parsed) ? Math.max(min, parsed) : fallback;
                      updateConfig({
                        ...config,
                        frequencyControl: {
                          ...config.frequencyControl,
                          [key]: num,
                          activePreset: 'custom',
                        },
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl text-sm font-bold bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-[#111110] focus:outline-none focus:border-[#0E5A46]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Rewarded Perks Economy */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-[#AAA8A1]">
                Rewarded Perks &amp; Daily Limits
              </h3>
              <p className="text-xs text-[#7D7C76] mt-0.5">
                Tune reward amounts and per-day caps for opt-in video ads
              </p>
            </div>
            <div className="divide-y divide-[#F1EFEA]">
              {REWARDED_PERK_META.map(({ key, label, hint }) => {
                const perk = config.rewardedConfig.rewards[key] || {
                  labelHi: label,
                  amount: 1,
                  dailyLimit: 2,
                };
                const patchPerk = (patch: Partial<typeof perk>) =>
                  updateConfig({
                    ...config,
                    rewardedConfig: {
                      ...config.rewardedConfig,
                      rewards: {
                        ...config.rewardedConfig.rewards,
                        [key]: { ...perk, ...patch },
                      },
                    },
                  });
                return (
                  <div
                    key={key}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#111110]">{label}</p>
                      <p className="text-[11px] text-[#7D7C76]">{hint}</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#4A4A46]">
                        <span>Reward</span>
                        <input
                          type="number"
                          min={1}
                          value={perk.amount}
                          onChange={(e) =>
                            patchPerk({ amount: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-[#111110]"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#4A4A46]">
                        <span>/ Day</span>
                        <input
                          type="number"
                          min={0}
                          value={perk.dailyLimit}
                          onChange={(e) => {
                            const parsed = Number(e.target.value);
                            patchPerk({ dailyLimit: Number.isFinite(parsed) ? Math.max(0, parsed) : 0 });
                          }}
                          className="w-14 px-2 py-1 rounded-lg text-xs font-bold text-center bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-[#111110]"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#111110]">Video Notes Ads &amp; Coins</p>
              <p className="text-xs text-[#7D7C76]">
                Full Banner, Rewarded, Interstitial, Coin &amp; Daily Limit controls are in the Video Notes tab
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setActiveTab('video_notes');
              }}
              className="shrink-0 px-3 py-2 rounded-xl text-xs font-bold bg-[#F1EFEA] text-[#0E5A46] hover:bg-[#E8E5DF] cursor-pointer"
            >
              Open
            </button>
          </div>

          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] divide-y divide-[#F1EFEA]">
            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-[#111110]">
                  Activity-Based Throttling
                </p>
                <p className="text-xs text-[#7D7C76]">
                  Doubles interstitial cooldown automatically during intense study streaks
                </p>
              </div>
              <TogglePill
                checked={config.frequencyControl.activityBasedThrottling !== false}
                label="Activity-Based Throttling"
                onChange={(val) =>
                  updateConfig({
                    ...config,
                    frequencyControl: { ...config.frequencyControl, activityBasedThrottling: val },
                  })
                }
              />
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-[#0E5A46] shrink-0" />
                <div>
                  <p className="text-sm font-bold text-[#111110]">
                    Hide Ads on Checkout
                  </p>
                  <p className="text-xs text-[#7D7C76]">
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
                <p className="text-sm font-bold text-[#111110]">
                  Non-Personalized Ads Only
                </p>
                <p className="text-xs text-[#7D7C76]">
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
