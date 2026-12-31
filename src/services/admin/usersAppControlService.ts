/**
 * DISHA PYQ — Unified Users App Control Service
 * Single source of truth for all 6 group-wise Users App Control pages.
 * Syncs with Supabase `app_settings` and keeps legacy `feature_flags` /
 * `app_configuration_live` keys synchronized for student app compatibility.
 */

import { useCallback, useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import {
  ModuleKey,
  UsersAppControlConfig,
  UsersAppControlHistoryEntry,
} from "../../types/usersAppControl";
import { sendBroadcastNotification } from "../../utils/broadcastNotificationService";
import { CURRENT_APP_VERSION } from "../../utils/versionUtils";

const LOCAL_CONFIG_KEY = "disha_users_app_control_v2";
const LOCAL_HISTORY_KEY = "disha_users_app_control_history_v2";
const CLOUD_CONFIG_KEY = "users_app_control_v2";
const CLOUD_HISTORY_KEY = "users_app_control_history_v2";
const UPDATE_EVENT = "disha-users-app-control-updated";

export const DEFAULT_USERS_APP_CONTROL: UsersAppControlConfig = {
  version: 1,
  updatedAt: new Date().toISOString(),
  updatedBy: "system",
  status: {
    maintenanceMode: false,
    maintenanceTitle: "ऐप में सुधार कार्य चल रहा है",
    maintenanceMessage:
      "हम आपके लिए बेहतर परीक्षा अनुभव और नए प्रश्न तैयार कर रहे हैं। कृपया कुछ देर बाद प्रयास करें।",
    estimatedEndTime: "",
    allowAdminBypass: true,
    bypassEmails: ["jagdishpaliyaljat@gmail.com", "zdpaliyal@gmail.com"],
    readOnlyMode: false,
    noticeStripEnabled: false,
    noticeStripType: "info",
    noticeStripText: "",
    noticeStripActionTab: "home",
  },
  notifications: {
    masterEnabled: true,
    autoNotifyOnControlChange: false,
    channels: {
      examAlerts: true,
      liveTestReminders: true,
      dailyRevision: true,
      vipOffers: true,
    },
    quietHoursEnabled: true,
    quietStartHour: 22,
    quietEndHour: 7,
    dailyMaxPerUser: 4,
    inAppPopup: {
      enabled: false,
      title: "महत्वपूर्ण सूचना",
      message: "",
      ctaText: "अभी देखें",
      ctaTab: "live_tests",
      frequency: "once",
    },
  },
  modules: {
    live_tests: {
      key: "live_tests",
      label: "Live Mock Tests",
      hindiLabel: "लाइव मॉक टेस्ट व रैंक",
      description: "Scheduled live tests and All-Rajasthan rank list",
      category: "exams",
      state: "on",
      maintenanceMessage: "लाइव टेस्ट सिस्टम अपडेट हो रहा है।",
    },
    test_series: {
      key: "test_series",
      label: "Premium Test Series",
      hindiLabel: "प्रीमियम टेस्ट सीरीज़",
      description: "Exam-wise premium test series and mock packs",
      category: "exams",
      state: "on",
      maintenanceMessage: "टेस्ट सीरीज़ अभी उपलब्ध नहीं है।",
    },
    pyq_vault: {
      key: "pyq_vault",
      label: "PYQ Vault",
      hindiLabel: "पिछले वर्षों के पेपर (PYQ)",
      description: "Official previous year exam question papers",
      category: "practice",
      state: "on",
      maintenanceMessage: "PYQ वॉल्ट अपडेट हो रहा है।",
    },
    custom_test: {
      key: "custom_test",
      label: "20-20 Custom Test",
      hindiLabel: "कस्टम टेस्ट बिल्डर",
      description: "Create custom practice tests by subject & count",
      category: "practice",
      state: "on",
      maintenanceMessage: "कस्टम टेस्ट अभी बंद है।",
    },
    live_battle: {
      key: "live_battle",
      label: "1v1 Live Battle",
      hindiLabel: "1v1 लाइव क्विज़ बैटल",
      description: "Real-time multiplayer quiz battles",
      category: "community",
      state: "on",
      maintenanceMessage: "लाइव बैटल मेंटेनेंस में है।",
    },
    disha_ai: {
      key: "disha_ai",
      label: "Disha AI Companion",
      hindiLabel: "दिशा AI डाउट सॉल्वर",
      description: "AI assistant, doubt solver & smart explanations",
      category: "ai",
      state: "on",
      maintenanceMessage: "दिशा AI अभी अपडेट हो रहा है।",
    },
    ai_video_notes: {
      key: "ai_video_notes",
      label: "AI Video Notes",
      hindiLabel: "YouTube वीडियो नोट्स AI",
      description: "Generate notes, MCQs & PDF from YouTube lectures",
      category: "ai",
      state: "on",
      maintenanceMessage: "AI वीडियो नोट्स अभी बंद है।",
    },
    omr_scanner: {
      key: "omr_scanner",
      label: "Paper & OMR Scanner",
      hindiLabel: "पेपर व OMR स्कैनर",
      description: "Scan physical papers and OMR sheets via camera",
      category: "ai",
      state: "on",
      maintenanceMessage: "स्कैनर अभी मेंटेनेंस में है।",
    },
    news_articles: {
      key: "news_articles",
      label: "Exam News & Affairs",
      hindiLabel: "परीक्षा न्यूज़ व करंट अफेयर्स",
      description: "Latest exam circulars, syllabus & news",
      category: "community",
      state: "on",
      maintenanceMessage: "न्यूज़ सेक्शन अपडेट हो रहा है।",
    },
    pdf_export: {
      key: "pdf_export",
      label: "PDF Download & Export",
      hindiLabel: "PDF डाउनलोड व एक्सपोर्ट",
      description: "Download printable PDFs of tests and notes",
      category: "practice",
      state: "on",
      maintenanceMessage: "PDF एक्सपोर्ट अस्थायी रूप से बंद है।",
    },
    leaderboard: {
      key: "leaderboard",
      label: "Leaderboard & Ranks",
      hindiLabel: "लीडरबोर्ड व स्टेट रैंक",
      description: "Global and exam-wise student rankings",
      category: "community",
      state: "on",
      maintenanceMessage: "लीडरबोर्ड अपडेट हो रहा है।",
    },
    guest_mode: {
      key: "guest_mode",
      label: "Guest Practice Mode",
      hindiLabel: "गेस्ट मोड (बंद)",
      description: "Guest mode disabled; sign-in is required",
      category: "practice",
      state: "hidden",
      maintenanceMessage: "कृपया आगे बढ़ने के लिए लॉगिन करें।",
    },
  },
  layout: {
    bottomNavTabs: [
      { id: "home", label: "Home", enabled: true, order: 1 },
      { id: "tests", label: "Tests", enabled: true, order: 2 },
      { id: "pyq", label: "PYQ", enabled: true, order: 3 },
      { id: "profile", label: "Profile", enabled: true, order: 4 },
    ],
    homeSections: [
      { id: "announcement_bar", label: "Top Notice Strip", enabled: true, order: 1 },
      { id: "hero_banners", label: "Promotional Banners Carousel", enabled: true, order: 2 },
      { id: "vip_strip", label: "VIP Pass Promotional Strip", enabled: true, order: 3 },
      { id: "prep_overview", label: "Preparation Overview & Quick Matrix", enabled: true, order: 4 },
      { id: "smart_lab", label: "Smart Practice & AI Tools", enabled: true, order: 5 },
      { id: "featured_exams", label: "Featured Competitive Exams", enabled: true, order: 6 },
    ],
    featuredExams: ["RPSC RAS", "CET", "REET", "Patwar", "Police SI"],
    specialBannerTag: "",
  },
  limitsAndAds: {
    freeDailyAiQueries: 10,
    freeDailyTests: 3,
    freeDailyPdfExports: 2,
    guestMaxQuestions: 15,
    vipPaywallEnabled: true,
    vipFreeTrialDays: 0,
    adsMasterEnabled: true,
    bannerAdsEnabled: true,
    interstitialEveryNQuestions: 15,
    rewardedUnlockEnabled: true,
    adFreeForVip: true,
  },
  updates: {
    android: {
      latestVersion: CURRENT_APP_VERSION,
      minSupportedVersion: "1.0.50",
      forceUpdate: false,
      updateTitle: "Disha PYQ का नया अपडेट उपलब्ध है",
      updateMessage: "बेहतर स्पीड, नए PYQ और टेस्ट अनुभव के लिए ऐप अपडेट करें।",
      releaseNotes: "Performance improvements and bug fixes",
      storeUrl: "https://play.google.com/store/apps/details?id=com.rajexam.prep",
    },
    web: {
      latestVersion: CURRENT_APP_VERSION,
      minSupportedVersion: "1.0.50",
      forceUpdate: false,
      updateTitle: "नया वेब वर्ज़न उपलब्ध है",
      updateMessage: "नए फीचर्स के लिए पेज रिफ्रेश करें।",
      releaseNotes: "Web & PWA stability enhancements",
      storeUrl: "https://dishapyq.online",
    },
  },
};

function mergeWithDefaults(partial?: Partial<UsersAppControlConfig> | null): UsersAppControlConfig {
  if (!partial) return { ...DEFAULT_USERS_APP_CONTROL };

  const mergedModules = { ...DEFAULT_USERS_APP_CONTROL.modules };
  if (partial.modules) {
    (Object.keys(DEFAULT_USERS_APP_CONTROL.modules) as ModuleKey[]).forEach((k) => {
      if (partial.modules?.[k]) {
        mergedModules[k] = { ...DEFAULT_USERS_APP_CONTROL.modules[k], ...partial.modules[k] };
      }
    });
  }

  return {
    ...DEFAULT_USERS_APP_CONTROL,
    ...partial,
    status: { ...DEFAULT_USERS_APP_CONTROL.status, ...(partial.status || {}) },
    notifications: {
      ...DEFAULT_USERS_APP_CONTROL.notifications,
      ...(partial.notifications || {}),
      channels: {
        ...DEFAULT_USERS_APP_CONTROL.notifications.channels,
        ...(partial.notifications?.channels || {}),
      },
      inAppPopup: {
        ...DEFAULT_USERS_APP_CONTROL.notifications.inAppPopup,
        ...(partial.notifications?.inAppPopup || {}),
      },
    },
    modules: mergedModules,
    layout: {
      ...DEFAULT_USERS_APP_CONTROL.layout,
      ...(partial.layout || {}),
      bottomNavTabs: partial.layout?.bottomNavTabs?.length
        ? partial.layout.bottomNavTabs
        : DEFAULT_USERS_APP_CONTROL.layout.bottomNavTabs,
      homeSections: partial.layout?.homeSections?.length
        ? partial.layout.homeSections
        : DEFAULT_USERS_APP_CONTROL.layout.homeSections,
      featuredExams: partial.layout?.featuredExams?.length
        ? partial.layout.featuredExams
        : DEFAULT_USERS_APP_CONTROL.layout.featuredExams,
    },
    limitsAndAds: {
      ...DEFAULT_USERS_APP_CONTROL.limitsAndAds,
      ...(partial.limitsAndAds || {}),
    },
    updates: {
      android: {
        ...DEFAULT_USERS_APP_CONTROL.updates.android,
        ...(partial.updates?.android || {}),
      },
      web: {
        ...DEFAULT_USERS_APP_CONTROL.updates.web,
        ...(partial.updates?.web || {}),
      },
    },
  };
}

export function getLocalUsersAppControl(): UsersAppControlConfig {
  if (typeof localStorage === "undefined") return DEFAULT_USERS_APP_CONTROL;
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY);
    if (!raw) return DEFAULT_USERS_APP_CONTROL;
    return mergeWithDefaults(JSON.parse(raw));
  } catch {
    return DEFAULT_USERS_APP_CONTROL;
  }
}

