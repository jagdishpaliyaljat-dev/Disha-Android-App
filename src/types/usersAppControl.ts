/**
 * DISHA PYQ — Unified Users App Control Types
 * Covers all 6 group-wise control pages:
 * 1. App Status & Emergency
 * 2. Notification Core (Fundamental)
 * 3. Modules & Features (4-state access)
 * 4. Home & Bottom Nav Layout
 * 5. Limits, VIP & Ads
 * 6. Updates & Rollback History
 */

export type AppControlSectionId =
  | "app_status"
  | "app_notifications"
  | "app_modules"
  | "app_layout"
  | "app_limits"
  | "app_updates";

export type ModuleAccessState = "on" | "vip_only" | "maintenance" | "hidden";

export type ModuleKey =
  | "live_tests"
  | "test_series"
  | "pyq_vault"
  | "custom_test"
  | "live_battle"
  | "disha_ai"
  | "ai_video_notes"
  | "omr_scanner"
  | "news_articles"
  | "pdf_export"
  | "leaderboard"
  | "guest_mode";

export interface ModuleControlItem {
  key: ModuleKey;
  label: string;
  hindiLabel: string;
  description: string;
  category: "exams" | "practice" | "ai" | "community";
  state: ModuleAccessState;
  maintenanceMessage: string;
}

export interface AppStatusConfig {
  maintenanceMode: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  estimatedEndTime: string;
  allowAdminBypass: boolean;
  bypassEmails: string[];
  readOnlyMode: boolean;
  noticeStripEnabled: boolean;
  noticeStripType: "info" | "warning" | "critical" | "success";
  noticeStripText: string;
  noticeStripActionTab: string;
}

export interface NotificationCoreConfig {
  masterEnabled: boolean;
  autoNotifyOnControlChange: boolean;
  channels: {
    examAlerts: boolean;
    liveTestReminders: boolean;
    dailyRevision: boolean;
    vipOffers: boolean;
  };
  quietHoursEnabled: boolean;
  quietStartHour: number; // 0-23
  quietEndHour: number;   // 0-23
  dailyMaxPerUser: number;
  inAppPopup: {
    enabled: boolean;
    title: string;
    message: string;
    ctaText: string;
    ctaTab: string;
    frequency: "once" | "every_open";
  };
}

export interface NavTabControlItem {
  id: "home" | "tests" | "pyq" | "news" | "profile";
  label: string;
  enabled: boolean;
  order: number;
}

export interface HomeSectionControlItem {
  id: string;
  label: string;
  enabled: boolean;
  order: number;
}

export interface HomeAndNavConfig {
  bottomNavTabs: NavTabControlItem[];
  homeSections: HomeSectionControlItem[];
  featuredExams: string[];
  specialBannerTag: string;
}

export interface LimitsAndAdsConfig {
  freeDailyAiQueries: number;
  freeDailyTests: number;
  freeDailyPdfExports: number;
  guestMaxQuestions: number;
  vipPaywallEnabled: boolean;
  vipFreeTrialDays: number;
  adsMasterEnabled: boolean;
  bannerAdsEnabled: boolean;
  interstitialEveryNQuestions: number;
  rewardedUnlockEnabled: boolean;
  adFreeForVip: boolean;
}

export interface PlatformUpdateConfig {
  latestVersion: string;
  minSupportedVersion: string;
  forceUpdate: boolean;
  updateTitle: string;
  updateMessage: string;
  releaseNotes: string;
  storeUrl: string;
}

export interface UpdatesConfig {
  android: PlatformUpdateConfig;
  web: PlatformUpdateConfig;
}

export interface UsersAppControlConfig {
  version: number;
  updatedAt: string;
  updatedBy: string;
  status: AppStatusConfig;
  notifications: NotificationCoreConfig;
  modules: Record<ModuleKey, ModuleControlItem>;
  layout: HomeAndNavConfig;
  limitsAndAds: LimitsAndAdsConfig;
  updates: UpdatesConfig;
}

export interface UsersAppControlHistoryEntry {
  id: string;
  version: number;
  summary: string;
  changedBy: string;
  changedAt: string;
  snapshot: UsersAppControlConfig;
}
