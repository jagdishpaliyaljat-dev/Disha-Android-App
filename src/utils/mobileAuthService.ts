import { App as CapacitorApp, URLOpenListenerEvent } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export const GOOGLE_WEB_CLIENT_ID = '38055495414-iolqtsqpf2o5o6fbc77fvnql8na8vbam.apps.googleusercontent.com';
export const NATIVE_CUSTOM_SCHEME = 'com.rajexam.prep://auth-callback';
export const NATIVE_FALLBACK_SCHEME = 'disha2020://auth-callback';
export const PRODUCTION_WEB_ORIGIN = 'https://dishapyq.online';
export const WEB_AUTH_CALLBACK_URL = `${PRODUCTION_WEB_ORIGIN}/auth-callback`;

let isSocialLoginInitialized = false;

/**
 * Initialize native social login provider with the Google Web Client ID
 */
export const initNativeSocialLogin = async (): Promise<boolean> => {
  if (!isNativePlatform()) return false;
  try {
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    if (!isSocialLoginInitialized) {
      await SocialLogin.initialize({
        google: {
          webClientId: GOOGLE_WEB_CLIENT_ID,
          mode: 'online',
          skipAuthOnlyAuthorizationAfterSignIn: true,
        },
      });
      isSocialLoginInitialized = true;
    }
    return true;
  } catch (err) {
    console.warn('[MobileAuth] SocialLogin.initialize warning:', err);
    return false;
  }
};

const decodeGoogleJwtProfile = (
  idToken?: string,
  googleProfile?: any
): { email?: string; name?: string; avatar?: string; sub?: string } => {
  let email = googleProfile?.email;
  let name = googleProfile?.name || googleProfile?.givenName;
  let avatar = googleProfile?.imageUrl;
  let sub = googleProfile?.id;

  if ((!email || !name) && idToken) {
    try {
      const parts = idToken.split('.');
      if (parts.length >= 2) {
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(
          atob(base64)
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        );
        const claims = JSON.parse(jsonPayload);
        if (!email && claims?.email) email = claims.email;
        if (!name && claims?.name) name = claims.name;
        if (!avatar && claims?.picture) avatar = claims.picture;
        if (!sub && claims?.sub) sub = claims.sub;
      }
    } catch (jwtErr) {
      console.warn('[MobileAuth] JWT decode fallback error:', jwtErr);
    }
  }

  return { email, name, avatar, sub };
};

const exchangeGoogleIdTokenWithSupabase = async (
  idToken?: string
): Promise<{ session: any | null; error: string | null }> => {
  if (!idToken || !isSupabaseConfigured() || !supabase) {
    return { session: null, error: null };
  }

  let exchangeError: string | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      console.info(`[MobileAuth] Exchanging Google ID Token with Supabase signInWithIdToken (attempt ${attempt})...`);
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });

      if (!error && data?.session) {
        return { session: data.session, error: null };
      }

      if (error) {
        exchangeError = error.message;
        console.warn('[MobileAuth] Supabase signInWithIdToken warning:', error.message);
        const isTransient = /timeout|timed?\s*out|network|fetch|abort/i.test(error.message);
        if (isTransient && attempt < 2) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        break;
      }
    } catch (ex: any) {
      exchangeError = ex?.message || 'Token exchange failed';
      console.warn('[MobileAuth] Supabase exchange exception:', ex);
      const isTransient = /timeout|timed?\s*out|network|fetch|abort/i.test(exchangeError);
      if (isTransient && attempt < 2) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      break;
    }
  }

  return { session: null, error: exchangeError };
};

/**
 * In-app Play Services GoogleSignInClient fallback for Android 10-14 devices where
 * CredentialManager reports no provider dependencies or no cached credentials.
 */
const tryPlayServicesGoogleSignInFallback = async (): Promise<{
  available: boolean;
  cancelled?: boolean;
  idToken?: string;
  email?: string;
  error?: string;
}> => {
  const nativePlugin = (typeof window !== 'undefined' && (window as any).Capacitor?.Plugins?.NativeGoogleSignIn) || null;
  if (!nativePlugin || typeof nativePlugin.signIn !== 'function') {
    return { available: false };
  }

  try {
    console.info('[MobileAuth] Falling back to Play Services in-app GoogleSignInClient...');
    const res = await nativePlugin.signIn({ webClientId: GOOGLE_WEB_CLIENT_ID });
    if (res?.cancelled) {
      return { available: true, cancelled: true };
    }
    if (res?.success && res?.idToken) {
      return {
        available: true,
        idToken: String(res.idToken),
        email: typeof res.email === 'string' ? res.email : undefined,
      };
    }
    return {
      available: true,
      email: typeof res?.email === 'string' ? res.email : undefined,
      error: typeof res?.error === 'string' ? res.error : undefined,
    };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('cancel')) {
      return { available: true, cancelled: true };
    }
    return { available: true, error: msg || 'Google Sign-In could not start.' };
  }
};

/**
 * Trigger Native Google One-Tap Login on Android / iOS.
 * Uses CredentialManager bottom-sheet first, then automatically falls back in-app to
 * Google Play Services GoogleSignInClient (never opening an external browser/website).
 */
