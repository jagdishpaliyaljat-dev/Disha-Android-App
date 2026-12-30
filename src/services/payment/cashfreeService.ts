import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from "../../lib/supabase";
import confetti from "canvas-confetti";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { captureSentryError } from "../../utils/sentryInit";

import {
  buildCashfreeReturnUrl,
  getAppOrigin,
  getCashfreeMode,
  getCheckoutBridgeUrl,
  getDirectCashfreeCheckoutUrl,
  getSubscriptionCheckoutBridgeUrl,
} from "../../config/paymentConfig";
import { 
  AdminPremiumPlan, 
  getActivePremiumPlans, 
  DEFAULT_PREMIUM_PLANS 
} from "./premiumConfigService";

export type PremiumPlan = AdminPremiumPlan;

/**
 * Returns currently active plans dynamically configured from Admin Panel / Supabase
 */
export function getPremiumPlansList(): PremiumPlan[] {
  // Never expose plans while the master VIP switch is OFF — the app is free.
  return getActivePremiumPlans();
}

export const PREMIUM_PLANS: PremiumPlan[] = getPremiumPlansList();

declare global {
  interface Window {
    Cashfree?: any;
  }
}

let cashfreeSdkPromise: Promise<any> | null = null;

/**
 * Dynamically loads the official Cashfree JS SDK V3.
 * Supports silent pre-warming so that checkout launches with zero latency.
 */
export async function loadCashfreeSdk(mode: "production" | "sandbox" = "production"): Promise<any> {
  if (typeof window === "undefined") return null;

  if (window.Cashfree) {
    return window.Cashfree({ mode });
  }

  if (cashfreeSdkPromise) {
    return cashfreeSdkPromise;
  }

  cashfreeSdkPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById("cashfree-js-sdk") as HTMLScriptElement | null;
    if (existing) {
      if (window.Cashfree) return resolve(window.Cashfree({ mode }));
      existing.addEventListener("load", () => {
        if (window.Cashfree) resolve(window.Cashfree({ mode }));
        else reject(new Error("Cashfree SDK object not found on window"));
      }, { once: true });
      existing.addEventListener("error", () => {
        cashfreeSdkPromise = null;
        reject(new Error("Failed to load Cashfree SDK script"));
      }, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = "cashfree-js-sdk";
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;

    script.onload = () => {
      if (window.Cashfree) {
        resolve(window.Cashfree({ mode }));
      } else {
        reject(new Error("Cashfree SDK object not found on window"));
      }
    };

    script.onerror = () => {
      cashfreeSdkPromise = null;
      reject(new Error("Failed to load Cashfree SDK script"));
    };

    document.head.appendChild(script);
  });

  return cashfreeSdkPromise;
}

/**
 * Pre-warm Cashfree SDK in advance (e.g. on modal open) so checkout opens instantaneously.
 */
export function prewarmCashfreeSdk(mode: "production" | "sandbox" = "production"): void {
  try {
    loadCashfreeSdk(mode).catch((err) => {
      console.warn("[Cashfree] Pre-warm failed, will load on checkout:", err);
    });
  } catch {}
}

/**
 * Directly submits an HTML form to Cashfree's official hosted checkout endpoint.
 * This directly posts to Cashfree's PG checkout endpoint without relying on external CDN scripts.
 */
export function openCashfreeHostedCheckout(paymentSessionId: string, mode: "production" | "sandbox" = "production"): void {
  if (typeof document === "undefined") return;

  const checkoutUrl = mode === "sandbox"
    ? "https://sandbox.cashfree.com/pg/view/sessions/checkout"
    : "https://api.cashfree.com/pg/view/sessions/checkout";

  // Remove existing form if any
  const oldForm = document.getElementById("cf-direct-checkout-form");
  if (oldForm) {
    oldForm.remove();
  }

  const form = document.createElement("form");
  form.id = "cf-direct-checkout-form";
  form.method = "POST";
  form.action = checkoutUrl;
  form.target = "_self";
  form.style.display = "none";

  const sessionInput = document.createElement("input");
  sessionInput.type = "hidden";
  sessionInput.name = "payment_session_id";
  sessionInput.value = paymentSessionId;
  form.appendChild(sessionInput);

  document.body.appendChild(form);
  form.submit();
}

function openWebCheckoutSafely(url: string): void {
  if (typeof window === "undefined" || !url) return;
  const popup = window.open(url, "_blank", "noopener");
  if (!popup || popup.closed) {
    window.location.href = url;
  }
}

