import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence, animate, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import {
  X,
  ArrowRight,
} from "lucide-react";
import { AppIcon, type AppIconName } from "./ui/AppIcon";
import { ActiveTab, AppSettings, UserProfile } from "../types";
import { UserAvatar } from "./ui/UserAvatar";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { isNativePlatform } from "../utils/mobileAuthService";
import { useAppFeatures } from "../utils/featureControlService";
import { acquireBodyScrollLock } from "../utils/bodyScrollLock";
import { motionTokens, pageTransition, springs } from "../lib/motion-tokens";
import { triggerHaptic } from "../utils/audioFeedback";
import { shouldDismissSwipe } from "../utils/gesturePhysics";

interface StudentNavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: ActiveTab;
  userProfile?: UserProfile | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  settings?: AppSettings;
  attemptedCount: number;
  accuracy: number;
  correctCount: number;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenLiveBattle?: () => void;
  onOpenLeaderboard: () => void;
  onOpenExamAnalyzer?: () => void;
  onOpenApiSettings?: () => void;
  onToggleDarkMode?: () => void;
  onSetThemeMode?: (mode: "light" | "dark") => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

type DrawerItem = {
  label: string;
  iconName: AppIconName;
  iconClassName: string;
  tab?: ActiveTab;
  action?: () => void;
};

