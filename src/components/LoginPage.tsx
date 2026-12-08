import React, { useEffect, useState } from "react";
import {
  Mail,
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
import { UserProfile } from "../types";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { AppLogo } from "./AppLogo";
import { productionMonitor } from "../utils/productionMonitoring";
import {
  isNativePlatform,
  initNativeSocialLogin,
  getOAuthRedirectUrl,
  openOAuthBrowser,
  performNativeGoogleLogin,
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
type ActiveAuthAction = "email" | "google" | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LAST_LOGIN_EMAIL_KEY = "disha_last_login_email";

function readLastLoginEmail(): string {
  try {
    if (typeof window === "undefined") return "";
    return window.localStorage?.getItem(LAST_LOGIN_EMAIL_KEY) || "";
  } catch {
    return "";
  }
}

function persistLastLoginEmail(email: string): void {
  try {
    if (typeof window === "undefined") return;
    const clean = email.trim();
    if (clean) {
      window.localStorage?.setItem(LAST_LOGIN_EMAIL_KEY, clean);
    }
  } catch {
    // Ignore storage errors in private contexts
  }
}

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
  const [email, setEmail] = useState(() => (initialMode === "update-password" ? "" : readLastLoginEmail()));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeAction, setActiveAction] = useState<ActiveAuthAction>(null);
  const activeActionRef = React.useRef<ActiveAuthAction>(null);
  const fullNameInputRef = React.useRef<HTMLInputElement | null>(null);
  const autoSwitchedFromSignInRef = React.useRef(false);
  const didAttemptSavedPasswordRef = React.useRef(false);
  const setActionState = (next: ActiveAuthAction) => {
    activeActionRef.current = next;
    setActiveAction(next);
  };
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const isLoading = activeAction !== null;
  const onLoginSuccessRef = React.useRef(onLoginSuccess);
  onLoginSuccessRef.current = onLoginSuccess;

  // Never show banner ads on the login screen; pre-warm native Google Sign-In SDK
  useEffect(() => {
    import("../utils/admobService")
      .then(({ hideBannerAd }) => hideBannerAd().catch(() => {}))
      .catch(() => {});
    if (isNativePlatform()) {
      initNativeSocialLogin().catch(() => {});
    }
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
      if (isCancelled || !saved || activeActionRef.current !== null) return;
      setEmail(saved.email);
      setPassword(saved.password);
      persistLastLoginEmail(saved.email);
      setConfigNotice(null);
      setSuccessNotice("Signing in with saved credentials...");
      setActionState("email");
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: saved.email,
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
          setConfigNotice(err?.message || "Saved password sign-in failed.");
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
    autoSwitchedFromSignInRef.current = false;
    setAuthMode(nextMode);
    setConfigNotice(null);
    setSuccessNotice(null);
    if (nextMode === "reset") {
      setShowPassword(false);
    }
  };

  // Establish user profile immediately from a verified Supabase session (remote profile merges in App.tsx)
  const syncProfileFromSession = async (
    session: any,
    method: "google" | "email" = "google",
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

    const profile: UserProfile = {
      id: session.user.id,
      email: session.user.email || "",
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

  // Listen for mobile deep links when OAuth or email verification completes in external browser
  useEffect(() => {
    const cleanup = registerMobileDeepLinkListener(
      async (session) => {
        if (session?.user) {
          const provider = session.user.app_metadata?.provider === "email" ? "email" : "google";
          setSuccessNotice("Login successful! Welcome back.");
          await syncProfileFromSession(session, provider);
        }
      },
      (errorMsg) => {
        setActionState(null);
        setSuccessNotice(null);
        setConfigNotice(`Google Sign-In failed: ${errorMsg}`);
      }
    );

    return cleanup;
  }, []);

  // Email & Password Sign In / Sign Up / Password Reset / Password Update handler
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeActionRef.current !== null) return;

    const trimmedEmail = email.trim();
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

    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setConfigNotice("Please enter a valid email address.");
      return;
    }

    if (authMode !== "reset" && password.length < 6) {
      setConfigNotice("Password must be at least 6 characters.");
      return;
    }

    if (!isSupabaseConfigured()) {
      setConfigNotice("Supabase credentials not configured in environment.");
      return;
    }

    setActionState("email");
    productionMonitor.recordUserJourney("login", "start");
    triggerHaptic("light");

    try {
      if (authMode === "signin") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          if (isInvalidCredentialsError(error.message)) {
            autoSwitchedFromSignInRef.current = true;
            setAuthMode("signup");
            setConfigNotice(null);
            setSuccessNotice("New account? Enter your full name below to continue.");
            setActionState(null);
            setTimeout(() => fullNameInputRef.current?.focus(), 0);
            return;
          }
          setConfigNotice(error.message || "Invalid email or password.");
          setActionState(null);
          return;
        }

        if (data?.session?.user) {
          persistLastLoginEmail(trimmedEmail);
          setSuccessNotice("Login successful! Welcome back.");
          await Promise.race([
            saveNativeOrWebPassword(trimmedEmail, password),
            new Promise<void>((r) => setTimeout(r, isNativePlatform() ? 12000 : 500)),
          ]);
          await syncProfileFromSession(data.session, "email");
          return;
        }

        setConfigNotice("Sign in could not be completed. Please try again.");
        setActionState(null);
        return;
      }

      if (authMode === "signup") {
        const wasAutoSwitched = autoSwitchedFromSignInRef.current;
        autoSwitchedFromSignInRef.current = false;
        const redirectTo = getOAuthRedirectUrl();
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: redirectTo,
            ...(trimmedName ? { data: { full_name: trimmedName } } : {}),
          },
        });

        if (error) {
          if (wasAutoSwitched && isExistingAccountError(error.message)) {
            setAuthMode("signin");
            setConfigNotice("This email is already registered. Check your password or tap Forgot password?");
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
          setConfigNotice("This email is already registered. Check your password or tap Forgot password?");
          setActionState(null);
          return;
        }

        if (data?.session?.user) {
          persistLastLoginEmail(trimmedEmail);
          setSuccessNotice("Account created! Welcome to DISHA PYQ.");
          await Promise.race([
            saveNativeOrWebPassword(trimmedEmail, password, trimmedName || undefined),
            new Promise<void>((r) => setTimeout(r, 12000)),
          ]);
          await syncProfileFromSession(data.session, "email", true, trimmedName);
          return;
        }

        if (data?.user) {
          persistLastLoginEmail(trimmedEmail);
          void saveNativeOrWebPassword(trimmedEmail, password, trimmedName || undefined);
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
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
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
      setConfigNotice(err?.message || "Authentication failed. Please try again.");
      setActionState(null);
    }
  };

  // Start Google Sign-In via In-App Chrome Custom Tab / Web OAuth Flow
  const startBrowserOAuth = async (loginHint?: string) => {
    setConfigNotice(null);
    setSuccessNotice("Connecting to Google Sign-In...");
    setActionState("google");

    try {
      const redirectTo = getOAuthRedirectUrl();
      const queryParams: Record<string, string> = {
        access_type: "offline",
      };
      if (loginHint && loginHint.trim()) {
        queryParams.login_hint = loginHint.trim();
      } else {
        queryParams.prompt = "select_account";
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams,
        },
      });

      if (error) {
        setActionState(null);
        setSuccessNotice(null);
        console.warn("Supabase Google OAuth error:", error.message);
        if (error.message?.toLowerCase().includes("not enabled")) {
          setConfigNotice("Google Sign-In is initializing. Please try again or continue as Guest.");
        } else {
          setConfigNotice(`Authentication notice: ${error.message}`);
        }
      } else if (data?.url) {
        await openOAuthBrowser(data.url);
        if (isNativePlatform()) {
          setActionState(null);
        } else {
          setTimeout(() => {
            if (activeActionRef.current === "google") setActionState(null);
          }, 5000);
        }
        setTimeout(() => {
          setSuccessNotice((prev) => (prev === "Connecting to Google Sign-In..." ? null : prev));
        }, 4000);
      } else {
        setActionState(null);
        setSuccessNotice(null);
        setConfigNotice("Unable to open Google Sign-In. Please check your internet connection.");
      }
    } catch (err: any) {
      setActionState(null);
      setSuccessNotice(null);
      setConfigNotice(`Login error: ${err?.message || "Failed to initialize Google Sign-In."}`);
    }
  };

  // Primary Google Login Handler
  const handleGoogleLogin = async () => {
    if (activeActionRef.current !== null) return;

    setActionState("google");
    setConfigNotice(null);
    setSuccessNotice(null);
    productionMonitor.recordUserJourney("login", "start");
    triggerHaptic("light");

    try {
      if (!isSupabaseConfigured()) {
        setConfigNotice("Supabase credentials not configured in environment.");
        setActionState(null);
        return;
      }

      if (isNativePlatform()) {
        setSuccessNotice("Opening Google Sign-In...");
        const nativeRes = await performNativeGoogleLogin();

        if (nativeRes.cancelled) {
          setSuccessNotice(null);
          setActionState(null);
          return;
        }

        if (nativeRes.success && nativeRes.session?.user) {
          setSuccessNotice("Login successful! Welcome back.");
          await syncProfileFromSession(nativeRes.session, "google");
          return;
        }

        // Strictly keep Google Sign-In 100% inside the native app — no external Chrome/website OAuth fallback
        console.warn("[LoginPage] Native Google Sign-In did not complete:", nativeRes.error || "no session");
        setSuccessNotice(null);
        setConfigNotice(
          nativeRes.error ||
            "Google Sign-In could not complete inside the app. Please ensure a Google account is active on this device or use Email & Password."
        );
        setActionState(null);
        return;
      }

      await startBrowserOAuth();
    } catch (err: any) {
      console.warn("Login attempt error:", err);
      setSuccessNotice(null);
      setConfigNotice(`Login note: ${err?.message || "Failed to initialize login."}`);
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
    <div className="fixed inset-0 z-[100] bg-[#F8FAFC] dark:bg-[#130E26] text-slate-900 dark:text-slate-50 overflow-y-auto overflow-x-hidden selection:bg-[#7045D8] selection:text-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Subtle institutional radial wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(112,69,216,0.08),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(167,139,250,0.12),transparent_55%)]"
      />

      <div className="relative z-10 min-h-full flex flex-col justify-between px-4 sm:px-6 py-4 sm:py-8">
        {/* Top Skip Bar */}
        <div className="w-full max-w-[400px] mx-auto flex justify-end items-center min-h-[44px]">
          {!isMandatory && onClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/90 dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors shadow-2xs cursor-pointer text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <span>Skip</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Center Minimal Card */}
        <main className="w-full max-w-[400px] mx-auto my-auto py-3">
          {/* Compact Institutional Header */}
          <div className="flex flex-col items-center text-center mb-5">
            <div className="mb-3 p-1.5 rounded-2xl bg-white dark:bg-[#1B1536] border border-slate-200/80 dark:border-[#31275E] shadow-xs">
              <AppLogo size="lg" variant="icon" showText={false} />
            </div>
            <div className="inline-flex items-center gap-1.5 mb-2">
              <span className="text-xs font-extrabold tracking-[0.14em] uppercase text-slate-500 dark:text-slate-400">
                DISHA
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#7045D8] text-white text-[10px] font-black tracking-wider uppercase">
                PYQ
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight">
              {headingText}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1">
              {subtitleText}
            </p>
          </div>

          {/* Primary Surface Card */}
          <section className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200/90 dark:border-[#31275E] shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.35)] p-5 sm:p-6 space-y-4">
            {/* Mode Switcher */}
            {authMode === "signin" || authMode === "signup" ? (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#130E26] border border-slate-200/60 dark:border-[#31275E]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signin"}
                  disabled={isLoading}
                  onClick={() => switchMode("signin")}
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                    authMode === "signin"
                      ? "bg-white dark:bg-[#241D48] text-slate-900 dark:text-white shadow-2xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signup"}
                  disabled={isLoading}
                  onClick={() => switchMode("signup")}
                  className={`min-h-[44px] rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                    authMode === "signup"
                      ? "bg-white dark:bg-[#241D48] text-slate-900 dark:text-white shadow-2xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  Create Account
                </button>
              </div>
            ) : authMode === "reset" ? (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => switchMode("signin")}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-1 text-xs font-bold text-[#7045D8] dark:text-[#A78BFA] hover:underline cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] rounded-md"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            ) : null}

            {/* Email & Password Form */}
            <form method="post" action="#" onSubmit={handleEmailSubmit} noValidate className="space-y-3.5">
              {authMode === "signup" && (
                <div>
                  <label
                    htmlFor="login-fullname"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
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
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-slate-50/70 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#7045D8] dark:focus:border-[#A78BFA] focus:ring-2 focus:ring-[#7045D8]/20 transition-all disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              {authMode !== "update-password" && (
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@example.com"
                      disabled={isLoading}
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-slate-50/70 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#7045D8] dark:focus:border-[#A78BFA] focus:ring-2 focus:ring-[#7045D8]/20 transition-all disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              {authMode !== "reset" && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor={authMode === "update-password" ? "login-new-password" : "login-password"}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {authMode === "update-password" ? "New Password" : "Password"}
                    </label>
                    {authMode === "signin" && (
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => switchMode("reset")}
                        className="min-h-[44px] inline-flex items-center px-1 -my-2 text-xs font-semibold text-[#7045D8] dark:text-[#A78BFA] hover:underline cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] rounded-sm"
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
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      disabled={isLoading}
                      className="w-full min-h-[46px] pl-10 pr-12 rounded-xl bg-slate-50/70 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#7045D8] dark:focus:border-[#A78BFA] focus:ring-2 focus:ring-[#7045D8]/20 transition-all disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {authMode === "update-password" && (
                <div>
                  <label
                    htmlFor="login-confirm-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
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
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-slate-50/70 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#7045D8] dark:focus:border-[#A78BFA] focus:ring-2 focus:ring-[#7045D8]/20 transition-all disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] active:scale-[0.99] text-white font-bold text-sm shadow-sm shadow-[#7045D8]/25 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#7045D8]"
              >
                {activeAction === "email" ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span>{submitLabel}</span>
                )}
              </button>
            </form>

            {/* Inline Status Notices */}
            <div aria-live="polite" className="space-y-2 empty:hidden">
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
            </div>

            {authMode !== "update-password" && (
              <>
                {/* Divider */}
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-[#31275E]" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    or
                  </span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-[#31275E]" />
                </div>

                {/* Continue with Google Button */}
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isLoading}
                  className="w-full min-h-[46px] py-2.5 px-4 bg-white dark:bg-[#241D48] border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8]/60 dark:hover:border-[#A78BFA]/60 hover:bg-slate-50 dark:hover:bg-[#31275E] text-slate-800 dark:text-slate-100 rounded-xl flex items-center justify-center gap-3 shadow-2xs active:scale-[0.99] transition-all cursor-pointer font-bold text-sm disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
                >
                  {activeAction === "google" ? (
                    <div className="w-5 h-5 border-2 border-[#7045D8] dark:border-[#A78BFA] border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0 p-0.5">
                        <svg className="w-full h-full" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 1.2-4.53z"
                          />
                        </svg>
                      </span>
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>
              </>
            )}
          </section>

          {/* Guest Mode & Legal Footer */}
          <div className="mt-4 space-y-3">
            {authMode !== "update-password" && (
              <button
                type="button"
                onClick={handleContinueAsGuest}
                disabled={isLoading}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 bg-white/80 dark:bg-[#1B1536] hover:bg-white dark:hover:bg-[#241D48] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-[#31275E] transition-all cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
              >
                <UserCheck className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA] shrink-0" />
                <span>Continue as Guest</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Encrypted cloud sync for bookmarks &amp; mock history</span>
            </div>

            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center leading-relaxed">
              By continuing, you agree to our{" "}
              <button
                type="button"
                onClick={() => {
                  window.location.href = "/terms-of-service";
                }}
                className="text-[#7045D8] dark:text-[#A78BFA] font-bold hover:underline cursor-pointer"
              >
                Terms of Service
              </button>{" "}
              and{" "}
              <button
                type="button"
                onClick={() => {
                  window.location.href = "/privacy-policy";
                }}
                className="text-[#7045D8] dark:text-[#A78BFA] font-bold hover:underline cursor-pointer"
              >
                Privacy Policy
              </button>
            </p>
          </div>
        </main>

        {/* Bottom Spacer for vertical balance */}
        <div className="h-2" aria-hidden="true" />
      </div>
    </div>
  );
}

export default LoginPage;