const PROXY_PREF_KEY = "disha_prefer_payment_proxy";

function shouldPreferPaymentProxy(): boolean {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem(PROXY_PREF_KEY) === "1";
  } catch {
    return false;
  }
}

function markPreferPaymentProxy(): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(PROXY_PREF_KEY, "1");
    }
  } catch {}
}

async function postJsonResilient(
  url: string,
  headers: Record<string, string>,
  body: Record<string, any>
): Promise<{ status: number; data: any }> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.post({
      url,
      headers,
      data: body,
      connectTimeout: 8000,
      readTimeout: 15000,
    });
    let parsed = res.data;
    if (typeof res.data === "string") {
      try {
        parsed = JSON.parse(res.data);
      } catch {
        parsed = { error: res.data };
      }
    }
    return { status: res.status, data: parsed };
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const parsed = await res.json().catch(() => ({}));
  return { status: res.status, data: parsed };
}

async function invokePaymentEdgeFunction(
  fnName: string,
  body: Record<string, any>
): Promise<{ data: any; errorMsg: string | null }> {
  let token: string | undefined;
  try {
    const sessionData = await supabase?.auth?.getSession?.();
    token = sessionData?.data?.session?.access_token;
  } catch {}
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: SUPABASE_ANON_KEY,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const proxyUrl = `${getAppOrigin()}/api/payment-fn?fn=${encodeURIComponent(fnName)}`;

  // If direct *.supabase.co already failed DNS in this session, go straight to Vercel proxy (0ms wasted)
  if (shouldPreferPaymentProxy()) {
    try {
      const proxyRes = await postJsonResilient(proxyUrl, headers, body);
      if (proxyRes.status >= 200 && proxyRes.status < 300) {
        return { data: proxyRes.data, errorMsg: null };
      }
      return { data: null, errorMsg: proxyRes.data?.error || `Payment server error (${proxyRes.status})` };
    } catch (proxyErr: any) {
      return {
        data: null,
        errorMsg: proxyErr?.message || "Unable to reach payment server. Check your internet connection.",
      };
    }
  }

  const { data, error } = await supabase.functions.invoke(fnName, { body });
  if (!error) {
    return { data, errorMsg: null };
  }

  let errMsg = error.message || "Edge Function request failed";
  try {
    if ("context" in error && (error as any).context) {
      const bodyJson = await (error as any).context.json?.();
      if (bodyJson?.error) return { data: null, errorMsg: bodyJson.error };
    }
  } catch {}

  const isFetchFailure =
    error.name === "FunctionsFetchError" ||
    /failed to send a request|failed to fetch|networkerror|load failed/i.test(errMsg);

  if (!isFetchFailure) {
    return { data: null, errorMsg: errMsg };
  }

  // Remember that direct supabase.co failed on this network so next calls use proxy immediately
  markPreferPaymentProxy();

  // ISP DNS-safe fallback via our verified Vercel domain proxy (/api/payment-fn)
  try {
    const proxyRes = await postJsonResilient(proxyUrl, headers, body);
    if (proxyRes.status >= 200 && proxyRes.status < 300) {
      return { data: proxyRes.data, errorMsg: null };
    }
    return { data: null, errorMsg: proxyRes.data?.error || `Payment proxy error (${proxyRes.status})` };
  } catch (fallbackErr: any) {
    const fallbackMsg = String(fallbackErr?.message || fallbackErr || "");
    const isNetworkOrTimeout =
      (typeof navigator !== "undefined" && navigator.onLine === false) ||
      /timeout|timed?\s*out|failed to fetch|networkerror|load failed|unable to resolve host|connection|econnreset|abort/i.test(
        fallbackMsg
      );
    if (isNetworkOrTimeout) {
      console.warn("[Cashfree] Payment proxy network/timeout:", fnName, fallbackMsg);
      return {
        data: null,
        errorMsg: "Unable to reach payment server. Check your internet connection.",
      };
    }
    captureSentryError(fallbackErr, { flow: "cashfree_edge_function", fnName });
    return {
      data: null,
      errorMsg: fallbackMsg || "Unable to reach payment server. Check your internet connection.",
    };
  }
}