function saveLocalUsersAppControl(config: UsersAppControlConfig): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(config));
  } catch {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: config }));
  }
}

export function getLocalUsersAppControlHistory(): UsersAppControlHistoryEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as UsersAppControlHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export async function fetchUsersAppControl(): Promise<UsersAppControlConfig> {
  if (!isSupabaseConfigured()) {
    return getLocalUsersAppControl();
  }
  try {
    const { data, error } = await supabase
      .from("app_settings")
      .select("value, updated_at")
      .eq("key", CLOUD_CONFIG_KEY)
      .maybeSingle();

    if (!error && data?.value && typeof data.value === "object") {
      let merged = mergeWithDefaults(data.value as Partial<UsersAppControlConfig>);

      // Also reconcile newer app_global_configuration_live version gate if updated elsewhere
      try {
        const { data: liveRow } = await supabase
          .from("app_settings")
          .select("value, updated_at")
          .eq("key", "app_global_configuration_live")
          .maybeSingle();
        const ctrlTs = data.updated_at ? Date.parse(data.updated_at) : 0;
        const liveTs = liveRow?.updated_at ? Date.parse(liveRow.updated_at) : 0;
        const liveVersions = (liveRow?.value as any)?.versions;
        if (liveVersions && liveTs > ctrlTs) {
          const mapBack = (v: any, prev: UsersAppControlConfig["updates"]["android"]) =>
            v
              ? {
                  ...prev,
                  latestVersion: v.latestVersion ?? prev.latestVersion,
                  minSupportedVersion: v.minSupportedVersion ?? prev.minSupportedVersion,
                  forceUpdate: Boolean(v.forceUpdate),
                  updateTitle: v.updateTitle ?? prev.updateTitle,
                  updateMessage: v.updateMessage ?? prev.updateMessage,
                  releaseNotes: v.releaseNotes ?? prev.releaseNotes,
                  storeUrl: v.downloadUrl ?? v.storeUrl ?? prev.storeUrl,
                }
              : prev;
          merged = {
            ...merged,
            updates: {
              android: mapBack(liveVersions.android, merged.updates.android),
              web: mapBack(liveVersions.web, merged.updates.web),
            },
          };
        }
      } catch {}

      saveLocalUsersAppControl(merged);
      return merged;
    }
  } catch {
    // Fallback to local cache
  }
  return getLocalUsersAppControl();
}

