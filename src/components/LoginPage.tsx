import React, { useEffect, useState } from "react";
import {
  Mail,
  Phone,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  X,
  CheckCircle2,
  UserCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { staggerContainer, staggerItem } from "../utils/motionPresets";
import { UserProfile } from "../types";
import * as supabaseModule from "../lib/supabase";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import {
  EMAIL_PATTERN,
  formatIdentifierForDisplay,
  normalizeIndianMobile,
  parseLoginIdentifier,
} from "../utils/authIdentifier";
import { AppLogo } from "./AppLogo";
import { productionMonitor } from "../utils/productionMonitoring";
import {
  isNativePlatform,
  getOAuthRedirectUrl,
  registerMobileDeepLinkListener,
  saveNativeOrWebPassword,
  getNativeSavedPassword,
} from "../utils/mobileAuthService";
import { createGuestUserProfile } from "../utils/guestManager";
import { triggerHaptic } from "../utils/audioFeedback";
import { trackLogin, trackSignup } from "../utils/analytics";

interface LoginPageProps {
  onLoginSuccess: (profile: UserProfile) => void;
  onClose?: () => void;
  isMandatory?: boolean;
  initialMode?: AuthMode;
}

type AuthMode = "signin" | "signup" | "reset" | "update-password";
type ActiveAuthAction = "email" | null;

// Audit P2: the login identifier is no longer persisted in plaintext
// localStorage (shared-device privacy). The vault-based saved-password
// autofill below remains the mechanism for remembering credentials.

function isInvalidCredentialsError(message?: string): boolean {
  if (!message) return false;
  if (/email not confirmed/i.test(message)) return false;
  return /invalid login credentials|invalid_credentials|user not found/i.test(message);
}

function isExistingAccountError(message?: string): boolean {
  if (!message) return false;
  return /already registered|already exists|user already/i.test(message);
}

export function LoginPage({
  onLoginSuccess,
  onClose,
  isMandatory = false,
  initialMode = "signin",
}: LoginPageProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  // One-time cleanup of the legacy plaintext identifier key.
  React.useEffect(() => {
    try { window.localStorage?.removeItem("disha_last_login_email"); } catch { /* ignore */ }
  }, []);
  const [secondaryContact, setSecondaryContact] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeAction, setActiveAction] = useState<ActiveAuthAction>(null);
  const activeActionRef = React.useRef<ActiveAuthAction>(null);
  const fullNameInputRef = React.useRef<HTMLInputElement | null>(null);
  const didAttemptSavedPasswordRef = React.useRef(false);
  const userEditedRef = React.useRef(false);
  const setActionState = (next: ActiveAuthAction) => {
    activeActionRef.current = next;
    setActiveAction(next);
  };
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const isLoading = activeAction !== null;
  const onLoginSuccessRef = React.useRef(onLoginSuccess);
  onLoginSuccessRef.current = onLoginSuccess;

  // Never show banner ads on the login screen
  useEffect(() => {
    import("../utils/admobService")
      .then(({ hideBannerAd }) => hideBannerAd().catch(() => {}))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setAuthMode(initialMode);
    setConfigNotice(null);
    setSuccessNotice(null);
  }, [initialMode]);

  // Offer 1-tap login from Android Google Password Manager on Sign In screen
  useEffect(() => {
    if (initialMode !== "signin" || didAttemptSavedPasswordRef.current) return;
    if (!isNativePlatform() || !isSupabaseConfigured()) return;
    didAttemptSavedPasswordRef.current = true;
    let isCancelled = false;

    (async () => {
      const saved = await getNativeSavedPassword();
      if (isCancelled || !saved || userEditedRef.current || activeActionRef.current !== null) return;
      const parsedSaved = parseLoginIdentifier(saved.email);
      const authEmail = parsedSaved ? parsedSaved.authEmail : saved.email;
      const displayIdentifier = parsedSaved
        ? parsedSaved.displayValue
        : formatIdentifierForDisplay(saved.email);
      setEmail(displayIdentifier);
      setPassword(saved.password);
      setConfigNotice(null);
      setSuccessNotice("Signing in with saved credentials...");
      setActionState("email");
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: authEmail,
          password: saved.password,
        });
        if (isCancelled) return;
        if (error) {
          setSuccessNotice(null);
          setConfigNotice(error.message || "Saved password sign-in failed.");
          setActionState(null);
          return;
        }
        if (data?.session?.user) {
          setSuccessNotice("Login successful! Welcome back.");
          await syncProfileFromSession(data.session, "email");
          return;
        }
        setSuccessNotice(null);
        setActionState(null);
      } catch (err: any) {
        if (!isCancelled) {
          setSuccessNotice(null);
          const rawMsg = String(err?.message || "");
          const isTimeout = err?.name === "AbortError" || /abort|timed?\s*out/i.test(rawMsg);
          setConfigNotice(
            isTimeout
              ? "Connection timed out. Please check your internet and try again."
              : rawMsg || "Saved password sign-in failed."
          );
          setActionState(null);
        }
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, [initialMode]);

  const switchMode = (nextMode: AuthMode) => {
    if (activeActionRef.current !== null) return;
    userEditedRef.current = true;
    setAuthMode(nextMode);
    setSecondaryContact("");
    setConfigNotice(null);
    setSuccessNotice(null);
    if (nextMode === "reset") {
      setShowPassword(false);
    }
  };

  // Establish user profile immediately from a verified Supabase session (remote profile merges in App.tsx)
  const syncProfileFromSession = async (
    session: any,
    method: "email" = "email",
    isNewSignup = false,
    fallbackName = ""
  ) => {
    if (!session?.user) return;
    const emailLocalName = session.user.email ? String(session.user.email).split("@")[0] : "";
    const resolvedName =
      session.user.user_metadata?.full_name ||
      session.user.user_metadata?.name ||
      fallbackName.trim() ||
      emailLocalName ||
      "Student";

    let authoritativeRole: "admin" | "student" = "student";
    try {
      const { isSuperAdmin } = await import("../utils/userProfileStorage");
      const isSuper = isSuperAdmin(session.user.email) || isSuperAdmin(session.user.id);
      const isAppMetaAdmin =
        session.user.app_metadata?.role === "admin" ||
        session.user.app_metadata?.role === "super_admin";
      authoritativeRole = isSuper || isAppMetaAdmin ? "admin" : "student";
    } catch {
      authoritativeRole = "student";
    }

    const linkedPhone = normalizeIndianMobile(
      session.user.user_metadata?.phone || session.user.phone || ""
    );

    const profile: UserProfile = {
      id: session.user.id,
      email: session.user.email || "",
      ...(linkedPhone ? { phone: linkedPhone } : {}),
      name: resolvedName,
      photoURL: session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture || "",
      role: authoritativeRole,
      status: "active",
      createdAt: session.user.created_at || new Date().toISOString(),
    };

    try {
      if (isNewSignup) {
        trackSignup(method, authoritativeRole === "admin");
      } else {
        trackLogin(method, authoritativeRole === "admin");
      }
      onLoginSuccessRef.current(profile);
    } finally {
      setActionState(null);
    }
  };

  // Listen for mobile deep links when email verification or password reset completes in external browser
  useEffect(() => {
    const cleanup = registerMobileDeepLinkListener(
      async (session) => {
        if (session?.user) {
          setSuccessNotice("Login successful! Welcome back.");
          await syncProfileFromSession(session, "email");
        }
      },
      (errorMsg) => {
        setActionState(null);
        setSuccessNotice(null);
        setConfigNotice(`Sign-In failed: ${errorMsg}`);
      }
    );

    return cleanup;
  }, []);

  // Email / Mobile & Password Sign In / Sign Up / Password Reset / Password Update handler
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeActionRef.current !== null) return;

    const trimmedName = fullName.trim();

    setConfigNotice(null);
    setSuccessNotice(null);

    if (authMode === "update-password") {
      if (password.length < 6) {
        setConfigNotice("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setConfigNotice("Passwords do not match.");
        return;
      }
      if (!isSupabaseConfigured()) {
        setConfigNotice("Supabase credentials not configured in environment.");
        return;
      }

      setActionState("email");
      triggerHaptic("light");
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setConfigNotice(error.message || "Unable to update password.");
          setActionState(null);
          return;
        }
        setSuccessNotice("Password updated successfully!");
        setPassword("");
        setConfirmPassword("");
        setActionState(null);
        onClose?.();
      } catch (err: any) {
        setConfigNotice(err?.message || "Unable to update password.");
        setActionState(null);
      }
      return;
    }

    const parsedIdentifier = parseLoginIdentifier(email);
    if (!parsedIdentifier) {
      setConfigNotice("Please enter a valid email address or 10-digit mobile number.");
      return;
    }

    if (authMode === "reset" && parsedIdentifier.kind === "phone") {
      setConfigNotice("Password reset link requires a valid email address. Mobile-only accounts cannot receive reset emails.");
      return;
    }

    if (authMode !== "reset" && password.length < 6) {
      setConfigNotice("Password must be at least 6 characters.");
      return;
    }

    let resolvedSignupEmail = parsedIdentifier.authEmail;
    let resolvedSignupPhone: string | null =
      parsedIdentifier.kind === "phone" ? parsedIdentifier.phone : null;
    const trimmedSecondary = secondaryContact.trim();

    if (authMode === "signup" && trimmedSecondary) {
      if (parsedIdentifier.kind === "email") {
        const optionalPhone = normalizeIndianMobile(trimmedSecondary);
        if (!optionalPhone) {
          setConfigNotice("Please enter a valid 10-digit mobile number or leave it blank.");
          return;
        }
        resolvedSignupPhone = optionalPhone;
      } else {
        if (!EMAIL_PATTERN.test(trimmedSecondary)) {
          setConfigNotice("Please enter a valid email address or leave it blank.");
          return;
        }
        resolvedSignupEmail = trimmedSecondary;
      }
    }

    if (!isSupabaseConfigured()) {
      setConfigNotice("Supabase credentials not configured in environment.");
      return;
    }

    const authEmail = authMode === "signup" ? resolvedSignupEmail : parsedIdentifier.authEmail;
    const displayIdentifier = parsedIdentifier.displayValue;

    setActionState("email");
    productionMonitor.recordUserJourney("login", "start");
    triggerHaptic("light");

    try {
      if (authMode === "signin") {
        let data: any = null;
        let error: any = null;

        // When signing in with a mobile number, first check unified phone-email-login Edge Function
        // so accounts linked with a real email + phone resolve to the exact same user.
        const supabaseUrl = (supabaseModule as any).SUPABASE_URL as string | undefined;
        const supabaseAnonKey = (supabaseModule as any).SUPABASE_ANON_KEY as string | undefined;
        const edgeFetch: typeof fetch =
          ("supabaseFetch" in supabaseModule ? (supabaseModule as any).supabaseFetch : undefined) || fetch;
        const canUseUnifiedEdge =
          parsedIdentifier.kind === "phone" &&
          Boolean(supabaseUrl) &&
          Boolean(supabaseAnonKey) &&
          typeof edgeFetch === "function" &&
          typeof supabase.auth.setSession === "function";

        let handledByUnifiedEdge = false;
        if (canUseUnifiedEdge) {
          const edgeController = typeof AbortController !== "undefined" ? new AbortController() : null;
          const edgeTimer = edgeController ? setTimeout(() => edgeController.abort(), 8000) : null;
          try {
            const edgeRes = await edgeFetch(`${supabaseUrl}/functions/v1/phone-email-login`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                apikey: supabaseAnonKey!,
              },
              body: JSON.stringify({
                phone: parsedIdentifier.phone,
                password,
              }),
              ...(edgeController ? { signal: edgeController.signal } : {}),
            });

            if (edgeRes.ok) {
              const payload = await edgeRes.json();
              if (payload?.session?.access_token && payload?.session?.refresh_token) {
                const setRes = await supabase.auth.setSession({
                  access_token: payload.session.access_token,
                  refresh_token: payload.session.refresh_token,
                });
                data = setRes.data;
                error = setRes.error;
                handledByUnifiedEdge = true;
              }
            } else if (edgeRes.status === 401 || edgeRes.status === 400 || edgeRes.status === 429) {
              const errPayload = await edgeRes.json().catch(() => ({}));
              error = { message: errPayload?.error || "Invalid login credentials" };
              handledByUnifiedEdge = true;
            }
            // 404 / 5xx falls through to direct synthetic email login for backward compatibility
          } catch {
            // Network/offline/timeout error falls through to direct Supabase call
          } finally {
            if (edgeTimer) clearTimeout(edgeTimer);
          }
        }

        if (!handledByUnifiedEdge) {
          const directRes = await supabase.auth.signInWithPassword({
            email: authEmail,
            password,
          });
          data = directRes.data;
          error = directRes.error;
        }

        if (error) {
          // Audit P2: do NOT auto-switch to signup on invalid credentials.
          // Supabase deliberately returns the same error for wrong-password
          // and unknown-account, so auto-switching confused returning users
          // into duplicate signups. Stay on sign-in with a clear message;
          // the Sign-up toggle right there handles genuine new users.
          if (isInvalidCredentialsError(error.message)) {
            setConfigNotice("Incorrect email/mobile or password. If you don't have an account yet, switch to Sign up below.");
          } else {
            setConfigNotice(error.message || "Invalid credentials.");
          }
          setActionState(null);
          return;
        }

        if (data?.session?.user) {
          setSuccessNotice("Login successful! Welcome back.");
          const vaultEmail =
            handledByUnifiedEdge && data.session.user.email ? data.session.user.email : authEmail;
          void saveNativeOrWebPassword(vaultEmail, password).catch(() => {});
          await syncProfileFromSession(data.session, "email");
          return;
        }

        setConfigNotice("Sign in could not be completed. Please try again.");
        setActionState(null);
        return;
      }

      if (authMode === "signup") {
        const redirectTo = getOAuthRedirectUrl();
        const userMetadata: Record<string, string> = {};
        if (trimmedName) userMetadata.full_name = trimmedName;
        if (resolvedSignupPhone) userMetadata.phone = resolvedSignupPhone;

        const { data, error } = await supabase.auth.signUp({
          email: authEmail,
          password,
          options: {
            emailRedirectTo: redirectTo,
            ...(Object.keys(userMetadata).length > 0 ? { data: userMetadata } : {}),
          },
        });

        const existingMsg =
          parsedIdentifier.kind === "phone" && !trimmedSecondary
            ? "This mobile number is already registered. Check your password."
            : "This email is already registered. Check your password or tap Forgot password?";

        if (error) {
          if (isExistingAccountError(error.message)) {
            // Already-registered identifier: send them back to sign-in with
            // a clear next step (applies whether they got here manually or
            // via the obfuscated-existing-user path below).
            setAuthMode("signin");
            setConfigNotice(existingMsg);
          } else {
            setConfigNotice(error.message || "Unable to create account.");
          }
          setActionState(null);
          return;
        }

        const isObfuscatedExistingUser =
          Boolean(data?.user) &&
          !data?.session &&
          Array.isArray((data.user as any).identities) &&
          (data.user as any).identities.length === 0;

        if (isObfuscatedExistingUser) {
          setAuthMode("signin");
          setConfigNotice(existingMsg);
          setActionState(null);
          return;
        }

        if (data?.session?.user) {
          setSuccessNotice("Account created! Welcome to DISHA PYQ.");
          void saveNativeOrWebPassword(authEmail, password, trimmedName || undefined).catch(() => {});
          await syncProfileFromSession(data.session, "email", true, trimmedName);
          return;
        }

        if (data?.user) {
          void saveNativeOrWebPassword(authEmail, password, trimmedName || undefined);
          setSuccessNotice("Account created! Please check your email to verify your address.");
          setActionState(null);
          return;
        }

        setConfigNotice("Unable to create account. Please try again.");
        setActionState(null);
        return;
      }

      // Password reset mode
      const redirectTo = getOAuthRedirectUrl();
      const { error } = await supabase.auth.resetPasswordForEmail(authEmail, {
        redirectTo,
      });

      if (error) {
        setConfigNotice(error.message || "Unable to send password reset link.");
      } else {
        setSuccessNotice("Password reset link sent. Please check your email inbox.");
      }
      setActionState(null);
    } catch (err: any) {
      setSuccessNotice(null);
      const rawMsg = String(err?.message || "");
      const isTimeout = err?.name === "AbortError" || /abort|timed?\s*out/i.test(rawMsg);
      setConfigNotice(
        isTimeout
          ? "Connection timed out. Please check your internet and try again."
          : rawMsg || "Authentication failed. Please try again."
      );
      setActionState(null);
    }
  };

  const handleContinueAsGuest = () => {
    if (activeActionRef.current !== null) return;
    triggerHaptic("medium");
    const guest = createGuestUserProfile();
    onLoginSuccess(guest);
  };

  const headingText =
    authMode === "signup"
      ? "Create your account"
      : authMode === "reset"
      ? "Reset your password"
      : authMode === "update-password"
      ? "Set a new password"
      : "Sign in to DISHA PYQ";

  const subtitleText =
    authMode === "reset"
      ? "Enter your email to receive a password reset link"
      : authMode === "update-password"
      ? "Choose a strong password for your DISHA PYQ account"
      : "Official PYQ Practice & Mock Test Portal";

  const submitLabel =
    authMode === "signup"
      ? "Create Account"
      : authMode === "reset"
      ? "Send Reset Link"
      : authMode === "update-password"
      ? "Update Password"
      : "Sign In";

  return (
    <div className="fixed inset-0 z-[100] bg-[#FAFAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 overflow-y-auto overflow-x-hidden selection:bg-disha-purple selection:text-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      <div className="relative z-10 min-h-full flex flex-col px-4 sm:px-6 py-4 sm:py-6">
        {/* Main — signature hero panel + overlapping form sheet */}
        <main className="w-full max-w-[420px] mx-auto my-auto py-2 sm:py-4">
          <motion.div
            className="relative overflow-hidden rounded-[24px] bg-ink-900 dark:bg-ink-800 border border-ink-900 dark:border-ink-600 px-5 sm:px-6 pt-5 pb-14 text-white"
            variants={staggerContainer}
            initial="hidden"
            animate="show"
          >
            <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 rounded-full border border-white/10" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-4 w-24 h-24 rounded-full border border-white/10" />
            <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-1 w-16 bg-disha-purple" />
            <motion.div variants={staggerItem} className="relative flex items-center gap-3">
              <div className="shrink-0 w-12 h-12 rounded-2xl bg-white flex items-center justify-center overflow-hidden">
                <AppLogo size="md" variant="icon" showText={false} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-extrabold tracking-tight text-white">
                    DISHA
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-disha-purple text-white text-[10px] font-bold tracking-wide leading-none">
                    PYQ
                  </span>
                </div>
                <p className="text-[11px] font-medium text-white/60 mt-0.5 tracking-wide">
                  Rajasthan exam preparation
                </p>
              </div>
              {!isMandatory && onClose && (
                <motion.button
                  type="button"
                  onClick={onClose}
                  disabled={isLoading}
                  whileTap={{ scale: 0.96 }}
                  className="shrink-0 min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-ui cursor-pointer text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span>Skip</span>
                  <X className="w-4 h-4" aria-hidden="true" />
                </motion.button>
              )}
            </motion.div>

            <motion.p
              variants={staggerItem}
              className="relative text-[11px] font-bold tracking-[0.14em] uppercase text-disha-purple-light mt-6 mb-2"
            >
              Your account
            </motion.p>
            <motion.h1
              variants={staggerItem}
              className="relative text-[26px] sm:text-[30px] leading-[1.15] font-extrabold text-white tracking-tight"
            >
              {headingText}
            </motion.h1>
            <motion.p
              variants={staggerItem}
              className="relative text-[13px] text-white/70 font-medium mt-1.5 leading-relaxed"
            >
              {subtitleText}
            </motion.p>
            {(authMode === "signin" || authMode === "signup") && (
              <motion.div
                variants={staggerItem}
                className="relative mt-4 flex flex-wrap gap-1.5"
                aria-label="DishaPYQ highlights"
              >
                <span className="inline-flex items-center min-h-[28px] px-2.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-white/85">
                  Official PYQs 2013–2025
                </span>
                <span className="inline-flex items-center min-h-[28px] px-2.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-white/85">
                  Live Tests
                </span>
                <span className="inline-flex items-center min-h-[28px] px-2.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-white/85">
                  Mistake Bank
                </span>
              </motion.div>
            )}
          </motion.div>

          {/* Form surface */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 -mt-9 mx-3 sm:mx-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200/80 dark:border-ink-600 shadow-card p-5 sm:p-6"
          >
            {/* Mode Switcher */}
            {authMode === "signin" || authMode === "signup" ? (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-ink-900 border border-slate-200/70 dark:border-ink-600"
              >
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signin"}
                  disabled={isLoading}
                  onClick={() => switchMode("signin")}
                  whileTap={{ scale: 0.98 }}
                  className={`relative min-h-[44px] rounded-lg text-[13px] font-bold transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 authMode === "signin"
 ? "text-slate-900 dark:text-white"
 : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
 }`}
                >
                  {authMode === "signin" && (
                    <motion.span
                      layoutId="login-mode-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white dark:bg-ink-700 shadow-card border border-slate-200/60 dark:border-ink-600"
                    />
                  )}
                  <span className="relative z-10">Sign In</span>
                </motion.button>
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signup"}
                  disabled={isLoading}
                  onClick={() => switchMode("signup")}
                  whileTap={{ scale: 0.98 }}
                  className={`relative min-h-[44px] rounded-lg text-[13px] font-bold transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 authMode === "signup"
 ? "text-slate-900 dark:text-white"
 : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
 }`}
                >
                  {authMode === "signup" && (
                    <motion.span
                      layoutId="login-mode-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white dark:bg-ink-700 shadow-card border border-slate-200/60 dark:border-ink-600"
                    />
                  )}
                  <span className="relative z-10">Create Account</span>
                </motion.button>
              </div>
            ) : authMode === "reset" ? (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => switchMode("signin")}
                className="inline-flex items-center gap-2 min-h-[44px] px-1 text-[13px] font-semibold text-slate-600 dark:text-slate-300 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Sign In</span>
              </button>
            ) : null}

            {/* Email & Password Form */}
            <motion.form
              key={authMode}
              method="post"
              action="#"
              onSubmit={handleEmailSubmit}
              noValidate
              className="mt-4 space-y-3.5"
              variants={staggerContainer}
              initial="hidden"
              animate="show"
            >
              {authMode === "signup" && (
                <motion.div variants={staggerItem}>
                  <label
                    htmlFor="login-fullname"
                    className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-2"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={fullNameInputRef}
                      id="login-fullname"
                      name="name"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      disabled={isLoading}
                      className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[16px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-2 focus:ring-disha-purple/15 transition-ui disabled:opacity-60"
                    />
                  </div>
                </motion.div>
              )}

              {authMode !== "update-password" && (
                <motion.div variants={staggerItem}>
                  <label
                    htmlFor="login-email"
                    className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-2"
                  >
                    {authMode === "reset" ? "Email address" : "Email or Mobile Number"}
                  </label>
                  <div className="relative">
                    {authMode !== "reset" && parseLoginIdentifier(email)?.kind === "phone" ? (
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    ) : (
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    )}
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      inputMode={authMode === "reset" ? "email" : "text"}
                      autoComplete="username"
                      value={email}
                      onChange={(e) => {
                        userEditedRef.current = true;
                        setEmail(e.target.value);
                      }}
                      placeholder={authMode === "reset" ? "student@example.com" : "10-digit mobile or email"}
                      disabled={isLoading}
                      className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[16px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-2 focus:ring-disha-purple/15 transition-ui disabled:opacity-60"
                    />
                  </div>
                </motion.div>
              )}

              {authMode === "signup" && (() => {
                const parsedPrimary = parseLoginIdentifier(email);
                const isPhonePrimary = parsedPrimary?.kind === "phone";
                return (
                  <motion.div variants={staggerItem}>
                    <label
                      htmlFor={isPhonePrimary ? "login-optional-email" : "login-optional-phone"}
                      className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-2"
                    >
                      {isPhonePrimary
                        ? "Email Address (Optional — link for dual login & reset)"
                        : "Mobile Number (Optional — link for dual login)"}
                    </label>
                    <div className="relative">
                      {isPhonePrimary ? (
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      ) : (
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      )}
                      <input
                        id={isPhonePrimary ? "login-optional-email" : "login-optional-phone"}
                        type="text"
                        inputMode={isPhonePrimary ? "email" : "tel"}
                        value={secondaryContact}
                        onChange={(e) => setSecondaryContact(e.target.value)}
                        placeholder={isPhonePrimary ? "student@example.com (optional)" : "10-digit mobile (optional)"}
                        disabled={isLoading}
                        className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[16px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-2 focus:ring-disha-purple/15 transition-ui disabled:opacity-60"
                      />
                    </div>
                  </motion.div>
                );
              })()}

              {authMode !== "reset" && (
                <motion.div variants={staggerItem}>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      htmlFor={authMode === "update-password" ? "login-new-password" : "login-password"}
                      className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {authMode === "update-password" ? "New Password" : "Password"}
                    </label>
                    {authMode === "signin" && (
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => switchMode("reset")}
                        className="min-h-[44px] inline-flex items-center px-1 -my-2 text-xs font-semibold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id={authMode === "update-password" ? "login-new-password" : "login-password"}
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={authMode === "signin" ? "current-password" : "new-password"}
                      minLength={6}
                      value={password}
                      onChange={(e) => {
                        userEditedRef.current = true;
                        setPassword(e.target.value);
                      }}
                      placeholder="Minimum 6 characters"
                      disabled={isLoading}
                      className="w-full min-h-[48px] pl-11 pr-12 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[16px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-2 focus:ring-disha-purple/15 transition-ui disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      <motion.span
                        key={showPassword ? "eye-off" : "eye"}
                        initial={{ scale: 0.5, opacity: 0, rotate: -20 }}
                        animate={{ scale: 1, opacity: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 24 }}
                        className="flex items-center justify-center"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </motion.span>
                    </button>
                  </div>
                </motion.div>
              )}

              {authMode === "update-password" && (
                <motion.div variants={staggerItem}>
                  <label
                    htmlFor="login-confirm-password"
                    className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-2"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-confirm-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      disabled={isLoading}
                      className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[16px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-2 focus:ring-disha-purple/15 transition-ui disabled:opacity-60"
                    />
                  </div>
                </motion.div>
              )}

              <motion.button
                type="submit"
                disabled={isLoading}
                whileTap={{ scale: 0.985 }}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-[15px] transition-ui cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple dark:focus-visible:ring-offset-ink-800"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {activeAction === "email" ? (
                    <motion.span
                      key="loading"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ duration: 0.15 }}
                      className="flex items-center justify-center"
                    >
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key={submitLabel}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.15 }}
                    >
                      {submitLabel}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </motion.form>

            {/* Inline Status Notices */}
            <motion.div
              aria-live="polite"
              key={`${configNotice || ""}|${successNotice || ""}`}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0, x: configNotice ? [0, -8, 8, -4, 4, 0] : 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="mt-4 space-y-2 empty:hidden"
            >
              {configNotice && (
                <div
                  role="alert"
                  className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl text-xs text-amber-800 dark:text-amber-300 leading-relaxed text-center"
                >
                  {configNotice}
                </div>
              )}

              {successNotice && (
                <div
                  role="status"
                  className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed text-center flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{successNotice}</span>
                </div>
              )}
            </motion.div>

            {/* Secondary action + trust — inside the sheet so the primary flow fits one screen */}
            <div className="mt-5 space-y-3.5">
              {authMode !== "update-password" && (
                <div className="space-y-3">
                  <div className="flex items-center gap-3" aria-hidden="true">
                    <span className="h-px flex-1 bg-slate-200/80 dark:bg-ink-600" />
                    <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-[0.12em]">or</span>
                    <span className="h-px flex-1 bg-slate-200/80 dark:bg-ink-600" />
                  </div>
                  <motion.button
                    type="button"
                    onClick={handleContinueAsGuest}
                    disabled={isLoading}
                    whileTap={{ scale: 0.985 }}
                    className="w-full min-h-[48px] py-3 px-4 rounded-xl text-[14px] font-semibold flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 dark:bg-ink-900 dark:hover:bg-ink-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-ink-600 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <UserCheck className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                    <span>Continue as Guest</span>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  </motion.button>
                </div>
              )}

              <div className="flex items-center justify-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Encrypted cloud sync for bookmarks &amp; mock history</span>
              </div>
            </div>
          </motion.section>

          <p className="mt-4 px-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center leading-relaxed">
            By continuing, you agree to our{" "}
            <button
              type="button"
              onClick={() => {
                window.location.href = "/terms-of-service";
              }}
              className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/30 hover:decoration-disha-purple cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
            >
              Terms of Service
            </button>{" "}
            and{" "}
            <button
              type="button"
              onClick={() => {
                window.location.href = "/privacy-policy";
              }}
              className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/30 hover:decoration-disha-purple cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
            >
              Privacy Policy
            </button>
          </p>
        </main>

        {/* Bottom Spacer for vertical balance */}
        <div className="h-2" aria-hidden="true" />
      </div>
    </div>
  );
}

export default LoginPage;