export async function openCashfreeCheckoutUrl(url: string): Promise<void> {
  if (!url) return;
  if (Capacitor.isNativePlatform()) {
    // Always use Browser plugin (Chrome Custom Tabs) on Android — never window.location.href
    // which opens inside the WebView with https://localhost/ origin that Cashfree rejects.
    try {
      await Browser.open({ url, toolbarColor: "#6D28D9" });
    } catch (err) {
      console.warn("[Cashfree] Browser.open failed, trying window.open _system:", err);
      if (typeof window !== "undefined") {
        window.open(url, "_system", "noopener,noreferrer");
      }
    }
  } else {
    openWebCheckoutSafely(url);
  }
}

const PENDING_ORDER_STORAGE_KEY = "disha_pending_order_id";

export function savePendingOrder(orderId: string): void {
  if (typeof window !== "undefined" && orderId) {
    try {
      localStorage.setItem(PENDING_ORDER_STORAGE_KEY, orderId);
    } catch {}
  }
}

export function clearPendingOrder(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(PENDING_ORDER_STORAGE_KEY);
    } catch {}
  }
}

export function getPendingOrder(): string | null {
  if (typeof window !== "undefined") {
    try {
      return localStorage.getItem(PENDING_ORDER_STORAGE_KEY);
    } catch {}
  }
  return null;
}

export async function recoverPendingOrder(): Promise<{ success: boolean; orderId?: string }> {
  const pendingId = getPendingOrder();
  if (!pendingId) return { success: false };

  try {
    const res = await verifyCashfreeOrder(pendingId);
    if (res.success || res.isPremium) {
      clearPendingOrder();
      return { success: true, orderId: pendingId };
    }
    const terminalStatuses = new Set(["FAILED", "CANCELLED", "USER_DROPPED", "EXPIRED", "REFUNDED"]);
    if (res.status && terminalStatuses.has(res.status.toUpperCase())) {
      clearPendingOrder();
    }
  } catch (e) {
    console.warn("[Cashfree] Failed to auto-recover pending order:", e);
  }
  return { success: false, orderId: pendingId };
}

export interface PrewarmedPaymentSession {
  planId: string;
  orderId: string;
  paymentSessionId?: string;
  subscriptionSessionId?: string;
  subscriptionId?: string;
  isAutoPay: boolean;
  environment?: string;
  bridgeUrl: string;
  createdAt: number;
  expiresAt: number;
}

const PREWARM_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes validity
const prewarmedSessionCache = new Map<string, PrewarmedPaymentSession>();
const inFlightPrewarmMap = new Map<string, Promise<PrewarmedPaymentSession | null>>();

function buildPrewarmKey(planId: string, userId?: string | null): string {
  return `${userId ? String(userId).trim() : "anon"}:${planId}`;
}

export function getCachedPrewarmedSession(planId: string, userId?: string | null): PrewarmedPaymentSession | null {
  const key = buildPrewarmKey(planId, userId);
  const cached = prewarmedSessionCache.get(key);
  if (!cached) return null;
  if (Date.now() > cached.expiresAt) {
    prewarmedSessionCache.delete(key);
    return null;
  }
  return cached;
}

export function clearPrewarmedSession(planId?: string, userId?: string | null): void {
  if (planId) {
    const key = buildPrewarmKey(planId, userId);
    prewarmedSessionCache.delete(key);
    inFlightPrewarmMap.delete(key);
    // Also clear any account-specific entries for this plan when userId is omitted
    if (!userId) {
      const suffix = `:${planId}`;
      for (const k of Array.from(prewarmedSessionCache.keys())) {
        if (k.endsWith(suffix)) prewarmedSessionCache.delete(k);
      }
      for (const k of Array.from(inFlightPrewarmMap.keys())) {
        if (k.endsWith(suffix)) inFlightPrewarmMap.delete(k);
      }
    }
  } else {
    prewarmedSessionCache.clear();
    inFlightPrewarmMap.clear();
  }
}

/**
 * Pre-warms an order session for the given plan in the background.
 * When the student taps the CTA button, the payment window opens in 0ms!
 */
