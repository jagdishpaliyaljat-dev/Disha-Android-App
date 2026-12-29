import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { resolvePathToNavigationState } from "../src/utils/routeNavigation";

const rootDir = path.resolve(__dirname, "..");

describe("2026-12-08 Complete App Audit Fixes", () => {
  it("routeNavigation handles malformed percent-encoding without throwing URIError", () => {
    expect(() => resolvePathToNavigationState("/news/%E0%A4%A")).not.toThrow();
    expect(() => resolvePathToNavigationState("/exam/%ZZ")).not.toThrow();
    expect(() => resolvePathToNavigationState("/test-series/coaching/%E0%A4/exam/%ZZ")).not.toThrow();
    const res = resolvePathToNavigationState("/news/%E0%A4%A");
    expect(res.tab).toBe("news");
    expect(res.articleSlug).toBe("%E0%A4%A");
  });

  it("BackupRestoreSection imports supabase and builds complete RestorePreviewData", () => {
    const src = fs.readFileSync(path.join(rootDir, "src/components/admin/BackupRestoreSection.tsx"), "utf8");
    expect(src).toMatch(/import\s+\{\s*supabase\s*\}\s+from\s+["']\.\.\/\.\.\/lib\/supabase["']/);
    expect(src).toContain("compatibilityWarnings:");
    expect(src).toContain("supportedRestoreModes:");
    expect(src).toContain("integrityVerified:");
    expect(src).toContain("exportTimestamp");
    expect(src).toContain('accept=".json,application/json"');
  });

  it("supabaseSyncService falls back to dynamic pagination on count failure and throws when page fetch fails so local cache is not wiped", () => {
    const src = fs.readFileSync(path.join(rootDir, "src/utils/supabaseSync/curriculumSync.ts"), "utf8");
    expect(src).toContain("Exact questions count failed; falling back to dynamic pagination:");
    expect(src).toContain("Failed to fetch questions page:");
    expect(src).toContain("throw err;");
  });

  it("FullExamModal guards duplicate submission and handles Option E (selectedIndex === 4) as skipped", () => {
    const src = fs.readFileSync(path.join(rootDir, "src/components/FullExamModal.tsx"), "utf8");
    expect(src).toContain("hasSubmittedRef");
    expect(src).toContain("timeExpiredTimerRef");
    expect(src).toContain("state.selectedIndex === 4");
    expect(src).toContain("st?.selectedIndex !== 4");
  });

  it("MCQSessionModal handles Option E as skipped in Live Test grading & Result filters, and awaits live grading before completion logging", () => {
    const src = fs.readFileSync(path.join(rootDir, "src/components/MCQSessionModal.tsx"), "utf8");
    expect(src).toContain("if (isLiveTestSession && isSubmittingLiveTest) return;");
    expect(src).toContain("if (!isUnattemptedE) {");
    expect(src).toContain("res && !res.isCorrect && !res.isUnattemptedE && res.selectedIndex !== 4");
    expect(src).toContain("!res || Boolean(res.isUnattemptedE || res.selectedIndex === 4)");
    expect(src).toContain("confettiIntervalRef");
    expect(src).toContain("liveAutoAdvanceTimerRef");
  });

  it("liveTestStorage and LiveTestsTab preserve explicit 0 negativeMarking", () => {
    const storageSrc = fs.readFileSync(path.join(rootDir, "src/utils/liveTestStorage.ts"), "utf8");
    const tabSrc = fs.readFileSync(path.join(rootDir, "src/components/LiveTestsTab.tsx"), "utf8");
    expect(storageSrc).not.toContain("Number(row.negative_marking) || 0.66");
    expect(storageSrc).not.toContain("Number(updatedTest.negativeMarking) || 0.66");
    expect(storageSrc).toContain("submissionId,");
    expect(tabSrc).toContain("test.negativeMarking ?? 0.66");
  });

  it("CreateTestModal and CustomSmartTestModal guard optional hindiTitle and questions arrays", () => {
    const createSrc = fs.readFileSync(path.join(rootDir, "src/components/CreateTestModal.tsx"), "utf8");
    const smartSrc = fs.readFileSync(path.join(rootDir, "src/components/CustomSmartTestModal.tsx"), "utf8");
    expect(createSrc).toContain('(ch.hindiTitle || "").toLowerCase()');
    expect(createSrc).toContain('(t.hindiTitle || "").toLowerCase()');
    expect(createSrc).toContain("(top.questions || []).length");
    expect(smartSrc).toContain("currentChapter.topics || []");
    expect(smartSrc).toContain("(tp.questions || []).length");
  });

  it("PremiumUpgradeModal, mobileAuthService, and usePremium harden restore expiry, token logging, dual listeners, and plan labels", () => {
    const modalSrc = fs.readFileSync(path.join(rootDir, "src/components/payment/PremiumUpgradeModal.tsx"), "utf8");
    const authSrc = fs.readFileSync(path.join(rootDir, "src/utils/mobileAuthService.ts"), "utf8");
    const hookSrc = fs.readFileSync(path.join(rootDir, "src/hooks/usePremium.ts"), "utf8");
    expect(modalSrc).toContain("isValidFutureExpiry");
    expect(modalSrc).toContain("₹{effectiveAmount}");
    expect(authSrc).not.toContain("console.info('[MobileAuth] App opened with URL:', incomingUrl);");
    expect(authSrc).not.toContain("console.info('[MobileAuth] App launched with URL:', launchUrl.url);");
    expect(authSrc).toContain("Failed to setSession:");
    expect(authSrc).toContain("lastHandledSession");
    expect(hookSrc).toContain("1 Week Trial Pass");
  });

  it("Backend endpoints & Edge Functions enforce auth, staff_status, direct targetUserId, CORS, validation, and JSON-LD escaping", () => {
    const aiProxy = fs.readFileSync(path.join(rootDir, "api/ai-proxy.js"), "utf8");
    const indexNow = fs.readFileSync(path.join(rootDir, "api/indexnow.js"), "utf8");
    const ogCrawler = fs.readFileSync(path.join(rootDir, "api/og-crawler.js"), "utf8");
    const qSeo = fs.readFileSync(path.join(rootDir, "api/question-seo.js"), "utf8");
    const currSync = fs.readFileSync(path.join(rootDir, "api/curriculum-sync.js"), "utf8");
    const aiGw = fs.readFileSync(path.join(rootDir, "supabase/functions/ai-gateway/index.ts"), "utf8");
    const fcmPush = fs.readFileSync(path.join(rootDir, "supabase/functions/send-fcm-push/index.ts"), "utf8");
    const delAcct = fs.readFileSync(path.join(rootDir, "supabase/functions/delete-account/index.ts"), "utf8");
    const createOrder = fs.readFileSync(path.join(rootDir, "supabase/functions/create-cashfree-order/index.ts"), "utf8");
    const admobSync = fs.readFileSync(path.join(rootDir, "supabase/functions/admob-reporting-sync/index.ts"), "utf8");

    expect(aiProxy).toContain("Authentication required");
    expect(indexNow).toContain("Authentication required");
    expect(ogCrawler).toContain('.replace(/</g, "\\\\u003c")');
    expect(ogCrawler).toContain("svg|math|meta|base|link");
    expect(qSeo).toContain('.replace(/</g, "\\\\u003c")');
    expect(currSync).not.toContain('parsed.hostname.endsWith(".vercel.app")');
    expect(aiGw).toContain('staffStatus === "suspended"');
    expect(fcmPush).toContain("targetUserId is required for direct mode");
    expect(fcmPush).not.toContain('host.endsWith(".vercel.app")');
    expect(delAcct).toContain("cashfree_subscriptions");
    expect(delAcct).toContain('action: "CANCEL"');
    expect(createOrder).toContain("recorded atomically");
    expect(admobSync).toContain("usdToInrRate must be a finite positive number");
  });

  it("localDatabaseEngine scopes activity stores by userId, ProgressContext runs side effects outside updater, and syncCoordinator derives attempt metrics", () => {
    const idbSrc = fs.readFileSync(path.join(rootDir, "src/utils/localDatabaseEngine.ts"), "utf8");
    const progSrc = fs.readFileSync(path.join(rootDir, "src/context/ProgressContext.tsx"), "utf8");
    const syncSrc = fs.readFileSync(path.join(rootDir, "src/utils/syncCoordinator.ts"), "utf8");

    expect(idbSrc).toMatch(/export const LOCAL_DB_VERSION = [2-9]\d*;/);
    expect(idbSrc).toContain("upgradeStoreToUserCompositeKey");
    expect(progSrc).toContain("progressStoreRef");
    expect(syncSrc).toContain("derivedScore");
    expect(syncSrc).toContain("derivedTotal");
  });

  it("App.tsx wraps lazy modals in OverlayErrorBoundary, index.html enables zoom, public/_headers tightens CSP, and vite.config.ts secures SW", () => {
    const appSrc = fs.readFileSync(path.join(rootDir, "src/components/app/AppModalsLayer.tsx"), "utf8");
    const htmlSrc = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
    const headersSrc = fs.readFileSync(path.join(rootDir, "public/_headers"), "utf8");
    const viteCfg = fs.readFileSync(path.join(rootDir, "vite.config.ts"), "utf8");

    expect(appSrc).toContain('<OverlayErrorBoundary viewName="Disha AI Tutor" onReset={() => setIsAITutorOpen(false)}>');
    expect(appSrc).toContain('<OverlayErrorBoundary viewName="SEO Question Landing" onReset={closeSeoLandingQuestion}>');
    expect(htmlSrc).not.toContain("maximum-scale=1.0");
    expect(headersSrc).not.toContain("'unsafe-eval'");
    expect(headersSrc).toContain("Content-Security-Policy:");
    expect(viteCfg).toContain("/^\\/checkout/");
    expect(viteCfg).not.toContain("core-routes-cache");
  });

  it("SQL security migration fixes is_admin, RLS policies, leaderboard, scheduled_battles, coupons, and plan_audit_logs", () => {
    const sql = fs.readFileSync(
      path.join(rootDir, "supabase/migrations/20261208_audit_security_and_schema_fixes.sql"),
      "utf8"
    );
    const sqlWithoutComments = sql.replace(/^--.*$/gm, "");
    expect(sqlWithoutComments).not.toContain("user_metadata");
    expect(sql).toContain("Owner or admin read live_test_submissions");
    expect(sql).toContain("leaderboard_entries_read_owner_or_admin");
    expect(sql).toContain("leaderboard_entries_admin_manage");
    expect(sql).toContain("sync_and_get_scheduled_battles");
    expect(sql).toContain("unknown_feature_denied");
    expect(sql).toContain("FOR UPDATE");
    expect(sql).toContain("v_profile.display_name");
    expect(sql).toContain("plan_audit_logs_action_check");
  });
});
