import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import { pressSpring, staggerItemCapped } from "../utils/motionPresets";
import {
  ProgressStore,
  AppSettings,
  MCQSession,
  Question,
  Chapter,
  ActiveTab,
  UserProfile,
  AppBanner,
  Subject,
  AppNotification,
} from "../types";
import { HomeBroadcastBanner } from "./notifications/HomeBroadcastBanner";
import { AnimatedNumber } from "./ui/AnimatedNumber";

const ScheduledBattleBanner = React.lazy(() =>
  import("./battle/ScheduledBattleBanner").then((m) => ({
    default: m.ScheduledBattleBanner,
  }))
);
import { loadUserProfile, isUserAdmin } from "../utils/userProfileStorage";
import { useAppFeatures } from "../utils/featureControlService";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { navigateInApp } from "../utils/routeNavigation";
import { executeBannerAction } from "../utils/bannerAction";
import { isNativePlatform } from "../utils/mobileAuthService";
import {
  CHAPTERS_DATA,
  ALL_QUESTIONS,
} from "../data/questions";
import {
  ChevronRight,
  Menu,
  BarChart2,
  LogIn,
} from "lucide-react";
import { BannerSlides } from "./BannerSlides";
import { AppLogo } from "./AppLogo";
import { UserAvatar } from "./ui/UserAvatar";
import { PullToRefresh } from "./ui/PullToRefresh";
import { AppIcon, type AppIconName } from "./ui/AppIcon";
import type { ShareData } from "./ShareModal";
import { subscribeToActiveBanners, getLocalBanners } from "../utils/bannerStorage";
import { getLocalLiveConfiguration, fetchLiveAppConfiguration } from "../services/admin/appConfigCenterService";
import { canAccess } from "../services/payment/featureAccessService";
import type { AppConfigurationPayload } from "../types/appConfigCenter";
import { useBackHandler } from "../hooks/useBackHandler";

const CreateTestModal = React.lazy(() => import("./CreateTestModal"));
const ShareModal = React.lazy(() => import("./ShareModal"));

type HomeActionCardProps = {
  variant: "grid" | "list";
  iconName: AppIconName;
  iconClassName: string;
  tag?: string;
  tagClassName?: string;
  title: string;
  titleBadge?: React.ReactNode;
  description: string;
  onClick: () => void;
  index?: number;
};

const HOME_CARD_BASE =
  "m3-press bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light active:border-disha-purple cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple";

const HomeActionCard: React.FC<HomeActionCardProps> = ({
  variant,
  iconName,
  iconClassName,
  tag,
  tagClassName,
  title,
  titleBadge,
  description,
  onClick,
  index = 0,
}) => {
  if (variant === "grid") {
    return (
      <motion.button
        type="button"
        variants={staggerItemCapped}
        custom={index}
        initial="hidden"
        animate="show"
        whileTap={{ scale: 0.975 }}
        transition={pressSpring}
        onClick={onClick}
        className={`${HOME_CARD_BASE} p-3.5 sm:p-4 rounded-[20px] flex flex-col justify-between min-h-[108px] sm:min-h-[118px] text-left transition-[border-color,box-shadow]`}
      >
        <div className="flex items-center justify-between w-full">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconClassName}`}>
            <AppIcon name={iconName} size={26} />
          </div>
          {tag && <span className={`text-xs font-semibold ${tagClassName ?? ""}`}>{tag}</span>}
        </div>
        <div className="mt-2 sm:mt-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-tight">{title}</h3>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 sm:truncate leading-snug">
            {description}
          </p>
        </div>
      </motion.button>
    );
  }
  return (
    <motion.button
      type="button"
      variants={staggerItemCapped}
      custom={index}
      initial="hidden"
      animate="show"
      whileTap={{ scale: 0.975 }}
      transition={pressSpring}
      onClick={onClick}
      className={`w-full min-h-[56px] ${HOME_CARD_BASE} rounded-[20px] p-3.5 flex items-center sm:flex-col sm:items-start justify-between text-left transition-[border-color,box-shadow] select-none`}
    >
      <div className="flex items-center sm:flex-col sm:items-start gap-2.5 min-w-0 flex-1">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconClassName}`}>
          <AppIcon name={iconName} size={26} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 truncate">{title}</h3>
            {titleBadge}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">{description}</p>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-500 dark:text-slate-400 sm:hidden shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
    </motion.button>
  );
};

