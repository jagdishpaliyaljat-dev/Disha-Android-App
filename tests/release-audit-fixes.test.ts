import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { isRealUserId } from "../src/lib/supabase";
import { withTimeout } from "../src/utils/timeoutRace";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

describe("release audit 2026-12-15 fixes", () => {
  it("isRealUserId rejects the guest sentinel and accepts UUIDs", () => {
    expect(isRealUserId("guest")).toBe(false);
    expect(isRealUserId(null)).toBe(false);
    expect(isRealUserId(undefined)).toBe(false);
    expect(isRealUserId("")).toBe(false);
    expect(isRealUserId("0d533b6f-afcb-4dbc-81c7-533956337e04")).toBe(true);
  });

  it("withTimeout resolves fast promises and nulls on timeout", async () => {
    await expect(withTimeout(Promise.resolve(42), 1000)).resolves.toBe(42);
    await expect(
      withTimeout(new Promise((r) => setTimeout(() => r("late"), 80)), 10)
    ).resolves.toBeNull();
  });

  it("subscription hooks never query with the guest sentinel id", () => {
    const ctx = read("src/context/SubscriptionContext.tsx");
    const hook = read("src/hooks/usePremium.ts");
    expect(ctx).toContain("isRealUserId");
    expect(hook).toContain("isRealUserId");
    expect(read("src/lib/supabase.ts")).toContain('id !== "guest"');
  });

  it("banner/PYQ/CA/CRM fetches are timeout-bounded", () => {
    expect(read("src/utils/bannerStorage.ts")).toContain("withTimeout");
    expect(read("src/utils/pyqStorage.ts")).toContain("withTimeout");
    expect(read("src/services/currentAffairsService.ts")).toContain("withTimeout");
    expect(read("src/services/admin/studentCrmService.ts")).toContain("withTimeout");
  });

  it("legacy in-app articleStorage CMS module remains removed (hosted in dishapyq-website)", () => {
    // Removed intentionally in commit 84d4bca
    expect(() => read("src/utils/articleStorage.ts")).toThrow();
  });

  it("result praise is gated on attempt volume", () => {
    const src = read("src/components/MCQSessionModal.tsx");
    expect(src).toContain("(totalCorrect + totalWrong) / questions.length < 0.5");
    expect(src).toContain("Session Started — Keep Going!");
  });

  it("admin gate has a timeout fallback and an escape hatch", () => {
    const src = [
      read("src/hooks/app/useAuthAndRoleSync.ts"),
      read("src/components/app/AppTabContent.tsx"),
    ].join("\n");
    expect(src).toContain("adminVerifyTimedOut");
    expect(src).toContain("Continue to student app");
    expect(src).toContain("onRootOrAdminPath");
    expect(src).toContain("loginReturnTabRef");
  });

  it("forgot-password branch maps timeout errors to a friendly message", () => {
    const src = read("src/components/LoginPage.tsx");
    const resetIdx = src.indexOf("resetPasswordForEmail");
    const slice = src.slice(resetIdx, resetIdx + 1200);
    expect(slice).toContain("Connection timed out");
  });

  it("bottom sheets clear the mobile bottom nav", () => {
    expect(read("src/components/NotificationsPage.tsx")).toContain("safe-area-inset-bottom");
    expect(read("src/components/analyzer/PaperUploadSection.tsx")).toContain(
      "safe-area-inset-bottom"
    );
  });

  it("AI gateway output limits raised above truncation threshold", () => {
    const gw = read("supabase/functions/ai-gateway/index.ts");
    expect(gw).toContain("8192");
    expect(gw).not.toContain("maxOutputTokens: 2048");
    expect(gw).not.toContain("max_tokens: 2048");
    expect(read("api/ai-proxy.js")).toContain("8192");
  });

  it("custom test builder preloads the full topic bank", () => {
    expect(read("src/utils/questionsStorage.ts")).toContain("preloadAllTopicQuestions");
    expect(read("src/components/HomeTab.tsx")).toContain("preloadAllTopicQuestions");
    const modal = read("src/components/CreateTestModal.tsx");
    expect(modal).toContain("expectedTotalQuestions");
    expect(modal).toContain("Loading full question bank");
  });

  it("staff directory surfaces load errors instead of silent empty state", () => {
    expect(read("src/utils/staffManagementService.ts")).toContain("withTimeout");
    const section = read("src/components/admin/StaffManagementSection.tsx");
    expect(section).toContain("loadError");
    expect(section).toContain("Retry");
  });

  it("migration records the is_user_blocked grant and velocity indexes", () => {
    const mig = read(
      "supabase/migrations/20261215_guest_grant_and_velocity_indexes.sql"
    );
    expect(mig).toContain("GRANT EXECUTE ON FUNCTION public.is_user_blocked()");
    expect(mig).toContain("idx_quiz_attempts_created_user");
    expect(mig).toContain("idx_user_activity_started_user");
    expect(mig).toContain("idx_user_sessions_started_user");
  });
});