export async function prewarmPaymentSession(
  planId: string,
  userProfile?: { id?: string; email?: string; name?: string; phone?: string } | null
): Promise<PrewarmedPaymentSession | null> {
  if (!planId) return null;
  const cacheKey = buildPrewarmKey(planId, userProfile?.id);

  // 1. If already validly cached, return immediately
  const existing = getCachedPrewarmedSession(planId, userProfile?.id);
  if (existing) {
    return existing;
  }

  // 2. If a background request is already in-flight for this user+plan, await the same promise
  const inFlight = inFlightPrewarmMap.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  // Also pre-warm the Cashfree JS SDK in parallel
  prewarmCashfreeSdk(getCashfreeMode());

  const prewarmPromise = (async (): Promise<PrewarmedPaymentSession | null> => {
    try {
      const returnUrl = buildCashfreeReturnUrl(Capacitor.isNativePlatform());
      const { data: orderData, errorMsg: orderErrMsg } = await invokePaymentEdgeFunction("create-cashfree-order", {
        planId,
        returnUrl,
      });

      if (orderErrMsg || !orderData?.success) {
        console.warn("[Cashfree Prewarm] Order creation failed:", orderData?.error || orderErrMsg);
        return null;
      }

      const isAutoPay = orderData.isAutoPay === true;
      const paymentSessionId = String(orderData.paymentSessionId || "");
      const subscriptionSessionId = String(orderData.subscriptionSessionId || "");
      const subscriptionId = String(orderData.subscriptionId || "");
      const orderId = String(orderData.orderId || "");
      const mode = getCashfreeMode(orderData.environment);

      if (!orderId || (isAutoPay ? (!subscriptionSessionId || !subscriptionId) : !paymentSessionId)) {
        return null;
      }

      const bridgeUrl = isAutoPay
        ? getSubscriptionCheckoutBridgeUrl(subscriptionSessionId, subscriptionId, orderId, mode)
        : getCheckoutBridgeUrl(paymentSessionId, orderId, mode);

      const session: PrewarmedPaymentSession = {
        planId,
        orderId,
        paymentSessionId: isAutoPay ? undefined : paymentSessionId,
        subscriptionSessionId: isAutoPay ? subscriptionSessionId : undefined,
        subscriptionId: isAutoPay ? subscriptionId : undefined,
        isAutoPay,
        environment: orderData.environment,
        bridgeUrl,
        createdAt: Date.now(),
        expiresAt: Date.now() + PREWARM_EXPIRY_MS,
      };

      prewarmedSessionCache.set(cacheKey, session);
      return session;
    } catch (err) {
      console.warn("[Cashfree Prewarm] Exception during background order creation:", err);
      return null;
    } finally {
      inFlightPrewarmMap.delete(cacheKey);
    }
  })();

  inFlightPrewarmMap.set(cacheKey, prewarmPromise);
  return prewarmPromise;
}

