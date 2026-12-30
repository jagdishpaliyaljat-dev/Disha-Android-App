/**
 * DISHA PYQ – Google AdMob Complete Integration Types
 * Defines comprehensive configurations for all ad formats, screen-wise placements,
 * frequency throttling, rewarded ad economy, privacy compliance, and analytics.
 */

export type AdFormat = 'banner' | 'interstitial' | 'rewarded' | 'appOpen' | 'native';

export type ScreenId =
  | 'home'
  | 'subjects'
  | 'chapters'
  | 'topics'
  | 'pyq_practice'
  | 'mcq_practice'
  | 'test_result'
  | 'mistake_bank'
  | 'bookmarks'
  | 'pdf_viewer'
  | 'ai_video_notes'
  | 'current_affairs';

export type PlacementPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export interface ScreenAdPlacement {
  enabled: boolean;
  banner?: boolean;
  native?: boolean;
  interstitial?: boolean;
  priority?: PlacementPriority;
  fallbackBehavior?: 'house_vip' | 'collapse' | 'none';
  transitionEligibleOnly?: boolean;
  bannerRefreshSeconds?: number; // AdMob compliant >= 45s (or auto)
}

export type AdMobUxPresetId = 'gentle' | 'balanced' | 'exam_zero' | 'custom';

export interface FrequencyControlConfig {
  minInterstitialIntervalSeconds: number; // Cooldown between interstitials
  quizzesPerInterstitial: number; // Trigger after N quiz attempts
  maxInterstitialsPerDay: number; // Daily ceiling
  maxInterstitialsPerSession: number; // Per-session ceiling
  maxTotalAdsPerDay: number; // Overall ad ceiling
  maxRewardedAdsPerDay: number; // Daily rewarded video ceiling
  appOpenCooldownHours: number; // Cooldown between app open ads
  cooldownBetweenAdsSeconds: number; // General ad cooldown
  requestTimeoutSeconds: number; // Network loading timeout
  activityBasedThrottling?: boolean; // Automatically soften ad exposure during intense streaks
  suppressOnCheckout?: boolean; // Guaranteed zero ads on payment/checkout flows
  newUserGraceSessions?: number; // Zero App Open / Interstitial ads on first N app launches
  resultInterstitialDelayMs?: number; // Delay before showing result interstitial so score renders first
  activePreset?: AdMobUxPresetId; // Last applied Admin UX preset
}

export interface RewardedItemConfig {
  labelHi: string;
  amount: number;
  dailyLimit: number;
}

export type RewardType = 'ai_doubts' | 'mock_test_pass' | 'pdf_download' | 'ad_free_hour' | 'video_notes_coins';

export interface RewardedAdEconomyConfig {
  defaultRewardType: RewardType;
  rewards: Record<RewardType, RewardedItemConfig>;
}

export interface VideoNotesCoinsConfig {
  newUserCoins: number;
  coinsPerRewardedAd: number;
  minutesPerCoin: number;
  /** Require coins to generate new Video Notes (default true). Turn false for free mode. */
  requireCoins?: boolean;
  /** Allow Rewarded Video Ads specifically on the Video Notes page (default true). */
  rewardedEnabled?: boolean;
  /** Show an Interstitial Ad after completing new Video Notes generation (default false). */
  interstitialOnGenerate?: boolean;
  /** Daily max rewarded video ads allowed for Video Notes coins (default 8; 0 disables rewarded). */
  dailyRewardedLimit?: number;
  /** Optional Rewarded Ad Unit ID override for Video Notes (blank = global rewarded unit). */
  rewardedAdUnitId?: string;
  /** Optional Interstitial Ad Unit ID override for Video Notes (blank = global interstitial unit). */
  interstitialAdUnitId?: string;
}

export interface PrivacyComplianceConfig {
  umpEnabled: boolean; // Google User Messaging Platform (UMP)
  tagForChildDirectedTreatment: boolean; // COPPA
  tagForUnderAgeOfConsent: boolean; // GDPR / under-age
  maxAdContentRating: 'G' | 'PG' | 'T' | 'MA';
  nonPersonalizedAdsOnly: boolean;
  privacyPolicyUrl: string;
}

