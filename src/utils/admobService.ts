/**
 * Centralized Google AdMob Service & Remote Control System
 *
 * Manages Google AdMob initialization, banner ads, interstitial frequency capping,
 * rewarded video ads with transaction token verification, VIP ad exemptions,
 * screen-wise placement enforcement, UMP privacy consent, and 2-way cloud sync with Supabase.
 */

import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
  MaxAdContentRating,
  RewardAdPluginEvents,
  type AdMobRewardItem,
} from '@capacitor-community/admob';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { appConfigService } from './appConfigService';
import {
  AdFormat,
  ScreenId,
  AdMobConfig,
  AdMobPlatformUnits,
  AdMobDailyMetric,
  AdMobAnalyticsSummary,
  AdMobUxPresetId,
  RewardType,
} from '../types/admob';

export type {
  AdFormat,
  ScreenId,
  AdMobConfig,
  AdMobPlatformUnits,
  AdMobDailyMetric,
  AdMobAnalyticsSummary,
  AdMobUxPresetId,
  RewardType,
};

// Legacy interface aliases for backward compatibility
export interface BannerConfig {
  enabled: boolean;
  adUnitId: string;
  position: 'BOTTOM_CENTER' | 'TOP_CENTER';
  showOnHome: boolean;
  showOnResults: boolean;
}

export interface InterstitialConfig {
  enabled: boolean;
  adUnitId: string;
  frequencyEveryNQuizzes: number;
  cooldownSeconds: number;
}

export interface RewardedConfig {
  enabled: boolean;
  adUnitId: string;
  rewardDoubtsCount: number;
}

export interface AppOpenConfig {
  enabled: boolean;
  adUnitId: string;
  cooldownHours: number;
  showOnColdStart?: boolean;
  showOnResume?: boolean;
}

export interface PdfRewardedConfig {
  enabled: boolean;
  adUnitId: string;
}

export interface NativeInFeedConfig {
  enabled: boolean;
  adUnitId: string;
  feedInterval: number;
  showInTopics: boolean;
  showInChapters: boolean;
}

/**
 * Official Google Sample / Test Ad Unit IDs (Android & iOS)
 * Guaranteed to never cause policy violations or account bans during development.
 */
export const GOOGLE_TEST_AD_UNITS = {
  appId: 'ca-app-pub-3940256099942544~3347511713',
  iosAppId: 'ca-app-pub-3940256099942544~1458002511',
  android: {
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
    appOpen: 'ca-app-pub-3940256099942544/9257395921',
    native: 'ca-app-pub-3940256099942544/2247696110',
  },
  ios: {
    banner: 'ca-app-pub-3940256099942544/2934735716',
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
    appOpen: 'ca-app-pub-3940256099942544/5662855259',
    native: 'ca-app-pub-3940256099942544/3986624511',
  },
  // Flattened aliases for legacy callers
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  appOpen: 'ca-app-pub-3940256099942544/9257395921',
  native: 'ca-app-pub-3940256099942544/2247696110',
} as const;

export const DEFAULT_ADMOB_CONFIG: AdMobConfig = {
  enabled: true,
  emergencyKillSwitch: false,
  testMode: true,
  appId: GOOGLE_TEST_AD_UNITS.appId,
  iosAppId: GOOGLE_TEST_AD_UNITS.iosAppId,
  targetAudience: 'free_only',
  premiumUsersExempt: true,
  adLoadingTimeoutSeconds: 8,
  adFallbackEnabled: true,
  lastUpdated: '2026-12-01T00:00:00.000Z',
  updatedBy: 'System Default',
  adUnits: {
    android: {
      banner: GOOGLE_TEST_AD_UNITS.android.banner,
      interstitial: GOOGLE_TEST_AD_UNITS.android.interstitial,
      rewarded: GOOGLE_TEST_AD_UNITS.android.rewarded,
      appOpen: GOOGLE_TEST_AD_UNITS.android.appOpen,
      native: GOOGLE_TEST_AD_UNITS.android.native,
    },
    ios: {
      banner: GOOGLE_TEST_AD_UNITS.ios.banner,
      interstitial: GOOGLE_TEST_AD_UNITS.ios.interstitial,
      rewarded: GOOGLE_TEST_AD_UNITS.ios.rewarded,
      appOpen: GOOGLE_TEST_AD_UNITS.ios.appOpen,
      native: GOOGLE_TEST_AD_UNITS.ios.native,
    },
  },
  formats: {
    banner: { enabled: true, position: 'BOTTOM_CENTER' },
    interstitial: { enabled: true },
    rewarded: { enabled: true },
    appOpen: { enabled: true, showOnColdStart: true, showOnResume: false },
    native: { enabled: true, feedInterval: 8 },
  },
  screenPlacements: {
    home: { enabled: true, banner: true, native: false, interstitial: false },
    subjects: { enabled: true, banner: false, native: false, interstitial: false },
    chapters: { enabled: true, banner: false, native: true, interstitial: false },
    topics: { enabled: true, banner: false, native: true, interstitial: false },
    pyq_practice: { enabled: true, banner: false, native: false, interstitial: false },
    mcq_practice: { enabled: true, banner: false, native: false, interstitial: false },
    test_result: { enabled: true, banner: true, native: true, interstitial: true },
    mistake_bank: { enabled: true, banner: false, native: false, interstitial: false },
    bookmarks: { enabled: true, banner: false, native: false, interstitial: false },
    pdf_viewer: { enabled: true, banner: false, native: false, interstitial: false },
    ai_video_notes: { enabled: true, banner: false, native: false, interstitial: false },
    current_affairs: { enabled: true, banner: false, native: false, interstitial: false },
  },
  frequencyControl: {
    minInterstitialIntervalSeconds: 300,
    quizzesPerInterstitial: 3,
    maxInterstitialsPerDay: 4,
    maxInterstitialsPerSession: 2,
    maxTotalAdsPerDay: 20,
    maxRewardedAdsPerDay: 8,
    appOpenCooldownHours: 6,
    cooldownBetweenAdsSeconds: 90,
    requestTimeoutSeconds: 8,
    activityBasedThrottling: true,
    suppressOnCheckout: true,
    newUserGraceSessions: 2,
    resultInterstitialDelayMs: 1500,
    activePreset: 'gentle',
  },
  rewardedConfig: {
    defaultRewardType: 'ai_doubts',
    rewards: {
      ai_doubts: { labelHi: '5 दिशा AI डाउट्स', amount: 5, dailyLimit: 4 },
      mock_test_pass: { labelHi: '1 मॉक टेस्ट पास', amount: 1, dailyLimit: 2 },
      pdf_download: { labelHi: '1 PDF डाउनलोड अनलॉक', amount: 1, dailyLimit: 5 },
      ad_free_hour: { labelHi: '1 घंटा Ad-Free अनुभव', amount: 1, dailyLimit: 1 },
      video_notes_coins: { labelHi: '5 वीडियो नोट्स कॉइन्स', amount: 5, dailyLimit: 0 },
    },
  },
  videoNotesCoins: {
    newUserCoins: 10,
    coinsPerRewardedAd: 5,
    minutesPerCoin: 10,
    requireCoins: true,
    rewardedEnabled: true,
    interstitialOnGenerate: false,
    dailyRewardedLimit: 0,
    rewardedAdUnitId: '',
    interstitialAdUnitId: '',
  },
  coldStartOnly: {
    enabled: false,
    minDaysSinceRegistration: 4,
    fallbackToInterstitial: true,
    suppressOtherAutoAds: true,
    allowOnlyVideoNotesAds: true,
  },
  privacyCompliance: {
    umpEnabled: true,
    tagForChildDirectedTreatment: false,
    tagForUnderAgeOfConsent: false,
    maxAdContentRating: 'PG',
    nonPersonalizedAdsOnly: false,
    privacyPolicyUrl: 'https://dishapyq.online/privacy-policy',
  },
  // Legacy aliases
  banner: {
    enabled: true,
    adUnitId: GOOGLE_TEST_AD_UNITS.banner,
    position: 'BOTTOM_CENTER',
    showOnHome: true,
    showOnResults: true,
  },
  interstitial: {
    enabled: true,
    adUnitId: GOOGLE_TEST_AD_UNITS.interstitial,
    frequencyEveryNQuizzes: 3,
    cooldownSeconds: 300,
  },
  rewarded: {
    enabled: true,
    adUnitId: GOOGLE_TEST_AD_UNITS.rewarded,
    rewardDoubtsCount: 5,
  },
  appOpen: {
    enabled: true,
    adUnitId: GOOGLE_TEST_AD_UNITS.appOpen,
    cooldownHours: 6,
    showOnColdStart: true,
    showOnResume: false,
  },
  pdfRewarded: {
    enabled: true,
    adUnitId: GOOGLE_TEST_AD_UNITS.rewarded,
  },
  nativeInFeed: {
    enabled: true,
    adUnitId: GOOGLE_TEST_AD_UNITS.native,
    feedInterval: 8,
    showInTopics: true,
    showInChapters: true,
  },
};

export interface AdMobUxPresetDefinition {
  id: Exclude<AdMobUxPresetId, 'custom'>;
  label: string;
  tagline: string;
}

export const ADMOB_UX_PRESETS: AdMobUxPresetDefinition[] = [
  {
    id: 'gentle',
    label: 'Student-First',
    tagline: '3 quizzes · 5m cooldown · 2 grace sessions · No resume ads',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    tagline: '2 quizzes · 3m cooldown · 6/day · Steady revenue',
  },
  {
    id: 'exam_zero',
    label: 'Exam Zero-Ad',
    tagline: 'Pause all ads instantly during major exam weeks',
  },
];

/**
 * Applies a curated UX preset onto an existing AdMobConfig while preserving Unit IDs & custom Video Notes economy.
 */
export function applyAdMobUxPreset(
  base: AdMobConfig,
  presetId: Exclude<AdMobUxPresetId, 'custom'>
): AdMobConfig {
  if (presetId === 'exam_zero') {
    return {
      ...base,
      enabled: false,
      emergencyKillSwitch: true,
      frequencyControl: { ...base.frequencyControl, activePreset: 'exam_zero' },
    };
  }

  if (presetId === 'balanced') {
    return {
      ...base,
      enabled: true,
      emergencyKillSwitch: false,
      formats: {
        ...base.formats,
        banner: { ...base.formats.banner, enabled: true },
        interstitial: { enabled: true },
        rewarded: { enabled: true },
        appOpen: { enabled: true, showOnColdStart: true, showOnResume: true },
        native: { enabled: true, feedInterval: 6 },
      },
      screenPlacements: {
        ...base.screenPlacements,
        home: { enabled: true, banner: true, native: false, interstitial: false },
        subjects: { enabled: true, banner: false, native: true, interstitial: false },
        chapters: { enabled: true, banner: false, native: true, interstitial: false },
        topics: { enabled: true, banner: false, native: true, interstitial: false },
        pyq_practice: { enabled: true, banner: false, native: false, interstitial: false },
        mcq_practice: { enabled: true, banner: false, native: false, interstitial: false },
        test_result: { enabled: true, banner: true, native: true, interstitial: true },
        mistake_bank: { enabled: true, banner: true, native: false, interstitial: false },
        bookmarks: { enabled: true, banner: true, native: false, interstitial: false },
        pdf_viewer: { enabled: true, banner: true, native: false, interstitial: false },
        current_affairs: { enabled: true, banner: false, native: false, interstitial: false },
      },
      frequencyControl: {
        ...base.frequencyControl,
        minInterstitialIntervalSeconds: 180,
        quizzesPerInterstitial: 2,
        maxInterstitialsPerDay: 6,
        maxInterstitialsPerSession: 3,
        maxTotalAdsPerDay: 25,
        maxRewardedAdsPerDay: 10,
        appOpenCooldownHours: 4,
        cooldownBetweenAdsSeconds: 60,
        activityBasedThrottling: true,
        suppressOnCheckout: true,
        newUserGraceSessions: 1,
        resultInterstitialDelayMs: 1200,
        activePreset: 'balanced',
      },
      banner: { ...base.banner, enabled: true },
      interstitial: { ...base.interstitial, enabled: true, frequencyEveryNQuizzes: 2, cooldownSeconds: 180 },
      rewarded: { ...base.rewarded, enabled: true },
      appOpen: { ...base.appOpen, enabled: true, cooldownHours: 4, showOnColdStart: true, showOnResume: true },
      nativeInFeed: { ...base.nativeInFeed, enabled: true, feedInterval: 6 },
    };
  }

  // 'gentle' (Student-First recommended)
  return {
    ...base,
    enabled: true,
    emergencyKillSwitch: false,
    formats: {
      ...base.formats,
      banner: { ...base.formats.banner, enabled: true },
      interstitial: { enabled: true },
      rewarded: { enabled: true },
      appOpen: { enabled: true, showOnColdStart: true, showOnResume: false },
      native: { enabled: true, feedInterval: 8 },
    },
    screenPlacements: {
      ...base.screenPlacements,
      home: { enabled: true, banner: true, native: false, interstitial: false },
      subjects: { enabled: true, banner: false, native: false, interstitial: false },
      chapters: { enabled: true, banner: false, native: true, interstitial: false },
      topics: { enabled: true, banner: false, native: true, interstitial: false },
      pyq_practice: { enabled: true, banner: false, native: false, interstitial: false },
      mcq_practice: { enabled: true, banner: false, native: false, interstitial: false },
      test_result: { enabled: true, banner: true, native: true, interstitial: true },
      mistake_bank: { enabled: true, banner: false, native: false, interstitial: false },
      bookmarks: { enabled: true, banner: false, native: false, interstitial: false },
      pdf_viewer: { enabled: true, banner: false, native: false, interstitial: false },
      ai_video_notes: {
        ...base.screenPlacements.ai_video_notes,
        enabled: true,
        banner: false,
        native: false,
        interstitial: false,
      },
      current_affairs: { enabled: true, banner: false, native: false, interstitial: false },
    },
    frequencyControl: {
      ...base.frequencyControl,
      minInterstitialIntervalSeconds: 300,
      quizzesPerInterstitial: 3,
      maxInterstitialsPerDay: 4,
      maxInterstitialsPerSession: 2,
      maxTotalAdsPerDay: 20,
      maxRewardedAdsPerDay: 8,
      appOpenCooldownHours: 6,
      cooldownBetweenAdsSeconds: 90,
      activityBasedThrottling: true,
      suppressOnCheckout: true,
      newUserGraceSessions: 2,
      resultInterstitialDelayMs: 1500,
      activePreset: 'gentle',
    },
    banner: { ...base.banner, enabled: true },
    interstitial: { ...base.interstitial, enabled: true, frequencyEveryNQuizzes: 3, cooldownSeconds: 300 },
    rewarded: { ...base.rewarded, enabled: true },
    appOpen: { ...base.appOpen, enabled: true, cooldownHours: 6, showOnColdStart: true, showOnResume: false },
    nativeInFeed: { ...base.nativeInFeed, enabled: true, feedInterval: 8 },
  };
}

