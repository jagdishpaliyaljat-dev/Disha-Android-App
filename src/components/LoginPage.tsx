import React, { useEffect, useState } from "react";
import {
  Mail,
  Smartphone,
  Lock,
  User,
  Eye,
  EyeOff,
  ChevronLeft,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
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
import { InlineSpinner } from "./ui/LoadingScreen";
import { productionMonitor } from "../utils/productionMonitoring";
import {
  isNativePlatform,
  getOAuthRedirectUrl,
  registerMobileDeepLinkListener,
  saveNativeOrWebPassword,
  getNativeSavedPassword,
} from "../utils/mobileAuthService";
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
  const [signupPhone, setSignupPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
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
    setInfoNotice(null);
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
    if (nextMode !== "signup" && nextMode !== "update-password") {
      setConfirmPassword("");
      setShowConfirmPassword(false);
    }
    setConfigNotice(null);
    setInfoNotice(null);
    setSuccessNotice(null);
    if (nextMode === "reset") {
      setShowPassword(false);
    }
  };

  const openSignupFromMissingAccount = (
    identifier: NonNullable<ReturnType<typeof parseLoginIdentifier>>
  ) => {
    userEditedRef.current = true;
    if (identifier.kind === "phone") {
      setSignupPhone(identifier.phone);
      setEmail("");
      setInfoNotice(
        `No account found for ${identifier.displayValue}. Enter your email below to create your account.`
      );
    } else {
      setInfoNotice(
        "No account found for this email. Complete your details below to create your account."
      );
    }
    setConfirmPassword("");
    setShowConfirmPassword(false);
    setConfigNotice(null);
    setSuccessNotice(null);
    setAuthMode("signup");
    setActionState(null);
    window.setTimeout(() => {
      fullNameInputRef.current?.focus();
    }, 80);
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
    setInfoNotice(null);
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
      if (password !== confirmPassword) {
        setConfigNotice("Passwords do not match.");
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
            } else if (edgeRes.status === 404 || edgeRes.status === 401 || edgeRes.status === 400 || edgeRes.status === 429) {
              const errPayload = await edgeRes.json().catch(() => ({}));
              if (edgeRes.status === 404 && errPayload?.code === "ACCOUNT_NOT_FOUND") {
                openSignupFromMissingAccount(parsedIdentifier);
                return;
              }
              if (edgeRes.status !== 404) {
                error = {
                  message: errPayload?.error || "Invalid login credentials",
                  code: errPayload?.code,
                };
                handledByUnifiedEdge = true;
              }
            }
            // Platform 404 (no code) / 5xx falls through to direct synthetic email login for backward compatibility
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
          if (error?.code === "INVALID_PASSWORD") {
            setConfigNotice("Incorrect password. Please try again or tap Forgot Password?");
          } else if (isInvalidCredentialsError(error.message)) {
            if (
              !handledByUnifiedEdge &&
              parsedIdentifier?.kind === "email" &&
              Boolean(supabaseUrl) &&
              Boolean(supabaseAnonKey) &&
              typeof edgeFetch === "function"
            ) {
              const checkController = typeof AbortController !== "undefined" ? new AbortController() : null;
              const checkTimer = checkController ? setTimeout(() => checkController.abort(), 8000) : null;
              try {
                const checkRes = await edgeFetch(`${supabaseUrl}/functions/v1/phone-email-login`, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    apikey: supabaseAnonKey!,
                  },
                  body: JSON.stringify({
                    email: parsedIdentifier.authEmail,
                    password,
                  }),
                  ...(checkController ? { signal: checkController.signal } : {}),
                });
                const checkPayload = await checkRes.json().catch(() => ({}));
                if (checkRes.status === 404 && checkPayload?.code === "ACCOUNT_NOT_FOUND") {
                  openSignupFromMissingAccount(parsedIdentifier);
                  return;
                }
                if (checkRes.status === 401 && checkPayload?.code === "INVALID_PASSWORD") {
                  setConfigNotice("Incorrect password. Please try again or tap Forgot Password?");
                  setActionState(null);
                  return;
                }
                if (checkRes.status === 429) {
                  setConfigNotice(
                    checkPayload?.error || "Too many login attempts. Please wait a minute and try again."
                  );
                  setActionState(null);
                  return;
                }
              } catch {
                // Fall back to safe generic message below when the lookup endpoint is unreachable
              } finally {
                if (checkTimer) clearTimeout(checkTimer);
              }
            }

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

  const headingText =
    authMode === "signup"
      ? "Create Account"
      : authMode === "reset"
      ? "Forgot Password"
      : authMode === "update-password"
      ? "Set New Password"
      : "Welcome Back";

  const subtitleText =
    authMode === "signup"
      ? "Start your preparation journey"
      : authMode === "reset"
      ? "Enter your email to receive a reset link"
      : authMode === "update-password"
      ? "Choose a strong password for your account"
      : "Login to continue";

  const submitLabel =
    authMode === "signup"
      ? "Register"
      : authMode === "reset"
      ? "Send Reset Link"
      : authMode === "update-password"
      ? "Update Password"
      : "Login";

  const isSignup = authMode === "signup";
  const showBackChevron = authMode === "signup" || authMode === "reset";
  const isTypingPhone =
    authMode === "signin" &&
    email.trim().length >= 3 &&
    !email.includes("@") &&
    /^[+\d\s()-]+$/.test(email.trim());

  const inputBaseClass =
    "w-full min-h-[52px] h-[52px] pl-12 pr-4 rounded-2xl bg-[var(--auth-input-bg)] border border-[var(--auth-border)] hover:border-[var(--auth-border-hover)] shadow-[var(--auth-input-shadow)] text-[15px] font-medium text-[var(--auth-navy)] placeholder:font-normal placeholder:text-[var(--auth-placeholder)] focus:bg-[var(--auth-input-focus)] focus:outline-none focus:border-[var(--auth-blue)] focus:ring-4 focus:ring-[var(--auth-blue)]/10 transition-ui disabled:opacity-60";

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={{ colorScheme: "light" }}
        className="fixed inset-0 z-[100] bg-[var(--auth-canvas)] sm:bg-[var(--auth-desk)] text-[var(--auth-navy)] overflow-y-auto overflow-x-hidden selection:bg-[var(--auth-navy)] selection:text-white pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
      >
        {/* Soft atmospheric ambient wash (no crude flat corner triangles) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                "radial-gradient(ellipse 75% 48% at 10% 0%, rgba(18, 72, 184, 0.085), transparent 62%), radial-gradient(ellipse 65% 46% at 92% 100%, rgba(18, 72, 184, 0.075), transparent 62%), radial-gradient(ellipse 46% 32% at 88% 8%, rgba(244, 180, 0, 0.06), transparent 65%)",
            }}
          />
          <div
            className="absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage:
                "radial-gradient(rgba(4, 26, 70, 0.075) 1px, transparent 1px)",
              backgroundSize: "26px 26px",
              maskImage:
                "radial-gradient(ellipse 80% 55% at 50% 0%, rgba(0,0,0,0.65), transparent 72%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 80% 55% at 50% 0%, rgba(0,0,0,0.65), transparent 72%)",
            }}
          />
        </div>

        <div className="relative z-10 min-h-full flex flex-col sm:items-center sm:justify-center px-5 sm:px-6 py-4 sm:py-4">
          {/* Mobile: seamless edge-to-edge native canvas. Desktop: refined elevated app sheet */}
          <div className="relative w-full max-w-[400px] sm:max-w-[420px] mx-auto my-auto sm:my-0 py-3 sm:px-8 sm:py-5 sm:bg-[var(--auth-canvas)] sm:rounded-[28px] sm:border sm:border-[var(--auth-border)]/80 sm:shadow-[var(--auth-sheet-shadow)]">
            {/* Floating overlay header controls — never shift centered content vertically */}
            {(showBackChevron || (!isMandatory && onClose)) && (
              <div className="absolute top-1 left-0 right-0 sm:top-4 sm:left-4 sm:right-4 flex items-center justify-between pointer-events-none z-20">
                {showBackChevron ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    disabled={isLoading}
                    onClick={() => switchMode("signin")}
                    aria-label="Back to Login"
                    className="pointer-events-auto min-w-[44px] min-h-[44px] rounded-full bg-[var(--auth-input-bg)] border border-[var(--auth-border)]/80 shadow-[var(--auth-input-shadow)] flex items-center justify-center text-[var(--auth-navy)] hover:bg-[var(--auth-blob)] hover:border-[var(--auth-border-hover)] transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)]"
                  >
                    <ChevronLeft className="w-5 h-5 stroke-[2.25]" aria-hidden="true" />
                  </motion.button>
                ) : (
                  <span aria-hidden="true" />
                )}

                {!isMandatory && onClose && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={onClose}
                    aria-label="Close sign in"
                    className="pointer-events-auto min-w-[44px] min-h-[44px] rounded-full bg-[var(--auth-input-bg)] border border-[var(--auth-border)]/80 shadow-[var(--auth-input-shadow)] flex items-center justify-center text-[var(--auth-muted)] hover:text-[var(--auth-navy)] hover:bg-[var(--auth-blob)] hover:border-[var(--auth-border-hover)] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)]"
                  >
                    <X className="w-4.5 h-4.5 stroke-[2]" aria-hidden="true" />
                  </motion.button>
                )}
              </div>
            )}

            {/* Official DISHA PYQ Brand Emblem with subtle radial halo */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center text-center pt-1 sm:pt-0"
            >
              <div className="relative flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-8 -inset-y-4 rounded-full opacity-70"
                  style={{
                    backgroundImage:
                      "radial-gradient(closest-side, rgba(18, 72, 184, 0.10), transparent)",
                  }}
                />
                <picture className="relative block">
                  <source srcSet="/brand-logo-transparent.webp" type="image/webp" />
                  <img
                    src="/brand-logo-transparent.png"
                    alt="DISHA PYQ — Prepare, Practice, Excel"
                    width={220}
                    height={146}
                    decoding="async"
                    className={`mx-auto h-auto object-contain select-none transition-ui ${
                      isSignup ? "w-[134px] sm:w-[126px]" : "w-[168px] sm:w-[144px]"
                    }`}
                  />
                </picture>
              </div>

              {authMode === "signin" && (
                <p className="mt-2 sm:mt-1.5 inline-flex items-center justify-center gap-2 px-3 py-1 rounded-full bg-[var(--auth-blob)]/55 border border-[var(--auth-blob-accent)] text-[12px] font-bold tracking-wider text-[var(--auth-navy)]">
                  <span>Prepare</span>
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[var(--auth-gold)] shrink-0"
                  />
                  <span>Practice</span>
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[var(--auth-gold)] shrink-0"
                  />
                  <span>Excel</span>
                </p>
              )}
            </motion.div>

            {/* Animated mode body: instant mount + smooth slide/fade entrance */}
            <motion.div
              key={authMode}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="text-center">
                <h1
                  className={`${
                    isSignup ? "mt-3.5 sm:mt-2.5 text-[25px]" : "mt-5 sm:mt-3.5 text-[28px] sm:text-[26px]"
                  } leading-tight font-bold tracking-[-0.025em] text-[var(--auth-navy)]`}
                >
                  {headingText}
                </h1>
                <p className="mt-1 sm:mt-0.5 text-[14px] sm:text-[14px] font-medium text-[var(--auth-muted)] leading-snug">
                  {subtitleText}
                </p>
              </div>

              {/* Tactile Recessed Auth Form */}
              <form
                method="post"
                action="#"
                onSubmit={handleEmailSubmit}
                noValidate
                className={isSignup ? "mt-4 sm:mt-3 space-y-2.5" : "mt-6 sm:mt-4 space-y-3.5 sm:space-y-3"}
              >
                {isSignup && (
                  <div className="relative group">
                    <User
                      className="w-[18px] h-[18px] text-[var(--auth-input-icon)] group-focus-within:text-[var(--auth-blue)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-ui"
                      aria-hidden="true"
                    />
                    <input
                      ref={fullNameInputRef}
                      id="login-fullname"
                      name="name"
                      type="text"
                      autoComplete="name"
                      aria-label="Full Name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full Name"
                      disabled={isLoading}
                      className={inputBaseClass}
                    />
                  </div>
                )}

                {isSignup && (
                  <div className="relative group">
                    <Smartphone
                      className="w-[18px] h-[18px] text-[var(--auth-input-icon)] group-focus-within:text-[var(--auth-blue)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-ui"
                      aria-hidden="true"
                    />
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
                      placeholder="Mobile Number"
                      disabled={isLoading}
                      className={`${inputBaseClass} tabular-nums`}
                    />
                  </div>
                )}

                {authMode !== "update-password" && (
                  <div className="relative group">
                    {authMode === "signin" && !email.includes("@") ? (
                      <Smartphone
                        className="w-[18px] h-[18px] text-[var(--auth-input-icon)] group-focus-within:text-[var(--auth-blue)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-ui"
                        aria-hidden="true"
                      />
                    ) : (
                      <Mail
                        className="w-[18px] h-[18px] text-[var(--auth-input-icon)] group-focus-within:text-[var(--auth-blue)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-ui"
                        aria-hidden="true"
                      />
                    )}
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      required={isSignup || authMode === "reset"}
                      aria-required={isSignup || authMode === "reset" ? "true" : undefined}
                      aria-label={
                        authMode === "reset"
                          ? "Email address"
                          : isSignup
                          ? "Email Address"
                          : "Mobile Number or Email"
                      }
                      inputMode={authMode === "reset" || isSignup ? "email" : "text"}
                      autoComplete={isSignup ? "email" : "username"}
                      value={email}
                      onChange={(e) => {
                        userEditedRef.current = true;
                        setEmail(e.target.value);
                      }}
                      placeholder={
                        authMode === "reset" || isSignup
                          ? "Email Address"
                          : "Mobile Number"
                      }
                      disabled={isLoading}
                      className={`${inputBaseClass} ${isTypingPhone ? "pr-16" : ""}`}
                    />
                    {isTypingPhone && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-[var(--auth-blob)] text-[12px] font-semibold text-[var(--auth-blue)] tabular-nums"
                      >
                        +91
                      </span>
                    )}
                  </div>
                )}

                {authMode !== "reset" && (
                  <div className="relative group">
                    <Lock
                      className="w-[18px] h-[18px] text-[var(--auth-input-icon)] group-focus-within:text-[var(--auth-blue)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-ui"
                      aria-hidden="true"
                    />
                    <input
                      id={authMode === "update-password" ? "login-new-password" : "login-password"}
                      name="password"
                      type={showPassword ? "text" : "password"}
                      aria-label={
                        authMode === "update-password"
                          ? "New Password"
                          : isSignup
                          ? "Create Password"
                          : "Password"
                      }
                      autoComplete={authMode === "signin" ? "current-password" : "new-password"}
                      minLength={6}
                      value={password}
                      onChange={(e) => {
                        userEditedRef.current = true;
                        setPassword(e.target.value);
                      }}
                      placeholder={
                        authMode === "update-password"
                          ? "New Password"
                          : isSignup
                          ? "Create Password"
                          : "Password"
                      }
                      disabled={isLoading}
                      className={`${inputBaseClass} pr-12`}
                    />
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      disabled={isLoading}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full flex items-center justify-center text-[var(--auth-input-icon)] hover:text-[var(--auth-navy)] hover:bg-[var(--auth-blob)]/65 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)]"
                    >
                      {showPassword ? <Eye className="w-[18px] h-[18px]" /> : <EyeOff className="w-[18px] h-[18px]" />}
                    </motion.button>
                  </div>
                )}

                {(isSignup || authMode === "update-password") && (
                  <div className="relative group">
                    <Lock
                      className="w-[18px] h-[18px] text-[var(--auth-input-icon)] group-focus-within:text-[var(--auth-blue)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-ui"
                      aria-hidden="true"
                    />
                    <input
                      id="login-confirm-password"
                      name="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      aria-label={
                        authMode === "update-password" ? "Confirm New Password" : "Confirm Password"
                      }
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={
                        authMode === "update-password" ? "Confirm New Password" : "Confirm Password"
                      }
                      disabled={isLoading}
                      className={`${inputBaseClass} pr-12`}
                    />
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      disabled={isLoading}
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full flex items-center justify-center text-[var(--auth-input-icon)] hover:text-[var(--auth-navy)] hover:bg-[var(--auth-blob)]/65 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)]"
                    >
                      {showConfirmPassword ? <Eye className="w-[18px] h-[18px]" /> : <EyeOff className="w-[18px] h-[18px]" />}
                    </motion.button>
                  </div>
                )}

                {/* Inline Status Notices (above submit button so visible above mobile keyboard) */}
                <div aria-live="polite" className="space-y-2 empty:hidden">
                  <AnimatePresence mode="popLayout">
                    {configNotice && (
                      <motion.div
                        key="auth-error-notice"
                        initial={{ opacity: 0, y: -4, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                        role="alert"
                        className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-medium text-rose-700 leading-relaxed text-center"
                      >
                        {configNotice}
                      </motion.div>
                    )}

                    {infoNotice && (
                      <motion.div
                        key="auth-info-notice"
                        initial={{ opacity: 0, y: -4, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                        role="status"
                        className="p-3 bg-sky-50 border border-sky-200 rounded-2xl text-xs font-medium text-sky-900 leading-relaxed text-center"
                      >
                        {infoNotice}
                      </motion.div>
                    )}

                    {successNotice && (
                      <motion.div
                        key="auth-success-notice"
                        initial={{ opacity: 0, y: -4, scale: 0.99 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18 }}
                        role="status"
                        className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-medium text-emerald-800 leading-relaxed text-center flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{successNotice}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Primary Deep Navy Sheen CTA Pill */}
                <div className={isSignup ? "pt-2" : "pt-1.5"}>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={isLoading}
                    className="group relative w-full min-h-[54px] py-3 px-6 rounded-full bg-gradient-to-b from-[var(--auth-navy-top)] to-[var(--auth-navy)] hover:brightness-110 text-white font-bold text-[16px] tracking-tight shadow-[var(--auth-cta-shadow)] hover:shadow-[var(--auth-cta-shadow-hover)] transition-ui cursor-pointer flex items-center justify-center disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--auth-blue)]"
                  >
                    {activeAction === "email" ? (
                      <InlineSpinner size="sm" />
                    ) : (
                      <>
                        <span>{submitLabel}</span>
                        <ArrowRight
                          className="w-5 h-5 text-white/95 shrink-0 absolute right-5 transition-transform duration-200 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </motion.button>
                </div>
              </form>

              {/* Right-aligned Forgot Password? link directly below Login button */}
              {authMode === "signin" && (
                <div className="mt-1 flex justify-end">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => switchMode("reset")}
                    className="min-h-[44px] inline-flex items-center px-1.5 text-[13.5px] font-semibold text-[var(--auth-blue)] hover:underline transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)] rounded-md"
                  >
                    Forgot Password?
                  </button>
                </div>
              )}

              {/* Primary Mode Switch Link */}
              {authMode === "signin" && (
                <p className="mt-2.5 sm:mt-1 flex flex-wrap items-center justify-center gap-1 text-[14px] font-medium text-[var(--auth-muted)]">
                  <span>Don&apos;t have an account?</span>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => switchMode("signup")}
                    className="min-h-[44px] inline-flex items-center gap-1 px-1 text-[14px] font-bold text-[var(--auth-blue)] hover:underline transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)] rounded-md"
                  >
                    <span>Create Account</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </p>
              )}

              {isSignup && (
                <p className="mt-2.5 sm:mt-1.5 flex flex-wrap items-center justify-center gap-1 text-[14px] font-medium text-[var(--auth-muted)]">
                  <span>Already have an account?</span>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => switchMode("signin")}
                    className="min-h-[44px] inline-flex items-center gap-1 px-1 text-[14px] font-bold text-[var(--auth-blue)] hover:underline transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)] rounded-md"
                  >
                    <span>Login</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </p>
              )}
            </motion.div>

            {/* Quiet Security & Legal Footer */}
            <div className="mt-3.5 sm:mt-2 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0 text-[12px] font-medium text-[var(--auth-placeholder)] text-center">
              <ShieldCheck
                className="w-3.5 h-3.5 text-[var(--auth-blue)]/80 shrink-0"
                aria-hidden="true"
              />
              <a
                href="/terms-of-service"
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = "/terms-of-service";
                }}
                className="inline-flex items-center min-h-[40px] px-1 hover:text-[var(--auth-blue)] underline underline-offset-2 decoration-[var(--auth-border)] hover:decoration-[var(--auth-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)] rounded-sm"
              >
                Terms of Service
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="/privacy-policy"
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = "/privacy-policy";
                }}
                className="inline-flex items-center min-h-[40px] px-1 hover:text-[var(--auth-blue)] underline underline-offset-2 decoration-[var(--auth-border)] hover:decoration-[var(--auth-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--auth-blue)] rounded-sm"
              >
                Privacy Policy
              </a>
            </div>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}

export default LoginPage;