export interface AdMobPlatformUnits {
  banner: string;
  interstitial: string;
  rewarded: string;
  appOpen: string;
  native: string;
}

export interface AdMobFormatsConfig {
  banner: {
    enabled: boolean;
    position: 'BOTTOM_CENTER' | 'TOP_CENTER';
  };
  interstitial: {
    enabled: boolean;
  };
  rewarded: {
    enabled: boolean;
  };
  appOpen: {
    enabled: boolean;
    showOnColdStart: boolean;
    showOnResume: boolean;
  };
  native: {
    enabled: boolean;
    feedInterval: number; // Frequency in question / chapter feeds
  };
}

export interface ColdStartOnlyAdConfig {
  /** Master toggle for Cold-Start-Only Full-Screen Ad Policy (default false). */
  enabled: boolean;
  /** Full days after registration before showing (default 4 → starts Day 5+). */
  minDaysSinceRegistration: number;
  /** Fall back to Interstitial if App Open fails to load/show (default true). */
  fallbackToInterstitial: boolean;
  /** Suppress Banner, Interstitial, Resume & Native auto ads all session. */
  suppressOtherAutoAds: boolean;
  /** When true, only YouTube Video Notes ads are exempt; Disha AI & PDF rewarded ads are turned off (PDF downloads free). */
  allowOnlyVideoNotesAds?: boolean;
}

export interface AdMobConfig {
  enabled: boolean;
  emergencyKillSwitch: boolean;
  testMode: boolean;
  appId: string;
  iosAppId?: string;
  targetAudience: 'free_only' | 'all';
  premiumUsersExempt: boolean;
  adLoadingTimeoutSeconds: number;
  adFallbackEnabled: boolean;
  lastUpdated: string;
  updatedBy?: string;
  adUnits: {
    android: AdMobPlatformUnits;
    ios: AdMobPlatformUnits;
  };
  formats: AdMobFormatsConfig;
  screenPlacements: Record<ScreenId, ScreenAdPlacement>;
  frequencyControl: FrequencyControlConfig;
  rewardedConfig: RewardedAdEconomyConfig;
  videoNotesCoins?: VideoNotesCoinsConfig;
  coldStartOnly?: ColdStartOnlyAdConfig;
  privacyCompliance: PrivacyComplianceConfig;
  // Optional legacy format aliases preserved for backward compatibility
  banner?: {
    enabled?: boolean;
    adUnitId?: string;
    position?: 'BOTTOM_CENTER' | 'TOP_CENTER';
    showOnHome?: boolean;
    showOnResults?: boolean;
  };
  interstitial?: {
    enabled?: boolean;
    adUnitId?: string;
    frequencyEveryNQuizzes?: number;
    cooldownSeconds?: number;
  };
  rewarded?: {
    enabled?: boolean;
    adUnitId?: string;
    rewardDoubtsCount?: number;
  };
  appOpen?: {
    enabled?: boolean;
    adUnitId?: string;
    cooldownHours?: number;
    showOnColdStart?: boolean;
    showOnResume?: boolean;
  };
  pdfRewarded?: {
    enabled?: boolean;
    adUnitId?: string;
  };
  nativeInFeed?: {
    enabled?: boolean;
    adUnitId?: string;
    feedInterval?: number;
    showInTopics?: boolean;
    showInChapters?: boolean;
  };
}

export interface AdMobRewardLog {
  id: string;
  userId: string;
  rewardType: RewardType;
  rewardAmount: number;
  adUnitId?: string;
  transactionToken: string;
  status: 'CLAIMED' | 'FAILED';
  createdAt: string;
}

export interface AdMobDailyMetric {
  id: string;
  metricDate: string;
  adFormat: AdFormat;
  screenId: string;
  impressions: number;
  clicks: number;
  estimatedRevenueUsd: number;
  estimatedRevenueInr: number;
  matchRate: number;
  showRate: number;
}