const ADMOB_STORAGE_KEY = 'disha_admob_config_v2';
const ADMOB_EVENT_KEY = 'disha_admob_config_changed';
const ADMOB_REWARD_HISTORY_KEY = 'disha_admob_reward_history';

// In-memory runtime state
let currentConfig: AdMobConfig = { ...DEFAULT_ADMOB_CONFIG };
let isInitialized = false;
let inFlightInit: Promise<boolean> | null = null;
let inFlightInitKey: string | null = null;
let lastInitOptionsKey: string | null = null;
let isBannerActive = false;
let isAppOpenInFlight = false;
let coldStartSessionAdAttempted = false;
let coldStartSessionAdShown = false;
let cachedUserCreatedAt: string | null = null;
let currentBannerScreen: ScreenId | null = null;
let hasCloudConfigSynced = false;
let inFlightCloudFetch: Promise<AdMobConfig> | null = null;
let completedQuizCounter = 0;
let lastInterstitialShownAt = 0;
let lastAppOpenShownAt = 0;
let lastAdShownAt = 0;
let sessionInterstitialsCount = 0;
let sessionTotalAdsCount = 0;
const inMemoryUsageCounts: Record<string, number> = {};
const claimedTransactionTokens = new Set<string>();
const subscribers = new Set<(cfg: AdMobConfig) => void>();

function isVitestEnv(): boolean {
  return typeof process !== 'undefined' && Boolean(process.env?.VITEST || process.env?.NODE_ENV === 'test');
}

/**
 * Helper to get today's date string YYYY-MM-DD
 */
function getTodayDateString(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    const istMs = Date.now() + 5.5 * 60 * 60 * 1000;
    return new Date(istMs).toISOString().split('T')[0];
  }
}

/**
 * Gets daily count of ads shown across formats
 */
export function getDailyAdCount(format?: AdFormat): number {
  const today = getTodayDateString();
  const key = format ? `admob_daily_${format}_${today}` : `admob_daily_total_${today}`;
  if (typeof localStorage !== 'undefined') {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) return Number(val) || 0;
    } catch {}
  }
  return inMemoryUsageCounts[key] || 0;
}

/**
 * Increments daily count of ads
 */
function incrementDailyAdCount(format: AdFormat): void {
  const today = getTodayDateString();
  const formatKey = `admob_daily_${format}_${today}`;
  const totalKey = `admob_daily_total_${today}`;

  const currentFormat = getDailyAdCount(format) + 1;
  inMemoryUsageCounts[formatKey] = currentFormat;

  // Sticky banners re-render on tab switches back to Home; only count non-banner
  // formats against the daily total cap so Home navigation never locks out all ads.
  const countAgainstTotal = format !== 'banner';
  const currentTotal = countAgainstTotal ? getDailyAdCount() + 1 : getDailyAdCount();
  if (countAgainstTotal) {
    inMemoryUsageCounts[totalKey] = currentTotal;
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(formatKey, String(currentFormat));
      if (countAgainstTotal) {
        localStorage.setItem(totalKey, String(currentTotal));
      }
    } catch {}
  }

  if (countAgainstTotal) {
    sessionTotalAdsCount++;
    lastAdShownAt = Date.now();
  }
  if (format === 'interstitial') {
    sessionInterstitialsCount++;
  }
}

/**
 * Daily rewarded-ad count for any RewardType (`ai_doubts`, `pdf_download`, `video_notes_coins`, etc.).
 */
export function getRewardDailyCount(rewardType: RewardType): number {
  const today = getTodayDateString();
  const key = `admob_daily_reward_${rewardType}_${today}`;
  if (typeof localStorage !== 'undefined') {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) return Number(val) || 0;
    } catch {}
  }
  return inMemoryUsageCounts[key] || 0;
}

function incrementRewardDailyCount(rewardType: RewardType): void {
  const today = getTodayDateString();
  const key = `admob_daily_reward_${rewardType}_${today}`;
  const next = getRewardDailyCount(rewardType) + 1;
  inMemoryUsageCounts[key] = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(key, String(next));
    } catch {}
  }
}

/**
 * Daily rewarded-ad count specifically for AI Video Notes coins.
 */
export function getVideoNotesDailyRewardedCount(): number {
  return getRewardDailyCount('video_notes_coins');
}

const APP_LAUNCH_COUNT_KEY = 'disha_app_launch_count';
let inMemoryLaunchCount = 0;

/**
 * Returns how many times the user has launched the app on this device.
 */
export function getAppLaunchCount(): number {
  if (typeof localStorage !== 'undefined') {
    try {
      const val = localStorage.getItem(APP_LAUNCH_COUNT_KEY);
      if (val !== null) {
        const parsed = Number(val);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
    } catch {}
  }
  return inMemoryLaunchCount;
}

/**
 * Records a single app launch for new-user ad grace-period enforcement.
 */
export function recordAppLaunch(): number {
  const next = getAppLaunchCount() + 1;
  inMemoryLaunchCount = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(APP_LAUNCH_COUNT_KEY, String(next));
    } catch {}
  }
  return next;
}

/**
 * True when the user is still inside the admin-configured zero-interruption grace period.
 */
export function isInNewUserGracePeriod(config: AdMobConfig = currentConfig): boolean {
  const grace = Math.max(0, Number(config.frequencyControl?.newUserGraceSessions ?? 0));
  if (grace <= 0) return false;
  const launches = getAppLaunchCount();
  // If launch count hasn't been recorded yet (e.g. cold boot or fresh install), treat as session 1.
  return launches === 0 ? true : launches <= grace;
}

/**
 * Pure mapper from active tab & overlay flags to the eligible Banner ScreenId.
 * Returns null for all permanently locked zero-ad focus zones (exams, battles, login, checkout, admin, legal).
 */
export function resolveBannerScreenId(
  activeTab: string,
  overlays: {
    isLoginOpen?: boolean;
    isPremiumModalOpen?: boolean;
    isPDFOpen?: boolean;
    hasActiveSession?: boolean;
    isFullExamOpen?: boolean;
    isLiveBattleOpen?: boolean;
    isCustomTestOpen?: boolean;
  } = {}
): ScreenId | null {
  if (
    overlays.isLoginOpen ||
    overlays.isPremiumModalOpen ||
    overlays.isPDFOpen ||
    overlays.hasActiveSession ||
    overlays.isFullExamOpen ||
    overlays.isLiveBattleOpen ||
    overlays.isCustomTestOpen
  ) {
    return null;
  }

  switch (activeTab) {
    case 'home':
      return 'home';
    case 'topics':
      return 'topics';
    case 'pyq_vault':
      return 'chapters';
    case 'wrong':
      return 'mistake_bank';
    case 'ai_notes':
      return 'ai_video_notes';
    case 'current_affairs':
    case 'news':
      return 'current_affairs';
    default:
      // Permanently zero-ad: admin, admin_news, pricing, checkout, payment_return, profile,
      // notifications, analytics, live_tests, test_series, analyzer, legal pages, not_found
      return null;
  }
}

/**
 * Determines whether a user is exempt from seeing ads (e.g. VIP/Pro subscribers or global ad toggle OFF).
 */
export function isUserExemptFromAds(isProOrVipUser: boolean, config: AdMobConfig = currentConfig): boolean {
  if (config.emergencyKillSwitch) return true;
  if (!config.enabled) return true;
  if (appConfigService.isFeatureKillSwitched?.('disableAllAds')) return true;
  if (config.targetAudience === 'all') return false;
  if (config.premiumUsersExempt && isProOrVipUser) return true;
  if (config.targetAudience === 'free_only' && isProOrVipUser) return true;
  return false;
}

/**
 * Updates cached user registration timestamp for synchronous ad eligibility checks.
 */
export function setAdMobUserContext(ctx: { createdAt?: string | null }): void {
  cachedUserCreatedAt =
    typeof ctx?.createdAt === 'string' && ctx.createdAt.trim()
      ? ctx.createdAt.trim()
      : null;
}

/**
 * Computes whole elapsed 24-hour days since registration timestamp.
 * Returns null if timestamp is absent or invalid.
 */
export function getDaysSinceRegistration(
  createdAt?: string | null,
  nowMs: number = Date.now()
): number | null {
  if (!createdAt || typeof createdAt !== 'string') return null;
  const regMs = Date.parse(createdAt);
  if (!Number.isFinite(regMs) || regMs <= 0) return null;
  return Math.max(0, Math.floor((nowMs - regMs) / 86_400_000));
}

/**
 * True when Master AdMob is ON, not kill-switched, and Admin enabled Cold-Start-Only policy.
 */
export function isColdStartOnlyModeActive(config: AdMobConfig = currentConfig): boolean {
  return Boolean(
    config.enabled &&
      !config.emergencyKillSwitch &&
      !appConfigService.isFeatureKillSwitched?.('disableAllAds') &&
      config.coldStartOnly?.enabled
  );
}

/**
 * True when Cold-Start-Only mode is active and suppresses all other auto ads
 * (Banner, Interstitial, Resume App Open, Native promo card).
 */
export function isAutoAdsSuppressedByColdStartMode(config: AdMobConfig = currentConfig): boolean {
  return Boolean(
    isColdStartOnlyModeActive(config) &&
      config.coldStartOnly?.suppressOtherAutoAds !== false
  );
}

/**
 * True when Cold-Start-Only mode restricts Rewarded ads strictly to YouTube Video Notes
 * (turning off Disha AI doubts, PDF download, mock test pass, and ad-free hour rewarded ads).
 */
export function isNonVideoNotesRewardedSuppressed(config: AdMobConfig = currentConfig): boolean {
  return Boolean(
    isColdStartOnlyModeActive(config) &&
      config.coldStartOnly?.allowOnlyVideoNotesAds !== false
  );
}

/**
 * True if the cold-start full-screen ad has already been displayed in this app session.
 */
export function hasColdStartSessionAdBeenShown(): boolean {
  return coldStartSessionAdShown;
}

/**
 * Evaluates whether the current user has passed the admin-configured post-registration waiting days
 * (default 4 full days → eligible starting Day 5+).
 */
export function isColdStartAdEligibleForUser(
  createdAt?: string | null,
  config: AdMobConfig = currentConfig,
  nowMs: number = Date.now()
): {
  eligible: boolean;
  daysSinceRegistration: number | null;
  requiredDays: number;
  reason: 'eligible' | 'disabled' | 'missing_registration_date' | 'grace_days';
} {
  const requiredDays = Math.max(
    0,
    Math.floor(Number(config.coldStartOnly?.minDaysSinceRegistration ?? 4))
  );
  if (!isColdStartOnlyModeActive(config)) {
    return { eligible: false, daysSinceRegistration: null, requiredDays, reason: 'disabled' };
  }
  const days = getDaysSinceRegistration(createdAt ?? cachedUserCreatedAt, nowMs);
  if (days === null) {
    return {
      eligible: false,
      daysSinceRegistration: null,
      requiredDays,
      reason: 'missing_registration_date',
    };
  }
  if (days < requiredDays) {
    return { eligible: false, daysSinceRegistration: days, requiredDays, reason: 'grace_days' };
  }
  return { eligible: true, daysSinceRegistration: days, requiredDays, reason: 'eligible' };
}