async function launchPlatformCheckout(params: {
  orderId: string;
  paymentSessionId?: string;
  subscriptionSessionId?: string;
  subscriptionId?: string;
  isAutoPay: boolean;
  mode: "production" | "sandbox";
  bridgeUrl: string;
  onStatusUpdate?: (status: "creating_order" | "ready_to_pay" | "verifying" | "success" | "failed", msg?: string) => void;
}): Promise<{
  success: boolean;
  orderId: string;
  subscriptionId?: string;
  isAutoPay: boolean;
  isPremium?: boolean;
  checkoutUrl: string;
  error?: string;
}> {
  const {
    orderId,
    paymentSessionId,
    subscriptionSessionId,
    subscriptionId,
    isAutoPay,
    mode,
    bridgeUrl,
    onStatusUpdate,
  } = params;

  if (Capacitor.isNativePlatform()) {
    try {
      await Browser.open({ url: bridgeUrl, toolbarColor: "#6D28D9" });
      return { success: true, orderId, subscriptionId, isAutoPay, checkoutUrl: bridgeUrl };
    } catch (openErr: any) {
      console.warn("[Cashfree] Browser.open failed, trying _system fallback:", openErr);
      if (typeof window !== "undefined") {
        window.open(bridgeUrl, "_system", "noopener,noreferrer");
      }
      return { success: true, orderId, subscriptionId, isAutoPay, checkoutUrl: bridgeUrl };
    }
  }

  // Web: prefer Cashfree JS SDK _modal for zero popup-blocker & zero page-reload experience
  try {
    const cashfree = await loadCashfreeSdk(mode).catch(() => null);
    if (cashfree) {
      if (isAutoPay && subscriptionSessionId && typeof cashfree.subscriptionsCheckout === "function") {
        const result = await cashfree.subscriptionsCheckout({
          subsSessionId: subscriptionSessionId,
          redirectTarget: "_modal",
        });
        if (result?.error) {
          return {
            success: false,
            orderId,
            subscriptionId,
            isAutoPay,
            checkoutUrl: bridgeUrl,
            error: result.error.message || "AutoPay चेकआउट पूरा नहीं हो सका।",
          };
        }
        if (subscriptionId) {
          onStatusUpdate?.("verifying", "AutoPay मैंडेट की पुष्टि की जा रही है...");
          const verified = await verifyCashfreeSubscription(subscriptionId);
          if (verified.success || verified.isPremium) {
            clearPendingOrder();
            return { success: true, orderId, subscriptionId, isAutoPay, isPremium: true, checkoutUrl: bridgeUrl };
          }
          return {
            success: false,
            orderId,
            subscriptionId,
            isAutoPay,
            checkoutUrl: bridgeUrl,
            error: verified.error || "AutoPay मैंडेट की पुष्टि अभी नहीं हुई है।",
          };
        }
        return { success: false, orderId, subscriptionId, isAutoPay, checkoutUrl: bridgeUrl, error: "AutoPay मैंडेट की पुष्टि अभी नहीं हुई है।" };
      }

      if (!isAutoPay && paymentSessionId && typeof cashfree.checkout === "function") {
        const result = await cashfree.checkout({
          paymentSessionId,
          redirectTarget: "_modal",
        });
        if (result?.error) {
          return {
            success: false,
            orderId,
            subscriptionId,
            isAutoPay,
            checkoutUrl: bridgeUrl,
            error: result.error.message || "पेमेंट पूरा नहीं हो सका।",
          };
        }
        onStatusUpdate?.("verifying", "भुगतान की पुष्टि की जा रही है...");
        const verified = await verifyCashfreeOrder(orderId);
        if (verified.success || verified.isPremium) {
          clearPendingOrder();
          return { success: true, orderId, subscriptionId, isAutoPay, isPremium: true, checkoutUrl: bridgeUrl };
        }
        return {
          success: false,
          orderId,
          subscriptionId,
          isAutoPay,
          checkoutUrl: bridgeUrl,
          error: verified.error || "पेमेंट की पुष्टि अभी नहीं हुई है।",
        };
      }
    }
  } catch (webSdkErr) {
    console.warn("[Cashfree] Web _modal checkout failed, falling back to hosted redirect:", webSdkErr);
  }

  // Fallback on Web if SDK script is blocked: same-tab redirect (never popup-blocked)
  if (!isAutoPay && paymentSessionId) {
    openCashfreeHostedCheckout(paymentSessionId, mode);
  } else if (typeof window !== "undefined") {
    window.location.assign(bridgeUrl);
  }
  return { success: true, orderId, subscriptionId, isAutoPay, checkoutUrl: bridgeUrl };
}

/**
 * Initiates complete Cashfree checkout flow:
 * 1. Checks for a pre-warmed order session (instant launch in 0ms)
 * 2. Falls back to sequential Edge function creation if not pre-warmed
 * 3. Launches Cashfree in-app checkout via Chrome Custom Tabs on Android or _modal on Web
 * 4. Automatic verification handles activation without manual verify button
 */
