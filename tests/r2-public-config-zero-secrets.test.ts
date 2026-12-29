// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";

const fetchR2ConfigBundleMock = vi.fn();

vi.mock("../src/utils/r2CurriculumLoader", () => ({
  fetchR2ConfigBundle: (...args: any[]) => fetchR2ConfigBundleMock(...args),
}));

describe("R2 public config bundle (zero-secret & 10m TTL)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T10:00:00Z"));
    localStorage.clear();
    fetchR2ConfigBundleMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allow-list excludes private/secret keys and matches sync_r2_curriculum.mjs", async () => {
    const { PUBLIC_APP_SETTING_KEYS } = await import("../src/utils/r2PublicConfig");
    expect(PUBLIC_APP_SETTING_KEYS).not.toContain("payment_gateway_config");
    expect(PUBLIC_APP_SETTING_KEYS).not.toContain("admin_emails");
    expect(PUBLIC_APP_SETTING_KEYS).not.toContain("users_app_control_history_v2");
    expect(PUBLIC_APP_SETTING_KEYS).toContain("users_app_control_v2");
    expect(PUBLIC_APP_SETTING_KEYS).toContain("payment_gateway_public_config");

    const script = fs.readFileSync(
      path.resolve(process.cwd(), "scripts/sync_r2_curriculum.mjs"),
      "utf-8"
    );
    expect(script).toContain("'users_app_control_v2'");
    expect(script).toContain("broadcastNotifications");
    expect(script).toContain("liveTestsMeta");
    expect(script).not.toContain("'payment_gateway_config'");
    expect(script).not.toContain("'admin_emails'");
  });

  it("strips unexpected non-allowlisted keys defensively, deduplicates, and caches 10m", async () => {
    const { getR2PublicConfig, getR2PublicSetting, clearR2PublicConfigCache } = await import(
      "../src/utils/r2PublicConfig"
    );
    clearR2PublicConfigCache();

    fetchR2ConfigBundleMock.mockResolvedValue({
      generatedAt: "2026-12-29T09:59:00Z",
      appSettings: {
        admob_config: { value: { enabled: true } },
        payment_gateway_config: { value: { cashfree: { secretKey: "LEAK" } } },
        admin_emails: { value: ["secret@admin.com"] },
      },
      subscriptionPlans: [{ id: "monthly" }],
    });

    const [a, b] = await Promise.all([getR2PublicConfig(), getR2PublicConfig()]);
    expect(fetchR2ConfigBundleMock).toHaveBeenCalledTimes(1);
    expect(a?.appSettings?.admob_config?.value).toEqual({ enabled: true });
    expect(a?.appSettings?.payment_gateway_config).toBeUndefined();
    expect(b?.appSettings?.admin_emails).toBeUndefined();

    expect(await getR2PublicSetting("payment_gateway_config" as any)).toBeNull();
    expect(fetchR2ConfigBundleMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(11 * 60_000);
    await getR2PublicConfig();
    expect(fetchR2ConfigBundleMock).toHaveBeenCalledTimes(2);
  });
});
