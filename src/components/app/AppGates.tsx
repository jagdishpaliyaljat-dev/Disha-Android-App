import * as React from "react";
import { MotionConfig } from "motion/react";
import { ActiveTab, UserProfile } from "../../types";
import { AppIcon } from "../ui/AppIcon";
import { BootSplashScreen, TabContentSkeleton } from "../ui/LoadingScreen";
import { OverlayErrorBoundary } from "../OverlayErrorBoundary";
import { ToastNotificationContainer, ToastMessage } from "../ToastNotification";
import { UpdateCheckResult } from "../../utils/versionUtils";
import { FeatureKey } from "../../utils/featureControlService";
import { isLegalInfoTab } from "../../utils/routeSeoConfig";
import {
  saveUserProfile,
  isUserAdmin,
  isProfileAuthenticated,
} from "../../utils/userProfileStorage";
import { createGuestUserProfile } from "../../utils/guestManager";
import {
  safeGetLocalStorageItem,
  safeSetLocalStorageItem,
  safeRemoveLocalStorageItem,
} from "../../utils/safeStorage";
import { AppUpdateModal, LoginPage, warmAdminChunks } from "./lazyViews";

export interface AppGatesParams {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAuthReady: boolean;
  setIsAuthReady: React.Dispatch<React.SetStateAction<boolean>>;
  isBootSplashExempt: () => boolean;
  bootSplashPhase: "boot" | "exiting" | "done";
  serverVerifiedAdmin: boolean;
  isUpdateModalOpen: boolean;
  updateInfo: UpdateCheckResult;
  loginInitialMode: "signin" | "signup" | "reset" | "update-password";
  loginReturnTabRef: React.MutableRefObject<ActiveTab>;
  isFeatureEnabled: (featureKey: FeatureKey) => boolean;
  toasts: ToastMessage[];
  handleDismissToast: (id: string) => void;
  maybeShowPostLoginPlayStorePrompt: (profile: UserProfile) => void;
}

/**
 * Evaluates root access gates in strict security order:
 * 1. Boot splash (while session check is in-flight, except public SEO routes)
 * 2. Force Update hard-lock gate (BEFORE unauthenticated /admin login gate)
 * 3. Unauthenticated /admin login gate
 * 4. Login / Guest mode gate (except legal compliance routes)
 *
 * Returns a gate element to render, or `null` when the main app shell should render.
 */