/**
 * Screen-wise Ad Eligibility Check
 * CRITICAL RULE: In-active test attempts (reading questions, taking exam) are NEVER interrupted.
 */
export function canShowAdOnScreen(
  screenId: ScreenId,
  format: AdFormat,
  isProUser: boolean = false,
  options?: {
    isInActiveSession?: boolean;
    isOnCheckout?: boolean;
    isSubmittingTest?: boolean;
    isProcessingResult?: boolean;
  }
): boolean {
  // 1. Never show ads during active tests, submission, result processing, or checkout
  if (
    options?.isInActiveSession ||
    options?.isSubmittingTest ||
    options?.isProcessingResult ||
    options?.isOnCheckout
  ) {
    return false;
  }

  // 1b. Permanently block focus exam screens regardless of stale cloud flags
  if (screenId === 'pyq_practice' || screenId === 'mcq_practice') {
    return false;
  }

  // 2. VIP or disabled exemption
  if (isUserExemptFromAds(isProUser, currentConfig)) return false;

  // 2b. Cold-Start-Only Policy blocks all auto ads (Banner, Interstitial, Native, App Open).
  // When allowOnlyVideoNotesAds is ON, YouTube Video Notes screen remains governed by its own Video Notes tab settings.
  const isAllowedVideoNotesScreen =
    screenId === 'ai_video_notes' &&
    isNonVideoNotesRewardedSuppressed(currentConfig);
  if (
    format !== 'rewarded' &&
    isAutoAdsSuppressedByColdStartMode(currentConfig) &&
    !isAllowedVideoNotesScreen
  ) {
    return false;
  }

  // 3. Format master toggle
  if (!currentConfig.formats[format]?.enabled) return false;

  // 4. Screen master placement toggle
  const screenCfg = currentConfig.screenPlacements[screenId];
  if (!screenCfg || !screenCfg.enabled) return false;

  // 5. Specific format allowed on this screen
  if (format === 'banner' && !screenCfg.banner) return false;
  if (format === 'native' && !screenCfg.native) return false;
  if (format === 'interstitial' && !screenCfg.interstitial) return false;

  // 6. Global daily ad limit check
  const freq = currentConfig.frequencyControl;
  if (freq?.maxTotalAdsPerDay && getDailyAdCount() >= freq.maxTotalAdsPerDay) {
    return false;
  }

  // 7. Format specific limits
  if (format === 'interstitial') {
    if (isInNewUserGracePeriod(currentConfig)) {
      return false;
    }
    if (freq?.maxInterstitialsPerDay && getDailyAdCount('interstitial') >= freq.maxInterstitialsPerDay) {
      return false;
    }
    if (freq?.maxInterstitialsPerSession && sessionInterstitialsCount >= freq.maxInterstitialsPerSession) {
      return false;
    }
    const baseCooldown = freq?.minInterstitialIntervalSeconds ?? 0;
    const throttleThreshold = Math.max(1, Math.ceil((freq?.maxInterstitialsPerSession ?? 2) / 2));
    const effectiveCooldown =
      freq?.activityBasedThrottling &&
      sessionInterstitialsCount >= throttleThreshold &&
      lastInterstitialShownAt > 0
        ? baseCooldown * 2
        : baseCooldown;
    const elapsedSeconds = (Date.now() - lastInterstitialShownAt) / 1000;
    if (effectiveCooldown > 0 && elapsedSeconds < effectiveCooldown) {
      return false;
    }
  }

  if (format === 'rewarded') {
    if (freq?.maxRewardedAdsPerDay && getDailyAdCount('rewarded') >= freq.maxRewardedAdsPerDay) {
      return false;
    }
  }

  // General cooldown between any ad
  if (freq?.cooldownBetweenAdsSeconds && (Date.now() - lastAdShownAt) / 1000 < freq.cooldownBetweenAdsSeconds) {
    if (format !== 'banner' && format !== 'native') {
      return false;
    }
  }

  return true;
}

/**
 * Returns the effective Ad Unit ID based on platform and whether Test Mode is active.
 */
export function getEffectiveAdUnitId(
  format: AdFormat,
  config: AdMobConfig = currentConfig
): string {
  const isIos = typeof Capacitor?.getPlatform === 'function' && Capacitor.getPlatform() === 'ios';

  if (config.testMode) {
    return isIos ? GOOGLE_TEST_AD_UNITS.ios[format] : GOOGLE_TEST_AD_UNITS.android[format];
  }

  const legacyUnitId =
    format === 'appOpen'
      ? config.appOpen?.adUnitId
      : format === 'native'
        ? config.nativeInFeed?.adUnitId
        : (config as any)[format]?.adUnitId;

  const platformUnits = isIos ? config.adUnits?.ios : config.adUnits?.android;
  const platformUnitId = platformUnits?.[format];
  const testUnitId = isIos ? GOOGLE_TEST_AD_UNITS.ios[format] : GOOGLE_TEST_AD_UNITS.android[format];

  // Prefer legacy format-level custom adUnitId when platformUnits still holds the default Google test ID
  if (legacyUnitId && (!platformUnitId || platformUnitId === testUnitId)) {
    return legacyUnitId;
  }

  if (platformUnitId) {
    return platformUnitId;
  }

  return testUnitId || GOOGLE_TEST_AD_UNITS[format];
}

/**
 * Checks whether an App Open ad can be shown based on cooldown hours.
 */
export function checkCanShowAppOpen(
  lastAppOpenTime: number = lastAppOpenShownAt,
  config: AdMobConfig = currentConfig
): boolean {
  const legacyAppOpen = (config as any).appOpen;
  const formatEnabled = config.formats?.appOpen?.enabled ?? true;
  const legacyEnabled = legacyAppOpen?.enabled ?? true;
  if (config.emergencyKillSwitch || !config.enabled || !formatEnabled || !legacyEnabled) return false;
  if (lastAppOpenTime === 0) return true;
  const cooldownHours = legacyAppOpen?.cooldownHours ?? config.frequencyControl?.appOpenCooldownHours ?? 4;
  const cooldownMs = cooldownHours * 60 * 60 * 1000;
  return Date.now() - lastAppOpenTime >= cooldownMs;
}

/**
 * Checks whether an interstitial ad is eligible to be shown.
 */
export function checkCanShowInterstitial(
  quizCounter: number,
  lastAdTimestamp: number,
  config: AdMobConfig = currentConfig
): boolean {
  const legacyInterstitial = (config as any).interstitial;
  const formatEnabled = config.formats?.interstitial?.enabled ?? true;
  const legacyEnabled = legacyInterstitial?.enabled ?? true;
  if (config.emergencyKillSwitch || !config.enabled || !formatEnabled || !legacyEnabled) return false;

  const freq = legacyInterstitial?.frequencyEveryNQuizzes ?? config.frequencyControl?.quizzesPerInterstitial ?? 2;
  if (quizCounter % freq !== 0) return false;

  const minInterval = legacyInterstitial?.cooldownSeconds ?? config.frequencyControl?.minInterstitialIntervalSeconds ?? 180;
  const elapsedSeconds = (Date.now() - lastAdTimestamp) / 1000;
  return elapsedSeconds >= minInterval;
}

export interface AdMobErrorEntry {
  format: AdFormat | 'init' | 'ump';
  code?: string | number;
  message: string;
  adUnitId?: string;
  at: string;
}

const ADMOB_ERROR_LOG_KEY = 'disha_admob_error_log_v1';
const ADMOB_MAX_ERROR_LOG = 10;
const ADMOB_UMP_NO_FORM_KEY = 'disha_admob_ump_no_form_at_v1';
const UMP_NO_FORM_BACKOFF_MS = 24 * 60 * 60 * 1000;
let inMemoryErrorLog: AdMobErrorEntry[] = [];
let diagnosticListenersAttached = false;
let umpConsentAttempted = false;
let lastObservedBannerHeightPx = 0;

/**
 * Returns true when Google UMP reports that no Privacy & Messaging form is
 * published yet for the app ID. That is a harmless console-config state (ads
 * keep serving normally), not a runtime SDK failure.
 */
export function isUmpNoFormConfiguredError(err: unknown): boolean {
  const raw =
    typeof err === 'string'
      ? err
      : String((err as { message?: unknown; error?: unknown } | null)?.message ?? (err as { error?: unknown } | null)?.error ?? '');
  return /no\s+forms?\s+configured|publisher\s+misconfiguration|failed\s+to\s+read\s+publisher/i.test(raw);
}

function isStaleHarmlessUmpEntry(entry: AdMobErrorEntry): boolean {
  return entry?.format === 'ump' && isUmpNoFormConfiguredError(entry.message);
}

export function incrementNativeAdImpression(): void {
  incrementDailyAdCount('native');
}

export function recordAdMobError(
  format: AdMobErrorEntry['format'],
  err: unknown,
  adUnitId?: string
): AdMobErrorEntry {
  const errObj = err && typeof err === 'object' ? (err as Record<string, any>) : null;
  const code = errObj?.code ?? errObj?.errorCode ?? undefined;
  const message =
    typeof err === 'string'
      ? err
      : String(errObj?.message || errObj?.error || 'Unknown AdMob error');
  const entry: AdMobErrorEntry = {
    format,
    ...(code !== undefined ? { code } : {}),
    message: message.slice(0, 240),
    ...(adUnitId ? { adUnitId } : {}),
    at: new Date().toISOString(),
  };

  inMemoryErrorLog = [entry, ...inMemoryErrorLog].slice(0, ADMOB_MAX_ERROR_LOG);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(ADMOB_ERROR_LOG_KEY, JSON.stringify(inMemoryErrorLog));
    } catch {}
  }

  // Non-blocking PII-free telemetry hook for GA4 (and Sentry breadcrumbs/warnings when active)
  if (!isVitestEnv() && typeof window !== 'undefined') {
    try {
      const gtag = (window as any).gtag;
      if (typeof gtag === 'function') {
        gtag('event', 'admob_error', {
          ad_format: format,
          error_code: code !== undefined ? String(code) : 'unknown',
          error_message: entry.message.slice(0, 100),
          test_mode: Boolean(currentConfig.testMode),
        });
      }
    } catch {}
  }

  return entry;
}

export function getAdMobErrorLog(): AdMobErrorEntry[] {
  if (inMemoryErrorLog.length > 0) {
    return inMemoryErrorLog.filter((e) => !isStaleHarmlessUmpEntry(e));
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(ADMOB_ERROR_LOG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const all = parsed.slice(0, ADMOB_MAX_ERROR_LOG) as AdMobErrorEntry[];
          const cleaned = all.filter((e) => !isStaleHarmlessUmpEntry(e));
          inMemoryErrorLog = cleaned;
          if (cleaned.length !== all.length) {
            try {
              localStorage.setItem(ADMOB_ERROR_LOG_KEY, JSON.stringify(cleaned));
            } catch {}
          }
          return [...cleaned];
        }
      }
    } catch {}
  }
  return [];
}

export function getLastAdMobError(): AdMobErrorEntry | null {
  const log = getAdMobErrorLog();
  return log.length > 0 ? log[0] : null;
}

export function clearAdMobErrorLog(): void {
  inMemoryErrorLog = [];
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(ADMOB_ERROR_LOG_KEY);
    } catch {}
  }
}

export function getLastObservedBannerHeightPx(): number {
  return lastObservedBannerHeightPx;
}

/**
 * Computes Android 15/16 EdgeToEdge-safe bottom margin (dp/CSS px) for sticky bottom banners
 * so the native AdView never sits underneath BottomNav or the system gesture/3-button bar.
 */
export function computeBottomBannerMarginPx(): number {
  const minMargin = 76;
  const maxMargin = 160;
  if (typeof document === 'undefined') return minMargin;
  try {
    const navEl = document.getElementById('bottom-navigation-bar');
    if (navEl && typeof navEl.getBoundingClientRect === 'function') {
      const rect = navEl.getBoundingClientRect();
      if (rect.height > 0) {
        // BannerExecutor adds WindowInsets safeArea.bottom on top of `margin` when
        // Capacitor SystemBars passes insets through (insetsHandling: 'css').
        // Subtract BottomNav's own safe-area paddingBottom so the inset isn't doubled.
        const style =
          typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
            ? window.getComputedStyle(navEl)
            : null;
        const padBottom = style ? parseFloat(style.paddingBottom || '0') : 0;
        const safePadBottom = Number.isFinite(padBottom) && padBottom > 0 ? padBottom : 0;
        const contentHeight = Math.max(0, rect.height - safePadBottom);
        if (contentHeight > 0) {
          return Math.min(maxMargin, Math.max(minMargin, Math.ceil(contentHeight) + 8));
        }
      }
    }
  } catch {}
  return minMargin;
}

/**
 * Attaches lightweight diagnostic event listeners once on native builds so async SDK
 * failures (NO_FILL, INVALID_REQUEST, etc.) and banner resize heights are captured.
 */
