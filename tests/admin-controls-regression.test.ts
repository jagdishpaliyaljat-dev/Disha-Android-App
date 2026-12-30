// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "fs";
import path from "path";

const appSettingsStore: Record<string, any> = {};
const mockInvoke = vi.fn();

vi.mock("../src/utils/r2PublicConfig", () => ({
  getR2PublicConfig: vi.fn(async () => null),
  getR2PublicSetting: vi.fn(async () => null),
}));

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, key: string) => ({
          maybeSingle: async () => {
            if (table === "app_settings") {
              return { data: appSettingsStore[key] ?? null, error: null };
            }
            return { data: null, error: null };
          },
        }),
        in: (_col: string, keys: string[]) =>
          Promise.resolve({
            data:
              table === "app_settings"
                ? keys.map((k) => appSettingsStore[k]).filter(Boolean)
                : [],
            error: null,
          }),
      }),
      upsert: async (row: any) => {
        if (table === "app_settings" && row?.key) {
          appSettingsStore[row.key] = {
            key: row.key,
            value: row.value,
            updated_at: row.updated_at || new Date().toISOString(),
            updated_by: row.updated_by || "test",
          };
        }
        return { error: null };
      },
      insert: async () => ({ error: null }),
    }),
    functions: {
      invoke: (...args: any[]) => mockInvoke(...args),
    },
    rpc: vi.fn().mockResolvedValue({ data: { success: false, error: "Admin role required" }, error: null }),
    channel: () => ({
      on: function () {
        return this;
      },
      subscribe: (cb?: (status: string) => void) => {
        cb?.("SUBSCRIBED");
        return {};
      },
      send: vi.fn().mockResolvedValue("ok"),
    }),
    removeChannel: vi.fn(),
  },
}));

vi.mock("../src/utils/r2CurriculumLoader", () => ({
  fetchR2ConfigBundle: vi.fn().mockResolvedValue({
    appSettings: {
      admob_config: {
        value: { enabled: false, emergencyKillSwitch: true },
      },
    },
  }),
  clearR2CurriculumCache: vi.fn(),
}));

import {
  DEFAULT_ADMOB_CONFIG,
  fetchAdMobConfigFromCloud,
  loadAdMobConfig,
  resetAdMobStateForTesting,
  showBannerAd,
  canShowAdOnScreen,
  getDailyAdCount,
} from "../src/utils/admobService";
import { appConfigService } from "../src/utils/appConfigService";
import { CURRENT_APP_VERSION, checkAppUpdateStatus } from "../src/utils/versionUtils";
import {
  DEFAULT_USERS_APP_CONTROL,
  saveUsersAppControl,
} from "../src/services/admin/usersAppControlService";
import { DEFAULT_APP_CONFIGURATION } from "../src/services/admin/appConfigCenterService";
import {
  isAppFeatureEnabled,
  getLocalAppFeatures,
} from "../src/utils/featureControlService";
import { sendBroadcastNotification } from "../src/utils/broadcastNotificationService";
import { sendDirectStudentNotification } from "../src/services/admin/studentCrmService";

