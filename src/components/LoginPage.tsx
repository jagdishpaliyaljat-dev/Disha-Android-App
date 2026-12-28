import React, { useEffect, useState } from "react";
import {
  Mail,
  Smartphone,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  CirclePlus,
  LogIn,
  X,
} from "lucide-react";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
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
import { InlineSpinner } from "./ui/LoadingScreen";
import { productionMonitor } from "../utils/productionMonitoring";
import {
  isNativePlatform,
  getOAuthRedirectUrl,
  registerMobileDeepLinkListener,
  saveNativeOrWebPassword,
  getNativeSavedPassword,
} from "../utils/mobileAuthService";
// Guest Mode permanently removed — login is mandatory.
import { triggerHaptic } from "../utils/audioFeedback";
import { trackLogin, trackSignup } from "../utils/analytics";

interface LoginPageProps {
  onLoginSuccess: (profile: UserProfile) => void;
  onClose?: () => void;
  isMandatory?: boolean;
  allowGuestMode?: boolean;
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
  isMandatory = true,
  allowGuestMode = false,
  initialMode = "signin",
}: LoginPageProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  // One-time cleanup of the legacy plaintext identifier key.
  React.useEffect(() => {
    try { window.localStorage?.removeItem("disha_last_login_email"); } catch { /* ignore */ }
  }, []);
  const [signupPhone, setSignupPhone] = useState("");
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
    if (nextMode === "signup") {
      const parsed = parseLoginIdentifier(email);
      if (parsed?.kind === "phone") {
        setSignupPhone(parsed.phone);
        setEmail("");
      }
    }
    setAuthMode(nextMode);
    if (nextMode !== "signup") {
      setSignupPhone("");
    }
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

    const trimmedEmail = email.trim();
    const parsedIdentifier = parseLoginIdentifier(trimmedEmail);
    let resolvedSignupEmail = "";
    let resolvedSignupPhone: string | null = null;

    if (authMode === "signup") {
      if (!EMAIL_PATTERN.test(trimmedEmail)) {
        setConfigNotice("Please enter a valid email address.");
        return;
      }
      const normalizedSignupPhone = normalizeIndianMobile(signupPhone);
      if (!normalizedSignupPhone) {
        setConfigNotice("Please enter a valid 10-digit mobile number.");
        return;
      }
      if (password.length < 6) {
        setConfigNotice("Password must be at least 6 characters.");
        return;
      }
      resolvedSignupEmail = trimmedEmail;
      resolvedSignupPhone = normalizedSignupPhone;
    } else {
      if (!parsedIdentifier) {
        setConfigNotice("Please enter a valid email address or 10-digit mobile number.");
        return;
      }

      if (authMode === "reset" && parsedIdentifier.kind === "phone") {
        setConfigNotice("Password reset link requires a valid email address. Enter the email linked to your account, or sign in with your existing password.");
        return;
      }

      if (authMode !== "reset" && password.length < 6) {
        setConfigNotice("Password must be at least 6 characters.");
        return;
      }
    }

    if (!isSupabaseConfigured()) {
      setConfigNotice("Supabase credentials not configured in environment.");
      return;
    }

    const authEmail = authMode === "signup" ? resolvedSignupEmail : parsedIdentifier!.authEmail;
    const displayIdentifier = authMode === "signup" ? resolvedSignupEmail : parsedIdentifier!.displayValue;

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
          parsedIdentifier?.kind === "phone" &&
          Boolean(supabaseUrl) &&
          Boolean(supabaseAnonKey) &&
          typeof edgeFetch === "function" &&
          typeof supabase.auth.setSession === "function";

        let handledByUnifiedEdge = false;
        if (canUseUnifiedEdge && parsedIdentifier?.kind === "phone") {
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
          "This email is already registered. Check your password or tap Forgot password?";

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
        const rawMsg = String(error.message || "");
        const isTimeout = /abort|timed?\s*out/i.test(rawMsg);
        setConfigNotice(
          isTimeout
            ? "Connection timed out. Please check your internet and try again."
            : rawMsg || "Unable to send password reset link."
        );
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

  // Guest mode removed — login is mandatory.

  const headingText =
    authMode === "signup"
      ? "Create your account"
      : authMode === "reset"
      ? "Reset your password"
      : authMode === "update-password"
      ? "Set a new password"
      : "Welcome back";

  const subtitleText =
    authMode === "signup"
      ? "Start practicing official PYQs & OMR mock tests"
      : authMode === "reset"
      ? "Enter your email to receive a password reset link"
      : authMode === "update-password"
      ? "Choose a strong password for your DISHA PYQ account"
      : "Sign in to continue your exam preparation";

  const submitLabel =
    authMode === "signup"
      ? "Create Account"
      : authMode === "reset"
      ? "Send Reset Link"
      : authMode === "update-password"
      ? "Update Password"
      : "Sign In";

  return (
    <MotionConfig reducedMotion="user">
    <div className="fixed inset-0 z-[100] bg-[var(--disha-bg-canvas)] text-[var(--disha-text-primary)] overflow-y-auto overflow-x-hidden selection:bg-disha-purple selection:text-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Subtle Focused Study Desk backdrop (Royal Purple / Indigo / Amber tint) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-[0.48] dark:opacity-[0.22]"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 80% 52% at 15% 0%, rgba(109, 40, 217, 0.14), transparent 65%), radial-gradient(ellipse 65% 48% at 92% 12%, rgba(76, 29, 149, 0.10), transparent 65%), radial-gradient(ellipse 50% 40% at 50% 100%, rgba(245, 158, 11, 0.08), transparent 70%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.28] dark:opacity-[0.12]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(109, 40, 217, 0.16) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
            maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.6), transparent 55%)",
            WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0.6), transparent 55%)",
          }}
        />
      </div>

      <div className="relative z-10 min-h-full flex flex-col px-4 sm:px-6 py-5 sm:py-8">
        {/* Top bar: close button (only when non-mandatory) */}
        {!isMandatory && onClose && (
          <div className="w-full max-w-[440px] mx-auto flex justify-end mb-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in"
              className="w-12 h-12 rounded-2xl bg-white dark:bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] text-[var(--disha-text-secondary)] dark:text-slate-300 hover:text-[var(--disha-text-primary)] dark:hover:text-white shadow-xs flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Focused single-column native app auth layout on all screen sizes */}
        <div className="w-full max-w-[440px] mx-auto my-auto py-2 sm:py-4">
          <div className="w-full">
            {/* App Brand Header (instant-visible, never stuck at opacity 0) */}
            <div className="flex flex-col items-center text-center">
              <div className="relative w-[76px] h-[76px] rounded-[20px] bg-white border border-[var(--disha-border-subtle)] shadow-[0_10px_24px_-10px_rgba(76,29,149,0.18)] ring-1 ring-disha-purple/20 flex items-center justify-center overflow-hidden p-1.5">
                <AppLogo size="lg" variant="icon" showText={false} />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span className="text-sm font-bold tracking-[0.2em] text-[var(--disha-text-primary)] dark:text-white">
                  DISHA
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-disha-purple-deep text-white text-xs font-bold tracking-widest leading-none shadow-2xs">
                  PYQ
                </span>
              </div>
              <h1 className="mt-3 text-2xl leading-tight font-bold tracking-tight text-[var(--disha-text-primary)] dark:text-white">
                {headingText}
              </h1>
              <p className="text-sm text-[var(--disha-text-muted)] dark:text-slate-400 font-medium mt-1 leading-relaxed">
                {subtitleText}
              </p>

              {/* Slim feature cue strip */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
                {["PYQs 2010–2026", "Practice & Test", "Mistake Bank"].map((label) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-surface)] border border-disha-purple/20 dark:border-[var(--disha-border-subtle)] text-xs font-semibold text-[var(--disha-text-primary)] dark:text-slate-200"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light" aria-hidden="true" />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* Elevated Form Card */}
            <section className="mt-5 bg-[var(--disha-bg-surface)] rounded-[20px] border border-[var(--disha-border-subtle)] shadow-card overflow-hidden">
              {/* Signature Royal Purple → Indigo hairline accent */}
              <div
                aria-hidden="true"
                className="h-1 w-full bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo"
              />

              <div className="p-5 sm:p-7">

                {/* Mode Switcher — silky sliding segmented control */}
                {authMode === "signin" || authMode === "signup" ? (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="relative grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "signin"}
                      disabled={isLoading}
                      onClick={() => switchMode("signin")}
                      className={`relative z-10 min-h-[44px] rounded-xl text-sm font-bold transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple flex items-center justify-center gap-2 ${
                        authMode === "signin"
                          ? "text-[var(--disha-text-primary)] dark:text-white"
                          : "text-[var(--disha-text-muted)] dark:text-slate-300 hover:text-[var(--disha-text-primary)] dark:hover:text-white"
                      }`}
                    >
                      {authMode === "signin" && (
                        <motion.span
                          layoutId="auth-mode-active-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-white dark:bg-[var(--disha-bg-surface)] shadow-xs border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)]"
                          aria-hidden="true"
                        />
                      )}
                      <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Sign In</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "signup"}
                      disabled={isLoading}
                      onClick={() => switchMode("signup")}
                      className={`relative z-10 min-h-[44px] rounded-xl text-sm font-bold transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple flex items-center justify-center gap-2 ${
                        authMode === "signup"
                          ? "text-[var(--disha-text-primary)] dark:text-white"
                          : "text-[var(--disha-text-muted)] dark:text-slate-300 hover:text-[var(--disha-text-primary)] dark:hover:text-white"
                      }`}
                    >
                      {authMode === "signup" && (
                        <motion.span
                          layoutId="auth-mode-active-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-white dark:bg-[var(--disha-bg-surface)] shadow-xs border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)]"
                          aria-hidden="true"
                        />
                      )}
                      <CirclePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Create Account</span>
                    </button>
                  </div>
                ) : authMode === "reset" ? (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => switchMode("signin")}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-ink-700 text-xs font-bold text-[var(--disha-text-primary)] dark:text-disha-purple-light hover:bg-disha-purple/15 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Back to Sign In</span>
                  </button>
                ) : null}

                {/* Email / Mobile & Password Form */}
                <form
                  key={authMode}
                  method="post"
                  action="#"
                  onSubmit={handleEmailSubmit}
                  noValidate
                  className="mt-5 space-y-4"
                >
                  {authMode === "signup" && (
                    <div>
                      <label
                        htmlFor="login-fullname"
                        className="block text-xs font-semibold text-[var(--disha-text-primary)] dark:text-slate-200 mb-1.5"
                      >
                        Full Name
                      </label>
                      <div className="relative group">
                        <User className="w-4 h-4 text-disha-purple dark:text-disha-purple-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" aria-hidden="true" />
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] text-base text-[var(--disha-text-primary)] dark:text-slate-100 placeholder:text-[var(--disha-text-muted)] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-[var(--disha-bg-surface)] focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/20 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </div>
                  )}

                  {authMode !== "update-password" && (
                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-semibold text-[var(--disha-text-primary)] dark:text-slate-200 mb-1.5"
                      >
                        {authMode === "reset"
                          ? "Email address"
                          : authMode === "signup"
                          ? "Email Address *"
                          : "Email or Mobile Number"}
                      </label>
                      <div className="relative">
                        {authMode === "signin" && parseLoginIdentifier(email)?.kind === "phone" ? (
                          <Smartphone className="w-4 h-4 text-disha-purple dark:text-disha-purple-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        ) : (
                          <Mail className="w-4 h-4 text-disha-purple dark:text-disha-purple-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        )}
                        <input
                          id="login-email"
                          name="email"
                          type="email"
                          required={authMode === "signup" || authMode === "reset"}
                          aria-required={authMode === "signup" || authMode === "reset" ? "true" : undefined}
                          aria-label={
                            authMode === "reset"
                              ? "Email address"
                              : authMode === "signup"
                              ? "Email Address"
                              : "Email or Mobile Number"
                          }
                          inputMode={authMode === "reset" || authMode === "signup" ? "email" : "text"}
                          autoComplete={authMode === "signup" ? "email" : "username"}
                          value={email}
                          onChange={(e) => {
                            userEditedRef.current = true;
                            setEmail(e.target.value);
                          }}
                          placeholder={
                            authMode === "reset" || authMode === "signup"
                              ? "student@example.com"
                              : "10-digit mobile or email"
                          }
                          disabled={isLoading}
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] text-base text-[var(--disha-text-primary)] dark:text-slate-100 placeholder:text-[var(--disha-text-muted)] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-[var(--disha-bg-surface)] focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/20 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </div>
                  )}

                  {authMode === "signup" && (
                    <div>
                      <label
                        htmlFor="login-mobile"
                        className="block text-xs font-semibold text-[var(--disha-text-primary)] dark:text-slate-200 mb-1.5"
                      >
                        Mobile Number *
                      </label>
                      <div className="relative">
                        <Smartphone className="w-4 h-4 text-disha-purple dark:text-disha-purple-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <input
                          id="login-mobile"
                          name="tel"
                          type="tel"
                          required
                          aria-required="true"
                          aria-label="Mobile Number"
                          inputMode="tel"
                          autoComplete="tel-national"
                          value={signupPhone}
                          onChange={(e) => {
                            userEditedRef.current = true;
                            setSignupPhone(e.target.value);
                          }}
                          placeholder="10-digit mobile number"
                          disabled={isLoading}
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] text-base text-[var(--disha-text-primary)] dark:text-slate-100 placeholder:text-[var(--disha-text-muted)] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-[var(--disha-bg-surface)] focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/20 transition-ui disabled:opacity-60 tabular-nums"
                        />
                      </div>
                    </div>
                  )}

                  {authMode !== "reset" && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor={authMode === "update-password" ? "login-new-password" : "login-password"}
                          className="block text-xs font-semibold text-[var(--disha-text-primary)] dark:text-slate-200"
                        >
                          {authMode === "update-password" ? "New Password" : "Password"}
                        </label>
                        {authMode === "signin" && (
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => switchMode("reset")}
                            className="min-h-[48px] inline-flex items-center px-1 -my-2 text-xs font-semibold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-disha-purple dark:text-disha-purple-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <input
                          id={authMode === "update-password" ? "login-new-password" : "login-password"}
                          name="password"
                          type={showPassword ? "text" : "password"}
                          aria-label={authMode === "update-password" ? "New Password" : "Password"}
                          autoComplete={authMode === "signin" ? "current-password" : "new-password"}
                          minLength={6}
                          value={password}
                          onChange={(e) => {
                            userEditedRef.current = true;
                            setPassword(e.target.value);
                          }}
                          placeholder="Minimum 6 characters"
                          disabled={isLoading}
                          className="w-full min-h-[48px] pl-10 pr-12 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] text-base text-[var(--disha-text-primary)] dark:text-slate-100 placeholder:text-[var(--disha-text-muted)] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-[var(--disha-bg-surface)] focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/20 transition-ui disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full flex items-center justify-center text-[var(--disha-text-muted)] dark:text-slate-400 hover:text-disha-purple dark:hover:text-white transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                        >
                          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {authMode === "update-password" && (
                    <div>
                      <label
                        htmlFor="login-confirm-password"
                        className="block text-xs font-semibold text-[var(--disha-text-primary)] dark:text-slate-200 mb-1.5"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-disha-purple dark:text-disha-purple-light absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <input
                          id="login-confirm-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          disabled={isLoading}
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] text-base text-[var(--disha-text-primary)] dark:text-slate-100 placeholder:text-[var(--disha-text-muted)] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-[var(--disha-bg-surface)] focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/20 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </div>
                  )}

                  {/* Inline Status Notices (above submit button so visible above mobile keyboard) */}
                  <div aria-live="polite" className="space-y-2 empty:hidden">
                    <AnimatePresence mode="popLayout">
                      {configNotice && (
                        <motion.div
                          key="auth-error-notice"
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.18 }}
                          role="alert"
                          className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300 leading-relaxed text-center"
                        >
                          {configNotice}
                        </motion.div>
                      )}

                      {successNotice && (
                        <motion.div
                          key="auth-success-notice"
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.18 }}
                          role="status"
                          className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl text-xs font-medium text-emerald-800 dark:text-emerald-300 leading-relaxed text-center flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{successNotice}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[52px] py-3 px-6 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-base shadow-card active:scale-[0.985] transition-ui cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple dark:focus-visible:ring-offset-ink-800"
                  >
                    {activeAction === "email" ? (
                      <InlineSpinner size="sm" />
                    ) : (
                      <>
                        <span>{submitLabel}</span>
                        <ArrowRight className="w-5 h-5 text-white/90 shrink-0" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>
              </div>
            </section>

            {/* Guest mode permanently removed — login is mandatory. */}

            {/* Trust pill */}
            <div className="mt-3.5 w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[var(--disha-bg-subtle)] dark:bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] flex items-center justify-center gap-2 text-center">
              <ShieldCheck className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium text-[var(--disha-text-secondary)] dark:text-slate-200">
                Encrypted cloud sync for bookmarks &amp; mock history
              </span>
            </div>

            <p className="mt-3 px-2 text-xs font-medium text-[var(--disha-text-muted)] dark:text-slate-400 text-center leading-relaxed">
              By continuing, you agree to our{" "}
              <a
                href="/terms-of-service"
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = "/terms-of-service";
                }}
                className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/35 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
              >
                Terms of Service
              </a>{" "}
              and{" "}
              <a
                href="/privacy-policy"
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = "/privacy-policy";
                }}
                className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/35 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
              >
                Privacy Policy
              </a>
            </p>
          </div>
        </div>

        {/* Bottom Spacer for vertical balance */}
        <div className="h-2" aria-hidden="true" />
      </div>
    </div>
    </MotionConfig>
  );
}

export default LoginPage;
