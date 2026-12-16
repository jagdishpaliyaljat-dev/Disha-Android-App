// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { PremiumUpgradeModal } from "../src/components/payment/PremiumUpgradeModal";
import * as cashfreeService from "../src/services/payment/cashfreeService";
import * as upiPaymentService from "../src/services/payment/upiPaymentService";
import * as premiumConfigService from "../src/services/payment/premiumConfigService";
import { UserProfile } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// Mock audio/haptic feedback
vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

// Mock Supabase cleanly including insert/upsert/realtime stubs
vi.mock("../src/lib/supabase", () => {
  const chain: any = {
    select: () => chain,
    insert: () => chain,
    update: () => chain,
    upsert: () => chain,
    eq: () => chain,
    neq: () => chain,
    in: () => chain,
    gt: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: async () => ({ data: null, error: null }),
    single: async () => ({ data: null, error: null }),
    then: (resolve: any) => resolve({ data: [], error: null }),
  };
  return {
    isSupabaseConfigured: () => true,
    isRealUserId: (id: unknown) => typeof id === "string" && id.length >= 8 && id !== "guest",
    supabase: {
      from: () => chain,
      channel: () => ({
        on: function () { return this; },
        subscribe: function () { return this; },
      }),
      removeChannel: vi.fn().mockResolvedValue("ok"),
      functions: {
        invoke: async () => ({ data: null, error: null }),
      },
      auth: {
        getSession: async () => ({
          data: { session: { access_token: "test-jwt-token", user: { id: "user_test_student_101" } } },
          error: null,
        }),
      },
    },
  };
});