function attachAdMobDiagnosticListeners(): void {
  if (diagnosticListenersAttached || !Capacitor.isNativePlatform()) return;
  if (typeof (AdMob as any)?.addListener !== 'function') return;
  diagnosticListenersAttached = true;

  const listen = (eventName: string, handler: (info: any) => void) => {
    try {
      const maybePromise = (AdMob as any).addListener(eventName, handler);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {}
  };

  listen('bannerAdFailedToLoad', (err) => {
    isBannerActive = false;
    currentBannerScreen = null;
    recordAdMobError('banner', err, getEffectiveAdUnitId('banner', currentConfig));
    console.warn('[AdMob] bannerAdFailedToLoad:', err);
  });
  listen('bannerAdSizeChanged', (info) => {
    const h = Number(info?.height || 0);
    if (Number.isFinite(h) && h > 0) {
      lastObservedBannerHeightPx = h;
    }
  });
  listen('interstitialAdFailedToLoad', (err) => {
    recordAdMobError('interstitial', err, getEffectiveAdUnitId('interstitial', currentConfig));
    console.warn('[AdMob] interstitialAdFailedToLoad:', err);
  });
  listen('interstitialAdFailedToShow', (err) => {
    recordAdMobError('interstitial', err, getEffectiveAdUnitId('interstitial', currentConfig));
    console.warn('[AdMob] interstitialAdFailedToShow:', err);
  });
  listen('appOpenAdFailedToLoad', (err) => {
    recordAdMobError('appOpen', err, getEffectiveAdUnitId('appOpen', currentConfig));
    console.warn('[AdMob] appOpenAdFailedToLoad:', err);
  });
  listen('appOpenAdFailedToShow', (err) => {
    recordAdMobError('appOpen', err, getEffectiveAdUnitId('appOpen', currentConfig));
    console.warn('[AdMob] appOpenAdFailedToShow:', err);
  });
}

/**
 * Resets runtime in-memory state for testing.
 */
export function resetAdMobStateForTesting(): void {
  currentConfig = {
    ...DEFAULT_ADMOB_CONFIG,
    adUnits: {
      android: { ...DEFAULT_ADMOB_CONFIG.adUnits.android },
      ios: { ...DEFAULT_ADMOB_CONFIG.adUnits.ios },
    },
    formats: { ...DEFAULT_ADMOB_CONFIG.formats },
    screenPlacements: { ...DEFAULT_ADMOB_CONFIG.screenPlacements },
    frequencyControl: { ...DEFAULT_ADMOB_CONFIG.frequencyControl },
    rewardedConfig: { ...DEFAULT_ADMOB_CONFIG.rewardedConfig },
    videoNotesCoins: { ...DEFAULT_ADMOB_CONFIG.videoNotesCoins! },
    coldStartOnly: { ...DEFAULT_ADMOB_CONFIG.coldStartOnly! },
    privacyCompliance: { ...DEFAULT_ADMOB_CONFIG.privacyCompliance },
  };
  isInitialized = false;
  inFlightInit = null;
  inFlightInitKey = null;
  lastInitOptionsKey = null;
  isBannerActive = false;
  isAppOpenInFlight = false;
  coldStartSessionAdAttempted = false;
  coldStartSessionAdShown = false;
  cachedUserCreatedAt = null;
  currentBannerScreen = null;
  hasCloudConfigSynced = false;
  lastAdMobCloudSyncTs = 0;
  inFlightCloudFetch = null;
  completedQuizCounter = 0;
  lastInterstitialShownAt = 0;
  lastAppOpenShownAt = 0;
  lastAdShownAt = 0;
  sessionInterstitialsCount = 0;
  sessionTotalAdsCount = 0;
  inMemoryLaunchCount = 0;
  for (const k of Object.keys(inMemoryUsageCounts)) {
    delete inMemoryUsageCounts[k];
  }
  claimedTransactionTokens.clear();
  inMemoryErrorLog = [];
  diagnosticListenersAttached = false;
  umpConsentAttempted = false;
  lastObservedBannerHeightPx = 0;
}

function mergeAdMobConfig(raw: Partial<AdMobConfig> & Record<string, any>): AdMobConfig {
  return {
    ...DEFAULT_ADMOB_CONFIG,
    ...raw,
    adUnits: {
      android: { ...DEFAULT_ADMOB_CONFIG.adUnits.android, ...(raw.adUnits?.android || {}) },
      ios: { ...DEFAULT_ADMOB_CONFIG.adUnits.ios, ...(raw.adUnits?.ios || {}) },
    },
    formats: {
      ...DEFAULT_ADMOB_CONFIG.formats,
      ...(raw.formats || {}),
      banner: { ...DEFAULT_ADMOB_CONFIG.formats.banner, ...(raw.formats?.banner || {}) },
      interstitial: {
        ...DEFAULT_ADMOB_CONFIG.formats.interstitial,
        ...(raw.formats?.interstitial || {}),
      },
      rewarded: { ...DEFAULT_ADMOB_CONFIG.formats.rewarded, ...(raw.formats?.rewarded || {}) },
      appOpen: { ...DEFAULT_ADMOB_CONFIG.formats.appOpen, ...(raw.formats?.appOpen || {}) },
      native: { ...DEFAULT_ADMOB_CONFIG.formats.native, ...(raw.formats?.native || {}) },
    },
    screenPlacements: { ...DEFAULT_ADMOB_CONFIG.screenPlacements, ...(raw.screenPlacements || {}) },
    frequencyControl: { ...DEFAULT_ADMOB_CONFIG.frequencyControl, ...(raw.frequencyControl || {}) },
    rewardedConfig: {
      ...DEFAULT_ADMOB_CONFIG.rewardedConfig,
      ...(raw.rewardedConfig || {}),
      rewards: {
        ...DEFAULT_ADMOB_CONFIG.rewardedConfig.rewards,
        ...(raw.rewardedConfig?.rewards || {}),
      },
    },
    videoNotesCoins: {
      newUserCoins: 10,
      coinsPerRewardedAd: 5,
      minutesPerCoin: 10,
      requireCoins: true,
      rewardedEnabled: true,
      interstitialOnGenerate: false,
      rewardedAdUnitId: '',
      interstitialAdUnitId: '',
      ...(DEFAULT_ADMOB_CONFIG.videoNotesCoins || {}),
      ...(raw.videoNotesCoins || {}),
      dailyRewardedLimit:
        raw.videoNotesCoins?.dailyRewardedLimit ??
        raw.rewardedConfig?.rewards?.video_notes_coins?.dailyLimit ??
        DEFAULT_ADMOB_CONFIG.videoNotesCoins?.dailyRewardedLimit ??
        0,
    },
    coldStartOnly: {
      enabled: false,
      minDaysSinceRegistration: 4,
      fallbackToInterstitial: true,
      suppressOtherAutoAds: true,
      allowOnlyVideoNotesAds: true,
      ...(DEFAULT_ADMOB_CONFIG.coldStartOnly || {}),
      ...(raw.coldStartOnly || {}),
    },
    privacyCompliance: { ...DEFAULT_ADMOB_CONFIG.privacyCompliance, ...(raw.privacyCompliance || {}) },
    banner: { ...DEFAULT_ADMOB_CONFIG.banner, ...(raw.banner || {}) },
    interstitial: { ...DEFAULT_ADMOB_CONFIG.interstitial, ...(raw.interstitial || {}) },
    rewarded: { ...DEFAULT_ADMOB_CONFIG.rewarded, ...(raw.rewarded || {}) },
    appOpen: { ...DEFAULT_ADMOB_CONFIG.appOpen, ...(raw.appOpen || {}) },
    pdfRewarded: { ...DEFAULT_ADMOB_CONFIG.pdfRewarded, ...(raw.pdfRewarded || {}) },
    nativeInFeed: { ...DEFAULT_ADMOB_CONFIG.nativeInFeed, ...(raw.nativeInFeed || {}) },
  };
}

let lastAdMobConfigRaw: string | null = null;
let lastAdMobConfigMerged: AdMobConfig | null = null;

/**
 * Loads AdMob configuration from persistent local storage (memoized by raw payload string
 * so hot UI paths avoid repeated JSON.parse + deep merges on every render).
 */
export function loadAdMobConfig(): AdMobConfig {
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(ADMOB_STORAGE_KEY) || localStorage.getItem('disha_admob_config_v1');
      if (raw) {
        if (raw === lastAdMobConfigRaw && lastAdMobConfigMerged) {
          currentConfig = lastAdMobConfigMerged;
          return currentConfig;
        }
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          currentConfig = mergeAdMobConfig(parsed);
          lastAdMobConfigRaw = raw;
          lastAdMobConfigMerged = currentConfig;
          return currentConfig;
        }
      } else {
        lastAdMobConfigRaw = null;
        lastAdMobConfigMerged = null;
      }
    } catch {}
  }
  return currentConfig;
}

/**
 * Saves AdMob configuration locally and broadcasts change event.
 */
export function saveAdMobConfig(newConfig: AdMobConfig): void {
  currentConfig = {
    ...currentConfig,
    ...newConfig,
    lastUpdated: new Date().toISOString(),
  };

  if (typeof localStorage !== 'undefined') {
    try {
      const serialized = JSON.stringify(currentConfig);
      localStorage.setItem(ADMOB_STORAGE_KEY, serialized);
      localStorage.setItem('disha_admob_config_v1', serialized);
      lastAdMobConfigRaw = serialized;
      lastAdMobConfigMerged = currentConfig;
    } catch (err) {
      console.warn('Failed to persist AdMob config:', err);
    }
  }

  notifySubscribers();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ADMOB_EVENT_KEY, { detail: currentConfig }));
  }

  if (
    currentConfig.emergencyKillSwitch ||
    !currentConfig.enabled ||
    currentConfig.formats?.banner?.enabled === false ||
    isAutoAdsSuppressedByColdStartMode(currentConfig)
  ) {
    hideBannerAd(true).catch(() => {});
  }
}

/**
 * Subscribes to runtime AdMob config updates.
 */
export function subscribeToAdMobConfig(listener: (cfg: AdMobConfig) => void): () => void {
  subscribers.add(listener);
  listener(currentConfig);
  return () => {
    subscribers.delete(listener);
  };
}

function notifySubscribers() {
  for (const sub of subscribers) {
    try {
      sub(currentConfig);
    } catch (e) {
      console.error('Error in AdMob config listener:', e);
    }
  }
}

/**
 * Returns whether authoritative AdMob configuration has been fetched from cloud in this session.
 */
export function isAdMobCloudConfigSynced(): boolean {
  return hasCloudConfigSynced;
}

const ADMOB_CLOUD_FETCH_TTL_MS = 2 * 60 * 1000;
const ADMOB_LAST_CLOUD_SYNC_KEY = 'disha_admob_last_cloud_sync_ts';
let lastAdMobCloudSyncTs = 0;

function recordAdMobCloudSynced(): void {
  hasCloudConfigSynced = true;
  lastAdMobCloudSyncTs = Date.now();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ADMOB_LAST_CLOUD_SYNC_KEY, String(lastAdMobCloudSyncTs));
    }
  } catch {}
}

export function invalidateAdMobCloudCache(): void {
  hasCloudConfigSynced = false;
  lastAdMobCloudSyncTs = 0;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(ADMOB_LAST_CLOUD_SYNC_KEY);
    }
  } catch {}
  import('./r2PublicConfig')
    .then(({ clearR2PublicConfigCache }) => clearR2PublicConfigCache())
    .catch(() => {});
  import('./r2CurriculumLoader')
    .then(({ clearR2CurriculumCache }) => clearR2CurriculumCache())
    .catch(() => {});
}

/**
 * Triggers immediate Cloudflare R2 config.json republish via /api/publish-r2 so
 * Admin AdMob changes reach live Android/Web devices in 2–5 minutes instead of waiting
 * for the daily cron sync.
 */
export async function triggerR2ConfigPublish(): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
}> {
  if (isVitestEnv()) {
    return { ok: true, message: 'Skipped in test env' };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase not configured' };
  }
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) {
      return { ok: false, error: 'Admin sign-in required for R2 publish' };
    }
    const endpoint = Capacitor.isNativePlatform()
      ? 'https://app.dishapyq.online/api/publish-r2'
      : '/api/publish-r2';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ force: false }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.error || `R2 publish failed (HTTP ${res.status})`,
      };
    }
    return {
      ok: true,
      message: payload?.message || 'R2 publish started (live in 2–5 min).',
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Network error triggering R2 publish',
    };
  }
}

/**
 * Fetches authoritative AdMob configuration from Supabase cloud (app_settings or app_system_configs),
 * falling back to the R2 config bundle only when Supabase is unreachable or errors.
 */