export const StudentNavigationDrawer: React.FC<StudentNavigationDrawerProps> = ({
  isOpen,
  onClose,
  activeTab,
  userProfile,
  isAuthenticated,
  isAdmin,
  attemptedCount,
  accuracy,
  correctCount,
  onNavigateTab,
  onOpenLeaderboard,
  onOpenLogin,
  onLogout,
}) => {
  const userName = !isAuthenticated ? "Guest Aspirant" : userProfile?.name || "Aspirant";
  const { isInstallable, install } = usePWAInstall();
  const prefersReducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const DRAWER_MAX_WIDTH = 312;
  const drawerX = useMotionValue(0);
  const drawerBackdropOpacity = useTransform(drawerX, [-DRAWER_MAX_WIDTH, 0], [0, 1]);
  const drawerReturnAnimRef = useRef<{ stop: () => void } | null>(null);

  // Focus management, Escape to close, Tab trap, and body scroll lock while open.
  useEffect(() => {
    if (!isOpen) return;
    drawerReturnAnimRef.current?.stop();
    drawerReturnAnimRef.current = null;
    drawerX.set(0);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus({ preventScroll: true });
    const releaseScrollLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        drawerReturnAnimRef.current?.stop();
        drawerReturnAnimRef.current = null;
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      drawerReturnAnimRef.current?.stop();
      drawerReturnAnimRef.current = null;
      document.removeEventListener("keydown", onKeyDown);
      releaseScrollLock();
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [isOpen, drawerX]);

  const navigateAndClose = (fn: () => void) => {
    fn();
    onClose();
  };

  const { isEnabled } = useAppFeatures();
  const menuItems: DrawerItem[] = [
    ...(isEnabled("test_series")
      ? [
          {
            label: "Test Series",
            iconName: "test-series" as AppIconName,
            iconClassName: "bg-disha-purple/10 dark:bg-disha-purple/20",
            tab: "test_series" as ActiveTab,
          },
        ]
      : []),
    {
      label: "Performance Reports",
      iconName: "analytics",
      iconClassName: "bg-emerald-500/12 dark:bg-emerald-500/20",
      tab: "analytics",
    },
    ...(isEnabled("leaderboard")
      ? [
          {
            label: "Weekly Leaderboard",
            iconName: "leaderboard" as AppIconName,
            iconClassName: "bg-amber-500/12 dark:bg-amber-500/20",
            action: onOpenLeaderboard,
          },
        ]
      : []),
  ];

  const groups: { label: string; items: DrawerItem[] }[] = [
    {
      label: "Menu",
      items: menuItems,
    },
  ];

  const renderItem = (item: DrawerItem) => {
    const isCurrent = !!item.tab && activeTab === item.tab;
    return (
      <button
        key={item.label}
        type="button"
        onClick={() =>
          navigateAndClose(() => {
            if (item.action) {
              item.action();
            } else if (item.tab) {
              onNavigateTab(item.tab);
            }
          })
        }
        aria-current={isCurrent ? "page" : undefined}
        className={`group w-full min-h-[48px] flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
          isCurrent
            ? "bg-disha-purple/[0.08] dark:bg-disha-purple-light/[0.12] border-disha-purple/15 dark:border-disha-purple-light/20"
            : "border-transparent hover:bg-slate-100/80 dark:hover:bg-ink-800/80 active:bg-slate-200/70 dark:active:bg-ink-700"
        }`}
      >
        <span
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
            isCurrent
              ? "bg-disha-purple/15 ring-1 ring-disha-purple/30 dark:bg-disha-purple-light/20"
              : item.iconClassName
          }`}
        >
          <AppIcon name={item.iconName} size={23} />
        </span>
        <span
          className={`text-base leading-snug truncate ${
            isCurrent
              ? "font-semibold text-disha-purple-deep dark:text-disha-purple-light"
              : "font-medium text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white"
          }`}
        >
          {item.label}
        </span>
      </button>
    );
  };

  const avatar = (
    <div className="w-11 h-11 rounded-full ring-1 ring-slate-200 dark:ring-ink-600 overflow-hidden bg-slate-100 dark:bg-ink-700 shrink-0">
      <UserAvatar name={userName} photoURL={userProfile?.photoURL} sizeClassName="w-full h-full" />
    </div>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex" role="dialog" aria-modal="true" aria-label="Navigation Menu">
          <motion.div
            style={prefersReducedMotion ? undefined : { opacity: drawerBackdropOpacity }}
            className="fixed inset-0"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: { duration: pageTransition.reducedFadeDuration, ease: motionTokens.easing.standard },
              }}
              transition={{ duration: prefersReducedMotion ? pageTransition.reducedFadeDuration : motionTokens.duration.trackFade }}
              className="fixed inset-0 bg-slate-950/50"
              onClick={onClose}
            />
          </motion.div>

          <motion.div
            ref={panelRef}
            drag={prefersReducedMotion ? false : "x"}
            dragDirectionLock
            dragConstraints={{ left: -DRAWER_MAX_WIDTH, right: 0 }}
            dragElastic={{ left: 0.1, right: 0.12 }}
            style={prefersReducedMotion ? undefined : { x: drawerX }}
            onDragStart={() => {
              drawerReturnAnimRef.current?.stop();
              drawerReturnAnimRef.current = null;
            }}
            onDragEnd={
              prefersReducedMotion
                ? undefined
                : (_e, { offset, velocity }) => {
                    if (
                      offset.x < 0 &&
                      shouldDismissSwipe(offset.x, Math.min(0, velocity.x), DRAWER_MAX_WIDTH)
                    ) {
                      triggerHaptic("light");
                      onClose();
                    } else {
                      drawerReturnAnimRef.current?.stop();
                      drawerReturnAnimRef.current = animate(drawerX, 0, springs.swipeReturn);
                    }
                  }
            }
            initial={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
            animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: pageTransition.reducedFadeDuration } }
                : { x: "-100%", transition: { duration: motionTokens.duration.trackFade, ease: motionTokens.easing.standard } }
            }
            transition={prefersReducedMotion ? { duration: pageTransition.reducedFadeDuration } : springs.swiftSmooth}
            className="relative w-[84vw] max-w-[312px] bg-white dark:bg-ink-900 h-full flex flex-col shadow-pop z-10 overflow-hidden border-r border-[var(--disha-border-subtle)] dark:border-ink-600 touch-pan-y"
          >
            {/* Identity header */}
            <div className="relative px-4 pt-[calc(16px+env(safe-area-inset-top,0px))] pb-4 border-b border-[var(--disha-border-subtle)] dark:border-ink-600">
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                className="absolute top-3 right-3 w-11 h-11 rounded-xl hover:bg-[var(--disha-bg-subtle)] dark:hover:bg-ink-800 flex items-center justify-center text-[var(--disha-text-muted)] dark:text-slate-400 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Close drawer"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </button>

              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => navigateAndClose(onOpenLogin)}
                  className="flex items-center gap-3 text-left pr-11 py-1 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Sign in to Disha PYQ"
                >
                  {avatar}
                  <span className="min-w-0">
                    <span className="block text-lg font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50 truncate leading-tight">
                      Guest Aspirant
                    </span>
                    <span className="block text-sm text-[var(--disha-text-muted)] dark:text-slate-400 mt-1 leading-tight">
                      Progress save karne ke liye sign in karo
                    </span>
                  </span>
                </button>
              ) : (
                <>
                  <div className="flex items-center gap-3 pr-11 py-0.5">
                    {avatar}
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-50 truncate leading-tight">
                        {userName}
                      </h3>
                      <div className="flex items-center gap-1.5 text-sm text-[var(--disha-text-muted)] dark:text-slate-400 mt-1 leading-tight">
                        <span className="font-medium text-[var(--disha-text-secondary)] dark:text-slate-300">
                          {isAdmin ? "Admin" : "Aspirant"}
                        </span>
                        {(userProfile?.streakDays ?? 0) > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-ink-600">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold tabular-nums">
                              <AppIcon name="streak-flame" size={16} />
                              {userProfile?.streakDays} day streak
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {attemptedCount === 0 ? (
                    <button
                      type="button"
                      onClick={() => navigateAndClose(() => onNavigateTab("topics"))}
                      className="mt-3.5 w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-ink-800 hover:bg-disha-purple/12 dark:hover:bg-ink-700 flex items-center justify-between text-base font-semibold text-disha-purple-deep dark:text-disha-purple-light transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      <span>Pehla test shuru karo</span>
                      <ArrowRight className="w-[19px] h-[19px] shrink-0" strokeWidth={1.85} />
                    </button>
                  ) : (
                    <div className="mt-3.5 grid grid-cols-3 divide-x divide-[var(--disha-border-subtle)] dark:divide-ink-600 rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-ink-800 py-2.5">
                      <div className="text-center px-2">
                        <p className="text-lg font-semibold text-slate-900 dark:text-slate-50 tabular-nums leading-tight">
                          {attemptedCount}
                        </p>
                        <p className="text-xs font-medium text-[var(--disha-text-muted)] dark:text-slate-400 mt-1">
                          Solved
                        </p>
                      </div>
                      <div className="text-center px-2">
                        <p className="text-lg font-semibold text-disha-purple-deep dark:text-disha-purple-light tabular-nums leading-tight">
                          {accuracy}%
                        </p>
                        <p className="text-xs font-medium text-[var(--disha-text-muted)] dark:text-slate-400 mt-1">
                          Accuracy
                        </p>
                      </div>
                      <div className="text-center px-2">
                        <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums leading-tight">
                          {correctCount}
                        </p>
                        <p className="text-xs font-medium text-[var(--disha-text-muted)] dark:text-slate-400 mt-1">
                          Correct
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Scrollable navigation */}
            <nav aria-label="Primary" className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
              {!isNativePlatform() && (
                <a
                  href="https://play.google.com/store/apps/details?id=com.rajexam.prep"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onClose()}
                  className="mb-3 w-full min-h-[52px] flex items-center gap-3.5 px-3 py-2.5 rounded-xl bg-emerald-500/[0.08] dark:bg-emerald-400/[0.12] border border-emerald-600/20 dark:border-emerald-400/25 text-left transition-colors hover:border-emerald-600/40 dark:hover:border-emerald-400/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Get Disha PYQ on Google Play"
                >
                  <span className="w-9 h-9 rounded-xl bg-white dark:bg-ink-800 border border-slate-200/70 dark:border-ink-600 flex items-center justify-center shrink-0">
                    <AppIcon name="play-store" size={24} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-base font-semibold text-emerald-800 dark:text-emerald-300 leading-snug truncate">
                      Get it on Google Play
                    </span>
                    <span className="block text-sm text-slate-500 dark:text-slate-400 leading-snug truncate mt-0.5">
                      Official Disha PYQ Android App
                    </span>
                  </span>
                  <ArrowRight className="w-[18px] h-[18px] text-emerald-700/70 dark:text-emerald-300/70 shrink-0" strokeWidth={1.85} />
                </a>
              )}

              {isInstallable && (
                  <button
                    type="button"
                    onClick={async () => {
                      await install();
                      onClose();
                    }}
                    className="mb-3 w-full min-h-[52px] flex items-center gap-3.5 px-3 py-2.5 rounded-xl bg-disha-purple/[0.08] dark:bg-disha-purple-light/[0.12] border border-disha-purple/20 dark:border-disha-purple-light/25 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    aria-label="Install Disha PYQ Web App"
                  >
                    <span className="w-9 h-9 rounded-xl bg-disha-purple/15 dark:bg-disha-purple-light/20 flex items-center justify-center shrink-0">
                      <AppIcon name="install-app" size={24} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-base font-semibold text-disha-purple-deep dark:text-disha-purple-light leading-snug truncate">
                        Install Web App
                      </span>
                      <span className="block text-sm text-slate-500 dark:text-slate-400 leading-snug truncate mt-0.5">
                        Offline practice on home screen
                      </span>
                    </span>
                  </button>
              )}

              {groups.map((group) => (
                <div key={group.label} className="mt-4 first:mt-1">
                  <h4 className="text-sm font-semibold text-slate-500 dark:text-slate-400 px-3 pb-2">
                    {group.label}
                  </h4>
                  <div className="space-y-1.5">{group.items.map(renderItem)}</div>
                </div>
              ))}

              {isAdmin && (
                <div className="mt-5">
                  <h4 className="text-sm font-semibold text-slate-500 dark:text-slate-400 px-3 pb-2">
                    Admin
                  </h4>
                  <div className="space-y-1.5">
                    {renderItem({
                      label: "Admin Panel",
                      iconName: "admin-shield",
                      iconClassName: "bg-indigo-500/12 dark:bg-indigo-500/20",
                      tab: "admin",
                    })}
                  </div>
                </div>
              )}
            </nav>

            {/* Footer — Sign Out only (theme mode switcher removed) */}
            {isAuthenticated && (
              <div className="border-t border-[var(--disha-border-subtle)] dark:border-ink-600 px-3 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom,0px))]">
                <button
                  type="button"
                  onClick={() => navigateAndClose(onLogout)}
                  className="group w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center gap-3.5 text-base font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-rose-950/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <span className="w-9 h-9 rounded-xl bg-rose-500/10 dark:bg-rose-500/15 flex items-center justify-center shrink-0">
                    <AppIcon name="sign-out" size={23} />
                  </span>
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
