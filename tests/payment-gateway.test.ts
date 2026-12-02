/**
 * Payment gateway regression suite.
 *
 * Two layers:
 *  1. Behavioural tests for the shared, pure config helpers and plan defaults.
 *  2. Source contract tests for the Deno Edge Functions (they cannot be run
 *     under Vitest, so their security invariants are asserted against source).
 *
 * These guard the findings from docs/PAYMENT_GATEWAY_AUDIT_REPORT.md:
 * PG-01 (AutoPay fallback must stay deployed), PG-05 (₹10 monthly),
 * PG-02/08 (secret + admin allow-list hygiene), and gateway re-verification.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_PUBLIC_APP_URL,
  buildCashfreeReturnUrl,
  getAppOrigin,
  getCashfreeMode,
  getCheckoutBridgeUrl,
  getConfiguredCashfreeEnv,
  getSubscriptionCheckoutBridgeUrl,
  normalizePublicHttpsOrigin,
} from "../src/config/paymentConfig";
import { DEFAULT_PREMIUM_PLANS } from "../src/services/payment/premiumConfigService";

const functionSource = (slug: string) =>
  readFileSync(
    fileURLToPath(new URL(`../supabase/functions/${slug}/index.ts`, import.meta.url)),
    "utf8"
  );
const migrationSource = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../supabase/migrations/${name}`, import.meta.url)), "utf8");

describe("payment config — public HTTPS origin rules", () => {
  it("accepts a bare domain and normalizes it to an HTTPS origin", () => {
    expect(normalizePublicHttpsOrigin("disha2020.in")).toBe("https://disha2020.in");
    expect(normalizePublicHttpsOrigin("https://disha-2020.vercel.app/path?q=1")).toBe(
      "https://disha-2020.vercel.app"
    );
  });

  it.each([
    undefined,
    null,
    "",
    "   ",
    "http://disha2020.in",
    "ftp://disha2020.in",
    "not a url !",
  ])("rejects unusable origin %p", (raw) => {
    expect(normalizePublicHttpsOrigin(raw)).toBe("");
  });

  it.each([
    "https://localhost",
    "http://127.0.0.1:5173",
    "https://127.10.0.2",
    "https://foo.localhost",
    "https://[::1]",
  ])("never returns a localhost/loopback origin: %s", (raw) => {
    expect(normalizePublicHttpsOrigin(raw)).toBe("");
  });

  it("falls back to the registered public domain", () => {
    expect(getAppOrigin()).toBeTruthy();
    expect(DEFAULT_PUBLIC_APP_URL).toBe("https://dishapyq.online");
  });
});

describe("payment config — Cashfree mode and return URLs", () => {
  it("maps server environment values to SDK modes", () => {
    expect(getCashfreeMode("PRODUCTION")).toBe("production");
    expect(getCashfreeMode("SANDBOX")).toBe("sandbox");
    expect(getCashfreeMode("TEST")).toBe("sandbox");
    expect(getCashfreeMode("DEV")).toBe("sandbox");
    expect(getCashfreeMode(null)).toBe(
      getConfiguredCashfreeEnv().toUpperCase() === "PRODUCTION" ? "production" : "sandbox"
    );
  });

  it("keeps the literal {order_id} placeholder for the server to fill", () => {
    const url = buildCashfreeReturnUrl();
    expect(url).toContain("{order_id}");
    expect(url).toMatch(/^https:\/\//);
    expect(url).not.toMatch(/localhost|127\./);
  });

  it("builds a hosted-checkout bridge URL with all required params", () => {
    const url = new URL(getCheckoutBridgeUrl("sess_1", "DPYQ_1", "production"));
    expect(url.pathname).toBe("/checkout.html");
    expect(url.searchParams.get("session_id")).toBe("sess_1");
    expect(url.searchParams.get("order_id")).toBe("DPYQ_1");
    expect(url.searchParams.get("mode")).toBe("production");
    expect(url.searchParams.has("subs_session_id")).toBe(false);
  });

  it("uses the subscription session and marks AutoPay bridge URLs", () => {
    const url = new URL(
      getSubscriptionCheckoutBridgeUrl("subsess_1", "sub_1", "DPYQ_1", "sandbox")
    );
    expect(url.pathname).toBe("/checkout.html");
    expect(url.searchParams.get("subs_session_id")).toBe("subsess_1");
    expect(url.searchParams.get("subscription_id")).toBe("sub_1");
    expect(url.searchParams.get("order_id")).toBe("DPYQ_1");
    expect(url.searchParams.get("autopay")).toBe("1");
    expect(url.searchParams.get("mode")).toBe("sandbox");
    expect(url.searchParams.has("session_id")).toBe(false);
  });
});

describe("plan defaults — ₹10 monthly decision", () => {
  const byId = (id: string) => DEFAULT_PREMIUM_PLANS.find((p) => p.id === id);

  it("charges ₹10 for the monthly plan (not the old ₹49)", () => {
    expect(byId("monthly")?.amount).toBe(10);
    expect(byId("monthly")?.originalAmount).toBe(10);
  });

  it("keeps the trial at ₹1 and other tiers unchanged", () => {
    expect(byId("trial_weekly")?.amount).toBe(1);
    expect(byId("yearly")?.amount).toBe(149);
    expect(byId("lifetime")?.amount).toBe(249);
  });

  it("marks the trial as AutoPay and leaves monthly as a one-time plan", () => {
    expect(byId("trial_weekly")?.isAutoPay).toBe(true);
    expect(byId("trial_weekly")?.durationDays).toBe(7);
    expect(byId("monthly")?.isAutoPay).not.toBe(true);
  });
});

describe("Edge Function contract — create-cashfree-order", () => {
  const src = functionSource("create-cashfree-order");

  it("serves the ₹10 monthly amount from a server-side whitelist", () => {
    expect(src).toMatch(/monthly:\s*\{\s*name:\s*"1 Month Pass",\s*amount:\s*10\.00/);
    expect(src).toContain('trial_weekly: { trialDays: 7, recurringPlanId: "monthly" }');
  });

  it("rejects unknown plans instead of silently mapping them", () => {
    expect(src).toContain("Invalid subscription plan");
    expect(src).toContain("hasOwnProperty.call(AUTOPAY_PLANS, planId)");
  });

  it("never accepts an amount or user_id from the client body", () => {
    expect(src).not.toMatch(/body\.amount|body\?\.amount|requestBody\.amount/);
    expect(src).toMatch(/auth\.getUser\(token\)/);
  });

  it("validates the JWT before creating an order", () => {
    expect(src).toContain("Please sign in before making a payment.");
    expect(src).toMatch(/Bearer|split\(" "\)\[1\]/);
  });

  it("keeps localhost out of return URLs sent to Cashfree", () => {
    expect(src).toContain("function safeReturnUrl");
    expect(src).toContain("if (!allowed.includes(url.origin)) return fallback;");
    expect(src).toContain('FALLBACK_RETURN_ORIGIN = "https://dishapyq.online"');
  });

  it("retains the inactive-AutoPay-profile fallback (PG-01)", () => {
    expect(src).toContain("isProfileInactive");
    expect(src).toContain("Falling back to one-time PG order");
    expect(src).toContain("x-idempotency-key");
  });
});

describe("Edge Function contract — cashfree-webhook", () => {
  const src = functionSource("cashfree-webhook");

  it("verifies HMAC over timestamp + RAW body with a constant-time compare", () => {
    expect(src).toContain("HMAC");
    expect(src).toContain("SHA-256");
    expect(src).toContain("timestamp + rawBody");
    expect(src).toContain("function constantTimeEquals");
  });

  it("rejects stale webhook timestamps within a 5 minute window", () => {
    expect(src).toContain("function isFreshTimestamp");
    expect(src).toContain("5 * 60 * 1000");
    expect(src).toContain("Stale webhook timestamp");
    expect(src).toContain("Invalid webhook signature");
  });

  it("re-verifies the payment with the gateway before granting VIP", () => {
    expect(src).toContain("Payment not confirmed by gateway");
    expect(src).toContain("Amount mismatch");
    expect(src).toContain("activate_user_subscription");
    expect(src).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("Edge Function contract — verification and admin APIs", () => {
  it("verify-cashfree-order checks ownership and re-queries the gateway", () => {
    const src = functionSource("verify-cashfree-order");
    expect(src).toContain("This order belongs to another account.");
    expect(src).toContain("Order not found");
    expect(src).toContain("Payment amount does not match");
    expect(src).toMatch(/auth\.getUser\(token\)/);
  });

  it("cashfree-subscription checks ownership before any status/verify action", () => {
    const src = functionSource("cashfree-subscription");
    expect(src).toMatch(/auth\.getUser\(token\)/);
    expect(src).toContain("Invalid subscription id.");
    expect(src).toContain("subscriptions/");
  });

  it("admin-manage-orders loads admins from app_settings, not only hardcoded emails", () => {
    const src = functionSource("admin-manage-orders");
    expect(src).toContain("Administrator access required");
    expect(src).toContain('.eq("key", "admin_emails")');
    expect(src).toContain("FALLBACK_ADMIN_EMAILS");
  });
});

describe("SQL security contract", () => {
  it("does not grant the activation RPC to anon/authenticated", () => {
    const sql = migrationSource("20261122_payment_security_hardening.sql");
    expect(sql).toMatch(/revoke\s+all\s+on\s+function\s+public\.activate_user_subscription/i);
    expect(sql.toLowerCase()).not.toMatch(/grant[^\n]*activate_user_subscription[^\n]*to\s+(anon|authenticated)/);
  });

  it("deduplicates recurring charges by gateway payment id", () => {
    const sql = migrationSource("20261127_cashfree_autopay.sql");
    expect(sql).toContain("cf_payment_id");
    expect(sql).toMatch(/unique/i);
  });

  it("seeds the configurable admin email allow-list", () => {
    const sql = migrationSource("20261129_configurable_admin_emails.sql");
    expect(sql).toContain("'admin_emails'");
    expect(sql).toContain("ON CONFLICT (key) DO NOTHING");
  });
});
