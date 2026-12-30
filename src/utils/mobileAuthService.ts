import { App as CapacitorApp, URLOpenListenerEvent } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { safeDecodeURIComponent } from './routeNavigation';

export const NATIVE_CUSTOM_SCHEME = 'com.rajexam.prep://auth-callback';
export const NATIVE_FALLBACK_SCHEME = 'disha2020://auth-callback';
export const PRODUCTION_WEB_ORIGIN = 'https://dishapyq.online';
export const WEB_AUTH_CALLBACK_URL = `${PRODUCTION_WEB_ORIGIN}/auth-callback`;

/**
 * Check if the application is running inside a native Capacitor shell (Android / iOS)
 */
export const isNativePlatform = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean((window as any).Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
};

/**
 * Check if the current browser is running on a mobile device (Android / iOS)
 */
export const isMobileBrowser = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
};

/**
 * Get the appropriate OAuth Redirect URL depending on the platform
 */
export const getOAuthRedirectUrl = (): string => {
  if (isNativePlatform()) {
    return WEB_AUTH_CALLBACK_URL;
  }
  if (typeof window !== 'undefined' && window.location.origin && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return PRODUCTION_WEB_ORIGIN;
};

/**
 * Parse tokens from URL hash or query params
 */
export const parseAuthTokensFromUrl = (url: string): {
  accessToken: string | null;
  refreshToken: string | null;
  code: string | null;
  errorDescription: string | null;
} => {
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  let code: string | null = null;
  let errorDescription: string | null = null;

  try {
    // 1. Check Hash Fragment (#access_token=...&refresh_token=...)
    const hashIndex = url.indexOf('#');
    if (hashIndex !== -1) {
      const hashParams = new URLSearchParams(url.substring(hashIndex + 1));
      accessToken = hashParams.get('access_token');
      refreshToken = hashParams.get('refresh_token');
      errorDescription = hashParams.get('error_description');
    }

    // 2. Check Query Params (?code=... or ?access_token=...)
    const queryIndex = url.indexOf('?');
    if (queryIndex !== -1) {
      const queryString = hashIndex !== -1 && hashIndex > queryIndex
        ? url.substring(queryIndex + 1, hashIndex)
        : url.substring(queryIndex + 1);
      const queryParams = new URLSearchParams(queryString);

      if (!accessToken) accessToken = queryParams.get('access_token');
      if (!refreshToken) refreshToken = queryParams.get('refresh_token');
      if (!code) code = queryParams.get('code');
      if (!errorDescription) errorDescription = queryParams.get('error_description');
    }
  } catch (err) {
    console.warn('[MobileAuth] Error parsing URL auth tokens:', err);
  }

  return { accessToken, refreshToken, code, errorDescription };
};

let activeExchangePromise: Promise<boolean> | null = null;
let lastHandledAuthKey = '';
let lastHandledSession: any = null;
let lastHandledError: string | null = null;

/**
 * Handle incoming OAuth callback URL and set Supabase session
 */
export const handleIncomingAuthUrl = async (
  rawUrl: string,
  onSessionEstablished?: (session: any) => void,
  onError?: (message: string) => void
): Promise<boolean> => {
  if (!rawUrl || !isSupabaseConfigured() || !supabase) {
    return false;
  }

  const parsedPreview = parseAuthTokensFromUrl(rawUrl);
  const authDedupKey =
    parsedPreview.accessToken ||
    parsedPreview.code ||
    parsedPreview.errorDescription ||
    rawUrl;

  // Deduplicate concurrent triggers for the same auth payload across listeners or scheme retries,
  // while still delivering the resolved session or error to the secondary listener.
  if (authDedupKey === lastHandledAuthKey && activeExchangePromise) {
    const ok = await activeExchangePromise;
    if (ok && lastHandledSession) {
      onSessionEstablished?.(lastHandledSession);
    } else if (!ok && lastHandledError) {
      onError?.(lastHandledError);
    }
    return ok;
  }

  lastHandledAuthKey = authDedupKey;
  lastHandledSession = null;
  lastHandledError = null;
  activeExchangePromise = (async () => {
    try {
      const { accessToken, refreshToken, code, errorDescription } = parseAuthTokensFromUrl(rawUrl);

      if (errorDescription) {
        const cleanErr = safeDecodeURIComponent(errorDescription.replace(/\+/g, ' '));
        console.warn('[MobileAuth] OAuth error description received:', cleanErr);
        try {
          await Browser.close();
        } catch {}
        lastHandledError = cleanErr;
        onError?.(cleanErr);
        return false;
      }

      // Flow A: Implicit Hash Flow (access_token + refresh_token)
      if (accessToken && refreshToken) {
        try {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          try {
            await Browser.close();
          } catch {}

          if (!error && data?.session) {
            lastHandledSession = data.session;
            if (onSessionEstablished) onSessionEstablished(data.session);
            return true;
          }
          if (error) {
            console.warn('[MobileAuth] Failed to setSession:', error.message);
            lastHandledError = error.message;
            onError?.(error.message);
          }
        } catch (err: any) {
          console.warn('[MobileAuth] Exception setting session from tokens:', err);
          const msg = err?.message || 'Failed to establish login session.';
          lastHandledError = msg;
          onError?.(msg);
        }
        return false;
      }

      // Flow B: PKCE Auth Code Flow (code)
      if (code) {
        try {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);

          try {
            await Browser.close();
          } catch {}

          if (!error && data?.session) {
            lastHandledSession = data.session;
            if (onSessionEstablished) onSessionEstablished(data.session);
            return true;
          }
          if (error) {
            console.warn('[MobileAuth] Failed to exchangeCodeForSession:', error.message);
            lastHandledError = error.message;
            onError?.(error.message);
          }
        } catch (err: any) {
          console.warn('[MobileAuth] Exception exchanging auth code:', err);
          const msg = err?.message || 'Failed to exchange login code.';
          lastHandledError = msg;
          onError?.(msg);
        }
        return false;
      }

      if (rawUrl.includes('auth-callback')) {
        try {
          await Browser.close();
        } catch {}
        lastHandledError = 'No login tokens were received.';
        onError?.(lastHandledError);
      }

      return false;
    } finally {
      setTimeout(() => {
        activeExchangePromise = null;
      }, 2500);
    }
  })();

  return activeExchangePromise;
};