export function renderAppGate(params: AppGatesParams): {
  gateElement: React.ReactNode | null;
  bootSplashOverlay: React.ReactNode | null;
} {
  const {
    activeTab,
    setActiveTab,
    userProfile,
    setUserProfile,
    setIsAuthenticated,
    setIsLoginOpen,
    isAuthReady,
    setIsAuthReady,
    isBootSplashExempt,
    bootSplashPhase,
    serverVerifiedAdmin,
    isUpdateModalOpen,
    updateInfo,
    loginInitialMode,
    loginReturnTabRef,
    isFeatureEnabled,
    toasts,
    handleDismissToast,
    maybeShowPostLoginPlayStorePrompt,
  } = params;

  // ─── ROOT AUTH GATE ──────────────────────────────────────────────────────────
  // 1. Session check in-flight: Show unified branded splash screen (matches #initial-app-splash seamlessly).
  //    Exempt: web public SEO routes (see isBootSplashExempt) — shell renders now,
  //    auth resolves in the background (profile is already sync-loaded above).
  if (!isAuthReady && !isBootSplashExempt()) {
    return {
      bootSplashOverlay: null,
      gateElement: (
        <BootSplashScreen
          message="Loading your study space..."
          onContinue={() => setIsAuthReady(true)}
          showContinueAfterMs={1000}
        />
      ),
    };
  }

  // P1 splash exit overlay: rendered over whichever gate/shell appears next
  // while the splash fades out (320ms), replacing the previous hard cut.
  const bootSplashOverlay = bootSplashPhase === "exiting" ? (
    <BootSplashScreen key="boot-splash-exit" exiting message="Loading your study space..." />
  ) : null;

  // 2. Access & Authentication Gate:
  // - Authenticated cloud users have full access across the entire app.
  // - Guest users (when guest_mode feature flag is enabled) have access to study materials (Home, Syllabus, Practice, etc.).
  // - Protected administrative routes ('admin') strictly require authenticated staff credentials.
  // - Legal/policy routes (Terms, Privacy, Disclaimer, Contact, About) remain accessible for Play Store & Cashfree compliance.
  const isProfileAuth = Boolean(userProfile && isProfileAuthenticated(userProfile));
  const isGuestActive = Boolean(
    (userProfile && userProfile.id === "guest") ||
    safeGetLocalStorageItem("disha_guest_mode_active") === "true"
  );
  const hasAppAccess = isProfileAuth || isGuestActive;
  const allowLegalRoute = isLegalInfoTab(activeTab);

  // Mandatory Force Update Hard-Lock Gate: runs BEFORE unauthenticated /admin login gate so it cannot be bypassed
  if (isUpdateModalOpen && updateInfo.isHardLock) {
    const canOpenAdminFromLock = Boolean(
      isProfileAuth && userProfile && isUserAdmin(userProfile) && serverVerifiedAdmin
    );
    const handleOpenAdminFromLock = canOpenAdminFromLock
      ? () => {
          warmAdminChunks();
          setActiveTab("admin");
        }
      : undefined;
    const hardLockFallback = (
      <div className="max-w-sm w-full mx-4 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-6 text-center space-y-4 shadow-2xl">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {updateInfo.title || "Critical Update Required"}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {updateInfo.message || "Please update DishaPYQ to continue using the app."}
        </p>
        <a
          href={updateInfo.downloadUrl || "https://play.google.com/store/apps/details?id=com.rajexam.prep"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm px-5 py-3"
        >
          <AppIcon name="play-store" size={18} />
          <span>Update Now</span>
        </a>
        {handleOpenAdminFromLock && (
          <button
            type="button"
            onClick={handleOpenAdminFromLock}
            className="w-full min-h-[44px] py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-ink-700 cursor-pointer"
          >
            Open Admin Panel
          </button>
        )}
      </div>
    );
    return {
      bootSplashOverlay,
      gateElement: (
        <MotionConfig reducedMotion="user">
          <div className="min-h-dvh bg-[#0E0A19] text-slate-50 flex items-center justify-center">
            {bootSplashOverlay}
            <OverlayErrorBoundary viewName="Force Update" onReset={() => {}}>
              <React.Suspense fallback={hardLockFallback}>
                <AppUpdateModal
                  isOpen={true}
                  updateInfo={updateInfo}
                  onOpenAdmin={handleOpenAdminFromLock}
                />
              </React.Suspense>
            </OverlayErrorBoundary>
          </div>
        </MotionConfig>
      ),
    };
  }

  const handleLoginSuccess = (profile: UserProfile) => {
    setUserProfile(profile);
    const isAuth = isProfileAuthenticated(profile);
    setIsAuthenticated(isAuth);
    saveUserProfile(profile);
    if (isAuth) {
      safeRemoveLocalStorageItem("disha_guest_mode_active");
    } else {
      safeSetLocalStorageItem("disha_guest_mode_active", "true");
    }
    setIsLoginOpen(false);
    if (isUserAdmin(profile)) {
      warmAdminChunks();
      setActiveTab("admin");
    } else {
      const returnTab =
        loginReturnTabRef.current && loginReturnTabRef.current !== "admin"
          ? loginReturnTabRef.current
          : "home";
      setActiveTab(returnTab);
      maybeShowPostLoginPlayStorePrompt(profile);
    }
  };

  // If unauthenticated user tries to open the Admin Panel:
  if (activeTab === 'admin' && !isProfileAuth) {
    return {
      bootSplashOverlay,
      gateElement: (
        <>
          {bootSplashOverlay}
          <React.Suspense fallback={<TabContentSkeleton className="min-h-[60dvh] py-8" />}>
            <ToastNotificationContainer toasts={toasts} onDismiss={handleDismissToast} />
            <LoginPage
              isMandatory={false}
              allowGuestMode={isFeatureEnabled("guest_mode")}
              onClose={() => setActiveTab("home")}
              onLoginSuccess={handleLoginSuccess}
            />
          </React.Suspense>
        </>
      ),
    };
  }

  // Login / Guest Gate: Splash -> Sign In / Create Account (or Continue as Guest when enabled).
  if (!hasAppAccess && !allowLegalRoute) {
    const guestAllowed = isFeatureEnabled("guest_mode");
    return {
      bootSplashOverlay,
      gateElement: (
        <>
          {bootSplashOverlay}
          {/* P1: skeleton fallback — the full boot splash is only for app start. */}
          <React.Suspense fallback={<TabContentSkeleton className="min-h-[60dvh] py-8" />}>
            <ToastNotificationContainer toasts={toasts} onDismiss={handleDismissToast} />
            <LoginPage
              initialMode={loginInitialMode}
              isMandatory={!guestAllowed}
              allowGuestMode={guestAllowed}
              onClose={
                guestAllowed
                  ? () => {
                      const guest = createGuestUserProfile();
                      setUserProfile(guest);
                      saveUserProfile(guest);
                      safeSetLocalStorageItem("disha_guest_mode_active", "true");
                      setIsAuthenticated(false);
                      setActiveTab(loginReturnTabRef.current || "home");
                    }
                  : undefined
              }
              onLoginSuccess={handleLoginSuccess}
            />
          </React.Suspense>
        </>
      ),
    };
  }

  return { bootSplashOverlay, gateElement: null };
}