export async function initiateCashfreePayment(
  planId: string,
  userProfile?: { id?: string; email?: string; name?: string; phone?: string } | null,
  onStatusUpdate?: (status: "creating_order" | "ready_to_pay" | "verifying" | "success" | "failed", msg?: string) => void,
  couponCode?: string
): Promise<{
  success: boolean;
  orderId?: string;
  subscriptionId?: string;
  isAutoPay?: boolean;
  isPremium?: boolean;
  checkoutUrl?: string;
  message?: string;
  error?: string;
}> {
  try {
    // 0. Check for valid user-scoped prewarmed session or an in-flight background creation (only if no coupon)
    const prewarmKey = buildPrewarmKey(planId, userProfile?.id);
    let prewarmed = !couponCode ? getCachedPrewarmedSession(planId, userProfile?.id) : null;
    if (!couponCode && !prewarmed && inFlightPrewarmMap.has(prewarmKey)) {
      onStatusUpdate?.("creating_order", "ऑर्डर तैयार किया जा रहा है...");
      try {
        prewarmed = await inFlightPrewarmMap.get(prewarmKey)!;
      } catch {}
    }

    if (prewarmed) {
      // Consume the session from cache so subsequent retries create a fresh session
      prewarmedSessionCache.delete(prewarmKey);

      const { orderId, paymentSessionId, subscriptionSessionId, subscriptionId, isAutoPay, bridgeUrl } = prewarmed;
      savePendingOrder(orderId);

      onStatusUpdate?.(
        "ready_to_pay",
        isAutoPay
          ? "₹1 ट्रायल के लिए UPI AutoPay मैंडेट शुरू किया जा रहा है..."
          : "सुरक्षित पेमेंट विंडो खोली जा रही है..."
      );

      return await launchPlatformCheckout({
        orderId,
        paymentSessionId,
        subscriptionSessionId,
        subscriptionId,
        isAutoPay,
        mode: getCashfreeMode(prewarmed.environment),
        bridgeUrl,
        onStatusUpdate,
      });
    }

    onStatusUpdate?.("creating_order", "ऑर्डर तैयार किया जा रहा है...");

    // 1. Call create-cashfree-order Edge function.
    const returnUrl = buildCashfreeReturnUrl(Capacitor.isNativePlatform());

    const { data: orderData, errorMsg: orderErrMsg } = await invokePaymentEdgeFunction("create-cashfree-order", {
      planId,
      returnUrl,
      couponCode: couponCode || undefined,
    });

    if (orderErrMsg || !orderData?.success) {
      const errMsg = orderData?.error || orderErrMsg || "Could not create payment order. Please try again.";
      onStatusUpdate?.("failed", errMsg);
      return { success: false, error: errMsg };
    }

    // Handle 100% discount coupon server-side activation (₹0 payable)
    if (orderData.freeActivation === true && orderData.isPremium === true) {
      onStatusUpdate?.("verifying", "100% कूपन सत्यापित! VIP पास सक्रिय हो रहा है...");
      clearPendingOrder();
      triggerSuccessCelebration();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha_subscription_updated", { detail: { isPremium: true, planId } }));
      }
      return {
        success: true,
        orderId: String(orderData.orderId || ""),
        isPremium: true,
        message: "100% कूपन द्वारा VIP पास सक्रिय हो गया!",
      };
    }

    const isAutoPay = orderData.isAutoPay === true;
    const paymentSessionId = String(orderData.paymentSessionId || "");
    const subscriptionSessionId = String(orderData.subscriptionSessionId || "");
    const subscriptionId = String(orderData.subscriptionId || "");
    const orderId = String(orderData.orderId || "");
    const mode = getCashfreeMode(orderData.environment);

    if (!orderId || (isAutoPay ? (!subscriptionSessionId || !subscriptionId) : !paymentSessionId)) {
      const errMsg = "पेमेंट सेशन तैयार नहीं हो सका। कृपया दोबारा प्रयास करें।";
      onStatusUpdate?.("failed", errMsg);
      return { success: false, error: errMsg };
    }

    // Save pending order for app resume / restart recovery
    savePendingOrder(orderId);

    onStatusUpdate?.(
      "ready_to_pay",
      isAutoPay
        ? "₹1 ट्रायल के लिए UPI AutoPay मैंडेट शुरू किया जा रहा है..."
        : "सुरक्षित पेमेंट विंडो खोली जा रही है..."
    );

    const bridgeUrl = isAutoPay
      ? getSubscriptionCheckoutBridgeUrl(subscriptionSessionId, subscriptionId, orderId, mode)
      : getCheckoutBridgeUrl(paymentSessionId, orderId, mode);

    return await launchPlatformCheckout({
      orderId,
      paymentSessionId,
      subscriptionSessionId,
      subscriptionId,
      isAutoPay,
      mode,
      bridgeUrl,
      onStatusUpdate,
    });
  } catch (err: any) {
    console.error("[Cashfree] Payment initiation error:", err);
    captureSentryError(err, { flow: "cashfree_payment_initiation", planId });
    onStatusUpdate?.("failed", err.message || "कुछ गड़बड़ हुई");
    return { success: false, error: err.message };
  }
}

const inFlightVerifyOrderMap = new Map<string, Promise<{ success: boolean; isPremium?: boolean; planId?: string; status?: string; error?: string }>>();

/**
 * Verifies a completed Cashfree order and activates VIP subscription
 */