/**
 * Register mobile deep link listener in Capacitor environment
 */
export const registerMobileDeepLinkListener = (
  onSessionEstablished?: (session: any) => void,
  onError?: (message: string) => void
): (() => void) => {
  if (!isNativePlatform()) {
    return () => {};
  }

  let isSubscribed = true;

  try {
    const listenerPromise = CapacitorApp.addListener(
      'appUrlOpen',
      async (event: URLOpenListenerEvent) => {
        if (!isSubscribed) return;
        const incomingUrl = event?.url;
        if (!incomingUrl) return;

        console.info('[MobileAuth] App opened with URL:', incomingUrl.split('#')[0].split('?')[0]);

        const isPaymentCallback =
          incomingUrl.includes('payment-callback') ||
          incomingUrl.includes('payment-return.html');

        const isAuthUrl =
          !incomingUrl.includes('payment-callback') &&
          (incomingUrl.includes('auth-callback') ||
            incomingUrl.includes('access_token=') ||
            incomingUrl.includes('code=') ||
            incomingUrl.includes('error_description='));

        if (isAuthUrl && !isPaymentCallback) {
          await handleIncomingAuthUrl(incomingUrl, onSessionEstablished, onError);
        }

        if (isPaymentCallback) {
          try {
            await Browser.close();
          } catch (_) {}
          const orderMatch = incomingUrl.match(/order_id=([^&]+)/);
          const subMatch = incomingUrl.match(/subscription_id=([^&]+)/);
          const orderId = orderMatch ? safeDecodeURIComponent(orderMatch[1]) : null;
          const subscriptionId = subMatch ? safeDecodeURIComponent(subMatch[1]) : null;
          if (orderId || subscriptionId) {
            import('../services/payment/cashfreeService')
              .then(async ({ verifyCashfreeOrder, verifyCashfreeSubscription, shouldProcessPaymentCallback }) => {
                if (!shouldProcessPaymentCallback(`mobile_cb:${subscriptionId || orderId}`)) return;
                if (subscriptionId) await verifyCashfreeSubscription(subscriptionId);
                else if (orderId) await verifyCashfreeOrder(orderId);
              })
              .catch((err) => {
                console.warn('[MobileAuth] Deep-link payment verification failed:', err);
              });
          }
        }
      }
    );

    listenerPromise.catch(() => {});

    return () => {
      isSubscribed = false;
      listenerPromise.then((sub) => sub.remove()).catch(() => {});
    };
  } catch (err) {
    console.warn('[MobileAuth] Failed to register appUrlOpen listener:', err);
    return () => {};
  }
};

