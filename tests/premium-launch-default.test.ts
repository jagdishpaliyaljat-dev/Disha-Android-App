// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";

// VIP launch (2026-12-15): the master monetization switch defaults ON so the
// Profile VIP card and purchasable plans show out of the box. The admin can
// still switch it OFF from the admin panel — cloud `app_settings` config
// (`monetization_config`) overrides this default whenever a row exists.
describe("premium launch default", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  it("defaults vip_enabled ON with purchasable plans and no locked features", async () => {
    const svc = await import("../src/services/payment/premiumConfigService");

    expect(svc.DEFAULT_MONETIZATION_CONFIG.vip_enabled).toBe(true);
    expect(svc.getLocalMonetizationConfig().vip_enabled).toBe(true);
    expect(svc.isVipProgramEnabled()).toBe(true);

    // Upgrade screen must not be a dead end: active paid plans exist.
    expect(svc.getActivePremiumPlans().length).toBeGreaterThan(0);

    // Launch must not lock anything: every default paywall rule stays free.
    const keys = Object.keys(svc.DEFAULT_PAYWALL_RULES);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(svc.isFeatureVipLocked(key, null)).toBe(false);
    }
  });
});