export async function fetchUsersAppControlHistory(): Promise<UsersAppControlHistoryEntry[]> {
  if (!isSupabaseConfigured()) {
    return getLocalUsersAppControlHistory();
  }
  try {
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", CLOUD_HISTORY_KEY)
      .maybeSingle();

    if (!error && Array.isArray(data?.value)) {
      const list = data.value as UsersAppControlHistoryEntry[];
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(list));
        } catch {}
      }
      return list;
    }
  } catch {}
  return getLocalUsersAppControlHistory();
}

export interface SaveControlNotifyOptions {
  enabled: boolean;
  title: string;
  message: string;
  actionUrl?: string;
}

const ALL_MODULE_KEYS: ModuleKey[] = [
  "disha_ai",
  "live_battle",
  "live_tests",
  "test_series",
  "pyq_vault",
  "custom_test",
  "news_articles",
  "omr_scanner",
  "pdf_export",
  "leaderboard",
  "guest_mode",
  "ai_video_notes",
];

function buildLegacyFeatureFlags(config: UsersAppControlConfig): Record<string, any> {
  const legacyFlags: Record<string, any> = {};
  ALL_MODULE_KEYS.forEach((k) => {
    const mod = config.modules[k];
    if (mod) {
      legacyFlags[k] = {
        key: k,
        name: mod.label,
        hindiName: mod.hindiLabel,
        description: mod.description,
        category: mod.category,
        enabled: mod.state === "on" || mod.state === "vip_only",
        accessState: mod.state,
        maintenanceMessage: mod.maintenanceMessage,
      };
    }
  });
  return legacyFlags;
}