/**
 * Check if the app was launched directly from a deep link URL on cold start
 */
export const checkLaunchUrlForAuth = async (
  onSessionEstablished?: (session: any) => void,
  onError?: (message: string) => void
): Promise<boolean> => {
  if (!isNativePlatform()) return false;
  try {
    const launchUrl = await CapacitorApp.getLaunchUrl();
    if (launchUrl?.url) {
      console.info('[MobileAuth] App launched with URL:', launchUrl.url.split('#')[0].split('?')[0]);
      if (
        launchUrl.url.includes('payment-callback') ||
        launchUrl.url.includes('payment-return.html')
      ) {
        const orderMatch = launchUrl.url.match(/order_id=([^&]+)/);
        const subMatch = launchUrl.url.match(/subscription_id=([^&]+)/);
        const orderId = orderMatch ? safeDecodeURIComponent(orderMatch[1]) : null;
        const subscriptionId = subMatch ? safeDecodeURIComponent(subMatch[1]) : null;
        if (orderId || subscriptionId) {
          import('../services/payment/cashfreeService')
            .then(async ({ verifyCashfreeOrder, verifyCashfreeSubscription }) => {
              if (subscriptionId) await verifyCashfreeSubscription(subscriptionId);
              else if (orderId) await verifyCashfreeOrder(orderId);
            })
            .catch((err) => {
              console.warn('[MobileAuth] Cold-start payment verification failed:', err);
            });
        }
        return false;
      }
      const isAuthUrl =
        launchUrl.url.includes('auth-callback') ||
        launchUrl.url.includes('access_token=') ||
        launchUrl.url.includes('code=') ||
        launchUrl.url.includes('error_description=');
      if (isAuthUrl) {
        return await handleIncomingAuthUrl(launchUrl.url, onSessionEstablished, onError);
      }
    }
  } catch (err) {
    console.warn('[MobileAuth] Error checking launch URL:', err);
  }
  return false;
};

/**
 * Generate deep link to hand over session from WebApp to installed Mobile App
 */
export const getAppDeepLinkFromSession = (
  accessToken: string,
  refreshToken: string
): string => {
  return `${NATIVE_CUSTOM_SCHEME}#access_token=${encodeURIComponent(accessToken)}&refresh_token=${encodeURIComponent(refreshToken)}&type=recovery`;
};

/**
 * Save Email & Password securely in Android Google Password Manager (via native PasswordVault CredentialManager plugin)
 * or Web Credential Management API when available. Never writes plaintext passwords to localStorage.
 */
export const saveNativeOrWebPassword = async (
  email: string,
  password: string,
  name?: string
): Promise<boolean> => {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) return false;

  if (isNativePlatform()) {
    try {
      const vault = (window as any).Capacitor?.Plugins?.PasswordVault;
      if (vault && typeof vault.savePassword === 'function') {
        const res = await vault.savePassword({ email: cleanEmail, password });
        return Boolean(res?.saved);
      }
    } catch (err) {
      console.warn('[MobileAuth] PasswordVault.savePassword warning:', err);
    }
    return false;
  }

  try {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      const PasswordCredCtor = (window as any).PasswordCredential;
      const creds = (navigator as any).credentials;
      if (typeof PasswordCredCtor === 'function' && typeof creds?.store === 'function') {
        const cred = new PasswordCredCtor({
          id: cleanEmail,
          password,
          ...(name ? { name } : {}),
        });
        await creds.store(cred);
        return true;
      }
    }
  } catch {
    // Optional browser API
  }
  return false;
};

/**
 * Retrieve saved Email & Password from Android Google Password Manager via native PasswordVault plugin.
 */
export const getNativeSavedPassword = async (): Promise<{
  email: string;
  password: string;
} | null> => {
  if (!isNativePlatform()) return null;
  try {
    const vault = (window as any).Capacitor?.Plugins?.PasswordVault;
    if (vault && typeof vault.getSavedPassword === 'function') {
      const res = await vault.getSavedPassword();
      if (res?.found && typeof res.email === 'string' && typeof res.password === 'string' && res.email && res.password) {
        return { email: res.email, password: res.password };
      }
    }
  } catch (err) {
    console.warn('[MobileAuth] PasswordVault.getSavedPassword warning:', err);
  }
  return null;
};