export async function verifyCashfreeOrder(
  orderId: string
): Promise<{ success: boolean; isPremium?: boolean; planId?: string; status?: string; error?: string }> {
  if (!orderId) return { success: false, error: "Order ID missing" };
  const existing = inFlightVerifyOrderMap.get(orderId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const { data: verifyData, errorMsg: verifyErrMsg } = await invokePaymentEdgeFunction("verify-cashfree-order", {
        orderId,
      });

      if (verifyErrMsg) {
        return { success: false, error: verifyErrMsg };
      }

      if (verifyData?.success || verifyData?.isPremium) {
        triggerSuccessCelebration();
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("disha_subscription_updated", {
              detail: { isPremium: true, orderId, planId: verifyData.planId },
            })
          );
        }
        return { success: true, isPremium: true, planId: verifyData.planId };
      }

      const gwStatus = String(verifyData?.status || "").toUpperCase();
      return {
        success: false,
        status: gwStatus || undefined,
        error: gwStatus && gwStatus !== "ACTIVE"
          ? `Payment status: ${gwStatus}. If money was deducted, retry in 1 minute.`
          : "Payment is still pending or incomplete.",
      };
    } catch (err: any) {
      console.error("[Cashfree] Verification exception:", err);
      return { success: false, error: err.message };
    } finally {
      inFlightVerifyOrderMap.delete(orderId);
    }
  })();

  inFlightVerifyOrderMap.set(orderId, task);
  return task;
}

const recentPaymentCallbacks = new Map<string, number>();

/**
 * Coordinates multiple native `appUrlOpen` / `appStateChange` listeners so a
 * single `payment-callback` deep link is processed once within a short window.
 */
export function shouldProcessPaymentCallback(callbackKey: string, windowMs: number = 4000): boolean {
  const key = (callbackKey || "").trim();
  if (!key) return false;
  const now = Date.now();
  const prev = recentPaymentCallbacks.get(key) || 0;
  if (now - prev < windowMs) {
    return false;
  }
  recentPaymentCallbacks.set(key, now);
  if (recentPaymentCallbacks.size > 50) {
    for (const [k, ts] of recentPaymentCallbacks.entries()) {
      if (now - ts > windowMs * 2) recentPaymentCallbacks.delete(k);
    }
  }
  return true;
}

type SubscriptionAction = "verify" | "status" | "cancel";

/**
 * Single server-side entry point for mandate state. All actions require the
 * signed-in user to own the subscription (enforced by the Edge Function).
 */
async function callCashfreeSubscription<T = any>(
  action: SubscriptionAction,
  subscriptionId: string
): Promise<{ success: boolean; data?: T; error?: string }> {
  try {
    const { data, errorMsg } = await invokePaymentEdgeFunction("cashfree-subscription", {
      action,
      subscriptionId,
    });
    if (errorMsg) {
      return { success: false, error: errorMsg };
    }
    if (data?.error) return { success: false, error: data.error };
    return { success: true, data: data as T };
  } catch (err: any) {
    captureSentryError(err, { flow: "cashfree_subscription_action", action });
    return { success: false, error: err?.message || "AutoPay request failed" };
  }
}

const inFlightVerifySubMap = new Map<
  string,
  Promise<{
    success: boolean;
    isPremium?: boolean;
    subscriptionId?: string;
    orderId?: string;
    error?: string;
  }>
>();

/**
 * Fallback activation after the AutoPay return redirect. The webhook is the
 * primary path; this only re-fetches the mandate from Cashfree and activates
 * the 7-day trial if Cashfree already authorised it.
 */
export async function verifyCashfreeSubscription(
  subscriptionId: string
): Promise<{
  success: boolean;
  isPremium?: boolean;
  subscriptionId?: string;
  orderId?: string;
  error?: string;
}> {
  if (!subscriptionId || !/^[A-Za-z0-9_.-]{4,120}$/.test(subscriptionId)) {
    return { success: false, error: "अमान्य सब्सक्रिप्शन आईडी" };
  }
  const existing = inFlightVerifySubMap.get(subscriptionId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const res = await callCashfreeSubscription<any>("verify", subscriptionId);
      if (!res.success || !res.data?.success) {
        return {
          success: false,
          error: res.error || res.data?.message || "AutoPay मैंडेट अभी सक्रिय नहीं हुआ है",
        };
      }

      triggerSuccessCelebration();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("disha_subscription_updated", {
            detail: {
              isPremium: true,
              isAutoPay: true,
              subscriptionId,
              orderId: res.data.orderId,
            },
          })
        );
      }
      return {
        success: true,
        isPremium: true,
        subscriptionId,
        orderId: res.data.orderId,
      };
    } finally {
      inFlightVerifySubMap.delete(subscriptionId);
    }
  })();

  inFlightVerifySubMap.set(subscriptionId, task);
  return task;
}

export interface CashfreeSubscriptionStatus {
  subscriptionId: string;
  gatewayStatus: string | null;
  authorizationStatus: string | null;
  recurringAmount: number;
  nextChargeAt: string | null;
  cancelledAt: string | null;
  /** Fresh session id — subscription sessions expire in about 2 hours. */
  subscriptionSessionId: string | null;
  isAuthorised: boolean;
}

