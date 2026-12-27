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
      title: "Official PYQ Vault",
      desc: "Verified past papers with official answer keys & bilingual notes.",
      tone: "text-disha-purple dark:text-disha-purple-light bg-disha-purple/10 dark:bg-disha-purple-light/15 border-disha-purple/20 dark:border-disha-purple-light/25",
    },
    {
      icon: ListChecks,
      title: "5-Option (E) OMR Mocks",
      desc: "Real 1/3rd negative marking, timed mode & state-wide rank insights.",
      tone: "text-disha-indigo dark:text-indigo-300 bg-disha-indigo/10 dark:bg-indigo-400/15 border-disha-indigo/20 dark:border-indigo-400/25",
    },
    {
      icon: Sparkles,
      title: "Disha AI Tutor",
      desc: "Step-by-step Hindi & English explanations whenever you get stuck.",
      tone: "text-amber-700 dark:text-amber-300 bg-amber-500/10 dark:bg-amber-400/15 border-amber-500/25 dark:border-amber-400/25",
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
    <div className="fixed inset-0 z-[100] bg-disha-bg-light dark:bg-ink-900 text-slate-900 dark:text-slate-50 overflow-y-auto overflow-x-hidden selection:bg-disha-purple selection:text-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Subtle architectural study-desk backdrop (lightweight pure CSS gradients, AMOLED safe) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute inset-0 opacity-[0.42] dark:opacity-[0.22]"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 80% 55% at 15% 0%, rgba(109, 40, 217, 0.16), transparent 65%), radial-gradient(ellipse 65% 50% at 92% 12%, rgba(79, 70, 229, 0.13), transparent 65%), radial-gradient(ellipse 50% 40% at 50% 100%, rgba(245, 158, 11, 0.08), transparent 70%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.35] dark:opacity-[0.14]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(109, 40, 217, 0.16) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
            maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.65), transparent 58%)",
            WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0.65), transparent 58%)",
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
              className="w-12 h-12 rounded-2xl bg-white dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 text-slate-600 dark:text-slate-300 hover:text-disha-purple-deep dark:hover:text-white shadow-xs flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Responsive centered shell: focused single-column on mobile, balanced split showcase on desktop */}
        <div className="w-full max-w-[440px] lg:max-w-5xl mx-auto my-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_440px] lg:gap-12 xl:gap-16 items-center py-2 sm:py-4">
          {/* Desktop Editorial Brand Column */}
          <motion.aside
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="hidden lg:flex flex-col pr-2"
          >
            <motion.div variants={staggerItem} className="inline-flex items-center gap-3.5 self-start">
              <div className="w-16 h-16 rounded-2xl bg-white border border-[#DDD6EE] shadow-card ring-1 ring-amber-400/25 flex items-center justify-center p-1.5 shrink-0">
                <AppLogo size="md" variant="icon" showText={false} />
              </div>
              <div>
                <div className="flex items-center gap-2 leading-none">
                  <span className="text-xl font-bold tracking-[0.14em] text-slate-900 dark:text-white">
                    DISHA
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-disha-purple-deep to-disha-purple text-white text-xs font-bold tracking-widest shadow-2xs">
                    PYQ
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-semibold tracking-[0.14em] uppercase text-disha-purple dark:text-disha-purple-light">
                  Official PYQ &amp; Mock Portal
                </p>
              </div>
            </motion.div>

            <motion.h2
              variants={staggerItem}
              className="mt-8 text-3xl xl:text-[2.35rem] font-bold tracking-tight leading-[1.18] text-slate-900 dark:text-white"
            >
              Focused exam prep,{" "}
              <span className="bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo dark:from-disha-purple-light dark:to-indigo-300 bg-clip-text text-transparent">
                built on official papers.
              </span>
            </motion.h2>

            <motion.p
              variants={staggerItem}
              className="mt-3 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-md"
            >
              असली परीक्षा पैटर्न पर सटीक अभ्यास — bilingual PYQ practice for RAS, CET, REET, Patwari, LDC, SI, SSC &amp; UPSC.
            </motion.p>

            {/* Minimal feature rows */}
            <motion.ul variants={staggerItem} className="mt-8 divide-y divide-[#DDD6EE] dark:divide-ink-600 border-y border-[#DDD6EE] dark:border-ink-600">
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
                      <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                );
              })}
            </motion.ul>

            {/* Signature minimal OMR 5-Option motif */}
            <motion.div
              variants={staggerItem}
              aria-hidden="true"
              className="mt-7 inline-flex items-center gap-3 self-start px-4 py-2.5 rounded-2xl bg-white dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 shadow-xs"
            >
              <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400 tabular-nums">
                OMR Q.01
              </span>
              <div className="flex items-center gap-1.5">
                {["A", "B", "C", "D", "E"].map((opt) => (
                  <span
                    key={opt}
                    className={`w-7 h-7 rounded-full text-[11px] font-bold flex items-center justify-center border transition-ui ${
                      opt === "E"
                        ? "bg-disha-purple text-white border-disha-purple shadow-2xs"
                        : "bg-[#F7F5FC] dark:bg-ink-900 text-slate-600 dark:text-slate-400 border-[#DDD6EE] dark:border-ink-600"
                    }`}
                  >
                    {opt}
                  </span>
                ))}
              </div>
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 dark:bg-amber-400/15 px-2 py-0.5 rounded-md tabular-nums">
                -1/3
              </span>
            </motion.div>
          </motion.aside>

          {/* Main Auth Column (Full mobile view + Right desktop column) */}
          <div className="w-full">
            {/* Mobile Brand Header — Focused Study Desk */}
            <motion.div
              className="flex lg:hidden flex-col items-center text-center"
              variants={staggerContainer}
              initial="hidden"
              animate="show"
            >
              <motion.div
                variants={staggerItem}
                className="relative w-[76px] h-[76px] rounded-[22px] bg-white border border-[#DDD6EE] shadow-card ring-1 ring-amber-400/25 flex items-center justify-center overflow-hidden p-1.5"
              >
                <AppLogo size="lg" variant="icon" showText={false} />
              </motion.div>
              <motion.div variants={staggerItem} className="mt-3 flex items-center gap-2">
                <span className="text-sm font-bold tracking-[0.2em] text-slate-900 dark:text-white">
                  DISHA
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-disha-purple-deep to-disha-purple text-white text-xs font-bold tracking-widest leading-none shadow-2xs">
                  PYQ
                </span>
              </motion.div>
              <motion.h1
                variants={staggerItem}
                className="mt-3 text-2xl leading-tight font-bold tracking-tight text-slate-900 dark:text-white"
              >
                {headingText}
              </motion.h1>
              <motion.p
                variants={staggerItem}
                className="text-sm text-slate-600 dark:text-slate-400 font-medium mt-1 leading-relaxed"
              >
                {subtitleText}
              </motion.p>

              {/* Slim bilingual feature cue strip */}
              <motion.div
                variants={staggerItem}
                className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5"
              >
                {["Official PYQs", "5-Option E OMR", "AI Tutor"].map((label) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 text-[11px] font-semibold text-slate-700 dark:text-slate-300 shadow-2xs"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light" aria-hidden="true" />
                    {label}
                  </span>
                ))}
              </motion.div>
            </motion.div>

            {/* Elevated Form Card */}
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="mt-5 lg:mt-0 bg-white dark:bg-ink-800 rounded-[24px] border border-[#DDD6EE] dark:border-ink-600 shadow-pop overflow-hidden"
            >
              {/* Signature Royal Purple → Indigo → Gold hairline accent */}
              <div
                aria-hidden="true"
                className="h-1 w-full bg-gradient-to-r from-disha-purple-deep via-disha-purple to-amber-500"
              />

              <div className="p-5 sm:p-7">
                {/* Desktop Card Heading */}
                <div className="hidden lg:block mb-5">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                    {headingText}
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    {subtitleText}
                  </p>
                </div>

                {/* Mode Switcher — silky sliding segmented control */}
                {authMode === "signin" || authMode === "signup" ? (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="relative grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F0ECF8] dark:bg-ink-900 border border-[#DDD6EE] dark:border-ink-600"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMode === "signin"}
                      disabled={isLoading}
                      onClick={() => switchMode("signin")}
                      className={`relative z-10 min-h-[44px] rounded-xl text-sm font-bold transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple flex items-center justify-center gap-2 ${
                        authMode === "signin"
                          ? "text-disha-purple-deep dark:text-white"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {authMode === "signin" && (
                        <motion.span
                          layoutId="auth-mode-active-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-white dark:bg-ink-800 shadow-xs border border-[#DDD6EE]/80 dark:border-ink-600"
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
                          ? "text-disha-purple-deep dark:text-white"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {authMode === "signup" && (
                        <motion.span
                          layoutId="auth-mode-active-pill"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-white dark:bg-ink-800 shadow-xs border border-[#DDD6EE]/80 dark:border-ink-600"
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
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#F0ECF8] dark:bg-ink-700 text-xs font-bold text-disha-purple-deep dark:text-disha-purple-light hover:bg-disha-purple/12 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Back to Sign In</span>
                  </button>
                ) : null}

                {/* Email / Mobile & Password Form */}
                <motion.form
                  key={authMode}
                  method="post"
                  action="#"
                  onSubmit={handleEmailSubmit}
                  noValidate
                  className="mt-5 space-y-4"
                  variants={staggerContainer}
                  initial="hidden"
                  animate="show"
                >
                  {authMode === "signup" && (
                    <motion.div variants={staggerItem}>
                      <label
                        htmlFor="login-fullname"
                        className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F7F5FC] dark:bg-ink-900 border border-[#DDD6EE] dark:border-ink-600 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/12 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </motion.div>
                  )}

                  {authMode !== "update-password" && (
                    <motion.div variants={staggerItem}>
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F7F5FC] dark:bg-ink-900 border border-[#DDD6EE] dark:border-ink-600 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/12 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </motion.div>
                  )}

                  {authMode === "signup" && (
                    <motion.div variants={staggerItem}>
                      <label
                        htmlFor="login-mobile"
                        className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F7F5FC] dark:bg-ink-900 border border-[#DDD6EE] dark:border-ink-600 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/12 transition-ui disabled:opacity-60 tabular-nums"
                        />
                      </div>
                    </motion.div>
                  )}

                  {authMode !== "reset" && (
                    <motion.div variants={staggerItem}>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor={authMode === "update-password" ? "login-new-password" : "login-password"}
                          className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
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
                          className="w-full min-h-[48px] pl-10 pr-12 rounded-xl bg-[#F7F5FC] dark:bg-ink-900 border border-[#DDD6EE] dark:border-ink-600 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/12 transition-ui disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-disha-purple dark:hover:text-white transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                        >
                          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {authMode === "update-password" && (
                    <motion.div variants={staggerItem}>
                      <label
                        htmlFor="login-confirm-password"
                        className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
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
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#F7F5FC] dark:bg-ink-900 border border-[#DDD6EE] dark:border-ink-600 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-ink-800 focus:outline-none focus:border-disha-purple dark:focus:border-disha-purple-light focus:ring-4 focus:ring-disha-purple/12 transition-ui disabled:opacity-60"
                        />
                      </div>
                    </motion.div>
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
                    className="w-full min-h-[52px] py-3 px-6 rounded-2xl bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo hover:brightness-105 text-white font-bold text-base shadow-md shadow-disha-purple/25 active:scale-[0.985] transition-ui cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple dark:focus-visible:ring-offset-ink-800"
                  >
                    {activeAction === "email" ? (
                      <InlineSpinner size="sm" />
                    ) : (
                      <>
                        <span>{submitLabel}</span>
                        <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </motion.form>
              </div>
            </motion.section>

            {/* Guest mode permanently removed — login is mandatory. */}

            {/* Trust pill */}
            <div className="mt-3.5 w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-white/80 dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 flex items-center justify-center gap-2 text-center shadow-2xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Encrypted cloud sync for bookmarks &amp; mock history
              </span>
            </div>

            <p className="mt-3 px-2 text-xs font-medium text-slate-600 dark:text-slate-400 text-center leading-relaxed">
              By continuing, you agree to our{" "}
              <a
                href="/terms-of-service"
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = "/terms-of-service";
                }}
                className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/30 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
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
                className="inline-flex items-center min-h-[44px] px-0.5 -my-2 text-disha-purple dark:text-disha-purple-light font-semibold underline underline-offset-2 decoration-disha-purple/30 hover:decoration-disha-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-sm"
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