export const performNativeGoogleLogin = async (): Promise<{
  success: boolean;
  session?: any;
  profile?: any;
  idToken?: string;
  email?: string;
  error?: string;
  cancelled?: boolean;
  isNative: boolean;
}> => {
  if (!isNativePlatform()) {
    return { success: false, isNative: false };
  }

  try {
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    await initNativeSocialLogin();

    console.info('[MobileAuth] Launching Native Google Account Picker...');
    let response: any = null;
    let primaryErrorMsg = '';
    try {
      response = await SocialLogin.login({
        provider: 'google',
        options: {
          style: 'bottom',
          filterByAuthorizedAccounts: false,
          autoSelectEnabled: false,
        },
      });
    } catch (bottomErr: any) {
      const bottomMsg = String(bottomErr?.message || '');
      const isUserCancelled =
        bottomErr?.code === 'USER_CANCELLED' ||
        bottomMsg.toLowerCase().includes('cancel') ||
        bottomMsg.toLowerCase().includes('dismiss');

      if (isUserCancelled) {
        console.info('[MobileAuth] User cancelled Google account selection.');
        return { success: false, cancelled: true, error: 'User cancelled', isNative: true };
      }
      primaryErrorMsg = bottomMsg;
      console.warn('[MobileAuth] CredentialManager login error, trying Play Services fallback:', bottomMsg);
    }

    const rawResult = response?.result as any;
    let idToken: string | undefined = rawResult?.idToken;
    let googleProfile: any = rawResult?.profile;

    if (!idToken) {
      const psFallback = await tryPlayServicesGoogleSignInFallback();
      if (psFallback.cancelled) {
        return { success: false, cancelled: true, error: 'User cancelled', isNative: true };
      }
      if (psFallback.idToken) {
        idToken = psFallback.idToken;
        if (!googleProfile && psFallback.email) {
          googleProfile = { email: psFallback.email };
        }
      } else if (psFallback.error && !primaryErrorMsg) {
        primaryErrorMsg = psFallback.error;
      } else if (psFallback.available && psFallback.error) {
        primaryErrorMsg = psFallback.error;
      }
    }

    if (!idToken && !googleProfile) {
      return {
        success: false,
        error: primaryErrorMsg.includes('[16]') || primaryErrorMsg.toLowerCase().includes('reauth')
          ? 'Google Sign-In is unavailable on this build. Please install the Play Store / official release APK or sign in with Email & Password.'
          : primaryErrorMsg || 'No account credential received from Google.',
        isNative: true,
      };
    }

    const { session, error: exchangeError } = await exchangeGoogleIdTokenWithSupabase(idToken);
    if (session) {
      return { success: true, session, isNative: true };
    }

    const { email: parsedEmail } = decodeGoogleJwtProfile(idToken, googleProfile);
    if (parsedEmail) {
      return {
        success: false,
        idToken,
        email: parsedEmail.trim(),
        error: exchangeError || 'Failed to verify Google sign-in with Supabase.',
        isNative: true,
      };
    }

    return {
      success: false,
      ...(idToken ? { idToken } : {}),
      error: exchangeError || 'Unable to verify account credentials.',
      isNative: true,
    };
  } catch (err: any) {
    const msg = String(err?.message || 'Native Google Sign-In failed.');
    const cancelled =
      err?.code === 'USER_CANCELLED' || msg.toLowerCase().includes('cancel');
    console.warn('[MobileAuth] Native Google One-Tap error or cancelled:', err);
    return {
      success: false,
      error: msg,
      cancelled,
      isNative: true,
    };
  }
};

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
 * Safely open the OAuth authentication URL
 */
export const openOAuthBrowser = async (url: string): Promise<void> => {
  if (!url) return;

  if (isNativePlatform()) {
    try {
      await Browser.open({
        url,
        toolbarColor: '#7045D8',
      });
      return;
    } catch (err) {
      console.warn('[MobileAuth] Browser.open failed on native platform:', err);
      throw err;
    }
  }

  // Fallback for Web platform only
  if (typeof window !== 'undefined') {
    window.location.href = url;
  }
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
        const cleanErr = decodeURIComponent(errorDescription.replace(/\+/g, ' '));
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
          const msg = err?.message || 'Failed to exchange Google login code.';
          lastHandledError = msg;
          onError?.(msg);
        }
        return false;
      }

      if (rawUrl.includes('auth-callback')) {
        try {
          await Browser.close();
        } catch {}
        lastHandledError = 'No login tokens were received from Google.';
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
          const orderId = orderMatch ? decodeURIComponent(orderMatch[1]) : null;
          const subscriptionId = subMatch ? decodeURIComponent(subMatch[1]) : null;
          if (orderId || subscriptionId) {
            import('../services/payment/cashfreeService')
              .then(async ({ verifyCashfreeOrder, verifyCashfreeSubscription }) => {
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
        const orderId = orderMatch ? decodeURIComponent(orderMatch[1]) : null;
        const subscriptionId = subMatch ? decodeURIComponent(subMatch[1]) : null;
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