export interface AdMobAnalyticsSummary {
  periodDays: number;
  totalImpressions: number;
  totalClicks: number;
  overallCtr: number;
  avgEcpmInr: number;
  avgEcpmUsd: number;
  totalEstimatedRevenueInr: number;
  totalEstimatedRevenueUsd: number;
  avgMatchRate: number;
  avgShowRate: number;
  formatBreakdown: Record<
    AdFormat,
    {
      impressions: number;
      clicks: number;
      revenueInr: number;
      revenueUsd: number;
      ecpmInr: number;
    }
  >;
  dailyTrend: Array<{
    date: string;
    impressions: number;
    clicks: number;
    revenueInr: number;
  }>;
}

// ============================================================================
// Advanced Optimization, Experiments, Alerts, Versioning & RBAC Types
// ============================================================================

export type AdminAdMobRole =
  | 'super_admin'
  | 'monetization_manager'
  | 'analyst'
  | 'support';

export interface AdMobConfigVersion {
  id: string;
  versionNumber: number;
  configSnapshot: AdMobConfig;
  changeSummary: string;
  changedBy: string;
  adminRole: AdminAdMobRole;
  isActive: boolean;
  createdAt: string;
}

export type ExperimentType = 'placement' | 'frequency' | 'format';
export type ExperimentStatus = 'DRAFT' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'ROLLED_BACK';

export interface AdMobExperiment {
  id: string;
  name: string;
  hypothesis: string;
  experimentType: ExperimentType;
  status: ExperimentStatus;
  startDate?: string;
  endDate?: string;
  targetSegment: string;
  trafficSplitPercent: number;
  variantALabel: string;
  variantBLabel: string;
  variantAConfig: Record<string, any>;
  variantBConfig: Record<string, any>;
  variantAImpressions: number;
  variantBImpressions: number;
  variantARevenueInr: number;
  variantBRevenueInr: number;
  variantAEcpmInr: number;
  variantBEcpmInr: number;
  studentDropoffA: number;
  studentDropoffB: number;
  winnerVariant?: 'A' | 'B' | null;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export type SmartAlertType =
  | 'REVENUE_DROP'
  | 'ECPM_DECLINE'
  | 'LOW_FILL_RATE'
  | 'REQUEST_FAILURE_SPIKE'
  | 'IMPRESSION_ANOMALY'
  | 'PLACEMENT_DECLINE'
  | 'CONFIG_ERROR'
  | 'POLICY_WARNING';

export type SmartAlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type SmartAlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export interface AdMobSmartAlert {
  id: string;
  alertType: SmartAlertType;
  severity: SmartAlertSeverity;
  title: string;
  description: string;
  metricValue?: string;
  thresholdValue?: string;
  affectedScope: string;
  status: SmartAlertStatus;
  acknowledgedBy?: string;
  createdAt: string;
}

export interface AdMobRequestTelemetry {
  metricDate: string;
  adFormat: AdFormat;
  screenId: string;
  requestsCount: number;
  filledCount: number;
  shownCount: number;
  failedNoFill: number;
  failedNetwork: number;
  failedTimeout: number;
  avgLoadLatencyMs: number;
  fillRatePercent: number;
  showRatePercent: number;
}

export interface PlacementPerformanceMetric {
  screenId: string;
  impressions: number;
  clicks: number;
  revenueInr: number;
  ecpmInr: number;
  fillRatePercent: number;
  showRatePercent: number;
}

export interface AdMobAdvancedAnalyticsSummary extends AdMobAnalyticsSummary {
  placementBreakdown: PlacementPerformanceMetric[];
  telemetryTotals: {
    totalRequests: number;
    totalFilled: number;
    totalShown: number;
    failedNoFill: number;
    failedNetwork: number;
    failedTimeout: number;
    avgLatencyMs: number;
    fillRatePercent: number;
    showRatePercent: number;
  };
  userDistribution: {
    activeFreeUsers: number;
    activePremiumUsers: number;
    freeRatioPercent: number;
    estimatedArpuFreeInr: number;
  };
  forecast: {
    next7DaysEstimatedInr: number;
    next30DaysEstimatedInr: number;
    growthTrendPercent: number;
    methodologyLabel: string;
  };
}
