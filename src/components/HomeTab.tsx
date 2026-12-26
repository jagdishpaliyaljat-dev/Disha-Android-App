import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ProgressStore,
  AppSettings,
  MCQSession,
  Question,
  Chapter,
  Topic,
  ActiveTab,
  UserProfile,
  AppBanner,
  Subject,
  AppNotification,
} from "../types";
import { HomeBroadcastBanner } from "./notifications/HomeBroadcastBanner";
import { loadUserProfile, isUserAdmin } from "../utils/userProfileStorage";
import { useAppFeatures } from "../utils/featureControlService";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { navigateInApp } from "../utils/routeNavigation";
import { isNativePlatform } from "../utils/mobileAuthService";
import { HOME_FAQS } from "../utils/routeSeoConfig";
import {
  CHAPTERS_DATA,
  ALL_QUESTIONS,
} from "../data/questions";
import {
  Bell,
  Settings,
  FileText,
  X,
  ChevronRight,
  BookOpen,
  FlaskConical,
  History,
  Globe,
  Newspaper,
  Brain,
  ShieldCheck,
  FileX,
  Flame,
  Zap,
  LogOut,
  Key,
  Home,
  Trophy,
  BarChart2,
  LogIn,
  Info,
  Moon,
  Sun,
  Plus,
  Compass,
  Target,
  Swords,
  User,
  HelpCircle,
  LayoutDashboard,
  RotateCcw,
  BarChart3,
  Scan,
  Crown,
  Sparkles,
  Play,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import { BannerSlides } from "./BannerSlides";
import { AppLogo } from "./AppLogo";
import { UserAvatar } from "./ui/UserAvatar";
import { PullToRefresh } from "./ui/PullToRefresh";
import type { ShareData } from "./ShareModal";
import { subscribeToActiveBanners, getLocalBanners } from "../utils/bannerStorage";
import { showAppToast } from "../utils/adminToast";
import { getLocalLiveConfiguration, fetchLiveAppConfiguration } from "../services/admin/appConfigCenterService";
import { canAccess } from "../services/payment/featureAccessService";
import type { AppConfigurationPayload } from "../types/appConfigCenter";
import { useBackHandler } from "../hooks/useBackHandler";

const CreateTestModal = React.lazy(() => import("./CreateTestModal"));
const ShareModal = React.lazy(() => import("./ShareModal"));

type HomeActionCardProps = {
  variant: "grid" | "list";
  icon: LucideIcon;
  iconClassName: string;
  tag?: string;
  tagClassName?: string;
  title: string;
  titleBadge?: React.ReactNode;
  description: string;
  onClick: () => void;
};

const HOME_CARD_BASE =
  "m3-press bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)]/70 dark:border-ink-700 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 active:border-disha-purple/60 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple";

const HomeActionCard: React.FC<HomeActionCardProps> = ({
  variant,
  icon: Icon,
  iconClassName,
  tag,
  tagClassName,
  title,
  titleBadge,
  description,
  onClick,
}) => {
  if (variant === "grid") {
    return (
      <motion.button
        type="button"
        whileTap={{ scale: 0.98 }}
        onClick={onClick}
        className={`${HOME_CARD_BASE} p-3.5 sm:p-4 rounded-[20px] flex flex-col justify-between min-h-[108px] sm:min-h-[118px] text-left transition-[border-color,box-shadow]`}
      >
        <div className="flex items-center justify-between w-full">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconClassName}`}>
            <Icon className="w-5 h-5" />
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
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`w-full min-h-[56px] ${HOME_CARD_BASE} rounded-[20px] p-3.5 flex items-center sm:flex-col sm:items-start justify-between text-left transition-[border-color,box-shadow] select-none`}
    >
      <div className="flex items-center sm:flex-col sm:items-start gap-2.5 min-w-0 flex-1">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconClassName}`}>
          <Icon className="w-5 h-5" />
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
  onShowAddSubject,
  onNavigateTab,
  onOpenExamAnalyzer,
  onOpenApiSettings,
  onOpenLiveBattle,
  onToggleDarkMode,
  onLogout,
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

  const externalBannersKey = banners ? banners.map((b) => b.id).join(",") : "";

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
    fetchLiveAppConfiguration().then(setCenterConfig).catch(() => {});
    const onConfigChange = () => setCenterConfig(getLocalLiveConfiguration());
    window.addEventListener("disha_app_config_center_updated", onConfigChange);
    return () => window.removeEventListener("disha_app_config_center_updated", onConfigChange);
  }, []);

  const isHomeSectionVisible = (sectionId: string) => {
    const found = centerConfig.homeScreen?.sections?.find((s) => s.id === sectionId);
    return found ? found.enabled : true;
  };

  const handlePullRefresh = async () => {
    try {
      const latest = await fetchLiveAppConfiguration();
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
      {/* 1. OPTIMIZED COMPACT MATERIAL 3 APP BAR (Mobile: fixed 56–64px inner height to prevent CLS) */}
      <header className="sticky top-0 z-40 bg-white dark:bg-ink-900 border-b border-slate-200/70 dark:border-ink-700/80 select-none md:hidden w-full max-w-full overflow-x-clip transition-colors pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]">
        <div className="min-h-14 py-1.5 px-2 sm:px-4 max-w-5xl mx-auto flex items-center justify-between gap-1 sm:gap-2">
          {/* Left Brand Identity: Clean Borderless Drawer Trigger + App Name */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={handleOpenMenu}
              className="m3-press w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Open menu drawer"
            >
              <svg
                className="w-[22px] h-[22px]"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="3.5" y1="5.5" x2="16.5" y2="5.5" />
                <line x1="3.5" y1="10" x2="12.5" y2="10" />
                <line x1="3.5" y1="14.5" x2="15" y2="14.5" />
              </svg>
            </button>
            <AppLogo size="sm" variant="horizontal" showIcon={false} showTagline={false} />
          </div>

          {/* Right Action Icons: Borderless Material 3 Icon Buttons + Avatar / Sign In */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications || (() => onNavigateTab?.("notifications"))}
              className="m3-press relative w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label={unreadNotificationsCount > 0 ? `Notifications, ${unreadNotificationsCount} unread` : "Notifications"}
            >
              <Bell className="w-[22px] h-[22px]" strokeWidth={1.9} />
              {unreadNotificationsCount > 0 && (
                <span aria-hidden="true" className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-disha-purple dark:bg-disha-purple-light ring-2 ring-white dark:ring-ink-900" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="m3-press w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-disha-purple-light active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label={!settings.darkMode ? "Switch to Charcoal Dark mode" : !settings.amoledBlack ? "Switch to AMOLED Black mode" : "Switch to Light mode"}
              title={!settings.darkMode ? "Switch to Charcoal Dark" : !settings.amoledBlack ? "Switch to AMOLED Black" : "Switch to Light"}
            >
              {!settings.darkMode ? (
                <Moon className="w-[21px] h-[21px] text-disha-purple" strokeWidth={1.9} />
              ) : settings.amoledBlack ? (
                <Sparkles className="w-[21px] h-[21px] text-amber-400" strokeWidth={1.9} />
              ) : (
                <Sun className="w-[21px] h-[21px] text-amber-400" strokeWidth={1.9} />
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
          DishaPYQ — राजस्थान प्रतियोगी परीक्षाएं एवं PYQ अभ्यास
        </h1>
      )}

      {/* MAIN CONTENT CANVAS (outer App.tsx owns the single <main> landmark and bottom nav clearance) */}
      <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-2.5 sm:pt-4 space-y-2.5 sm:space-y-4 pb-2">

        {/* 2. PROMINENT BANNER CAROUSEL (Fixed-height hero painted before async alerts for zero above-the-fold CLS) */}
        {isHomeSectionVisible("hero_banners") && (
          <BannerSlides banners={activeBanners} onNavigateTab={onNavigateTab} />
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
                      दैनिक अभ्यास और सटीकता स्कोर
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
                    साइन इन करके अपनी प्रगति सेव करें — हल किए गए प्रश्न, सटीकता और अभ्यास इतिहास हर डिवाइस पर मिलेगा।
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl disha-btn-gradient text-white text-sm font-semibold shadow-card transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      साइन इन करें (मुफ़्त)
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.("topics")}
                      className="inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple/50 text-sm font-semibold text-slate-900 dark:text-slate-50 transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      पहले अभ्यास करें
                    </button>
                  </div>
                </div>
              ) : attemptedCount === 0 ? (
                <div className="rounded-xl bg-[var(--disha-bg-subtle)] dark:bg-ink-900/75 px-3 py-2.5">
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    अभी तक कोई प्रश्न हल नहीं किया है। आज पहला अभ्यास शुरू करें — आपकी प्रगति यहाँ दिखेगी।
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab?.("topics")}
                    className="mt-2.5 inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl disha-btn-gradient text-white text-sm font-semibold shadow-card transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    पहला PYQ अभ्यास शुरू करें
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
                      {attemptedCount}
                    </p>
                  </div>
                  <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15">
                    <p className="text-xs font-medium text-disha-purple-deep dark:text-disha-purple-light mb-0.5 leading-tight truncate">
                      Accuracy
                    </p>
                    <p className="text-base sm:text-lg font-semibold text-disha-purple dark:text-disha-purple-light tabular-nums">
                      {accuracy}%
                    </p>
                  </div>
                  <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/15">
                    <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200 mb-0.5 leading-tight truncate">
                      Correct
                    </p>
                    <p className="text-base sm:text-lg font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {correctCount}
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
              variant="grid"
              icon={FileText}
              iconClassName="bg-disha-purple/14 dark:bg-disha-purple/30 text-disha-purple dark:text-disha-purple-light border border-disha-purple/25 dark:border-disha-purple-light/30"
              tag="2013–2025"
              tagClassName="px-2 py-0.5 rounded-full bg-disha-purple/12 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light"
              title="Official PYQ Vault"
              description="RAS, REET, CET & Patwar papers"
              onClick={() => onNavigateTab?.("pyq_vault")}
            />
            )}

            {/* Current Affairs */}
            {isEnabled("news_articles") && (
            <HomeActionCard
              variant="grid"
              icon={Newspaper}
              iconClassName="bg-amber-500/16 dark:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30"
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
              variant="grid"
              icon={Compass}
              iconClassName="bg-indigo-500/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25"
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
              variant="grid"
              icon={FileX}
              iconClassName="bg-emerald-500/14 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25"
              tag="Revision"
              tagClassName="px-2 py-0.5 rounded-full bg-emerald-500/14 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300"
              title="Mistake Bank"
              description="Bookmarks & wrong questions"
              onClick={() => onNavigateTab?.("wrong")}
            />
          </section>
        </div>

        {/* ASYNC ANNOUNCEMENTS, BROADCASTS & VIP STRIP (placed below core above-the-fold grid to keep CLS < 0.1) */}
        {centerConfig.announcement?.enabled && centerConfig.announcement?.message && (
          <div
            className={`rounded-[20px] px-4 py-2.5 border text-xs flex items-center justify-between gap-2 ${
 centerConfig.announcement.type === "critical"
 ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
 : centerConfig.announcement.type === "warning"
 ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200"
 : centerConfig.announcement.type === "success"
 ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
 : "bg-disha-purple/10 border-disha-purple/25 text-slate-800 dark:text-slate-100"
 }`}
          >
            <div className="min-w-0">
              {centerConfig.announcement.title && (
                <span className="font-semibold mr-1.5">{centerConfig.announcement.title}:</span>
              )}
              <span className="font-medium">{centerConfig.announcement.message}</span>
            </div>
            {centerConfig.announcement.actionText && centerConfig.announcement.actionTab && (
              <button
                type="button"
                onClick={() => onNavigateTab?.(centerConfig.announcement.actionTab as ActiveTab)}
                className="shrink-0 inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-lg bg-disha-purple text-white font-medium text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                {centerConfig.announcement.actionText}
              </button>
            )}
          </div>
        )}

        {isHomeSectionVisible("announcement_bar") && (
          <HomeBroadcastBanner
            notifications={notifications}
            onNavigateTab={onNavigateTab || (() => {})}
            onOpenTarget={onOpenNotificationTarget}
            onOpenNotifications={onOpenNotifications || (() => {})}
          />
        )}

        {isHomeSectionVisible("vip_strip") && vipEnabled && isAuthenticated && !isVipActive && onOpenPremium && (
          <button
            type="button"
            onClick={() => onOpenPremium()}
            className="w-full text-left relative overflow-hidden rounded-[20px] px-3.5 py-3 sm:px-4 disha-vip-gradient border border-disha-purple/40 shadow-card flex items-center justify-between gap-2.5 active:scale-[0.99] transition-[border-color,box-shadow,transform] cursor-pointer group"
          >
            <div className="relative flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 text-amber-300 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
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
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
              <Brain className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
              <span>Smart Practice &amp; Exam Tools</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
            {/* 1v1 Live Battle */}
            {isEnabled("live_battle") && (
            <HomeActionCard
              variant="list"
              icon={Swords}
              iconClassName="border bg-indigo-500/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border-indigo-500/25"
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
              icon={Target}
              iconClassName="bg-rose-500/14 dark:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/25"
              title="AI Diagnosis Radar"
              description="Identify & strengthen weak topics"
              onClick={() => onNavigateTab?.("analytics")}
            />

            {/* Paper Scanner & OMR Analyzer */}
            {isEnabled("omr_scanner") && (
            <HomeActionCard
              variant="list"
              icon={Scan}
              iconClassName="border bg-amber-500/16 dark:bg-amber-500/25 text-amber-800 dark:text-amber-300 border-amber-500/30"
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
              icon={Youtube}
              iconClassName="border bg-rose-500/14 dark:bg-rose-500/25 text-rose-700 dark:text-rose-300 border-rose-500/25"
              title="Video Notes AI"
              titleBadge={
                <span className="rounded-full bg-emerald-500/16 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 border border-emerald-500/25">
                  FREE
                </span>
              }
              description="YouTube लिंक से टॉपर नोट्स, MCQ और PDF"
              onClick={() => onNavigateTab?.("ai_notes")}
            />
            )}
          </div>
        </section>

        {/* Web-only Google Play download strip (placed below action cards to keep above-the-fold CLS zero) */}
        {!isNativePlatform() && (
          <a
            href="https://play.google.com/store/apps/details?id=com.rajexam.prep"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 rounded-[20px] bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple/40 dark:hover:border-disha-purple-light/40 shadow-card px-3.5 py-3 transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            aria-label="Download Disha PYQ Android App on Google Play"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-emerald-500/14 dark:bg-emerald-400/20 border border-emerald-600/25 dark:border-emerald-400/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 0 1-.61-.92V2.734a1 1 0 0 1 .609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.198l2.807 1.626a1 1 0 0 1 0 1.73l-2.808 1.626L15.206 12l2.492-2.491zM5.864 2.658L16.8 8.99l-2.302 2.302-8.634-8.634z" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-50 leading-tight truncate">
                  Get Disha PYQ on Google Play
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                  RPSC, RSSB &amp; CET practice in our official Android app
                </p>
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold">
              Install App
            </span>
          </a>
        )}

        {!isNativePlatform() && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1 pb-2">
            <a
              href="https://goodaitools.com/ai/dishapyq"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Listed on Good AI Tools"
            >
              <img
                src="https://goodaitools.com/assets/images/badge.png"
                alt="Listed on Good AI Tools"
                height={42}
                loading="lazy"
                className="h-[42px] w-auto rounded-lg"
              />
            </a>
          </div>
        )}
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
