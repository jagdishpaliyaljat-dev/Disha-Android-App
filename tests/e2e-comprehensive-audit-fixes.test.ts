// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  DEFAULT_USER_PROFILE,
  loadUserProfile,
  saveUserProfile,
  clearUserProfile,
} from "../src/utils/userProfileStorage";
import {
  isUserActivePremium,
  isAdFreeEntitled,
  canAccess,
} from "../src/services/payment/featureAccessService";
import { triggerHaptic } from "../src/utils/audioFeedback";

const ROOT = path.resolve(__dirname, "..");
const readProjectFile = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), "utf8");

describe("E2E Comprehensive App Bug & Pattern Regression Suite", () => {
  beforeEach(() => {
    localStorage.clear();
    clearUserProfile();
    // Premium-programme tests below exercise locked behaviour, which only
    // applies while the master monetization switch is ON. With the switch
    // OFF every feature is free for everyone (see new test below).
    localStorage.setItem("disha_monetization_config_v1", JSON.stringify({ vip_enabled: true }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Pattern 1: Profile & Subscription State Single-Source-of-Truth (No Self-Trigger Infinite Loops)", () => {
    it("DEFAULT_USER_PROFILE is never hardcoded premium and loadUserProfile preserves persisted free status", () => {
      expect(DEFAULT_USER_PROFILE.isPremium).toBe(false);

      const guest = loadUserProfile();
      expect(guest?.isPremium).toBe(false);

      saveUserProfile({
        ...DEFAULT_USER_PROFILE,
        id: "student_free_01",
        email: "free.student@example.com",
        isPremium: false,
      });

      const reloaded = loadUserProfile();
      expect(reloaded?.isPremium).toBe(false);
    });

    it("isUserActivePremium & isAdFreeEntitled strictly reject expired VIP timestamps", () => {
      const expiredUser = {
        ...DEFAULT_USER_PROFILE,
        id: "student_exp_01",
        isPremium: true,
        premiumUntil: new Date(Date.now() - 60_000).toISOString(),
      };
      expect(isUserActivePremium(expiredUser)).toBe(false);
      expect(isAdFreeEntitled(expiredUser)).toBe(false);

      const activeUser = {
        ...DEFAULT_USER_PROFILE,
        id: "student_act_01",
        isPremium: true,
        premiumUntil: new Date(Date.now() + 86_400_000).toISOString(),
      };
      expect(isUserActivePremium(activeUser)).toBe(true);
      expect(isAdFreeEntitled(activeUser)).toBe(true);
    });

    it("premium plans OFF: every feature incl. Disha AI is completely free for all", () => {
      localStorage.setItem("disha_monetization_config_v1", JSON.stringify({ vip_enabled: false }));
      const guest = { ...DEFAULT_USER_PROFILE, isPremium: false };
      expect(canAccess("ai_tutor", guest).allowed).toBe(true);
      expect(
        isAdFreeEntitled({
          ...guest,
          isPremium: true,
          premiumUntil: new Date(Date.now() - 60_000).toISOString(),
        })
      ).toBe(true);
    });

    it("SubscriptionProvider and usePremium do not loop on expired local premium downgrade", async () => {
      // Seed stale cached isPremium: true while DB has no active sub
      saveUserProfile({
        ...DEFAULT_USER_PROFILE,
        id: "student_loop_guard",
        email: "loop.test@example.com",
        isPremium: true,
        premiumUntil: new Date(Date.now() + 86_400_000).toISOString(),
      });

      let eventCount = 0;
      const listener = () => {
        eventCount += 1;
      };
      window.addEventListener("disha_subscription_updated", listener);

      const { SubscriptionProvider, useSubscriptionContext } = await import(
        "../src/contexts/SubscriptionContext"
      );

      let latestSnap: any = null;
      const Probe = () => {
        latestSnap = useSubscriptionContext();
        return null;
      };

      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = ReactDOM.createRoot(container);

      await act(async () => {
        root.render(
          React.createElement(
            SubscriptionProvider,
            { userProfile: { ...DEFAULT_USER_PROFILE, id: "student_loop_guard" } },
            React.createElement(Probe)
          )
        );
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });

      window.removeEventListener("disha_subscription_updated", listener);
      act(() => root.unmount());
      container.remove();

      expect(latestSnap).not.toBeNull();
      // Downgrade event may fire at most once — never an unbounded ping-pong loop
      expect(eventCount).toBeLessThanOrEqual(2);
    });

    it("App.tsx wraps AppContent in SubscriptionProvider so usePremium shares single root context", () => {
      const appSrc = readProjectFile("src/App.tsx");
      expect(appSrc).toContain("<SubscriptionProvider userProfile={userProfile}>");
      expect(appSrc).toContain("</SubscriptionProvider>");
    });
  });

  describe("Pattern 2: Exam Engine, Option E, Back Navigation & Pre-Quota Validation", () => {
    it("MCQSessionModal excludes Option E (index 4) from active completion & avoids destructive history.back call", () => {
      const mcqSrc = readProjectFile("src/components/MCQSessionModal.tsx");
      expect(mcqSrc).toContain("selectedIndex !== 4");
      expect(mcqSrc).toContain("isAdFreeEntitled(userProfile)");
      expect(mcqSrc).toContain("handleConfirmSubmitTest(nextResultsSnapshot)");
      // Comment may reference history.back(), but actual code lines must not invoke it
      const executableLines = mcqSrc
        .split("\n")
        .filter((line) => !line.trim().startsWith("//"))
        .join("\n");
      expect(executableLines).not.toContain("window.history.back()");
    });

    it("FullExamModal uses fresh handleTimeExpiredRef & responds to hardware back event from App", () => {
      const examSrc = readProjectFile("src/components/FullExamModal.tsx");
      const appSrc = readProjectFile("src/App.tsx");
      expect(examSrc).toContain("handleTimeExpiredRef.current = () => handleTimeExpired()");
      expect(examSrc).toContain("disha:sessionHardwareBack");
      expect(appSrc).toContain("new CustomEvent('disha:sessionHardwareBack')");
    });

    it("CreateTestModal & LiveTestsTab validate empty questions/counts before consuming quota and use isUserActivePremium", () => {
      const createTestSrc = readProjectFile("src/components/CreateTestModal.tsx");
      const liveTestsSrc = readProjectFile("src/components/LiveTestsTab.tsx");
      const pyqVaultSrc = readProjectFile("src/components/PYQVaultTab.tsx");

      expect(createTestSrc.indexOf("selectedList.length === 0")).toBeGreaterThan(-1);
      expect(createTestSrc.indexOf("selectedList.length === 0")).toBeLessThan(
        createTestSrc.lastIndexOf("consumeFeatureQuota")
      );
      expect(pyqVaultSrc.indexOf("rawList.length === 0")).toBeGreaterThan(-1);
      expect(pyqVaultSrc.indexOf("rawList.length === 0")).toBeLessThan(
        pyqVaultSrc.lastIndexOf('trackFeatureUsage("pdf_export"')
      );
      expect(liveTestsSrc).toContain("isUserActivePremium(userProfile)");
      expect(liveTestsSrc).not.toContain("!userProfile?.isPremium");
    });

    it("Admin AdMob components use valid triggerHaptic presets and AdMobService avoids eager MaxAdContentRating crashes", () => {
      expect(() => triggerHaptic("medium")).not.toThrow();
      // Audit cleanup (2026-12-13): the 8 orphan AdMob tab components
      // (Experiments/Governance/Analytics/etc.) were deleted — they had zero
      // importers. The live AdMob admin surface is AdminAdMobControlSection
      // plus its 4 wired tabs.
      const admobFiles = [
        "src/components/admin/AdminAdMobControlSection.tsx",
        "src/components/admin/admob/AdMobOverviewTab.tsx",
        "src/components/admin/admob/AdMobUnitIdsTab.tsx",
        "src/components/admin/admob/AdMobScreenPlacementsTab.tsx",
        "src/components/admin/admob/AdMobFrequencyLimitsTab.tsx",
      ];
      for (const file of admobFiles) {
        expect(readProjectFile(file)).not.toContain("triggerHaptic('heavy')");
        expect(readProjectFile(file)).not.toContain('triggerHaptic("heavy")');
      }
    });
  });

  describe("Pattern 3: Schema Alignment Across Frontend, Edge Functions & SQL Migrations", () => {
    it("zero runtime code or SQL migrations query nonexistent user_profiles or plan_audit_logs", () => {
      const targetFiles = [
        "src/services/payment/adOptimizationService.ts",
        "src/components/admin/notifications/StudentSegmentationTab.tsx",
        "supabase/functions/admob-reporting-sync/index.ts",
        "supabase/functions/smart-notification-dispatcher/index.ts",
        "supabase/migrations/20261201_admob_optimization_and_experiments.sql",
        "supabase/migrations/20261201_smart_notification_manager.sql",
      ];
      for (const file of targetFiles) {
        const content = readProjectFile(file);
        expect(content).not.toContain("user_profiles");
        expect(content).not.toContain("plan_audit_logs");
      }
      expect(readProjectFile("supabase/functions/admin-manage-orders/index.ts")).not.toContain(
        "phone_number"
      );
    });
  });

  describe("Pattern 4: Cashfree Edge Functions, Bridge Fallback & Android Security Contracts", () => {
    it("checkout.html fail() preserves fallback button & DOM elements instead of wiping .card innerHTML", () => {
      const html = readProjectFile("public/checkout.html");
      expect(html).not.toContain("card.innerHTML =");
      expect(html).toContain("fallback-action");
      expect(html).toContain("checkout-title");
      expect(html).toContain("checkout-subtitle");
    });

    it("create-cashfree-order enforces kill switch, archived plan block, early coupon validation & rollback", () => {
      const fn = readProjectFile("supabase/functions/create-cashfree-order/index.ts");
      expect(fn).toContain("disablePayments");
      expect(fn).toContain("is_archived");
      expect(fn).toContain("requestedCoupon");
      expect(fn.indexOf("is_archived")).toBeLessThan(fn.indexOf("recentPending"));
      expect(fn).toContain('delete().eq("order_id"');
    });

    it("cashfree-webhook, verify-cashfree-order & admin-manage-orders enforce gateway payments fetch & full/partial refund checks", () => {
      const webhook = readProjectFile("supabase/functions/cashfree-webhook/index.ts");
      const verify = readProjectFile("supabase/functions/verify-cashfree-order/index.ts");
      const activate = readProjectFile("supabase/functions/cashfree-activate-premium/index.ts");
      const reconcile = readProjectFile("supabase/functions/cashfree-reconcile/index.ts");
      const adminOrders = readProjectFile("supabase/functions/admin-manage-orders/index.ts");

      expect(webhook).toContain("AUTH_SUCCESS");
      expect(webhook).toContain("refunded_amount");
      expect(webhook).toContain("PARTIAL_REFUNDED");
      expect(webhook).toContain("CASHFREE_APP_ID");
      expect(webhook).toContain('processing_status === "ERROR"');

      for (const src of [verify, activate, reconcile, adminOrders]) {
        expect(src).toContain("/payments");
        expect(src).not.toContain("gw.payments");
      }
    });

    it("AndroidManifest disables automatic cloud/ADB backup of sensitive tokens", () => {
      const manifest = readProjectFile("android/app/src/main/AndroidManifest.xml");
      expect(manifest).toContain('android:allowBackup="false"');
    });
  });
});