describe("Premium Plans & Payment Gateway — User Experience E2E", () => {
  let container: HTMLDivElement | null = null;
  let root: ReactDOM.Root | null = null;

  const mockUser: UserProfile = {
    id: "user_test_student_101",
    name: "Aman Verma",
    email: "aman.verma@example.com",
    avatar: "avatar_1",
    examCategory: "RAS",
    streak: 5,
    xp: 320,
    coins: 50,
    isPremium: false,
    created_at: new Date().toISOString(),
  };

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    vi.clearAllMocks();

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  afterEach(() => {
    if (root && container) {
      act(() => {
        root?.unmount();
      });
      container.remove();
      container = null;
      root = null;
    }
  });

  test("User Experience 1: Student opens modal and views plans, pricing & benefits", async () => {
    await act(async () => {
      root?.render(
        <PremiumUpgradeModal
          isOpen={true}
          onClose={() => {}}
          currentUser={mockUser}
        />
      );
    });

    const text = container?.textContent || "";

    // 1. Header & Value Headline
    expect(text).toContain("Disha VIP Pass");
    expect(text).toContain("Complete Exam VIP Pass");

    // 2. Plans & Prices rendered via accessible radiogroup
    const planCards = container?.querySelectorAll("[role='radio']");
    expect(planCards?.length).toBeGreaterThanOrEqual(3);
    expect(text).toContain("₹1");
    expect(text).toContain("₹10");
    expect(text).toContain("₹149");

    // 3. Student Benefits
    expect(text).toContain("100% Ad-Free");
    expect(text).toContain("20,000+ PYQ");
    expect(text).toContain("Disha AI Tutor");
    expect(text).toContain("Live 1v1 Battle");

    // 4. Main Action CTA & Footer Controls via stable data-testid selectors
    expect(container?.querySelector("[data-testid='premium-unlock-cta']")).not.toBeNull();
    expect(container?.querySelector("[data-testid='premium-terms-btn']")).not.toBeNull();
    expect(container?.querySelector("[data-testid='premium-privacy-btn']")).not.toBeNull();
    expect(container?.querySelector("[data-testid='premium-restore-btn']")).not.toBeNull();
  });

  test("User Experience 2: Student selects different subscription plans", async () => {
    await act(async () => {
      root?.render(
        <PremiumUpgradeModal
          isOpen={true}
          onClose={() => {}}
          currentUser={mockUser}
        />
      );
    });

    const planButtons = container?.querySelectorAll("[role='radio']");
    expect(planButtons?.length).toBeGreaterThanOrEqual(3);

    const monthlyBtn = container?.querySelector("[data-testid='premium-plan-card-monthly']") as HTMLButtonElement | null;
    expect(monthlyBtn).not.toBeNull();

    await act(async () => {
      monthlyBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(monthlyBtn?.getAttribute("aria-checked")).toBe("true");

    const yearlyBtn = container?.querySelector("[data-testid='premium-plan-card-yearly']") as HTMLButtonElement | null;
    expect(yearlyBtn).not.toBeNull();

    await act(async () => {
      yearlyBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(yearlyBtn?.getAttribute("aria-checked")).toBe("true");
    expect(monthlyBtn?.getAttribute("aria-checked")).toBe("false");
  });

  test("User Experience 3: Unauthenticated user clicks unlock CTA -> prompts login", async () => {
    const onOpenLoginMock = vi.fn();

    await act(async () => {
      root?.render(
        <PremiumUpgradeModal
          isOpen={true}
          onClose={() => {}}
          currentUser={null}
          onOpenLogin={onOpenLoginMock}
        />
      );
    });

    const ctaBtn = container?.querySelector("[data-testid='premium-unlock-cta']") as HTMLButtonElement | null;
    expect(ctaBtn).not.toBeNull();

    await act(async () => {
      ctaBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onOpenLoginMock).toHaveBeenCalledTimes(1);
  });

  test("User Experience 4: Logged-in student clicks unlock CTA -> initiates Cashfree payment", async () => {
    const initiateSpy = vi
      .spyOn(cashfreeService, "initiateCashfreePayment")
      .mockResolvedValue({
        success: true,
        orderId: "DPYQ_TEST_ORDER_001",
      });

    await act(async () => {
      root?.render(
        <PremiumUpgradeModal
          isOpen={true}
          onClose={() => {}}
          currentUser={mockUser}
        />
      );
    });

    const yearlyBtn = container?.querySelector("[data-testid='premium-plan-card-yearly']") as HTMLButtonElement | null;
    if (yearlyBtn) {
      await act(async () => {
        yearlyBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
    }

    const ctaBtn = container?.querySelector("[data-testid='premium-unlock-cta']") as HTMLButtonElement | null;
    expect(ctaBtn).not.toBeNull();

    await act(async () => {
      ctaBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(initiateSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        id: "user_test_student_101",
        email: "aman.verma@example.com",
        name: "Aman Verma",
      }),
      expect.any(Function),
      undefined
    );
  });

  test("User Experience 5: Sideloaded APK fallback resilience in Cashfree checkout", async () => {
    vi.spyOn(cashfreeService, "initiateCashfreePayment").mockResolvedValue({
      success: false,
      error: "sideload_integrity_fallback",
      orderId: "DPYQ_FALLBACK_ORDER_002",
    });

    await act(async () => {
      root?.render(
        <PremiumUpgradeModal
          isOpen={true}
          onClose={() => {}}
          currentUser={mockUser}
        />
      );
    });

    const ctaBtn = container?.querySelector("[data-testid='premium-unlock-cta']") as HTMLButtonElement | null;
    expect(ctaBtn).not.toBeNull();

    await act(async () => {
      ctaBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const text = container?.textContent || "";
    expect(text).not.toContain("Crash");
    expect(text).not.toContain("Fatal");
  });

  test("User Experience 6: Student uses UPI QR flow and submits UTR", async () => {
    vi.spyOn(premiumConfigService, "fetchPaymentGatewayConfigFromCloud").mockResolvedValue({
      provider: "cashfree",
      cashfree: { enabled: true, environment: "PRODUCTION" },
      upi: {
        enabled: true,
        upiId: "dishaexam@okaxis",
        payeeName: "Disha PYQ Education",
        qrImageUrl: "https://example.com/qr.png",
      },
    });

    const submitUtrSpy = vi
      .spyOn(upiPaymentService, "submitStudentUpiPayment")
      .mockResolvedValue({
        success: true,
        orderId: "UPI_ORDER_999",
      });

    await act(async () => {
      root?.render(
        <PremiumUpgradeModal
          isOpen={true}
          onClose={() => {}}
          currentUser={mockUser}
        />
      );
    });

    const upiToggleBtn = container?.querySelector("[data-testid='premium-upi-qr-btn']") as HTMLButtonElement | null;
    expect(upiToggleBtn).not.toBeNull();

    await act(async () => {
      upiToggleBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container?.textContent).toContain("UPI QR Payment");
    expect(container?.textContent).toContain("dishaexam@okaxis");

    const utrInput = container?.querySelector("[data-testid='premium-utr-input']") as HTMLInputElement | null;
    expect(utrInput).not.toBeNull();

    await act(async () => {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set;
      nativeInputValueSetter?.call(utrInput, "123456789012");
      utrInput?.dispatchEvent(new Event("input", { bubbles: true }));
      utrInput?.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const submitBtn = container?.querySelector("[data-testid='premium-submit-utr-btn']") as HTMLButtonElement | null;
    expect(submitBtn).not.toBeNull();

    await act(async () => {
      submitBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(submitUtrSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user_test_student_101",
        utrNumber: "123456789012",
      })
    );

    expect(container?.textContent).toContain("UTR सबमिट हो गया");
  });

  test("User Experience 7: Student reads Terms of Use and Privacy Policy", async () => {
    await act(async () => {
      root?.render(
        <PremiumUpgradeModal
          isOpen={true}
          onClose={() => {}}
          currentUser={mockUser}
        />
      );
    });

    const termsBtn = container?.querySelector("[data-testid='premium-terms-btn']") as HTMLButtonElement | null;
    expect(termsBtn).not.toBeNull();

    await act(async () => {
      termsBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container?.textContent).toContain("सदस्यता और नवीनीकरण");
    expect(container?.textContent).toContain("रिफंड नीति");

    const closeLegalBtn = Array.from(container?.querySelectorAll("button") || []).find(
      (b) => b.textContent === "Close"
    );
    await act(async () => {
      closeLegalBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const privacyBtn = container?.querySelector("[data-testid='premium-privacy-btn']") as HTMLButtonElement | null;
    expect(privacyBtn).not.toBeNull();

    await act(async () => {
      privacyBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container?.textContent).toContain("डेटा गोपनीयता");
    expect(container?.textContent).toContain("भुगतान सुरक्षा");
  });
});