export async function fetchAdMobConfigFromCloud(options?: {
  bypassTestShortCircuit?: boolean;
  force?: boolean;
}): Promise<AdMobConfig> {
  if (!options?.bypassTestShortCircuit && isVitestEnv()) {
    return loadAdMobConfig();
  }
  if (!isSupabaseConfigured()) return loadAdMobConfig();

  if (!options?.force && !options?.bypassTestShortCircuit) {
    const now = Date.now();
    let ts = lastAdMobCloudSyncTs;
    if (!ts && typeof localStorage !== 'undefined') {
      try {
        ts = Number(localStorage.getItem(ADMOB_LAST_CLOUD_SYNC_KEY) || 0);
        if (Number.isFinite(ts) && ts > 0) lastAdMobCloudSyncTs = ts;
      } catch {}
    }
    if (ts > 0 && now - ts < ADMOB_CLOUD_FETCH_TTL_MS) {
      return loadAdMobConfig();
    }
  }

  if (inFlightCloudFetch) {
    return inFlightCloudFetch;
  }

  inFlightCloudFetch = (async (): Promise<AdMobConfig> => {
    const persistCloudAdMobIfChanged = (merged: AdMobConfig) => {
      const stripTs = (cfg: AdMobConfig) => {
        const { lastUpdated: _ts, ...rest } = cfg;
        return JSON.stringify(rest);
      };
      if (stripTs(currentConfig) !== stripTs(merged)) {
        saveAdMobConfig(merged);
      } else {
        notifySubscribers();
      }
    };

    try {
      // 0. Zero-egress Cloudflare R2 config.json FIRST for non-forced reads (admin Save triggers publish-r2)
      if (!options?.force) {
        try {
          const { getR2PublicSetting } = await import('./r2PublicConfig');
          const r2AdMob = await getR2PublicSetting<any>('admob_config');
          if (r2AdMob && typeof r2AdMob === 'object') {
            const merged = mergeAdMobConfig(r2AdMob);
            recordAdMobCloudSynced();
            persistCloudAdMobIfChanged(merged);
            if (merged.emergencyKillSwitch || !merged.enabled || merged.formats?.banner?.enabled === false || isAutoAdsSuppressedByColdStartMode(merged)) {
              hideBannerAd(true).catch(() => {});
            }
            return merged;
          }
        } catch {}
      }

      // 1. Live Supabase fallback (used for admin force-refresh or when R2 config.json is unavailable)
      const { data: settingData, error: settingError } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'admob_config')
        .maybeSingle();

      if (!settingError && settingData?.value && typeof settingData.value === 'object') {
        const merged = mergeAdMobConfig(settingData.value as any);
        recordAdMobCloudSynced();
        persistCloudAdMobIfChanged(merged);
        if (merged.emergencyKillSwitch || !merged.enabled || merged.formats?.banner?.enabled === false || isAutoAdsSuppressedByColdStartMode(merged)) {
          hideBannerAd(true).catch(() => {});
        }
        return merged;
      }

      if (!settingError && settingData === null) {
        recordAdMobCloudSynced();
      }

      // 2. Fallback to app_system_configs where id = 'admob'
      const { data: sysData, error: sysError } = await supabase
        .from('app_system_configs')
        .select('config')
        .eq('id', 'admob')
        .maybeSingle();

      if (!sysError && sysData?.config) {
        const cloudCfg = mergeAdMobConfig(sysData.config as any);
        recordAdMobCloudSynced();
        persistCloudAdMobIfChanged(cloudCfg);
        if (cloudCfg.emergencyKillSwitch || !cloudCfg.enabled || cloudCfg.formats?.banner?.enabled === false || isAutoAdsSuppressedByColdStartMode(cloudCfg)) {
          hideBannerAd(true).catch(() => {});
        }
        return cloudCfg;
      }
    } catch (err) {
      console.warn('Could not fetch cloud AdMob config from Supabase, trying R2 fallback:', err);
    }

    // 3. Resilient CDN fallback when Supabase read failed or timed out
    if (!options?.bypassTestShortCircuit) {
      try {
        const { fetchR2ConfigBundle } = await import('./r2CurriculumLoader');
        const bundle = await fetchR2ConfigBundle();
        const r2Entry = bundle?.appSettings?.admob_config;
        if (r2Entry?.value && typeof r2Entry.value === 'object') {
          const merged = mergeAdMobConfig(r2Entry.value as any);
          recordAdMobCloudSynced();
          persistCloudAdMobIfChanged(merged);
          if (merged.emergencyKillSwitch || !merged.enabled || merged.formats?.banner?.enabled === false || isAutoAdsSuppressedByColdStartMode(merged)) {
            hideBannerAd(true).catch(() => {});
          }
          return merged;
        }
      } catch {}
    }

    return loadAdMobConfig();
  })();

  try {
    return await inFlightCloudFetch;
  } finally {
    inFlightCloudFetch = null;
  }
}

async function ensureAdMobConfigSynced(): Promise<AdMobConfig> {
  if (isVitestEnv()) {
    return loadAdMobConfig();
  }
  if (hasCloudConfigSynced && !inFlightCloudFetch) {
    return currentConfig;
  }
  const fetchPromise = inFlightCloudFetch || fetchAdMobConfigFromCloud();
  return Promise.race([
    fetchPromise,
    new Promise<AdMobConfig>((resolve) => {
      setTimeout(() => resolve(loadAdMobConfig()), 4000);
    }),
  ]);
}

/**
 * Persists AdMob configuration to Supabase cloud using RPC or table upsert.
 */
