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
  BookOpenCheck,
  Sparkles,
  ListChecks,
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

  const featureHighlights = [
    {
      icon: BookOpenCheck,
      title: "Complete PYQ Collection",
      desc: "RPSC & RSSB previous year questions from 2010 to December 2026.",
      tone: "text-[#0B1F5B] dark:text-[#93C5FD] bg-[#EEF3FF] dark:bg-[#155EEF]/15 border-[#155EEF]/20 dark:border-[#155EEF]/30",
    },
    {
      icon: ListChecks,
      title: "Practice & Test Mode",
      desc: "Practice at your own pace or take real exam-like timed tests.",
      tone: "text-[#155EEF] dark:text-[#93C5FD] bg-[#EEF3FF] dark:bg-[#155EEF]/15 border-[#155EEF]/20 dark:border-[#155EEF]/30",
    },
    {
      icon: Sparkles,
      title: "Smart Mistake Bank",
      desc: "Incorrect answers are saved automatically so you can retry and improve.",
      tone: "text-[#0B1F5B] dark:text-[#FFB800] bg-[#FFB800]/15 dark:bg-[#FFB800]/15 border-[#FFB800]/35 dark:border-[#FFB800]/30",
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
    <div className="fixed inset-0 z-[100] bg-white dark:bg-ink-900 text-[#0B1F5B] dark:text-slate-50 overflow-y-auto overflow-x-hidden selection:bg-[#155EEF] selection:text-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Subtle Material 3 EduTech backdrop (Navy / Royal Blue / Gold tint) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-[0.48] dark:opacity-[0.22]"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 80% 52% at 15% 0%, rgba(21, 94, 239, 0.12), transparent 65%), radial-gradient(ellipse 65% 48% at 92% 12%, rgba(11, 31, 91, 0.09), transparent 65%), radial-gradient(ellipse 50% 40% at 50% 100%, rgba(255, 184, 0, 0.09), transparent 70%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.28] dark:opacity-[0.12]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(11, 31, 91, 0.16) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
            maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.6), transparent 55%)",
            WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0.6), transparent 55%)",
          }}
        />
      </div>

      <div className="relative z-10 min-h-full flex flex-col px-4 sm:px-6 lg:px-10 py-5 sm:py-8">
        {/* Top bar: close button (only when non-mandatory) */}
        {!isMandatory && onClose && (
          <div className="w-full max-w-[440px] lg:max-w-5xl mx-auto flex justify-end mb-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in"
              className="w-12 h-12 rounded-2xl bg-white dark:bg-ink-800 border border-[#CBD5E1] dark:border-ink-600 text-[#334155] dark:text-slate-300 hover:text-[#0B1F5B] dark:hover:text-white shadow-xs flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Responsive centered shell: focused single-column on mobile, balanced split showcase on desktop */}
        <div className="w-full max-w-[440px] lg:max-w-5xl mx-auto my-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_440px] lg:gap-12 xl:gap-16 items-center py-2 sm:py-4">
          {/* Desktop Editorial Brand Column */}
          <aside className="hidden lg:flex flex-col pr-2">
            <div className="inline-flex items-center gap-3.5 self-start">
              <div className="w-16 h-16 rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_10px_24px_-10px_rgba(11,31,91,0.18)] ring-1 ring-[#FFB800]/30 flex items-center justify-center p-1.5 shrink-0">
                <AppLogo size="md" variant="icon" showText={false} />
              </div>
              <div>
                <div className="flex items-center gap-2 leading-none">
                  <span className="text-xl font-bold tracking-[0.14em] text-[#0B1F5B] dark:text-white">
                    DISHA
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#0B1F5B] text-[#FFB800] text-xs font-bold tracking-widest shadow-2xs">
                    PYQ
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-semibold tracking-[0.14em] uppercase text-[#155EEF] dark:text-[#93C5FD]">
                  RPSC &amp; RSSB Exam Prep
                </p>
              </div>
            </div>

            <h2 className="mt-8 text-3xl xl:text-[2.35rem] font-bold tracking-tight leading-[1.18] text-[#0B1F5B] dark:text-white">
              Prepare smarter with{" "}
              <span className="text-[#155EEF] dark:text-[#60A5FA]">
                official PYQs.
              </span>
            </h2>

            <p className="mt-3 text-base text-[#334155] dark:text-slate-300 leading-relaxed max-w-md">
              RPSC एवं RSSB परीक्षाओं के 2010 से दिसंबर 2026 तक के Previous Year Questions, Practice &amp; Test Mode और Mistake Bank — सब एक ही जगह।
            </p>

            {/* Minimal feature rows */}
            <ul className="mt-8 divide-y divide-[#E2E8F0] dark:divide-ink-600 border-y border-[#E2E8F0] dark:border-ink-600">
              {featureHighlights.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title} className="flex items-start gap-3.5 py-4">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${item.tone}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0B1F5B] dark:text-white leading-snug">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Minimal Year & Mode badge */}
            <div
              aria-hidden="true"
              className="mt-7 inline-flex items-center gap-2.5 self-start px-4 py-2.5 rounded-2xl bg-[#F4F7FC] dark:bg-ink-800 border border-[#E2E8F0] dark:border-ink-600"
            >
              <span className="px-2.5 py-0.5 rounded-lg bg-[#FFB800] text-[#0B1F5B] text-[11px] font-bold tabular-nums">
                2010 – 2026
              </span>
              <span className="text-xs font-semibold text-[#0B1F5B] dark:text-slate-200">
                Practice Mode · Test Mode · Mistake Bank
              </span>
            </div>
          </aside>

          {/* Main Auth Column (Full mobile view + Right desktop column) */}
          <div className="w-full">
            {/* Mobile Brand Header (instant-visible, never stuck at opacity 0) */}
            <div className="flex lg:hidden flex-col items-center text-center">
              <div className="relative w-[76px] h-[76px] rounded-[22px] bg-white border border-[#E2E8F0] shadow-[0_10px_24px_-10px_rgba(11,31,91,0.18)] ring-1 ring-[#FFB800]/35 flex items-center justify-center overflow-hidden p-1.5">
                <AppLogo size="lg" variant="icon" showText={false} />
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span className="text-sm font-bold tracking-[0.2em] text-[#0B1F5B] dark:text-white">
                  DISHA
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#0B1F5B] text-[#FFB800] text-xs font-bold tracking-widest leading-none shadow-2xs">
                  PYQ
                </span>
              </div>
              <h1 className="mt-3 text-2xl leading-tight font-bold tracking-tight text-[#0B1F5B] dark:text-white">
                {headingText}
              </h1>
              <p className="text-sm text-[#475569] dark:text-slate-400 font-medium mt-1 leading-relaxed">
                {subtitleText}
              </p>

              {/* Slim feature cue strip */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
                {["PYQs 2010–2026", "Practice & Test", "Mistake Bank"].map((label) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF3FF] dark:bg-ink-800 border border-[#155EEF]/15 dark:border-ink-600 text-[11px] font-semibold text-[#0B1F5B] dark:text-slate-200"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#155EEF] dark:bg-[#FFB800]" aria-hidden="true" />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* Elevated Form Card */}
            <section className="mt-5 lg:mt-0 bg-white dark:bg-ink-800 rounded-[24px] border border-[#E2E8F0] dark:border-ink-600 shadow-[0_18px_40px_-18px_rgba(11,31,91,0.22)] overflow-hidden">
              {/* Signature Navy → Royal Blue → Golden Yellow hairline accent */}
              <div
                aria-hidden="true"
                className="h-1 w-full bg-gradient-to-r from-[#0B1F5B] via-[#155EEF] to-[#FFB800]"
              />

              <div className="p-5 sm:p-7">
                {/* Desktop Card Heading */}
                <div className="hidden lg:block mb-5">
                  <h1 className="text-2xl font-bold tracking-tight text-[#0B1F5B] dark:text-white leading-tight">
                    {headingText}
                  </h1>
                  <p className="text-sm text-[#475569] dark:text-slate-400 mt-1 leading-relaxed">
                    {subtitleText}
                  </p>
                </div>

                {/* Mode Switcher — silky sliding segmented control */}
                {authMode === "signin" || authMode === "signup" ? (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="relative grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#EEF3FF] dark:bg-ink-900 border border-[#CBD5E1]/70 dark:border-ink-600"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "signin"}
                      disabled={isLoading}
                      onClick={() => switchMode("signin")}
                      className={`relative z-10 min-h-[44px] rounded-xl text-sm font-bold transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] flex items-center justify-center gap-2 ${
                        authMode === "signin"
                          ? "text-[#0B1F5B] dark:text-white"
                          : "text-[#475569] dark:text-slate-300 hover:text-[#0B1F5B] dark:hover:text-white"
                      }`}
                    >
                      {authMode === "signin" && (
                        <motion.span
                          layoutId="auth-mode-active-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-white dark:bg-ink-800 shadow-xs border border-[#CBD5E1]/80 dark:border-ink-600"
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
                      className={`relative z-10 min-h-[44px] rounded-xl text-sm font-bold transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] flex items-center justify-center gap-2 ${
                        authMode === "signup"
                          ? "text-[#0B1F5B] dark:text-white"
                          : "text-[#475569] dark:text-slate-300 hover:text-[#0B1F5B] dark:hover:text-white"
                      }`}
                    >
                      {authMode === "signup" && (
                        <motion.span
                          layoutId="auth-mode-active-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-white dark:bg-ink-800 shadow-xs border border-[#CBD5E1]/80 dark:border-ink-600"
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
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#EEF3FF] dark:bg-ink-700 text-xs font-bold text-[#0B1F5B] dark:text-[#93C5FD] hover:bg-[#E2ECFF] transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF]"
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
                        className="block text-xs font-semibold text-[#0B1F5B] dark:text-slate-200 mb-1.5"
                      >
                        Full Name
                      </label>
                      <div className="relative group">
                        <User className="w-4 h-4 text-[#155EEF] dark:text-[#93C5FD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" aria-hidden="true" />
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F4F7FC] dark:bg-ink-900 border border-[#CBD5E1] dark:border-ink-600 text-base text-[#0B1F5B] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-[#155EEF] dark:focus:border-[#60A5FA] focus:ring-4 focus:ring-[#155EEF]/15 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </div>
                  )}

                  {authMode !== "update-password" && (
                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-semibold text-[#0B1F5B] dark:text-slate-200 mb-1.5"
                      >
                        {authMode === "reset"
                          ? "Email address"
                          : authMode === "signup"
                          ? "Email Address *"
                          : "Email or Mobile Number"}
                      </label>
                      <div className="relative">
                        {authMode === "signin" && parseLoginIdentifier(email)?.kind === "phone" ? (
                          <Smartphone className="w-4 h-4 text-[#155EEF] dark:text-[#93C5FD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        ) : (
                          <Mail className="w-4 h-4 text-[#155EEF] dark:text-[#93C5FD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F4F7FC] dark:bg-ink-900 border border-[#CBD5E1] dark:border-ink-600 text-base text-[#0B1F5B] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-[#155EEF] dark:focus:border-[#60A5FA] focus:ring-4 focus:ring-[#155EEF]/15 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </div>
                  )}

                  {authMode === "signup" && (
                    <div>
                      <label
                        htmlFor="login-mobile"
                        className="block text-xs font-semibold text-[#0B1F5B] dark:text-slate-200 mb-1.5"
                      >
                        Mobile Number *
                      </label>
                      <div className="relative">
                        <Smartphone className="w-4 h-4 text-[#155EEF] dark:text-[#93C5FD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F4F7FC] dark:bg-ink-900 border border-[#CBD5E1] dark:border-ink-600 text-base text-[#0B1F5B] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-[#155EEF] dark:focus:border-[#60A5FA] focus:ring-4 focus:ring-[#155EEF]/15 transition-ui disabled:opacity-60 tabular-nums"
                        />
                      </div>
                    </div>
                  )}

                  {authMode !== "reset" && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor={authMode === "update-password" ? "login-new-password" : "login-password"}
                          className="block text-xs font-semibold text-[#0B1F5B] dark:text-slate-200"
                        >
                          {authMode === "update-password" ? "New Password" : "Password"}
                        </label>
                        {authMode === "signin" && (
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => switchMode("reset")}
                            className="min-h-[48px] inline-flex items-center px-1 -my-2 text-xs font-semibold text-[#155EEF] dark:text-[#93C5FD] hover:underline cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] rounded-sm"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#155EEF] dark:text-[#93C5FD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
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
                          className="w-full min-h-[48px] pl-10 pr-12 rounded-xl bg-[#F4F7FC] dark:bg-ink-900 border border-[#CBD5E1] dark:border-ink-600 text-base text-[#0B1F5B] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-[#155EEF] dark:focus:border-[#60A5FA] focus:ring-4 focus:ring-[#155EEF]/15 transition-ui disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full flex items-center justify-center text-[#475569] dark:text-slate-400 hover:text-[#155EEF] dark:hover:text-white transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF]"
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
                        className="block text-xs font-semibold text-[#0B1F5B] dark:text-slate-200 mb-1.5"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#155EEF] dark:text-[#93C5FD] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <input
                          id="login-confirm-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          disabled={isLoading}
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F4F7FC] dark:bg-ink-900 border border-[#CBD5E1] dark:border-ink-600 text-base text-[#0B1F5B] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-[#155EEF] dark:focus:border-[#60A5FA] focus:ring-4 focus:ring-[#155EEF]/15 transition-ui disabled:opacity-60"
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
                    className="w-full min-h-[52px] py-3 px-6 rounded-2xl bg-[#0B1F5B] hover:bg-[#102A78] text-white font-bold text-base shadow-[0_12px_26px_-10px_rgba(11,31,91,0.55)] active:scale-[0.985] transition-ui cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#155EEF] dark:focus-visible:ring-offset-ink-800"
                  >
                    {activeAction === "email" ? (
                      <InlineSpinner size="sm" />
                    ) : (
                      <>
                        <span>{submitLabel}</span>
                        <ArrowRight className="w-5 h-5 text-[#FFB800] shrink-0" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>
              </div>
            </section>

            {/* Guest mode permanently removed — login is mandatory. */}

            {/* Trust pill */}
            <div className="mt-3.5 w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#F4F7FC] dark:bg-ink-800 border border-[#E2E8F0] dark:border-ink-600 flex items-center justify-center gap-2 text-center">
              <ShieldCheck className="w-4 h-4 text-[#155EEF] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium text-[#334155] dark:text-slate-200">
                Encrypted cloud sync for bookmarks &amp; mock history
              </span>
            </div>

            <p className="mt-3 px-2 text-xs font-medium text-[#475569] dark:text-slate-400 text-center leading-relaxed">
              By continuing, you agree to our{" "}
              <a
                href="/terms-of-service"
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = "/terms-of-service";
                }}
                className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-[#155EEF] dark:text-[#93C5FD] font-semibold underline underline-offset-2 decoration-[#155EEF]/30 hover:decoration-[#155EEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] rounded-sm"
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
                className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-[#155EEF] dark:text-[#93C5FD] font-semibold underline underline-offset-2 decoration-[#155EEF]/30 hover:decoration-[#155EEF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] rounded-sm"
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