export async function getCashfreeSubscriptionStatus(
  subscriptionId: string
): Promise<{ success: boolean; status?: CashfreeSubscriptionStatus; error?: string }> {
  if (!subscriptionId || !/^[A-Za-z0-9_.-]{4,120}$/.test(subscriptionId)) {
    return { success: false, error: "अमान्य सब्सक्रिप्शन आईडी" };
  }
  const res = await callCashfreeSubscription<CashfreeSubscriptionStatus>("status", subscriptionId);
  if (!res.success || !res.data) {
    return { success: false, error: res.error || "सब्सक्रिप्शन स्थिति नहीं मिली" };
  }
  return { success: true, status: res.data as CashfreeSubscriptionStatus };
}

/**
 * Cancel future debits. Already-paid VIP time is NOT revoked.
 */
export async function cancelCashfreeSubscription(
  subscriptionId: string
): Promise<{ success: boolean; alreadyCancelled?: boolean; status?: string; error?: string }> {
  if (!subscriptionId || !/^[A-Za-z0-9_.-]{4,120}$/.test(subscriptionId)) {
    return { success: false, error: "अमान्य सब्सक्रिप्शन आईडी" };
  }
  const res = await callCashfreeSubscription<any>("cancel", subscriptionId);
  if (!res.success || !res.data?.success) {
    return { success: false, error: res.error || "AutoPay रद्द नहीं हो सका" };
  }
  return {
    success: true,
    alreadyCancelled: Boolean(res.data.alreadyCancelled),
    status: res.data.status,
  };
}

/**
 * Reopen the mandate checkout when the original session has expired.
 */
export async function resumeCashfreeSubscriptionCheckout(
  subscriptionId: string,
  orderId?: string
): Promise<{ success: boolean; error?: string }> {
  const statusRes = await getCashfreeSubscriptionStatus(subscriptionId);
  const sessionId = statusRes.status?.subscriptionSessionId;
  if (!sessionId) {
    return {
      success: false,
      error: statusRes.error || "चेकआउट सेशन समाप्त हो गया। कृपया दोबारा प्रयास करें।",
    };
  }

  const mode = getCashfreeMode();
  const bridgeUrl = getSubscriptionCheckoutBridgeUrl(
    sessionId,
    subscriptionId,
    orderId || subscriptionId,
    mode
  );

  // On Android/iOS native, always open hosted checkout in Chrome Custom Tabs / Browser
  // (never inside the WebView at https://localhost, where Cashfree rejects the origin).
  if (Capacitor.isNativePlatform()) {
    try {
      await Browser.open({ url: bridgeUrl, windowName: "_blank", presentationStyle: "popover" });
      return { success: true };
    } catch (err: any) {
      if (typeof window !== "undefined") {
        const opened = window.open(bridgeUrl, "_system", "noopener,noreferrer");
        return { success: Boolean(opened), error: opened ? undefined : err?.message || "AutoPay खोला नहीं जा सका" };
      }
      return { success: false, error: err?.message || "AutoPay खोला नहीं जा सका" };
    }
  }

  try {
    const cashfree = await loadCashfreeSdk(mode).catch(() => null);
    if (cashfree && typeof cashfree.subscriptionsCheckout === "function") {
      const result = await cashfree.subscriptionsCheckout({ subsSessionId: sessionId, redirectTarget: "_modal" });
      if (result?.error) {
        return { success: false, error: result.error.message || "AutoPay चेकआउट पूरा नहीं हो सका।" };
      }
      const verified = await verifyCashfreeSubscription(subscriptionId);
      if (verified.success || verified.isPremium) {
        clearPendingOrder();
        return { success: true };
      }
      return { success: false, error: verified.error || "AutoPay मैंडेट की पुष्टि अभी नहीं हुई है।" };
    }
  } catch (err: any) {
    console.warn("[Cashfree] In-app resume subscription checkout failed:", err);
  }

  if (typeof window !== "undefined") {
    window.location.assign(bridgeUrl);
    return { success: true };
  }
  return { success: false, error: "AutoPay checkout could not be opened." };
}

/**
 * Triggers joyful celebration confetti on successful subscription.
 */
export function triggerSuccessCelebration() {
  try {
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#6D28D9", "#B497FF", "#F59E0B", "#10B981", "#FFFFFF"],
    });
  } catch {}
}