export async function syncAdMobConfigToCloud(
  config: AdMobConfig,
  adminEmail: string = 'Admin'
): Promise<boolean> {
  const toSave: AdMobConfig = {
    ...config,
    lastUpdated: new Date().toISOString(),
    updatedBy: adminEmail,
  };
  saveAdMobConfig(toSave);
  invalidateAdMobCloudCache();

  if (typeof process !== 'undefined' && (process.env.VITEST || process.env.NODE_ENV === 'test')) {
    return true;
  }

  if (!isSupabaseConfigured()) return true;

  try {
    // 1. Try RPC admin_save_admob_config — inspect BOTH SQL error and JSON success flag
    const { data: rpcData, error: rpcErr } = await supabase.rpc('admin_save_admob_config', {
      p_config: toSave,
      p_admin_email: adminEmail,
    });

    if (!rpcErr && (rpcData === null || rpcData === undefined || rpcData?.success !== false)) {
      recordAdMobCloudSynced();
      import('./r2PublishTrigger')
        .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
        .catch(() => {});
      return true;
    }

    // 2. Direct table upsert into authoritative app_settings (read by R2 sync)
    const { error: appSettingErr } = await supabase.from('app_settings').upsert(
      {
        key: 'admob_config',
        value: toSave,
        description: 'Authoritative Google AdMob remote configuration',
        updated_by: adminEmail,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );

    if (!appSettingErr) {
      recordAdMobCloudSynced();
      import('./r2PublishTrigger')
        .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
        .catch(() => {});
      return true;
    }

    console.warn('Failed to persist admob_config to authoritative app_settings:', appSettingErr.message);
    return false;
  } catch (err) {
    console.warn('Failed to sync AdMob config to Supabase:', err);
    if (typeof process !== 'undefined' && (process.env.VITEST || process.env.NODE_ENV === 'test')) {
      return true;
    }
    return false;
  }
}

/**
 * Sets emergency kill switch state instantly.
 */
export async function setEmergencyKillSwitch(
  killed: boolean,
  adminEmail: string = 'Admin'
): Promise<boolean> {
  const cfg = loadAdMobConfig();
  const updated: AdMobConfig = {
    ...cfg,
    emergencyKillSwitch: killed,
    enabled: !killed,
  };
  saveAdMobConfig(updated);
  if (killed) {
    hideBannerAd(true).catch(() => {});
  } else if (appConfigService.isFeatureKillSwitched?.('disableAllAds')) {
    const legacy = appConfigService.getConfig();
    appConfigService
      .updateConfigAsync(
        {
          killSwitches: {
            ...(legacy.killSwitches || {}),
            disableAllAds: false,
          },
        },
        adminEmail
      )
      .catch(() => {});
  }
  return syncAdMobConfigToCloud(updated, adminEmail);
}

/**
 * Initializes the Google Mobile Ads SDK (Native Android / iOS only) with compliance options.
 */
async function resolveMaxAdContentRating(ratingKey: 'G' | 'PG' | 'T' | 'MA'): Promise<any> {
  try {
    const enumObj = MaxAdContentRating;
    if (enumObj) {
      const map: Record<'G' | 'PG' | 'T' | 'MA', any> = {
        G: enumObj.General,
        PG: enumObj.ParentalGuidance,
        T: enumObj.Teen,
        MA: enumObj.MatureAudience,
      };
      return map[ratingKey] ?? enumObj.ParentalGuidance ?? ratingKey;
    }
  } catch {
    // Fall back to string literal in partial test mocks
  }
  return ratingKey;
}

export async function initializeAdMob(isProUser: boolean = false): Promise<boolean> {
  loadAdMobConfig();

  if (isUserExemptFromAds(isProUser, currentConfig)) {
    return false;
  }

  const ratingKey = currentConfig.privacyCompliance?.maxAdContentRating || 'PG';
  const testMode = Boolean(currentConfig.testMode);
  const tagForChildDirectedTreatment = Boolean(
    currentConfig.privacyCompliance?.tagForChildDirectedTreatment ?? false
  );
  const tagForUnderAgeOfConsent = Boolean(
    currentConfig.privacyCompliance?.tagForUnderAgeOfConsent ?? false
  );
  const initKey = JSON.stringify({
    initializeForTesting: testMode,
    tagForChildDirectedTreatment,
    tagForUnderAgeOfConsent,
    maxAdContentRating: ratingKey,
  });

  if (!inFlightInit && isInitialized && lastInitOptionsKey === initKey) {
    return true;
  }

  if (!Capacitor.isNativePlatform()) {
    isInitialized = true;
    lastInitOptionsKey = initKey;
    return true;
  }

  if (inFlightInit && inFlightInitKey === initKey) {
    return inFlightInit;
  }

  const previousInit = inFlightInit;
  let thisInit!: Promise<boolean>;
  thisInit = (async (): Promise<boolean> => {
    if (previousInit) {
      await previousInit.catch(() => false);
      if (isInitialized && lastInitOptionsKey === initKey) {
        return true;
      }
    }
    try {
      attachAdMobDiagnosticListeners();
      // Request UMP privacy consent once per session when enabled (never blocks SDK init on failure)
      if (
        !umpConsentAttempted &&
        currentConfig.privacyCompliance?.umpEnabled !== false &&
        typeof (AdMob as any)?.requestConsentInfo === 'function'
      ) {
        umpConsentAttempted = true;
        await requestUmpConsent().catch(() => {});
      }
      const maxAdContentRating = await resolveMaxAdContentRating(ratingKey);
      await AdMob.initialize({
        testingDevices: ['EMULATOR'],
        initializeForTesting: testMode,
        tagForChildDirectedTreatment,
        tagForUnderAgeOfConsent,
        maxAdContentRating,
      });
      isInitialized = true;
      lastInitOptionsKey = initKey;
      return true;
    } catch (err) {
      recordAdMobError('init', err);
      console.warn('[AdMob] Failed to initialize native AdMob:', err);
      return false;
    } finally {
      if (inFlightInit === thisInit) {
        inFlightInit = null;
        inFlightInitKey = null;
      }
    }
  })();

  inFlightInit = thisInit;
  inFlightInitKey = initKey;
  return thisInit;
}

let bannerOpPendingCount = 0;
let bannerOpQueue: Promise<unknown> = Promise.resolve();
let bannerOpGeneration = 0;

function enqueueBannerOp<T>(fn: () => Promise<T>): Promise<T> {
  const startNow = bannerOpPendingCount === 0;
  bannerOpPendingCount += 1;
  const run = async () => {
    try {
      return await fn();
    } finally {
      bannerOpPendingCount -= 1;
    }
  };
  const next = startNow ? run() : bannerOpQueue.then(run, run);
  bannerOpQueue = next.catch(() => undefined);
  return next;
}

/**
 * Displays a bottom banner ad if enabled and eligible on the specified screen.
 */
export async function showBannerAd(
  screenIdOrIsPro: ScreenId | boolean = 'home',
  isProUserParam: boolean = false
): Promise<boolean> {
  const screenId: ScreenId = typeof screenIdOrIsPro === 'string' ? screenIdOrIsPro : 'home';
  const isProUser = typeof screenIdOrIsPro === 'boolean' ? screenIdOrIsPro : isProUserParam;
  const opGen = ++bannerOpGeneration;

  return enqueueBannerOp(async () => {
    if (opGen !== bannerOpGeneration) return false;
    await ensureAdMobConfigSynced();
    if (opGen !== bannerOpGeneration) return false;

    if (!canShowAdOnScreen(screenId, 'banner', isProUser)) {
      const globallyBlocked =
        currentConfig.emergencyKillSwitch ||
        !currentConfig.enabled ||
        currentConfig.formats?.banner?.enabled === false ||
        isAutoAdsSuppressedByColdStartMode(currentConfig) ||
        isProUser;
      if (isBannerActive || globallyBlocked) {
        await hideBannerAdInternal(globallyBlocked);
      }
      return false;
    }

    if (!Capacitor.isNativePlatform()) {
      // AdMob native banners only render inside Capacitor Android/iOS builds.
      // Do NOT burn the user's real daily ad cap on Web where no native banner is shown.
      isBannerActive = true;
      currentBannerScreen = screenId;
      return true;
    }

    // Prevent redundant native showBanner calls (which cause WebView layout/flicker) when already active on this screen
    if (isBannerActive && currentBannerScreen === screenId) {
      return true;
    }

    try {
      if (!isInitialized) {
        await initializeAdMob(isProUser);
      }
      if (opGen !== bannerOpGeneration) return false;

      const adUnitId = getEffectiveAdUnitId('banner', currentConfig);
      const position =
        currentConfig.formats?.banner?.position === 'TOP_CENTER' || currentConfig.banner?.position === 'TOP_CENTER'
          ? BannerAdPosition.TOP_CENTER
          : BannerAdPosition.BOTTOM_CENTER;

      await AdMob.showBanner({
        adId: adUnitId,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: position,
        // Keep bottom banner above the app's bottom navigation bar + Android 15/16 EdgeToEdge inset
        margin: position === BannerAdPosition.BOTTOM_CENTER ? computeBottomBannerMarginPx() : 0,
        isTesting: currentConfig.testMode,
        npa: Boolean(currentConfig.privacyCompliance?.nonPersonalizedAdsOnly),
      });

      isBannerActive = true;
      currentBannerScreen = screenId;
      incrementDailyAdCount('banner');
      return true;
    } catch (err) {
      recordAdMobError('banner', err, getEffectiveAdUnitId('banner', currentConfig));
      console.warn('[AdMob] Failed to show banner ad:', err);
      return false;
    }
  });
}

async function hideBannerAdInternal(force: boolean): Promise<void> {
  if (!force && !isBannerActive) return;

  if (!Capacitor.isNativePlatform()) {
    isBannerActive = false;
    currentBannerScreen = null;
    return;
  }

  try {
    await AdMob.hideBanner().catch(() => {});
    if (
      (force || currentConfig.emergencyKillSwitch || !currentConfig.enabled) &&
      typeof (AdMob as any).removeBanner === 'function'
    ) {
      await (AdMob as any).removeBanner().catch(() => {});
    }
    isBannerActive = false;
    currentBannerScreen = null;
  } catch (err) {
    console.warn('[AdMob] Failed to hide banner ad:', err);
  }
}

/**
 * Hides the active banner ad. Pass `force = true` when ads are paused/killed so any orphaned native banner is removed.
 */
export async function hideBannerAd(force: boolean = false): Promise<void> {
  ++bannerOpGeneration;
  if (!force && !isBannerActive) return;
  return enqueueBannerOp(() => hideBannerAdInternal(force));
}

/**
 * Increments completed quiz count and triggers interstitial if frequency criteria are met.
 * Strictly triggers ONLY after result submission, never during test.
 */
export async function recordQuizCompletionAndMaybeShowAd(
  isProUser: boolean = false
): Promise<boolean> {
  completedQuizCounter++;

  await ensureAdMobConfigSynced();

  if (!canShowAdOnScreen('test_result', 'interstitial', isProUser)) {
    return false;
  }

  const canShow = checkCanShowInterstitial(
    completedQuizCounter,
    lastInterstitialShownAt,
    currentConfig
  );

  if (!canShow) return false;

  return triggerInterstitialAd('test_result', isProUser, 'quiz_completed');
}

/**
 * Triggers a full-screen Interstitial Ad directly on eligible screens.
 */
export async function triggerInterstitialAd(
  screenIdOrIsPro: ScreenId | boolean = 'test_result',
  isProUserParam: boolean = false,
  triggerPoint: string = 'direct'
): Promise<boolean> {
  const screenId: ScreenId = typeof screenIdOrIsPro === 'string' ? screenIdOrIsPro : 'test_result';
  const isProUser = typeof screenIdOrIsPro === 'boolean' ? screenIdOrIsPro : isProUserParam;

  await ensureAdMobConfigSynced();

  if (!canShowAdOnScreen(screenId, 'interstitial', isProUser)) {
    return false;
  }

  if (!Capacitor.isNativePlatform()) {
    lastInterstitialShownAt = Date.now();
    incrementDailyAdCount('interstitial');
    return true;
  }

  let adUnitId = getEffectiveAdUnitId('interstitial', currentConfig);
  try {
    if (!isInitialized) {
      await initializeAdMob(isProUser);
    }

    const rawOverrideUnit =
      screenId === 'ai_video_notes' && !currentConfig.testMode
        ? currentConfig.videoNotesCoins?.interstitialAdUnitId?.trim() || ''
        : '';
    const overrideUnit = VALID_ADMOB_UNIT_RE.test(rawOverrideUnit) ? rawOverrideUnit : '';
    adUnitId = overrideUnit || adUnitId;

    await AdMob.prepareInterstitial({
      adId: adUnitId,
      isTesting: currentConfig.testMode,
      npa: Boolean(currentConfig.privacyCompliance?.nonPersonalizedAdsOnly),
    });

    await AdMob.showInterstitial();
    lastInterstitialShownAt = Date.now();
    incrementDailyAdCount('interstitial');
    return true;
  } catch (err) {
    recordAdMobError('interstitial', err, adUnitId);
    console.warn('[AdMob] Failed to display interstitial ad:', err);
    return false;
  }
}

/**
 * Triggers an interstitial after AI Video Notes generation completes,
 * ONLY when admin enabled both `ai_video_notes` ads, `interstitial`, and `interstitialOnGenerate`.
 */
export async function maybeShowVideoNotesInterstitial(
  isProUser: boolean = false
): Promise<boolean> {
  await ensureAdMobConfigSynced();
  if (!currentConfig.videoNotesCoins?.interstitialOnGenerate) {
    return false;
  }
  return triggerInterstitialAd('ai_video_notes', isProUser, 'video_notes_generated');
}

/**
 * Records a rewarded claim to Supabase with deduplication token.
 */
export async function claimRewardedAd(
  userId: string,
  rewardType: RewardType,
  amount: number,
  token?: string
): Promise<{ success: boolean; error?: string; claimId?: string }> {
  const transactionToken = token || `admob_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  if (claimedTransactionTokens.has(transactionToken)) {
    return {
      success: false,
      claimId: transactionToken,
      error: 'Duplicate reward transaction token',
    };
  }
  claimedTransactionTokens.add(transactionToken);

  // Save in local reward history cache
  const localClaim = {
    id: transactionToken,
    userId,
    rewardType,
    rewardAmount: amount,
    transactionToken,
    status: 'CLAIMED',
    createdAt: new Date().toISOString(),
  };

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(ADMOB_REWARD_HISTORY_KEY);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list) && list.some((entry: any) => entry?.transactionToken === transactionToken)) {
        return {
          success: false,
          claimId: transactionToken,
          error: 'Duplicate reward transaction token',
        };
      }
      list.unshift(localClaim);
      localStorage.setItem(ADMOB_REWARD_HISTORY_KEY, JSON.stringify(list.slice(0, 50)));
    } catch {}
  }

  const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
  if (!isSupabaseConfigured() || isVitestEnv() || !isValidUuid) {
    return { success: true, claimId: transactionToken };
  }

  try {
    const { hasSupabaseSession } = await import('../lib/supabaseGuards');
    if (!(await hasSupabaseSession())) {
      return { success: false, claimId: transactionToken, error: 'Authentication required' };
    }
    const { data, error } = await supabase.functions.invoke('claim-rewarded-ad', {
      body: {
        action: 'log_reward',
        rewardType,
        token: transactionToken,
        adUnit: getEffectiveAdUnitId('rewarded', currentConfig),
      },
    });

    if (error) {
      console.warn('Edge function claim-rewarded-ad (log_reward) error:', error.message);
      return { success: false, claimId: transactionToken, error: error.message };
    }

    return {
      success: Boolean(data?.success),
      claimId: data?.claim_id || transactionToken,
      error: data?.error,
    };
  } catch (err: any) {
    console.warn('Failed to claim rewarded ad in cloud:', err);
    return { success: false, claimId: transactionToken, error: err?.message || 'Reward claim failed' };
  }
}

export type RewardedAdFailureReason =
  | 'shown'
  | 'disabled'
  | 'global_daily_limit'
  | 'daily_limit'
  | 'sdk_init_failed'
  | 'load_failed'
  | 'show_failed'
  | 'cancelled'
  | 'web_cancelled';

export interface RewardedAdOutcome {
  shown: boolean;
  reason: RewardedAdFailureReason;
  amount: number;
  message?: string;
}

export type WebRewardedHandler = (req: {
  rewardType: RewardType;
  rewardAmount: number;
  label: string;
}) => Promise<boolean>;

let registeredWebRewardedHandler: WebRewardedHandler | null = null;

/**
 * Registers the browser/PWA rewarded countdown modal handler so Web users
 * cannot bypass rewarded ads for instant free coins/doubts.
 */
export function registerWebRewardedHandler(handler: WebRewardedHandler | null): void {
  registeredWebRewardedHandler = handler;
}

const VALID_ADMOB_UNIT_RE = /^ca-app-pub-\d+\/\d+$/;

export interface AdMobDiagnosticSnapshot {
  platform: 'native' | 'web';
  enabled: boolean;
  emergencyKillSwitch: boolean;
  disableAllAdsKillSwitch: boolean;
  testMode: boolean;
  vipExempt: boolean;
  gracePeriod: boolean;
  appLaunchCount: number;
  graceSessionsRemaining: number;
  lastAdError: AdMobErrorEntry | null;
  formatEnabled: {
    banner: boolean;
    interstitial: boolean;
    rewarded: boolean;
    appOpen: boolean;
    native: boolean;
  };
  screenEnabled: boolean;
  dailyTotalUsed: number;
  maxTotalPerDay: number;
  dailyRewardedUsed: number;
  maxRewardedPerDay: number;
  videoNotesCoins: {
    requireCoins: boolean;
    newUserCoins: number;
    coinsPerRewardedAd: number;
    minutesPerCoin: number;
    dailyRewardedLimit: number;
    rewardedEnabled: boolean;
  };
  coldStartOnly: {
    enabled: boolean;
    minDaysSinceRegistration: number;
    fallbackToInterstitial: boolean;
    suppressOtherAutoAds: boolean;
    allowOnlyVideoNotesAds: boolean;
    sessionAdShown: boolean;
    daysSinceRegistration: number | null;
    eligible: boolean;
  };
  blockedReason: string | null;
}

/**
 * Returns a concise live diagnostic snapshot for Admin & debugging.
 */
export function getAdMobDiagnosticSnapshot(
  screenId: ScreenId = 'home',
  isProUser: boolean = false
): AdMobDiagnosticSnapshot {
  const cfg = loadAdMobConfig();
  const disableAllAds = Boolean(appConfigService.isFeatureKillSwitched?.('disableAllAds'));
  const vipExempt = isUserExemptFromAds(isProUser, cfg);
  const gracePeriod = isInNewUserGracePeriod(cfg);
  const appLaunchCount = getAppLaunchCount();
  const graceTarget = Math.max(0, Number(cfg.frequencyControl?.newUserGraceSessions ?? 0));
  const graceSessionsRemaining = gracePeriod
    ? Math.max(1, graceTarget - Math.max(0, appLaunchCount - 1))
    : 0;
  const lastAdError = getLastAdMobError();
  const screenEnabled = Boolean(cfg.screenPlacements?.[screenId]?.enabled);
  const dailyTotalUsed = getDailyAdCount();
  const maxTotalPerDay = Number(cfg.frequencyControl?.maxTotalAdsPerDay ?? 0);
  const dailyRewardedUsed = getDailyAdCount('rewarded');
  const maxRewardedPerDay = Number(cfg.frequencyControl?.maxRewardedAdsPerDay ?? 0);
  const coldStartEligibility = isColdStartAdEligibleForUser(cachedUserCreatedAt, cfg);
  const coldStartModeActive = isColdStartOnlyModeActive(cfg);
  const suppressOtherAutoAds = cfg.coldStartOnly?.suppressOtherAutoAds !== false;
  const allowOnlyVideoNotesAds = cfg.coldStartOnly?.allowOnlyVideoNotesAds !== false;

  let blockedReason: string | null = null;
  if (cfg.emergencyKillSwitch) blockedReason = 'Emergency kill switch is ON';
  else if (!cfg.enabled) blockedReason = 'AdMob master toggle is OFF';
  else if (disableAllAds) blockedReason = 'App config disableAllAds kill switch is ON';
  else if (vipExempt && isProUser) blockedReason = 'User has active Ad-Free / VIP entitlement';
  else if (coldStartModeActive && suppressOtherAutoAds) {
    blockedReason = allowOnlyVideoNotesAds
      ? `Cold-Start-Only policy active (starts after ${coldStartEligibility.requiredDays} days; only YouTube Video Notes ads allowed)`
      : `Cold-Start-Only policy active (starts after ${coldStartEligibility.requiredDays} days; auto ads paused)`;
  } else if (!screenEnabled) blockedReason = `Screen "${screenId}" is disabled`;
  else if (maxTotalPerDay > 0 && dailyTotalUsed >= maxTotalPerDay) {
    blockedReason = `Daily ad cap reached (${dailyTotalUsed}/${maxTotalPerDay})`;
  } else if (!Capacitor.isNativePlatform()) {
    blockedReason = 'Running on Web/PWA — native AdMob SDK only renders in Android/iOS APK';
  }

  return {
    platform: Capacitor.isNativePlatform() ? 'native' : 'web',
    enabled: Boolean(cfg.enabled),
    emergencyKillSwitch: Boolean(cfg.emergencyKillSwitch),
    disableAllAdsKillSwitch: disableAllAds,
    testMode: Boolean(cfg.testMode),
    vipExempt,
    gracePeriod,
    appLaunchCount,
    graceSessionsRemaining,
    lastAdError,
    formatEnabled: {
      banner: Boolean(cfg.formats?.banner?.enabled),
      interstitial: Boolean(cfg.formats?.interstitial?.enabled),
      rewarded: Boolean(cfg.formats?.rewarded?.enabled),
      appOpen: Boolean(cfg.formats?.appOpen?.enabled),
      native: Boolean(cfg.formats?.native?.enabled),
    },
    screenEnabled,
    dailyTotalUsed,
    maxTotalPerDay,
    dailyRewardedUsed,
    maxRewardedPerDay,
    videoNotesCoins: {
      requireCoins: cfg.videoNotesCoins?.requireCoins !== false,
      newUserCoins: Number(cfg.videoNotesCoins?.newUserCoins ?? 10),
      coinsPerRewardedAd: Number(cfg.videoNotesCoins?.coinsPerRewardedAd ?? 5),
      minutesPerCoin: Number(cfg.videoNotesCoins?.minutesPerCoin ?? 10),
      dailyRewardedLimit: Number(cfg.videoNotesCoins?.dailyRewardedLimit ?? 0),
      rewardedEnabled: cfg.videoNotesCoins?.rewardedEnabled !== false,
    },
    coldStartOnly: {
      enabled: Boolean(cfg.coldStartOnly?.enabled),
      minDaysSinceRegistration: coldStartEligibility.requiredDays,
      fallbackToInterstitial: cfg.coldStartOnly?.fallbackToInterstitial !== false,
      suppressOtherAutoAds,
      allowOnlyVideoNotesAds,
      sessionAdShown: coldStartSessionAdShown,
      daysSinceRegistration: coldStartEligibility.daysSinceRegistration,
      eligible: coldStartEligibility.eligible,
    },
    blockedReason,
  };
}

/**
 * Presents a Rewarded Video Ad with detailed outcome status.
 */
export async function triggerRewardedAdDetailed(
  rewardType: RewardType,
  onRewardEarned: (amount: number) => void,
  isProUser: boolean = false,
  userId?: string
): Promise<RewardedAdOutcome> {
  await ensureAdMobConfigSynced();

  const formatRewardedEnabled = currentConfig.formats?.rewarded?.enabled ?? true;
  const legacyRewardedEnabled = currentConfig.rewarded?.enabled ?? true;
  const isVideoNotesReward = rewardType === 'video_notes_coins';
  const videoNotesMasterEnabled = currentConfig.screenPlacements?.ai_video_notes?.enabled ?? true;
  const videoNotesRewardedEnabled = currentConfig.videoNotesCoins?.rewardedEnabled ?? true;
  if (!isVideoNotesReward && isNonVideoNotesRewardedSuppressed(currentConfig)) {
    return {
      shown: false,
      reason: 'disabled',
      amount: 0,
      message: 'Abhi sirf YouTube Video Notes rewarded ads active hain.',
    };
  }
  if (
    currentConfig.emergencyKillSwitch ||
    !currentConfig.enabled ||
    Boolean(appConfigService.isFeatureKillSwitched?.('disableAllAds')) ||
    !formatRewardedEnabled ||
    !legacyRewardedEnabled ||
    (isVideoNotesReward && (!videoNotesMasterEnabled || !videoNotesRewardedEnabled))
  ) {
    console.warn('[AdMob] Rewarded ads are currently disabled.');
    return { shown: false, reason: 'disabled', amount: 0, message: 'Rewarded ads are currently disabled by admin.' };
  }

  const rewardConfig = currentConfig.rewardedConfig?.rewards?.[rewardType];
  const rawRewardLimit = isVideoNotesReward
    ? currentConfig.videoNotesCoins?.dailyRewardedLimit ?? rewardConfig?.dailyLimit ?? 0
    : rewardConfig?.dailyLimit;
  const perkDailyLimit =
    rawRewardLimit !== undefined && rawRewardLimit !== null
      ? Math.max(0, Number(rawRewardLimit))
      : 0;
  const isUnlimitedVideoNotesReward = isVideoNotesReward && perkDailyLimit === 0;

  const globalRewardedCap = currentConfig.frequencyControl?.maxRewardedAdsPerDay;
  if (
    !isUnlimitedVideoNotesReward &&
    globalRewardedCap &&
    globalRewardedCap > 0 &&
    getDailyAdCount('rewarded') >= globalRewardedCap
  ) {
    console.warn('[AdMob] Global daily rewarded ad limit reached.');
    return {
      shown: false,
      reason: 'global_daily_limit',
      amount: 0,
      message: `Aaj ki global rewarded ad limit (${globalRewardedCap}/${globalRewardedCap}) puri ho gayi.`,
    };
  }

  if (rawRewardLimit !== undefined && rawRewardLimit !== null && !isUnlimitedVideoNotesReward) {
    if ((!isVideoNotesReward && perkDailyLimit === 0) || getRewardDailyCount(rewardType) >= perkDailyLimit) {
      console.warn(`[AdMob] Daily rewarded ad limit reached for ${rewardType}.`);
      return {
        shown: false,
        reason: 'daily_limit',
        amount: 0,
        message: `Aaj ki ad limit (${perkDailyLimit}/${perkDailyLimit}) puri ho gayi. Kal dobara try karo.`,
      };
    }
  }

  const rewardAmount =
    isVideoNotesReward && currentConfig.videoNotesCoins?.coinsPerRewardedAd
      ? Math.max(1, currentConfig.videoNotesCoins.coinsPerRewardedAd)
      : rewardConfig?.amount || currentConfig.rewarded?.rewardDoubtsCount || 5;

  if (!Capacitor.isNativePlatform()) {
    if (registeredWebRewardedHandler) {
      const label =
        rewardType === 'video_notes_coins'
          ? `+${rewardAmount} Video Notes Coins`
          : rewardType === 'ai_doubts'
            ? `+${rewardAmount} AI Tutor Doubts`
            : rewardConfig?.labelHi || `+${rewardAmount} Reward`;
      const completed = await registeredWebRewardedHandler({
        rewardType,
        rewardAmount,
        label,
      });
      if (!completed) {
        return {
          shown: false,
          reason: 'web_cancelled',
          amount: 0,
          message: 'Reward pane ke liye countdown pura dekhein.',
        };
      }
    }
    incrementDailyAdCount('rewarded');
    incrementRewardDailyCount(rewardType);
    onRewardEarned(rewardAmount);
    if (userId) {
      claimRewardedAd(userId, rewardType, rewardAmount).catch(() => {});
    }
    return { shown: true, reason: 'shown', amount: rewardAmount };
  }

  let rewardListener: { remove: () => Promise<void> } | null = null;
  let dismissListener: { remove: () => Promise<void> } | null = null;
  let failedLoadListener: { remove: () => Promise<void> } | null = null;
  let failedShowListener: { remove: () => Promise<void> } | null = null;
  let dismissCleanupTimer: ReturnType<typeof setTimeout> | null = null;
  const cleanupListeners = () => {
    if (dismissCleanupTimer !== null) {
      clearTimeout(dismissCleanupTimer);
      dismissCleanupTimer = null;
    }
    rewardListener?.remove().catch(() => {});
    dismissListener?.remove().catch(() => {});
    failedLoadListener?.remove().catch(() => {});
    failedShowListener?.remove().catch(() => {});
    rewardListener = null;
    dismissListener = null;
    failedLoadListener = null;
    failedShowListener = null;
  };

  let adUnitId = getEffectiveAdUnitId('rewarded', currentConfig);
  try {
    if (!isInitialized) {
      const initOk = await initializeAdMob(isProUser);
      if (!initOk) {
        return {
          shown: false,
          reason: 'sdk_init_failed',
          amount: 0,
          message: 'AdMob initialize nahi ho saka. Thodi der baad try karo.',
        };
      }
    }

    const rawOverrideUnit =
      isVideoNotesReward && !currentConfig.testMode
        ? (currentConfig.videoNotesCoins?.rewardedAdUnitId || '').trim()
        : '';
    const overrideUnit = VALID_ADMOB_UNIT_RE.test(rawOverrideUnit) ? rawOverrideUnit : '';
    adUnitId = overrideUnit || adUnitId;

    rewardListener = await AdMob.addListener(
      RewardAdPluginEvents.Rewarded,
      (reward: AdMobRewardItem) => {
        // Prefer admin-configured rewardAmount so a default AdMob Console reward item (e.g. 1)
        // never shrinks configured AI doubts / Video Notes coin payouts.
        const finalAmount = rewardAmount > 0 ? rewardAmount : reward?.amount || 5;
        incrementDailyAdCount('rewarded');
        incrementRewardDailyCount(rewardType);
        onRewardEarned(finalAmount);
        if (userId) {
          claimRewardedAd(userId, rewardType, finalAmount).catch(() => {});
        }
        cleanupListeners();
      }
    );
    dismissListener = await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
      // On Android AdMob, Dismissed can occasionally fire slightly before Rewarded.
      // Defer teardown briefly so a pending reward callback is never dropped.
      if (dismissCleanupTimer !== null) clearTimeout(dismissCleanupTimer);
      dismissCleanupTimer = setTimeout(() => {
        cleanupListeners();
      }, 1500);
    });
    failedLoadListener = await AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (err: any) => {
      recordAdMobError('rewarded', err, adUnitId);
      cleanupListeners();
    });
    failedShowListener = await AdMob.addListener(RewardAdPluginEvents.FailedToShow, (err: any) => {
      recordAdMobError('rewarded', err, adUnitId);
      cleanupListeners();
    });

    await AdMob.prepareRewardVideoAd({
      adId: adUnitId,
      isTesting: currentConfig.testMode,
      npa: Boolean(currentConfig.privacyCompliance?.nonPersonalizedAdsOnly),
      ssv: userId
        ? { userId, customData: rewardType }
        : { customData: rewardType },
    });

    await AdMob.showRewardVideoAd();
    return { shown: true, reason: 'shown', amount: rewardAmount };
  } catch (err: any) {
    cleanupListeners();
    const errCode = String(err?.code || '');
    const errMsg = String(err?.message || '');
    const isCancelled =
      errCode === 'REWARDED_AD_CANCELLED' ||
      /dismissed before earning a reward/i.test(errMsg);
    if (isCancelled) {
      return {
        shown: false,
        reason: 'cancelled',
        amount: 0,
        message: 'Reward pane ke liye poora video ad dekhein.',
      };
    }
    recordAdMobError('rewarded', err, adUnitId);
    console.warn('[AdMob] Failed to show rewarded video ad:', err);
    const isAccountNotApproved = /account not approved/i.test(errMsg);
    const isFormatMismatch = /doesn'?t match format|does not match format|format mismatch/i.test(errMsg);
    const isNetworkError =
      errCode === '2' || /\bnetwork\b|timeout|timed out|offline|no internet/i.test(errMsg);
    return {
      shown: false,
      reason: 'load_failed',
      amount: 0,
      message: isAccountNotApproved
        ? 'AdMob account abhi Google se approved nahi hai. Testing ke liye Admin mein Test Mode ON karein.'
        : isFormatMismatch
          ? 'Rewarded Ad Unit ID ka format galat hai. Admin → Unit IDs mein asli Rewarded ID set karein.'
          : isNetworkError
            ? 'Network error ki wajah se video ad load nahi hua. Internet check karke dobara try karo.'
            : 'Abhi video ad fill available nahi hai. Thodi der baad try karo.',
    };
  }
}

/**
 * Presents a Rewarded Video Ad and fires callback upon successful completion.
 */
export async function triggerRewardedAd(
  rewardTypeOrCb: RewardType | ((amount: number) => void),
  onRewardEarned?: (amount: number) => void,
  isProUser: boolean = false,
  userId?: string
): Promise<boolean> {
  const rewardType: RewardType =
    typeof rewardTypeOrCb === 'string' ? rewardTypeOrCb : 'ai_doubts';
  const callback =
    typeof rewardTypeOrCb === 'function' ? rewardTypeOrCb : onRewardEarned || (() => {});
  const outcome = await triggerRewardedAdDetailed(rewardType, callback, isProUser, userId);
  return outcome.shown;
}

export interface AppOpenAdContext {
  trigger?: 'cold_start' | 'resume';
  isBlockedContext?: boolean;
  userCreatedAt?: string | null;
  isBlockedNow?: () => boolean;
}

/**
 * Triggers an App Open ad on cold start or app resume from background.
 * Enforces focus-zone blocking (never over active exams/battles/checkout),
 * admin cold-start vs resume toggles, Cold-Start-Only post-registration policy
 * (with automatic Interstitial fallback), and new-user grace sessions.
 */
export async function showAppOpenAd(
  isProUser: boolean = false,
  context: AppOpenAdContext = {}
): Promise<boolean> {
  if (isAppOpenInFlight) return false;
  const isBlocked = () => Boolean(context.isBlockedContext || context.isBlockedNow?.());
  if (isBlocked()) return false;
  isAppOpenInFlight = true;
  try {
    await ensureAdMobConfigSynced();
    if (isUserExemptFromAds(isProUser, currentConfig)) return false;

    const trigger = context.trigger || 'cold_start';

    // Cold-Start-Only Full-Screen Ad Policy:
    // - Never shows on resume
    // - First N full days after registration are ad-free (default 4 → starts Day 5+)
    // - Fires at most once per cold start (bypasses legacy cooldownHours & newUserGraceSessions)
    // - Falls back to Interstitial automatically if App Open fails to load/show
    if (isColdStartOnlyModeActive(currentConfig)) {
      if (trigger !== 'cold_start') return false;
      if (coldStartSessionAdAttempted || coldStartSessionAdShown) return false;

      const eligibility = isColdStartAdEligibleForUser(
        context.userCreatedAt ?? cachedUserCreatedAt,
        currentConfig
      );
      if (!eligibility.eligible) return false;

      coldStartSessionAdAttempted = true;

      if (!Capacitor.isNativePlatform()) {
        coldStartSessionAdShown = true;
        lastAppOpenShownAt = Date.now();
        return true;
      }

      if (!isInitialized) {
        const initOk = await initializeAdMob(isProUser);
        if (!initOk) return false;
      }
      if (isBlocked()) return false;

      const appOpenUnitId = getEffectiveAdUnitId('appOpen', currentConfig);
      try {
        await withAdTimeout(AdMob.loadAppOpen({ adId: appOpenUnitId }));
        if (isBlocked()) return false;
        await AdMob.showAppOpen();
        coldStartSessionAdShown = true;
        lastAppOpenShownAt = Date.now();
        incrementDailyAdCount('appOpen');
        return true;
      } catch (appOpenErr) {
        recordAdMobError('appOpen', appOpenErr, appOpenUnitId);
        console.warn('[AdMob] Cold-start App Open failed, checking interstitial fallback:', appOpenErr);
      }

      const allowFallback =
        currentConfig.coldStartOnly?.fallbackToInterstitial !== false &&
        currentConfig.formats?.interstitial?.enabled !== false;
      if (!allowFallback || isBlocked()) {
        return false;
      }

      const interstitialUnitId = getEffectiveAdUnitId('interstitial', currentConfig);
      try {
        await withAdTimeout(
          AdMob.prepareInterstitial({
            adId: interstitialUnitId,
            isTesting: currentConfig.testMode,
          })
        );
        if (isBlocked()) return false;
        await AdMob.showInterstitial();
        coldStartSessionAdShown = true;
        lastAppOpenShownAt = Date.now();
        incrementDailyAdCount('interstitial');
        return true;
      } catch (interstitialErr) {
        recordAdMobError('interstitial', interstitialErr, interstitialUnitId);
        console.warn('[AdMob] Cold-start Interstitial fallback failed:', interstitialErr);
        return false;
      }
    }

    if (isInNewUserGracePeriod(currentConfig)) return false;

    const allowColdStart =
      currentConfig.formats?.appOpen?.showOnColdStart ??
      currentConfig.appOpen?.showOnColdStart ??
      true;
    const allowResume =
      currentConfig.formats?.appOpen?.showOnResume ??
      currentConfig.appOpen?.showOnResume ??
      false;
    if (trigger === 'cold_start' && !allowColdStart) return false;
    if (trigger === 'resume' && !allowResume) return false;

    if (!checkCanShowAppOpen(lastAppOpenShownAt, currentConfig)) return false;

    if (!Capacitor.isNativePlatform()) {
      lastAppOpenShownAt = Date.now();
      incrementDailyAdCount('appOpen');
      return true;
    }

    if (!isInitialized) {
      await initializeAdMob(isProUser);
    }

    const adUnitId = getEffectiveAdUnitId('appOpen', currentConfig);

    await AdMob.loadAppOpen({
      adId: adUnitId,
    });

    if (isBlocked()) return false;
    // Record cooldown timestamp before presenting so concurrent resume events cannot double-open
    lastAppOpenShownAt = Date.now();
    await AdMob.showAppOpen();
    incrementDailyAdCount('appOpen');
    return true;
  } catch (err) {
    recordAdMobError('appOpen', err, getEffectiveAdUnitId('appOpen', currentConfig));
    console.warn('[AdMob] Failed to display App Open ad:', err);
    return false;
  } finally {
    isAppOpenInFlight = false;
  }
}

/**
 * Unlocks PDF download via Rewarded Ad.
 * If user is VIP, invokes onCompleted immediately with zero ads.
 */
export async function triggerPdfDownloadRewardedAd(
  onCompleted: () => void,
  isProUser: boolean = false,
  userId?: string
): Promise<boolean> {
  await ensureAdMobConfigSynced();
  // If VIP or PDF/rewarded ads are disabled, proceed directly
  const rewardedEnabled =
    currentConfig.formats?.rewarded?.enabled !== false &&
    currentConfig.rewarded?.enabled !== false &&
    currentConfig.pdfRewarded?.enabled !== false;
  if (
    isUserExemptFromAds(isProUser, currentConfig) ||
    !rewardedEnabled ||
    isNonVideoNotesRewardedSuppressed(currentConfig)
  ) {
    onCompleted();
    return true;
  }

  return triggerRewardedAd(
    'pdf_download',
    () => {
      onCompleted();
    },
    isProUser,
    userId
  );
}

/**
 * Google User Messaging Platform (UMP) Consent Flow Handler.
 */
export async function requestUmpConsent(): Promise<{ consentObtained: boolean; status: string }> {
  if (!Capacitor.isNativePlatform()) {
    return { consentObtained: true, status: 'OBTAINED' };
  }
  if (typeof (AdMob as any)?.requestConsentInfo !== 'function') {
    return { consentObtained: true, status: 'NOT_REQUIRED' };
  }

  // Skip repeated UMP calls for 24h once Google reports no form is published for this app ID.
  if (typeof localStorage !== 'undefined') {
    try {
      const cachedAt = Number(localStorage.getItem(ADMOB_UMP_NO_FORM_KEY) || 0);
      if (cachedAt > 0 && Date.now() - cachedAt < UMP_NO_FORM_BACKOFF_MS) {
        return { consentObtained: true, status: 'NOT_REQUIRED' };
      }
    } catch {}
  }

  try {
    // Check and request consent information
    const isDev = Boolean(typeof import.meta !== 'undefined' && (import.meta as { env?: { DEV?: boolean } }).env?.DEV);
    const consentInfo = await AdMob.requestConsentInfo({
      ...(isDev && currentConfig.testMode ? { debugGeography: 1, testDeviceIdentifiers: ['EMULATOR'] } : {}),
      tagForUnderAgeOfConsent: currentConfig.privacyCompliance?.tagForUnderAgeOfConsent ?? false,
    });

    // Form responded cleanly — clear any previous no-form backoff cache
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(ADMOB_UMP_NO_FORM_KEY);
      } catch {}
    }

    if (consentInfo.isConsentFormAvailable) {
      await AdMob.showConsentForm();
      return { consentObtained: true, status: 'OBTAINED' };
    }

    return { consentObtained: true, status: 'NOT_REQUIRED' };
  } catch (err) {
    if (isUmpNoFormConfiguredError(err)) {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(ADMOB_UMP_NO_FORM_KEY, String(Date.now()));
        } catch {}
      }
      return { consentObtained: true, status: 'NOT_REQUIRED' };
    }
    recordAdMobError('ump', err);
    console.warn('[AdMob] UMP consent request error, defaulting to non-personalized:', err);
    return { consentObtained: true, status: 'FALLBACK' };
  }
}

/**
 * Helper to enforce request timeout on AdMob SDK calls so low-end / slow devices never hang.
 */
export function withAdTimeout<T>(promise: Promise<T>, timeoutSeconds?: number): Promise<T> {
  const sec = timeoutSeconds || currentConfig.adLoadingTimeoutSeconds || 8;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ADMOB_TIMEOUT')), sec * 1000);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Fetches actual AdMob Analytics from Supabase (`admob_daily_metrics`).
 * Strictly returns real database reporting rows (returns 0s when no report synced; never fabricates revenue).
 */
export async function fetchAdMobAnalytics(periodDays: number = 7): Promise<AdMobAnalyticsSummary> {
  const emptySummary: AdMobAnalyticsSummary = {
    periodDays,
    totalImpressions: 0,
    totalClicks: 0,
    overallCtr: 0,
    avgEcpmInr: 0,
    avgEcpmUsd: 0,
    totalEstimatedRevenueInr: 0,
    totalEstimatedRevenueUsd: 0,
    avgMatchRate: 0,
    avgShowRate: 0,
    formatBreakdown: {
      banner: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      interstitial: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      rewarded: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      appOpen: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      native: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
    },
    dailyTrend: [],
  };

  if (!isSupabaseConfigured() || isVitestEnv()) return emptySummary;

  try {
    const fromDate = new Date(Date.now() - periodDays * 86400000).toISOString().split('T')[0];
    const { data, error } = await supabase
      .from('admob_daily_metrics')
      .select('*')
      .gte('metric_date', fromDate)
      .order('metric_date', { ascending: true });

    if (error || !data || data.length === 0) {
      return emptySummary;
    }

    let impressions = 0;
    let clicks = 0;
    let revenueUsd = 0;
    let revenueInr = 0;
    let matchRateSum = 0;
    let showRateSum = 0;

    const breakdown: Record<AdFormat, { impressions: number; clicks: number; revenueInr: number; revenueUsd: number; ecpmInr: number }> = {
      banner: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      interstitial: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      rewarded: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      appOpen: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
      native: { impressions: 0, clicks: 0, revenueInr: 0, revenueUsd: 0, ecpmInr: 0 },
    };

    const dailyMap: Record<string, { impressions: number; clicks: number; revenueInr: number }> = {};

    for (const row of data) {
      const imp = Number(row.impressions) || 0;
      const clk = Number(row.clicks) || 0;
      const usd = Number(row.estimated_revenue_usd) || 0;
      const inr = Number(row.estimated_revenue_inr) || usd * 86.0;
      const fmt = (row.ad_format === 'app_open' ? 'appOpen' : row.ad_format) as AdFormat;

      impressions += imp;
      clicks += clk;
      revenueUsd += usd;
      revenueInr += inr;
      matchRateSum += Number(row.match_rate) || 0;
      showRateSum += Number(row.show_rate) || 0;

      if (breakdown[fmt]) {
        breakdown[fmt].impressions += imp;
        breakdown[fmt].clicks += clk;
        breakdown[fmt].revenueInr += inr;
        breakdown[fmt].revenueUsd += usd;
      }

      const dKey = row.metric_date;
      if (!dailyMap[dKey]) {
        dailyMap[dKey] = { impressions: 0, clicks: 0, revenueInr: 0 };
      }
      dailyMap[dKey].impressions += imp;
      dailyMap[dKey].clicks += clk;
      dailyMap[dKey].revenueInr += inr;
    }

    // Compute eCPMs
    for (const k of Object.keys(breakdown) as AdFormat[]) {
      const item = breakdown[k];
      item.ecpmInr = item.impressions > 0 ? (item.revenueInr / item.impressions) * 1000 : 0;
    }

    const n = data.length || 1;
    return {
      periodDays,
      totalImpressions: impressions,
      totalClicks: clicks,
      overallCtr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      avgEcpmInr: impressions > 0 ? (revenueInr / impressions) * 1000 : 0,
      avgEcpmUsd: impressions > 0 ? (revenueUsd / impressions) * 1000 : 0,
      totalEstimatedRevenueInr: revenueInr,
      totalEstimatedRevenueUsd: revenueUsd,
      avgMatchRate: matchRateSum / n,
      avgShowRate: showRateSum / n,
      formatBreakdown: breakdown,
      dailyTrend: Object.keys(dailyMap).map((d) => ({
        date: d,
        impressions: dailyMap[d].impressions,
        clicks: dailyMap[d].clicks,
        revenueInr: dailyMap[d].revenueInr,
      })),
    };
  } catch (err) {
    console.warn('Failed to fetch AdMob analytics from cloud:', err);
    return emptySummary;
  }
}