interface HomeTabProps {
  progressStore: ProgressStore;
  settings: AppSettings;
  subjects?: Subject[];
  questions?: Question[];
  chapters?: Chapter[];
  userProfile?: UserProfile | null;
  unreadNotificationsCount?: number;
  notifications?: AppNotification[];
  banners?: AppBanner[];
  isAuthenticated?: boolean;
  onOpenLogin?: () => void;
  onOpenNotifications?: () => void;
  onOpenNotificationTarget?: (target: string) => void;
  onStartSession: (session: MCQSession) => void;
  onNavigateToChapter: (chapterId: string) => void;
  onSelectSubject?: (subjectId: string) => void;
  onShowAddSubject?: () => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onOpenExamAnalyzer?: () => void;
  onOpenApiSettings?: () => void;
  onOpenLiveBattle?: () => void;
  onOpenScheduledBattle?: (roomCode: string) => void;
  onToggleDarkMode?: () => void;
  onLogout?: () => void;
  onOpenPremium?: () => void;
  onOpenMenu?: () => void;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  progressStore,
  settings,
  subjects: propSubjects,
  questions = ALL_QUESTIONS,
  chapters = CHAPTERS_DATA,
  userProfile,
  unreadNotificationsCount = 0,
  notifications = [],
  banners,
  isAuthenticated = false,
  onOpenLogin,
  onOpenNotifications,
  onOpenNotificationTarget,
  onOpenPremium,
  onStartSession,
  onSelectSubject,
  onShowAddSubject: _onShowAddSubject,
  onNavigateTab,
  onOpenExamAnalyzer,
  onOpenApiSettings: _onOpenApiSettings,
  onOpenLiveBattle,
  onOpenScheduledBattle,
  onToggleDarkMode,
  onLogout: _onLogout,
  onOpenMenu,
}) => {
  const [showCreateTestModal, setShowCreateTestModal] = useState(false);
  const [shareData, setShareData] = useState<ShareData | null>(null);

  useBackHandler(showCreateTestModal, () => setShowCreateTestModal(false));
  useBackHandler(Boolean(shareData), () => setShareData(null));

  const handleOpenMenu = () => {
    if (onOpenMenu) {
      onOpenMenu();
    } else if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("disha_open_student_drawer"));
    }
  };

  const [activeBanners, setActiveBanners] = useState<AppBanner[]>(() => {
    if (banners && banners.length > 0) return banners;
    try {
      return getLocalBanners()
        .filter((b) => b.isActive)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
    } catch {
      return [];
    }
  });

  const externalBannersKey = banners
    ? banners.map((b) => `${b.id}:${b.updatedAt || ""}:${b.actionTab || ""}:${b.isActive}`).join(",")
    : "";

  useEffect(() => {
    if (banners && banners.length > 0) {
      setActiveBanners(banners);
      return;
    }
    const unsubscribe = subscribeToActiveBanners((updated) => {
      const next = updated || [];
      setActiveBanners((prev) => {
        if (
          prev.length === next.length &&
          prev.every(
            (b, i) =>
              b.id === next[i]?.id &&
              b.imageUrl === next[i]?.imageUrl &&
              b.title === next[i]?.title &&
              b.subtitle === next[i]?.subtitle &&
              b.badge === next[i]?.badge &&
              b.actionLabel === next[i]?.actionLabel &&
              b.actionTab === next[i]?.actionTab &&
              b.order === next[i]?.order &&
              b.updatedAt === next[i]?.updatedAt &&
              b.isActive === next[i]?.isActive
          )
        ) {
          return prev;
        }
        return next;
      });
    });
    return () => unsubscribe();
  }, [externalBannersKey]);

  const { attemptedCount, correctCount, accuracy } = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    const qList = Array.isArray(questions) ? questions : [];
    for (let i = 0; i < qList.length; i++) {
      const q = qList[i];
      if (!q || !q.id) continue;
      const p = progressStore ? progressStore[q.id] : undefined;
      if (p && p.status !== "unattempted") {
        attempted++;
        if (p.status === "correct") {
          correct++;
        }
      }
    }
    return {
      attemptedCount: attempted,
      correctCount: correct,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
    };
  }, [questions, progressStore]);

  const currentUserProfile = useMemo(() => userProfile || loadUserProfile(), [userProfile]);
  const userName = !isAuthenticated ? "Guest Aspirant" : (currentUserProfile?.name || "Aspirant");
  const isAdmin = isUserAdmin(currentUserProfile);
  const { features, isEnabled } = useAppFeatures();

  // Master VIP switch is admin-controlled; hide all upsell UI while it is OFF.
  const [vipEnabled, setVipEnabled] = useState<boolean>(() => isVipProgramEnabled());
  useEffect(() => {
    const sync = () => setVipEnabled(isVipProgramEnabled());
    sync();
    window.addEventListener("disha_monetization_updated", sync);
    window.addEventListener("disha_premium_config_updated", sync);
    return () => {
      window.removeEventListener("disha_monetization_updated", sync);
      window.removeEventListener("disha_premium_config_updated", sync);
    };
  }, []);

  const isVipActive = Boolean(
    currentUserProfile?.isPremium &&
      (!currentUserProfile?.premiumUntil ||
        new Date(currentUserProfile.premiumUntil).getTime() > Date.now())
  );

  const [centerConfig, setCenterConfig] = useState<AppConfigurationPayload>(() => getLocalLiveConfiguration());
  useEffect(() => {
    let lastVisibleFetchAt = 0;
    fetchLiveAppConfiguration(false).then(setCenterConfig).catch(() => {});
    const onConfigChange = () => setCenterConfig(getLocalLiveConfiguration());
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        const now = Date.now();
        if (now - lastVisibleFetchAt < 2 * 60_000) return;
        lastVisibleFetchAt = now;
        fetchLiveAppConfiguration(true).then(setCenterConfig).catch(() => {});
      }
    };
    window.addEventListener("disha_app_config_center_updated", onConfigChange);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("disha_app_config_center_updated", onConfigChange);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const isHomeSectionVisible = (sectionId: string) => {
    const found = centerConfig.homeScreen?.sections?.find((s) => s.id === sectionId);
    return found ? found.enabled : true;
  };

  const handlePullRefresh = async () => {
    try {
      const latest = await fetchLiveAppConfiguration(true);
      setCenterConfig(latest);
      window.dispatchEvent(new CustomEvent("disha_app_config_center_updated"));
      window.dispatchEvent(new CustomEvent("disha_broadcast_refresh_requested"));
    } catch {
      // Ignore offline pull-to-refresh failures cleanly
    }
  };

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
    <div
      className="flex flex-col w-full min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900 text-slate-900 dark:text-slate-50"
      id="home-container"
    >
      {/* 1. COMPACT MATERIAL 3 APP BAR (all screen sizes — unified native app chrome) */}
      <header className="sticky top-0 z-40 bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-600 select-none w-full max-w-full overflow-x-clip transition-colors pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]">
        <div className="min-h-14 py-1.5 px-2 sm:px-6 lg:px-8 max-w-6xl mx-auto flex items-center justify-between gap-1 sm:gap-2">
          {/* Left Brand Identity: Clean Borderless Drawer Trigger + App Name */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={handleOpenMenu}
              className="m3-press w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Open menu drawer"
            >
              <Menu className="w-[22px] h-[22px]" strokeWidth={1.9} aria-hidden="true" />
            </button>
            <AppLogo size="sm" variant="horizontal" showIcon={false} showTagline={false} />
          </div>

          {/* Right Action Icons: Borderless Material 3 Icon Buttons + Avatar / Sign In */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications || (() => onNavigateTab?.("notifications"))}
              className="m3-press relative w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label={unreadNotificationsCount > 0 ? `Notifications, ${unreadNotificationsCount} unread` : "Notifications"}
            >
              <AppIcon name="notifications" size={24} />
              {unreadNotificationsCount > 0 && (
                <span aria-hidden="true" className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-ink-900" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="m3-press w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label={!settings.darkMode ? "Switch to Dark mode" : "Switch to Light mode"}
              title={!settings.darkMode ? "Switch to Dark mode" : "Switch to Light mode"}
            >
              {!settings.darkMode ? (
                <AppIcon name="theme-moon" size={23} />
              ) : (
                <AppIcon name="theme-sun" size={24} />
              )}
            </button>

            {!isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="flex items-center gap-1 min-h-[48px] px-3 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold shadow-xs transition-ui active:scale-95 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Login to DishaPYQ"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab?.("profile")}
                className={`w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 isVipActive
 ? "p-[2px] bg-amber-400 ring-2 ring-amber-400/40"
 : "ring-2 ring-disha-purple/40 hover:ring-disha-purple bg-slate-100 dark:bg-ink-700 overflow-hidden"
 }`}
                aria-label={`Profile — ${userName}`}
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-slate-100 dark:bg-ink-700 flex items-center justify-center">
                  <UserAvatar
                    name={userName}
                    photoURL={currentUserProfile?.photoURL}
                    sizeClassName="w-full h-full"
                  />
                </div>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Semantic H1 for screen readers and crawlers (visually hidden, hidden in native app) */}
      {!isNativePlatform() && (
        <h1 className="sr-only">
          DishaPYQ — Rajasthan Exams & PYQ Practice
        </h1>
      )}

      {/* MAIN CONTENT CANVAS (outer App.tsx owns the single <main> landmark and bottom nav clearance) */}
      <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-2.5 sm:pt-4 space-y-2.5 sm:space-y-4 pb-2">

        {/* TOP NOTICE STRIP (controlled from Admin → App Control → Status) */}
        {centerConfig.announcement?.enabled && centerConfig.announcement?.message?.trim() && (() => {
          const ann = centerConfig.announcement;
          const toneClass =
            ann.type === "critical"
              ? "bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100"
              : ann.type === "warning"
              ? "bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100"
              : ann.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
              : "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple/25 dark:border-disha-purple-light/30 text-slate-900 dark:text-slate-100";
          const hasActionTab = Boolean(ann.actionTab && ann.actionTab !== "home");
          const canWholeClick = hasActionTab && !ann.actionText;
          const handleNoticeAction = () => {
            executeBannerAction(ann.actionTab, {
              onNavigateTab,
              onOpenTarget: onOpenNotificationTarget,
              onNavigatePath: (path) => navigateInApp(path),
            });
          };
          return (
            <div
              role="status"
              onClick={canWholeClick ? handleNoticeAction : undefined}
              onKeyDown={
                canWholeClick
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleNoticeAction();
                      }
                    }
                  : undefined
              }
              tabIndex={canWholeClick ? 0 : undefined}
              className={`rounded-2xl px-3.5 py-2.5 border text-xs sm:text-sm leading-relaxed font-hindi flex items-center justify-between gap-2.5 ${toneClass} ${canWholeClick ? "cursor-pointer active:scale-[0.99] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple" : ""}`}
            >
              <div className="min-w-0 flex-1">
                {ann.title && (
                  <span className="font-semibold mr-1.5">{ann.title}:</span>
                )}
                <span className="font-medium break-words">{ann.message}</span>
              </div>
              {ann.actionText && ann.actionTab && (
                <button
                  type="button"
                  onClick={handleNoticeAction}
                  className="shrink-0 inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg bg-disha-purple text-white font-medium text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  {ann.actionText}
                </button>
              )}
              {canWholeClick && (
                <ChevronRight className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
              )}
            </div>
          );
        })()}

        {/* 2. PROMINENT BANNER CAROUSEL (Fixed-height hero painted before async alerts for zero above-the-fold CLS) */}
        {isHomeSectionVisible("hero_banners") && (
          <BannerSlides
            banners={activeBanners}
            onNavigateTab={onNavigateTab}
            onOpenTarget={onOpenNotificationTarget}
            onNavigatePath={(path) => navigateInApp(path)}
          />
        )}

        {/* 3. TOP SUMMARY & QUICK 2x2 ACTION MATRIX (Responsive 1-col mobile, 12-col desktop) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
          {/* Performance Summary Card */}
          <section className="lg:col-span-5 bg-white dark:bg-ink-800 rounded-[20px] p-3 sm:p-4 border border-[var(--disha-border-subtle)] dark:border-ink-600 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2 sm:mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-disha-purple/14 dark:bg-disha-purple-light/20 border border-disha-purple/20 dark:border-disha-purple-light/25 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                    <BarChart2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50 leading-tight">
                      Preparation Overview
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Daily Practice & Accuracy Score
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-disha-purple/12 dark:bg-disha-purple-light/18 text-xs font-semibold text-disha-purple dark:text-disha-purple-light">
                  {!isAuthenticated ? "Guest" : accuracy >= 70 ? "Strong" : accuracy >= 40 ? "On Track" : "Building"}
                </span>
              </div>

              {!isAuthenticated ? (
                <div className="rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-ink-900/75 px-3 py-2.5">
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Sign in karke apni progress save karo — attempted questions, accuracy, aur practice history har device par sync milegi.
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl disha-btn-gradient text-white text-sm font-semibold shadow-card transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      Sign In (Free)
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.("topics")}
                      className="inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple/50 text-sm font-semibold text-slate-900 dark:text-slate-50 transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      Start Practice First
                    </button>
                  </div>
                </div>
              ) : attemptedCount === 0 ? (
                <div className="rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-ink-900/75 px-3 py-2.5">
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Abhi tak koi question solve nahi hua. Aaj first practice start karo — progress yahin dikhegi.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab?.("topics")}
                    className="mt-2.5 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl disha-btn-gradient text-white text-sm font-semibold shadow-card transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    Start First PYQ Practice
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-sky-500/10 dark:bg-sky-500/15">
                    <p className="text-xs font-medium text-sky-900 dark:text-sky-200 mb-0.5 leading-tight truncate">
                      Attempted
                    </p>
                    <p className="text-base sm:text-lg font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                      <AnimatedNumber value={attemptedCount} startFrom={attemptedCount} />
                    </p>
                  </div>
                  <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15">
                    <p className="text-xs font-medium text-disha-purple-deep dark:text-disha-purple-light mb-0.5 leading-tight truncate">
                      Accuracy
                    </p>
                    <p className="text-base sm:text-lg font-semibold text-disha-purple dark:text-disha-purple-light tabular-nums">
                      <AnimatedNumber value={accuracy} startFrom={accuracy} suffix="%" />
                    </p>
                  </div>
                  <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15">
                    <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200 mb-0.5 leading-tight truncate">
                      Correct
                    </p>
                    <p className="text-base sm:text-lg font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      <AnimatedNumber value={correctCount} startFrom={correctCount} />
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 4-Card Core Practice Grid */}
          <section
            className="lg:col-span-7 grid grid-cols-2 gap-2.5 sm:gap-3 [&>*:last-child:nth-child(odd)]:col-span-2"
          >
            {/* Official PYQ Vault */}
            {isEnabled("pyq_vault") && (
            <HomeActionCard
              index={0}
              variant="grid"
              iconName="pyq-vault"
              iconClassName="bg-disha-purple/10 dark:bg-disha-purple/20 border border-disha-purple/20 dark:border-disha-purple-light/25"
              title="Official PYQ Vault"
              description="RAS, REET, CET & Patwar papers"
              onClick={() => onNavigateTab?.("pyq_vault")}
            />
            )}

            {/* Current Affairs */}
            {isEnabled("news_articles") && (
            <HomeActionCard
              index={1}
              variant="grid"
              iconName="current-affairs"
              iconClassName="bg-amber-500/12 dark:bg-amber-500/20 border border-amber-500/25"
              tag="Daily"
              tagClassName="px-2 py-0.5 rounded-full bg-amber-500/16 dark:bg-amber-500/25 text-amber-800 dark:text-amber-300"
              title="Current Affairs"
              description="Daily GK, MCQs & PDFs"
              onClick={() => {
                const caSub = (propSubjects || []).find(
                  (s) =>
                    s.id === "sub_current_affairs" ||
                    (s.slug || "").toLowerCase() === "current-affairs" ||
                    (s.name || "").trim().toLowerCase() === "current affairs"
                );
                if (onSelectSubject) {
                  onSelectSubject(caSub?.id || "sub_current_affairs");
                } else {
                  onNavigateTab?.("current_affairs");
                }
              }}
            />
            )}

            {/* Custom Test */}
            {isEnabled("custom_test") && (
            <HomeActionCard
              index={2}
              variant="grid"
              iconName="custom-test"
              iconClassName="bg-indigo-500/12 dark:bg-indigo-500/20 border border-indigo-500/20"
              tag={vipEnabled && !isAdmin && !canAccess("custom_test", currentUserProfile).allowed ? "VIP" : undefined}
              tagClassName={
                vipEnabled && !isAdmin && !canAccess("custom_test", currentUserProfile).allowed
                  ? "px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/30"
                  : "text-indigo-700 dark:text-indigo-300"
              }
              title="Custom Test"
              description="Select subjects & count"
              onClick={() => {
                if (!isAdmin) {
                  const access = canAccess("custom_test", currentUserProfile);
                  if (!access.allowed) {
                    window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "custom_test", message: access.message } }));
                    return;
                  }
                }
                setShowCreateTestModal(true);
                // Warm the full question bank into the store so the builder
                // pool reflects all topics, not only previously visited ones.
                void import("../utils/questionsStorage")
                  .then(({ preloadAllTopicQuestions }) =>
                    preloadAllTopicQuestions(
                      (chapters || []).flatMap((c) => (c.topics || []).map((t) => t.id))
                    )
                  )
                  .catch(() => {});
              }}
            />
            )}

            {/* Weak Areas / Mistake Bank */}
            <HomeActionCard
              index={3}
              variant="grid"
              iconName="mistake-bank"
              iconClassName="bg-emerald-500/12 dark:bg-emerald-500/20 border border-emerald-500/20"
              tag="Revision"
              tagClassName="px-2 py-0.5 rounded-full bg-emerald-500/14 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300"
              title="Mistake Bank"
              description="Bookmarks & wrong questions"
              onClick={() => onNavigateTab?.("wrong")}
            />
          </section>
        </div>

        {/* ASYNC BROADCASTS & VIP STRIP */}
        {isHomeSectionVisible("announcement_bar") && (
          <HomeBroadcastBanner
            notifications={notifications}
            onNavigateTab={onNavigateTab || (() => {})}
            onOpenTarget={onOpenNotificationTarget}
            onOpenNotifications={onOpenNotifications || (() => {})}
          />
        )}

        {/* SCHEDULED & LIVE MEGA BATTLE BANNER */}
        {isEnabled("live_battle") && onOpenScheduledBattle && (
          <React.Suspense fallback={null}>
            <ScheduledBattleBanner onJoinBattle={onOpenScheduledBattle} />
          </React.Suspense>
        )}

        {isHomeSectionVisible("vip_strip") && vipEnabled && isAuthenticated && !isVipActive && onOpenPremium && (
          <button
            type="button"
            onClick={() => onOpenPremium()}
            className="w-full text-left relative overflow-hidden rounded-[20px] px-3.5 py-3 sm:px-4 disha-vip-gradient border border-disha-purple/40 shadow-card flex items-center justify-between gap-2.5 active:scale-[0.99] transition-[border-color,box-shadow,transform] cursor-pointer group"
          >
            <div className="relative flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <AppIcon name="vip-crown" size={26} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                    Disha VIP Pass
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-ink-900 text-xs font-semibold shrink-0">
                    From ₹1
                  </span>
                </div>
                <p className="text-xs text-white/90 truncate">
                  Ad-Free • AI Tutor • Live Tests
                </p>
              </div>
            </div>
            <span className="relative shrink-0 inline-flex items-center gap-1 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white text-disha-purple-deep group-hover:bg-purple-50 text-xs font-semibold shadow-xs transition-colors">
              Upgrade
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>
        )}

        {/* 3.5 SMART PRACTICE & EXAM TOOLS */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <AppIcon name="ai-radar" size={20} />
              <span>Smart Practice &amp; Exam Tools</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
            {/* 1v1 Live Battle */}
            {isEnabled("live_battle") && (
            <HomeActionCard
              variant="list"
              iconName="live-battle"
              iconClassName="border bg-indigo-500/12 dark:bg-indigo-500/20 border-indigo-500/20"
              title="1v1 Live Quiz Battle"
              titleBadge={
                vipEnabled && !isAdmin && !canAccess("live_battle", currentUserProfile).allowed ? (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200 border border-amber-500/30">
                    VIP
                  </span>
                ) : undefined
              }
              description="Real-time match with peers"
              onClick={() => onOpenLiveBattle?.()}
            />
            )}

            {/* AI Weakness Radar */}
            <HomeActionCard
              variant="list"
              iconName="ai-radar"
              iconClassName="bg-rose-500/12 dark:bg-rose-500/20 border border-rose-500/20"
              title="AI Diagnosis Radar"
              description="Identify & strengthen weak topics"
              onClick={() => onNavigateTab?.("analytics")}
            />

            {/* Paper Scanner & OMR Analyzer */}
            {isEnabled("omr_scanner") && (
            <HomeActionCard
              variant="list"
              iconName="omr-scanner"
              iconClassName="border bg-amber-500/12 dark:bg-amber-500/20 border-amber-500/25"
              title="Paper & OMR Scanner"
              titleBadge={
                vipEnabled && !isAdmin && !canAccess("omr_scanner", currentUserProfile).allowed ? (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200 border border-amber-500/30">
                    VIP
                  </span>
                ) : undefined
              }
              description="Scan question paper or OMR sheet"
              onClick={() => {
                if (!isAdmin) {
                  const access = canAccess("omr_scanner", currentUserProfile);
                  if (!access.allowed) {
                    window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "omr_scanner", message: access.message } }));
                    return;
                  }
                }
                onOpenExamAnalyzer?.();
              }}
            />
            )}

            {/* AI Video Notes (YouTube -> topper notes, MCQ practice aur PDF) */}
            {isEnabled("ai_video_notes") && (
            <HomeActionCard
              variant="list"
              iconName="youtube"
              iconClassName="border bg-rose-500/10 dark:bg-rose-500/20 border-rose-500/20"
              title="Video Notes AI"
              titleBadge={
                <span className="rounded-full bg-emerald-500/16 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 border border-emerald-500/25">
                  FREE
                </span>
              }
              description="YouTube link se smart Notes, MCQs & PDF"
              onClick={() => onNavigateTab?.("ai_notes")}
            />
            )}
          </div>
        </section>
      </div>

      <React.Suspense fallback={null}>
        {showCreateTestModal && (
          <CreateTestModal
            isOpen={showCreateTestModal}
            onClose={() => setShowCreateTestModal(false)}
            questions={questions}
            chapters={chapters}
            progressStore={progressStore}
            onStartSession={onStartSession}
          />
        )}

        {shareData && (
          <ShareModal
            isOpen={!!shareData}
            onClose={() => setShareData(null)}
            data={shareData}
          />
        )}
      </React.Suspense>
    </div>
    </PullToRefresh>
  );
};