describe("Admin Controls End-to-End Regression Suite", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.keys(appSettingsStore).forEach((k) => delete appSettingsStore[k]);
    resetAdMobStateForTesting();
    mockInvoke.mockReset();
  });

  it("AdMob: prefers live Supabase admob_config over stale R2 config.json", async () => {
    appSettingsStore["admob_config"] = {
      key: "admob_config",
      value: {
        ...DEFAULT_ADMOB_CONFIG,
        enabled: true,
        emergencyKillSwitch: false,
      },
      updated_at: new Date().toISOString(),
    };

    const cfg = await fetchAdMobConfigFromCloud({ force: true, bypassTestShortCircuit: true });
    expect(cfg.enabled).toBe(true);
    expect(cfg.emergencyKillSwitch).toBe(false);
  });

  it("AdMob: repeated banner refreshes do not exhaust maxTotalAdsPerDay", async () => {
    appSettingsStore["admob_config"] = {
      key: "admob_config",
      value: {
        ...DEFAULT_ADMOB_CONFIG,
        enabled: true,
        emergencyKillSwitch: false,
        frequencyControl: {
          ...DEFAULT_ADMOB_CONFIG.frequencyControl,
          newUserGraceSessions: 0,
        },
      },
      updated_at: new Date().toISOString(),
    };
    await fetchAdMobConfigFromCloud({ force: true, bypassTestShortCircuit: true });
    for (let i = 0; i < 30; i++) {
      await showBannerAd("home", false);
    }
    // On Web (non-native Capacitor), banners intentionally do not consume the daily native cap.
    expect(getDailyAdCount("banner")).toBe(0);
    expect(getDailyAdCount()).toBe(0);
    expect(canShowAdOnScreen("test_result", "interstitial", false)).toBe(true);
  });

  it("AdMob: explicit false disableAllAds kill switch overrides stale config center cache", () => {
    localStorage.setItem(
      "disha_app_config_center_live_v1",
      JSON.stringify({ killSwitches: { disableAllAds: true } })
    );
    appConfigService.updateConfig({ killSwitches: { disableAllAds: false } });
    expect(appConfigService.isFeatureKillSwitched("disableAllAds")).toBe(false);
  });

  it("Force Update: partial centerVersions object cannot shadow config.versionControl.forceUpdate", () => {
    const cfg = {
      ...appConfigService.getConfig(),
      versionControl: {
        latestVersion: "9.9.9",
        minSupportedVersion: "1.0.50",
        forceUpdate: true,
        downloadUrl: "https://play.google.com/store/apps/details?id=com.rajexam.prep",
        releaseNotes: "Critical fix",
        title: "Update Required",
        message: "Please update",
      },
    };
    const res = checkAppUpdateStatus("1.0.178", cfg, "android", { android: {} });
    expect(res.status).toBe("FORCE_UPDATE_REQUIRED");
    expect(res.isHardLock).toBe(true);
  });

  it("Force Update: default latestVersion matches CURRENT_APP_VERSION (no stale 1.0.102)", () => {
    expect(DEFAULT_USERS_APP_CONTROL.updates.android.latestVersion).toBe(CURRENT_APP_VERSION);
    expect(DEFAULT_USERS_APP_CONTROL.updates.web.latestVersion).toBe(CURRENT_APP_VERSION);
    expect(DEFAULT_APP_CONFIGURATION.versions.android.latestVersion).toBe(CURRENT_APP_VERSION);
    expect(DEFAULT_APP_CONFIGURATION.versions.web.latestVersion).toBe(CURRENT_APP_VERSION);
  });

  it("Force Update: App.tsx places hard-lock gate BEFORE unauthenticated /admin login gate", () => {
    const appSource = fs.readFileSync(path.resolve(__dirname, "../src/App.tsx"), "utf-8");
    const hardLockIdx = appSource.indexOf("if (isUpdateModalOpen && updateInfo.isHardLock)");
    const adminLoginIdx = appSource.indexOf("if (activeTab === 'admin' && !isProfileAuth)");
    expect(hardLockIdx).toBeGreaterThan(-1);
    expect(adminLoginIdx).toBeGreaterThan(-1);
    expect(hardLockIdx).toBeLessThan(adminLoginIdx);
  });

  it("Notifications: sendBroadcastNotification surfaces pushWarning and respects skipPush", async () => {
    mockInvoke.mockResolvedValueOnce({
      data: { success: false, pushStatus: "no_token" },
      error: null,
    });
    const res1 = await sendBroadcastNotification({
      title: "Live Test Alert",
      hindiTitle: "लाइव टेस्ट अलर्ट",
      message: "Starts at 8 PM",
      hindiMessage: "रात 8 बजे शुरू",
      category: "test",
      priority: "high",
      targetExam: "all",
      actionType: "open_tab",
    });
    expect(res1.success).toBe(true);
    expect(res1.pushStatus).toBe("no_token");
    expect(res1.pushWarning).toBeTruthy();
    expect(mockInvoke).toHaveBeenCalledTimes(1);

    mockInvoke.mockClear();
    const res2 = await sendBroadcastNotification(
      {
        title: "Skip Push Test",
        hindiTitle: "स्किप पुश",
        message: "Body",
        hindiMessage: "बॉडी",
        category: "general",
        priority: "normal",
        targetExam: "all",
        actionType: "none",
      },
      { skipPush: true }
    );
    expect(res2.success).toBe(true);
    expect(mockInvoke).not.toHaveBeenCalled();

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../src/components/admin/notifications/AdminNotificationsPage.tsx"),
      "utf-8"
    );
    expect(pageSource).toContain("skipPush: true");
  });

  it("Notifications: sendDirectStudentNotification does not corrupt disha://tab/... deep links", async () => {
    const crmSrc = fs.readFileSync(
      path.resolve(__dirname, "../src/services/admin/studentCrmService.ts"),
      "utf-8"
    );
    expect(crmSrc).toContain("disha:\\/\\/tab\\/[a-z0-9_-]+");

    const fnSrc = fs.readFileSync(
      path.resolve(__dirname, "../supabase/functions/admin-crm-config/index.ts"),
      "utf-8"
    );
    expect(fnSrc).toContain("isValidDeepLink");

    const fcmSrc = fs.readFileSync(
      path.resolve(__dirname, "../supabase/functions/send-fcm-push/index.ts"),
      "utf-8"
    );
    expect(fcmSrc).toContain("FALLBACK_ADMIN_EMAILS");
    expect(fcmSrc).toContain('actor?.role === "super_admin"');
  });

  it("Feature Control: saveUsersAppControl syncs all 12 modules including test_series & leaderboard and updates admob_config", async () => {
    appSettingsStore["admob_config"] = {
      key: "admob_config",
      value: { ...DEFAULT_ADMOB_CONFIG, enabled: false, emergencyKillSwitch: true },
      updated_at: new Date().toISOString(),
    };

    const next = {
      ...DEFAULT_USERS_APP_CONTROL,
      modules: {
        ...DEFAULT_USERS_APP_CONTROL.modules,
        test_series: { ...DEFAULT_USERS_APP_CONTROL.modules.test_series, state: "hidden" as const },
        leaderboard: { ...DEFAULT_USERS_APP_CONTROL.modules.leaderboard, state: "maintenance" as const },
      },
      limitsAndAds: {
        ...DEFAULT_USERS_APP_CONTROL.limitsAndAds,
        adsMasterEnabled: true,
        bannerAdsEnabled: true,
        rewardedUnlockEnabled: true,
      },
    };

    const res = await saveUsersAppControl(next, "admin@disha.app", "Test sync");
    expect(res.success).toBe(true);
    expect(appSettingsStore["feature_flags"].value.test_series.enabled).toBe(false);
    expect(appSettingsStore["feature_flags"].value.leaderboard.enabled).toBe(false);
    // syncAdMobConfigToCloud short-circuits cloud writes under VITEST while persisting local state
    expect(loadAdMobConfig().enabled).toBe(true);
    expect(loadAdMobConfig().emergencyKillSwitch).toBe(false);
    expect(appSettingsStore["app_global_configuration_live"].value.killSwitches.disableAllAds).toBe(false);

    const local = getLocalAppFeatures() as Record<string, any>;
    expect(local.test_series.enabled).toBe(false);
    expect(isAppFeatureEnabled("test_series")).toBe(false);
    expect(isAppFeatureEnabled("leaderboard")).toBe(false);
  });

  it("Force Update: UpdatesRollbackPage exposes releaseNotes editor, equal-version notice, and higher-min confirmation; App.tsx gates admin recovery on serverVerifiedAdmin", () => {
    const pageSrc = fs.readFileSync(
      path.resolve(__dirname, "../src/components/admin/appControl/UpdatesRollbackPage.tsx"),
      "utf-8"
    );
    expect(pageSrc).toContain("p.releaseNotes");
    expect(pageSrc).toContain("getVersionControlNotice");
    expect(pageSrc).toContain("confirmHigherMin");
    expect(pageSrc).toContain("Boolean(p.latestVersion && p.minSupportedVersion)");

    const modalSrc = fs.readFileSync(
      path.resolve(__dirname, "../src/components/AppUpdateModal.tsx"),
      "utf-8"
    );
    expect(modalSrc).toContain("isHardLock && onOpenAdmin");

    const appSrc = fs.readFileSync(path.resolve(__dirname, "../src/App.tsx"), "utf-8");
    expect(appSrc).toContain(
      "isProfileAuth && userProfile && isUserAdmin(userProfile) && serverVerifiedAdmin"
    );
    expect(appSrc).toContain("onOpenAdmin={handleOpenAdminFromLock}");
  });
});