export async function saveUsersAppControl(
  nextConfig: UsersAppControlConfig,
  adminEmail: string = "admin",
  summary: string = "Updated Users App Control settings",
  notifyOptions?: SaveControlNotifyOptions
): Promise<{
  success: boolean;
  config: UsersAppControlConfig;
  error?: string;
  pushStatus?: string;
  pushWarning?: string;
}> {
  const stamped: UsersAppControlConfig = {
    ...nextConfig,
    version: (nextConfig.version || 1) + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: adminEmail,
  };

  saveLocalUsersAppControl(stamped);

  // Immediately sync local feature flag cache & broadcast DOM event so same-device UI reacts with 0ms delay
  const legacyFlags = buildLegacyFeatureFlags(stamped);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem("disha_app_feature_flags_v1", JSON.stringify(legacyFlags));
    } catch {}
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("disha_app_feature_flags_updated", { detail: legacyFlags }));
  }

  // Append history entry (keep latest 25)
  const historyEntry: UsersAppControlHistoryEntry = {
    id: `ctrl_${Date.now()}`,
    version: stamped.version,
    summary,
    changedBy: adminEmail,
    changedAt: stamped.updatedAt,
    snapshot: stamped,
  };
  const nextHistory = [historyEntry, ...getLocalUsersAppControlHistory()].slice(0, 25);
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(nextHistory));
    } catch {}
  }

  if (isSupabaseConfigured()) {
    try {
      // 1. Save main unified config
      const { error } = await supabase.from("app_settings").upsert(
        {
          key: CLOUD_CONFIG_KEY,
          value: stamped,
          description: "Unified Users App Control configuration",
          updated_at: stamped.updatedAt,
          updated_by: adminEmail,
        },
        { onConflict: "key" }
      );

      if (error) {
        return { success: false, config: stamped, error: error.message };
      }

      // 2. Save history (non-fatal)
      await supabase.from("app_settings").upsert(
        {
          key: CLOUD_HISTORY_KEY,
          value: nextHistory,
          description: "Users App Control rollback history",
          updated_at: stamped.updatedAt,
          updated_by: adminEmail,
        },
        { onConflict: "key" }
      );

      // 3. Keep `feature_flags` key synced for Student App compatibility (all 12 modules)
      const { error: flagsErr } = await supabase.from("app_settings").upsert(
        {
          key: "feature_flags",
          value: legacyFlags,
          description: "Synced from Users App Control",
          updated_at: stamped.updatedAt,
          updated_by: adminEmail,
        },
        { onConflict: "key" }
      );
      if (flagsErr) {
        return { success: false, config: stamped, error: `Feature flags sync failed: ${flagsErr.message}` };
      }

      // 3b. Best-effort sync to `feature_access` so canAccess() enforces vip_only / maintenance / hidden too
      try {
        const accessRows = ALL_MODULE_KEYS.map((k, idx) => {
          const mod = stamped.modules[k];
          if (!mod) return null;
          const isEnabled = mod.state === "on" || mod.state === "vip_only";
          const accessLevel =
            mod.state === "vip_only"
              ? "premium"
              : mod.state === "on"
              ? "both"
              : "disabled";
          return {
            feature_key: k,
            category: mod.category || "general",
            title_hi: mod.hindiLabel,
            title_en: mod.label,
            is_enabled: isEnabled,
            access_level: accessLevel,
            upgrade_required: mod.state === "vip_only",
            maintenance_message: isEnabled ? null : mod.maintenanceMessage || null,
            sort_order: idx + 1,
            updated_at: stamped.updatedAt,
          };
        }).filter((row): row is NonNullable<typeof row> => row !== null);
        if (accessRows.length > 0) {
          const tableBuilder = supabase.from("feature_access");
          if (tableBuilder && typeof tableBuilder.upsert === "function") {
            await tableBuilder.upsert(accessRows, { onConflict: "feature_key" });
          }
        }
      } catch {
        // Non-blocking when table mock or RLS restricts feature_access writes
      }

      // 4. Keep `app_global_configuration_live` synced so Student App force-update & maintenance gates react immediately
      const { data: existingLive } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "app_global_configuration_live")
        .maybeSingle();

      const liveBase =
        existingLive?.value && typeof existingLive.value === "object"
          ? (existingLive.value as Record<string, any>)
          : {};

      const toCenterVersion = (u: UsersAppControlConfig["updates"]["android"], prev: Record<string, any> = {}) => ({
        ...prev,
        latestVersion: u.latestVersion,
        minSupportedVersion: u.minSupportedVersion,
        forceUpdate: Boolean(u.forceUpdate),
        updateTitle: u.updateTitle,
        updateMessage: u.updateMessage,
        releaseNotes: u.releaseNotes,
        downloadUrl: u.storeUrl,
      });

      const syncedLiveValue = {
        ...liveBase,
        maintenance: {
          ...(liveBase.maintenance || {}),
          enabled: Boolean(stamped.status.maintenanceMode),
          title: stamped.status.maintenanceTitle,
          message: stamped.status.maintenanceMessage,
          estimatedEndTime: stamped.status.estimatedEndTime,
          allowAdminBypass: Boolean(stamped.status.allowAdminBypass),
          allowedEmails: stamped.status.bypassEmails,
        },
        announcement: {
          ...(liveBase.announcement || {}),
          enabled: Boolean(stamped.status.noticeStripEnabled),
          type: stamped.status.noticeStripType,
          message: stamped.status.noticeStripText,
          actionTab: stamped.status.noticeStripActionTab,
        },
        killSwitches: {
          ...(liveBase.killSwitches || {}),
          globalReadOnlyMode: Boolean(stamped.status.readOnlyMode),
          disableAllAds: !stamped.limitsAndAds.adsMasterEnabled,
        },
        versions: {
          ...(liveBase.versions || {}),
          android: toCenterVersion(stamped.updates.android, liveBase.versions?.android),
          web: toCenterVersion(stamped.updates.web, liveBase.versions?.web),
        },
        updatedAt: stamped.updatedAt,
        updatedBy: adminEmail,
      };

      const { error: liveErr } = await supabase.from("app_settings").upsert(
        {
          key: "app_global_configuration_live",
          value: syncedLiveValue,
          description: "Synced from Users App Control",
          updated_at: stamped.updatedAt,
          updated_by: adminEmail,
        },
        { onConflict: "key" }
      );
      if (liveErr) {
        return { success: false, config: stamped, error: `Live app config sync failed: ${liveErr.message}` };
      }

      // 5. Sync `limitsAndAds` into `app_settings.admob_config` using fresh Supabase row (never stale localStorage)
      try {
        const { data: freshAdRow, error: freshAdErr } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "admob_config")
          .maybeSingle();
        if (!freshAdErr && freshAdRow?.value && typeof freshAdRow.value === "object") {
          const { saveAdMobConfig, syncAdMobConfigToCloud } = await import("../../utils/admobService");
          const prevAd = freshAdRow.value as any;
          const nextAd = {
            ...prevAd,
            enabled: Boolean(stamped.limitsAndAds.adsMasterEnabled),
            emergencyKillSwitch: !stamped.limitsAndAds.adsMasterEnabled,
            premiumUsersExempt: Boolean(stamped.limitsAndAds.adFreeForVip),
            targetAudience: (stamped.limitsAndAds.adFreeForVip ? "free_only" : "all") as "free_only" | "all",
            formats: {
              ...(prevAd.formats || {}),
              banner: {
                ...(prevAd.formats?.banner || {}),
                enabled: Boolean(stamped.limitsAndAds.bannerAdsEnabled),
              },
              rewarded: {
                enabled: Boolean(stamped.limitsAndAds.rewardedUnlockEnabled),
              },
            },
            banner: {
              ...(prevAd.banner || {}),
              enabled: Boolean(stamped.limitsAndAds.bannerAdsEnabled),
            },
            rewarded: {
              ...(prevAd.rewarded || {}),
              enabled: Boolean(stamped.limitsAndAds.rewardedUnlockEnabled),
            },
            lastUpdated: stamped.updatedAt,
            updatedBy: adminEmail,
          };
          saveAdMobConfig(nextAd);
          await syncAdMobConfigToCloud(nextAd, adminEmail);
        }
      } catch {
        // Non-blocking fallback — never overwrite live admob_config with stale browser state
      }

      import("../../utils/r2PublishTrigger")
        .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
        .catch(() => {});

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha_app_config_center_updated", { detail: syncedLiveValue }));
      }
    } catch (err: any) {
      return {
        success: false,
        config: stamped,
        error: err?.message || "Cloud sync failed",
      };
    }
  }

  // Optional Fundamental Notification trigger on control change
  let pushStatus: string | undefined;
  let pushWarning: string | undefined;
  if (notifyOptions?.enabled && notifyOptions.title.trim() && notifyOptions.message.trim()) {
    const trimmedActionUrl = notifyOptions.actionUrl?.trim();
    const hasExternalUrl = Boolean(trimmedActionUrl);
    try {
      const notifyRes = await sendBroadcastNotification({
        title: notifyOptions.title.trim(),
        hindiTitle: notifyOptions.title.trim(),
        message: notifyOptions.message.trim(),
        hindiMessage: notifyOptions.message.trim(),
        category: "update",
        priority: "high",
        targetExam: "all",
        actionType: hasExternalUrl ? "open_link" : "open_tab",
        actionUrl: hasExternalUrl ? trimmedActionUrl : undefined,
        actionPayload: hasExternalUrl ? undefined : { tab: "home" },
        sentBy: adminEmail,
      });
      pushStatus = notifyRes?.pushStatus;
      if (notifyRes && !notifyRes.success) {
        pushWarning = notifyRes.error || "Push alert could not be sent.";
      } else {
        pushWarning = notifyRes?.pushWarning;
      }
    } catch {
      pushWarning = "Push alert failed to send.";
    }
  }

  return notifyOptions?.enabled
    ? { success: true, config: stamped, pushStatus, pushWarning }
    : { success: true, config: stamped };
}

export async function rollbackUsersAppControl(
  entry: UsersAppControlHistoryEntry,
  adminEmail: string = "admin"
): Promise<{ success: boolean; config: UsersAppControlConfig; error?: string }> {
  return saveUsersAppControl(
    entry.snapshot,
    adminEmail,
    `Rollback to v${entry.version} (${entry.summary})`
  );
}

export function useUsersAppControl() {
  const [config, setConfig] = useState<UsersAppControlConfig>(() => getLocalUsersAppControl());
  const [loading, setLoading] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const fresh = await fetchUsersAppControl();
    setConfig(fresh);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
    const handler = (e: Event) => {
      const custom = e as CustomEvent<UsersAppControlConfig>;
      if (custom.detail) setConfig(custom.detail);
    };
    window.addEventListener(UPDATE_EVENT, handler);
    return () => window.removeEventListener(UPDATE_EVENT, handler);
  }, [refresh]);

  return { config, setConfig, loading, refresh };
}
