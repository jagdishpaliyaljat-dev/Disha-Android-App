// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from "vitest";
import * as cashfreeService from "../src/services/payment/cashfreeService";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";

// Mock canvas-confetti
vi.mock("canvas-confetti", () => ({
  default: vi.fn(),
}));

// Mock @capacitor/browser
vi.mock("@capacitor/browser", () => ({
  Browser: {
    open: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  },
}));

// Mock native Cashfree Capacitor plugin
vi.mock("capacitor-plugin-cashfree-pg", () => ({
  CFPaymentGateway: {
    doWebCheckoutPayment: vi.fn().mockResolvedValue({ orderID: "DPYQ_TEST_123" }),
    doSubscriptionPayment: vi.fn().mockResolvedValue({ orderID: "DPYQ_AUTOPAY_123" }),
    doUPIPayment: vi.fn().mockResolvedValue({ orderID: "DPYQ_TEST_123" }),
  },
}));

// Mock Supabase
vi.mock("../src/lib/supabase", () => ({
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  isSupabaseConfigured: () => true,
  isRealUserId: (id: unknown) => typeof id === "string" && id.length >= 8 && id !== "guest",
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { access_token: "test-jwt-token" } },
      })),
    },
    functions: {
      invoke: vi.fn(async (funcName: string) => {
        if (funcName === "create-cashfree-order") {
          return {
            data: {
              success: true,
              orderId: "DPYQ_TEST_123",
              paymentSessionId: "session_test_456",
              environment: "PRODUCTION",
              isAutoPay: false,
            },
            error: null,
          };
        }
        if (funcName === "verify-cashfree-order") {
          return {
            data: {
              success: true,
              isPremium: true,
              planId: "monthly",
            },
            error: null,
          };
        }
        return { data: {}, error: null };
      }),
    },
  },
}));

describe("In-App Cashfree Checkout Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("initiateCashfreePayment opens website checkout bridge in Browser on native platform", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);

    const statusUpdates: string[] = [];
    const res = await cashfreeService.initiateCashfreePayment(
      "monthly",
      { id: "user_123", email: "test@example.com", name: "Student" },
      (status) => {
        statusUpdates.push(status);
      }
    );

    expect(res.success).toBe(true);
    expect(res.orderId).toBe("DPYQ_TEST_123");
    expect(Browser.open).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining("/checkout.html?session_id=session_test_456&order_id=DPYQ_TEST_123"),
      })
    );
  });

  test("initiateCashfreePayment opens AutoPay bridge in Browser on native platform", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);

    // Mock create-cashfree-order returning an AutoPay plan
    const { supabase } = await import("../src/lib/supabase");
    (supabase.functions.invoke as any).mockImplementationOnce(async () => ({
      data: {
        success: true,
        orderId: "DPYQ_AUTOPAY_123",
        subscriptionId: "sub_123",
        subscriptionSessionId: "sub_sess_789",
        environment: "PRODUCTION",
        isAutoPay: true,
      },
      error: null,
    }));

    const res = await cashfreeService.initiateCashfreePayment(
      "trial_weekly",
      { id: "user_123", email: "test@example.com", name: "Student" }
    );

    expect(res.success).toBe(true);
    expect(res.orderId).toBe("DPYQ_AUTOPAY_123");
    expect(Browser.open).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining("/checkout.html?subs_session_id=sub_sess_789&subscription_id=sub_123&order_id=DPYQ_AUTOPAY_123&autopay=1"),
      })
    );
  });

  test("prewarmCashfreeSdk pre-fetches SDK script without throwing error", () => {
    expect(() => {
      cashfreeService.prewarmCashfreeSdk("production");
    }).not.toThrow();
  });

  test("verifyCashfreeOrder triggers celebration and dispatches event upon success", async () => {
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");
    const res = await cashfreeService.verifyCashfreeOrder("DPYQ_TEST_123");

    expect(res.success).toBe(true);
    expect(res.isPremium).toBe(true);
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "disha_subscription_updated",
      })
    );
  });

  test("prewarmPaymentSession caches session and initiateCashfreePayment launches instantly", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    cashfreeService.clearPrewarmedSession();

    // 1. Prewarm session
    const prewarmed = await cashfreeService.prewarmPaymentSession("monthly", {
      id: "user_prewarm",
      email: "prewarm@example.com",
    });

    expect(prewarmed).not.toBeNull();
    expect(prewarmed?.orderId).toBe("DPYQ_TEST_123");
    expect(cashfreeService.getCachedPrewarmedSession("monthly")).not.toBeNull();

    // 2. Initiate checkout - should use cached session and open Browser immediately
    const res = await cashfreeService.initiateCashfreePayment("monthly");
    expect(res.success).toBe(true);
    expect(res.orderId).toBe("DPYQ_TEST_123");
    expect(Browser.open).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining("/checkout.html?session_id=session_test_456&order_id=DPYQ_TEST_123"),
      })
    );

    // Cache should be consumed
    expect(cashfreeService.getCachedPrewarmedSession("monthly")).toBeNull();
  });

  test("pending order recovery clears storage key upon successful verification", async () => {
    cashfreeService.savePendingOrder("DPYQ_PENDING_ORDER_001");
    expect(cashfreeService.getPendingOrder()).toBe("DPYQ_PENDING_ORDER_001");

    const rec = await cashfreeService.recoverPendingOrder();
    expect(rec.success).toBe(true);
    expect(cashfreeService.getPendingOrder()).toBeNull();
  });

  test("initiateCashfreePayment uses in-page Cashfree _modal on Web and verifies inline", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    cashfreeService.clearPrewarmedSession();

    const mockCheckout = vi.fn().mockResolvedValue({ paymentDetails: { paymentMessage: "Success" } });
    (window as any).Cashfree = vi.fn(() => ({
      checkout: mockCheckout,
      subscriptionsCheckout: vi.fn(),
    }));

    const res = await cashfreeService.initiateCashfreePayment(
      "monthly",
      { id: "user_web", email: "web@example.com", name: "Web Student" }
    );

    expect(res.success).toBe(true);
    expect(res.isPremium).toBe(true);
    expect(mockCheckout).toHaveBeenCalledWith({
      paymentSessionId: "session_test_456",
      redirectTarget: "_modal",
    });
    expect(Browser.open).not.toHaveBeenCalled();

    delete (window as any).Cashfree;
  });
});
