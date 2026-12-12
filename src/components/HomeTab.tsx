import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ProgressStore,
  AppSettings,
  MCQSession,
  Question,
  Chapter,
  Topic,
  UserQuestionsStore,
  DailyStudyHistory,
  ActiveTab,
  UserProfile,
  AppBanner,
  Subject,
  AppNotification,
} from "../types";
import { HomeBroadcastBanner } from "./notifications/HomeBroadcastBanner";
import { loadUserProfile, isUserAdmin } from "../utils/userProfileStorage";
import { useAppFeatures } from "../utils/featureControlService";
import { fetchPublishedArticles } from "../utils/articleStorage";
import type { NewsArticle } from "../types";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { navigateInApp } from "../utils/routeNavigation";
import { isNativePlatform } from "../utils/mobileAuthService";
import {
  CHAPTERS_DATA,
  ALL_QUESTIONS,
} from "../data/questions";
import {
  Menu,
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
} from "lucide-react";
import { BannerSlides } from "./BannerSlides";
import { AppLogo } from "./AppLogo";
import { UserAvatar } from "./ui/UserAvatar";
import type { ShareData } from "./ShareModal";
import { subscribeToActiveBanners, getLocalBanners } from "../utils/bannerStorage";
import { showAppToast } from "../utils/adminToast";
import { getLocalLiveConfiguration, fetchLiveAppConfiguration } from "../services/admin/appConfigCenterService";
import { canAccess } from "../services/payment/featureAccessService";
import type { AppConfigurationPayload } from "../types/appConfigCenter";
import { useBackHandler } from "../hooks/useBackHandler";

const CreateTestModal = React.lazy(() => import("./CreateTestModal"));
const ShareModal = React.lazy(() => import("./ShareModal"));

interface HomeTabProps {
  progressStore: ProgressStore;
  settings: AppSettings;
  subjects?: Subject[];
  questions?: Question[];
  chapters?: Chapter[];
  questionsStore?: UserQuestionsStore;
  topicsMap?: Record<string, Topic>;
  chaptersMap?: Record<string, Chapter>;
  studyHistory?: DailyStudyHistory;
  userProfile?: UserProfile | null;
  unreadNotificationsCount?: number;
  notifications?: AppNotification[];
  banners?: AppBanner[];
  isAuthenticated?: boolean;
  onOpenLogin?: () => void;
  onOpenNotifications?: () => void;
  onOpenSearch?: () => void;
  onStartSession: (session: MCQSession) => void;
  onNavigateToChapter: (chapterId: string) => void;
  onSelectSubject?: (subjectId: string) => void;
  onShowAddSubject?: () => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onOpenPDFExport?: () => void;
  onOpenFullExam?: () => void;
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
  questionsStore,
  userProfile,
  unreadNotificationsCount = 0,
  notifications = [],
  banners,
  isAuthenticated = false,
  onOpenLogin,
  onOpenNotifications,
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

  const [latestNews, setLatestNews] = useState<NewsArticle[]>([]);

  useEffect(() => {
    if (!isEnabled("news_articles")) return;
    let cancelled = false;
    fetchPublishedArticles()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setLatestNews(list.slice(0, 3));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#F8FAFC] dark:bg-[#130E26] text-slate-900 dark:text-slate-50"
      id="home-container"
    >
      {/* 1. OPTIMIZED COMPACT BRAND HEADER (Mobile: fixed 64px inner height to prevent CLS) */}
      <header className="sticky top-0 z-40 bg-white dark:bg-[#130E26] border-b border-slate-200 dark:border-[#31275E] select-none md:hidden w-full max-w-full overflow-hidden shadow-xs transition-colors pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]">
        <div className="min-h-16 py-1 px-2.5 sm:px-5 max-w-5xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2.5">
          {/* Left Brand Identity: Drawer Trigger + App Name (Icon removed per user request) */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
            <button
              type="button"
              onClick={handleOpenMenu}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-[#241D48] hover:bg-slate-200/80 dark:hover:bg-[#31275E] flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-all shrink-0 cursor-pointer border border-slate-200 dark:border-[#31275E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
              aria-label="Open menu drawer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <AppLogo size="sm" variant="horizontal" showIcon={false} showTagline={false} />
          </div>

          {/* Right Action Icons: Notification, Theme, Compact Sign In / Avatar */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications || (() => onNavigateTab?.("notifications"))}
              className="relative w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-[#241D48] hover:bg-slate-200/80 dark:hover:bg-[#31275E] flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-all cursor-pointer border border-slate-200 dark:border-[#31275E] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
              aria-label="Notifications"
            >
              <Bell className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#7045D8] dark:bg-[#A78BFA] ring-2 ring-white dark:ring-[#171329]" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-100 dark:bg-[#241D48] hover:bg-slate-200/80 dark:hover:bg-[#31275E] flex items-center justify-center text-slate-900 dark:text-[#A78BFA] active:scale-95 transition-all cursor-pointer border border-slate-200 dark:border-[#31275E] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
              aria-label={!settings.darkMode ? "Light Mode" : !settings.amoledBlack ? "Charcoal Dark" : "AMOLED Black"}
              title={!settings.darkMode ? "Light Mode (Tap for Charcoal Dark)" : !settings.amoledBlack ? "Charcoal Dark (Tap for AMOLED Black)" : "AMOLED Black (Tap for Light)"}
            >
              {!settings.darkMode ? (
                <Moon className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#7045D8]" />
              ) : settings.amoledBlack ? (
                <Sparkles className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-amber-400" />
              ) : (
                <Sun className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-amber-400" />
              )}
            </button>

            {!isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="flex items-center gap-1 min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-[11px] sm:text-xs font-black shadow-xs transition-all active:scale-95 cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
                aria-label="Login to DishaPYQ"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab?.("profile")}
                className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8] ${
                  isVipActive
                    ? "p-[2px] bg-gradient-to-tr from-amber-400 via-yellow-300 to-amber-500 ring-2 ring-amber-400/45 shadow-sm shadow-amber-500/25"
                    : "ring-2 ring-[#7045D8]/40 hover:ring-[#7045D8] bg-slate-100 dark:bg-[#241D48] overflow-hidden"
                }`}
                aria-label="User Profile"
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-slate-100 dark:bg-[#241D48] flex items-center justify-center">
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

      {/* MAIN CONTENT CANVAS */}
      <main className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 space-y-3.5 sm:space-y-4 pb-32 md:pb-10 select-none">
        {/* Visible semantic H1 for web users and crawlers (hidden in native app) */}
        {!isNativePlatform() && (
          <div className="px-0.5">
            <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-50 tracking-tight font-hindi">
              DishaPYQ — राजस्थान प्रतियोगी परीक्षाएं एवं PYQ अभ्यास
            </h1>
          </div>
        )}

        {/* 2. PROMINENT BANNER CAROUSEL (Fixed-height hero painted before async alerts for zero above-the-fold CLS) */}
        {isHomeSectionVisible("hero_banners") && (
          <BannerSlides banners={activeBanners} onNavigateTab={onNavigateTab} />
        )}

        {/* 3. TOP SUMMARY & QUICK 2x2 ACTION MATRIX (Responsive 1-col mobile, 12-col desktop) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
          {/* Performance Summary Card */}
          <section className="lg:col-span-5 bg-white dark:bg-[#1B1536] rounded-2xl p-3.5 sm:p-4 border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2.5 sm:mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#7045D8]/10 dark:bg-[#A78BFA]/15 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                    <BarChart2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 leading-tight">
                      Preparation Overview
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Daily practice and accuracy score
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#7045D8] dark:text-[#A78BFA] uppercase tracking-wider">
                  {accuracy >= 70 ? "Strong" : accuracy >= 40 ? "On Track" : "Building"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E]">
                  <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 mb-0.5 leading-tight truncate">
                    Attempted
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-50 font-mono tabular-nums">
                    {attemptedCount}
                  </p>
                </div>
                <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E]">
                  <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 mb-0.5 leading-tight truncate">
                    Accuracy
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-[#7045D8] dark:text-[#A78BFA] font-mono tabular-nums">
                    {accuracy}%
                  </p>
                </div>
                <div className="min-w-0 text-center px-1.5 py-2.5 sm:p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200/80 dark:border-[#31275E]">
                  <p className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 mb-0.5 leading-tight truncate">
                    Correct
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                    {correctCount}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 4-Card Core Practice Grid */}
          <section
            className="lg:col-span-7 grid grid-cols-2 gap-2.5 sm:gap-3 [&>*:last-child:nth-child(odd)]:col-span-2"
          >
            {/* Live Mock Tests */}
            {isEnabled("live_tests") && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigateTab?.("live_tests")}
              className="bg-white dark:bg-[#1B1536] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] shadow-xs flex flex-col justify-between min-h-[108px] sm:min-h-[118px] text-left transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#7045D8]/10 dark:bg-[#7045D8]/25 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  <Flame className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <span className="text-xs font-extrabold tracking-wide text-emerald-700 dark:text-emerald-400">
                  LIVE
                </span>
              </div>
              <div className="mt-2 sm:mt-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 leading-tight">
                  Live Tests
                </h3>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 sm:truncate leading-snug">
                  Real-time tests &amp; rankings
                </p>
              </div>
            </motion.button>
            )}

            {/* Current Affairs */}
            {isEnabled("news_articles") && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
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
              className="bg-white dark:bg-[#1B1536] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] shadow-xs flex flex-col justify-between min-h-[108px] sm:min-h-[118px] text-left transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Newspaper className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <span className="text-xs font-extrabold tracking-wide text-amber-700 dark:text-amber-400">
                  DAILY
                </span>
              </div>
              <div className="mt-2 sm:mt-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 leading-tight">
                  Current Affairs
                </h3>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 sm:truncate leading-snug">
                  Daily GK, MCQs &amp; PDFs
                </p>
              </div>
            </motion.button>
            )}

            {/* Custom 20-20 Test */}
            {isEnabled("custom_test") && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                if (!isAdmin) {
                  const access = canAccess("custom_test", currentUserProfile);
                  if (!access.allowed) {
                    window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "custom_test", message: access.message } }));
                    return;
                  }
                }
                setShowCreateTestModal(true);
              }}
              className="bg-white dark:bg-[#1B1536] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] shadow-xs flex flex-col justify-between min-h-[108px] sm:min-h-[118px] text-left transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#7045D8]/10 dark:bg-[#7045D8]/20 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  <Compass className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <span className="text-xs font-extrabold tracking-wide text-[#7045D8] dark:text-[#A78BFA]">
                  20-20
                </span>
              </div>
              <div className="mt-2 sm:mt-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 leading-tight">
                  Custom Test
                </h3>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 sm:truncate leading-snug">
                  Select subjects &amp; count
                </p>
              </div>
            </motion.button>
            )}

            {/* Weak Areas / Mistake Bank */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigateTab?.("wrong")}
              className="bg-white dark:bg-[#1B1536] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] shadow-xs flex flex-col justify-between min-h-[108px] sm:min-h-[118px] text-left transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <FileX className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <span className="text-xs font-extrabold tracking-wide text-emerald-700 dark:text-emerald-400 uppercase">
                  REVISION
                </span>
              </div>
              <div className="mt-2 sm:mt-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 leading-tight">
                  Mistake Bank
                </h3>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 sm:truncate leading-snug">
                  Bookmarks &amp; wrong questions
                </p>
              </div>
            </motion.button>
          </section>
        </div>

        {/* ASYNC ANNOUNCEMENTS, BROADCASTS & VIP STRIP (placed below core above-the-fold grid to keep CLS < 0.1) */}
        {centerConfig.announcement?.enabled && centerConfig.announcement?.message && (
          <div
            className={`rounded-2xl px-4 py-2.5 border text-xs flex items-center justify-between gap-2 ${
              centerConfig.announcement.type === "critical"
                ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                : centerConfig.announcement.type === "warning"
                  ? "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200"
                  : centerConfig.announcement.type === "success"
                    ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                    : "bg-[#7045D8]/10 border-[#7045D8]/25 text-slate-800 dark:text-slate-100"
            }`}
          >
            <div className="min-w-0">
              {centerConfig.announcement.title && (
                <span className="font-black mr-1.5">{centerConfig.announcement.title}:</span>
              )}
              <span className="font-medium">{centerConfig.announcement.message}</span>
            </div>
            {centerConfig.announcement.actionText && centerConfig.announcement.actionTab && (
              <button
                type="button"
                onClick={() => onNavigateTab?.(centerConfig.announcement.actionTab as ActiveTab)}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-[#7045D8] text-white font-bold text-[11px] cursor-pointer"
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
            onOpenNotifications={onOpenNotifications || (() => {})}
          />
        )}

        {isHomeSectionVisible("vip_strip") && vipEnabled && isAuthenticated && !isVipActive && onOpenPremium && (
          <button
            type="button"
            onClick={() => onOpenPremium()}
            className="w-full text-left relative overflow-hidden rounded-2xl px-3 py-2.5 sm:px-3.5 bg-white dark:bg-[#1B1536] border border-[#7045D8]/25 dark:border-[#A78BFA]/25 hover:border-[#7045D8]/50 dark:hover:border-[#A78BFA]/50 shadow-xs flex items-center justify-between gap-2.5 active:scale-[0.99] transition-all cursor-pointer group"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#7045D8]/[0.07] via-transparent to-amber-500/[0.06] dark:from-[#7045D8]/20 dark:via-transparent dark:to-amber-500/10 pointer-events-none" />
            <div className="relative flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#7045D8]/12 dark:bg-[#7045D8]/30 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                <Crown size={16} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                    Disha VIP Pass
                  </h2>
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold tracking-tight shrink-0">
                    From ₹1
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Ad-Free • AI Tutor • Live Tests
                </p>
              </div>
            </div>
            <span className="relative shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#7045D8] group-hover:bg-[#5B32BF] text-white text-xs font-bold shadow-xs transition-colors">
              Upgrade
              <ChevronRight size={13} />
            </span>
          </button>
        )}

        {/* Exam News & Guides — latest published guides */}
        {isEnabled("news_articles") && latestNews.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                <Newspaper className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA]" />
                <span>Exam News &amp; Guides</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab?.("news")}
                className="inline-flex items-center gap-0.5 text-xs font-bold text-[#7045D8] dark:text-[#A78BFA] cursor-pointer shrink-0"
              >
                <span>सभी देखें</span>
                <ChevronRight size={13} />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {latestNews.map((art) => (
                <motion.button
                  key={art.id}
                  type="button"
                  whileTap={{ scale: 0.99 }}
                  onClick={() => onNavigateTab?.("news")}
                  className="w-full bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] rounded-2xl p-3.5 shadow-xs flex items-center justify-between gap-3 transition-all cursor-pointer group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
                >
                  <div className="min-w-0 flex-1">
                    <span className="inline-block px-1.5 py-0.5 rounded bg-[#7045D8]/10 text-[#7045D8] dark:bg-[#A78BFA]/15 dark:text-[#A78BFA] text-[9px] font-black uppercase tracking-wider truncate max-w-full">
                      {art.category || "Exam News"}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-[#7045D8] dark:group-hover:text-[#A78BFA] transition-colors leading-snug line-clamp-2 mt-1 font-hindi">
                      {art.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                      {new Date(art.publishedAt || art.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#7045D8] dark:group-hover:text-[#A78BFA] group-hover:translate-x-0.5 transition-all shrink-0" />
                </motion.button>
              ))}
            </div>
          </section>
        )}

        {/* 3.5 SMART PRACTICE & EXAM TOOLS */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
              <Brain className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA]" />
              <span>Smart Practice &amp; Exam Tools</span>
            </h2>
            <span className="text-xs font-bold text-[#7045D8] dark:text-[#A78BFA] uppercase tracking-wider">
              Smart Lab
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
            {/* 1v1 Live Battle */}
            {isEnabled("live_battle") && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onOpenLiveBattle?.()}
              className="w-full min-h-[56px] bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] rounded-2xl p-3.5 shadow-xs flex items-center sm:flex-col sm:items-start justify-between text-left transition-all cursor-pointer group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div className="flex items-center sm:flex-col sm:items-start gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border bg-[#7045D8]/10 dark:bg-[#7045D8]/25 text-[#7045D8] dark:text-[#A78BFA] border-[#7045D8]/20">
                  <Swords className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                      1v1 Live Quiz Battle
                    </h3>
                    {vipEnabled && !isAdmin && !canAccess("live_battle", currentUserProfile).allowed && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-extrabold">
                        VIP
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    Real-time match with peers
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 dark:text-slate-400 sm:hidden shrink-0" />
            </motion.button>
            )}

            {/* AI Weakness Radar */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigateTab?.("analytics")}
              className="w-full min-h-[56px] bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] rounded-2xl p-3.5 shadow-xs flex items-center sm:flex-col sm:items-start justify-between text-left transition-all cursor-pointer group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div className="flex items-center sm:flex-col sm:items-start gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
                  <Target className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                    AI Diagnosis Radar
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    Identify &amp; strengthen weak topics
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 dark:text-slate-400 sm:hidden shrink-0" />
            </motion.button>

            {/* Paper Scanner & OMR Analyzer */}
            {isEnabled("omr_scanner") && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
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
              className="w-full min-h-[56px] bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8] dark:hover:border-[#A78BFA] rounded-2xl p-3.5 shadow-xs flex items-center sm:flex-col sm:items-start justify-between text-left transition-all cursor-pointer group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
            >
              <div className="flex items-center sm:flex-col sm:items-start gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border bg-amber-500/12 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/25">
                  <Scan className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                      Paper &amp; OMR Scanner
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    Scan question paper or OMR sheet
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 dark:text-slate-400 sm:hidden shrink-0" />
            </motion.button>
            )}
          </div>
        </section>

        {/* 4. DIRECT ANSWER SUMMARY, PLANS TABLE & FAQ (SEO & Quick Clarity — webapp only) */}
        {!isNativePlatform() && (
        <section
          aria-label="Exam Overview, Plans Table and FAQ"
          className="bg-white dark:bg-[#1B1536] rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4 select-text"
        >
          <div className="space-y-1.5">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-50">
              DishaPYQ क्या है? (Direct Answer &amp; Exam Overview)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-hindi">
              <strong>DishaPYQ</strong> राजस्थान व राष्ट्रीय प्रतियोगी परीक्षाओं (<strong>RPSC RAS, REET Level 1 &amp; 2, RSSB CET, Patwar, Police Constable/SI, 1st/2nd Grade Teacher, High Court LDC और SSC</strong>) के पिछले वर्षों के प्रश्नों (PYQs) व लाइव मॉक टेस्ट के अभ्यास का द्विभाषी ऐप है। यहाँ आधिकारिक उत्तर कुंजी, हिंदी व अंग्रेजी व्याख्या, Mistake Bank रिविज़न और RPSC के <strong>5th Option (E) OMR नियम व 1/3rd नेगेटिव मार्किंग</strong> के साथ ऑफलाइन अभ्यास मिलता है। फ्री प्लान ₹0 में है, और Disha VIP ₹1 (7-दिन ट्रायल), ₹10/माह व ₹149/वर्ष में उपलब्ध है।
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#31275E]">
            <table className="w-full text-left border-collapse text-xs">
              <caption className="sr-only">DishaPYQ Plans and Features Comparison Table</caption>
              <thead>
                <tr className="bg-slate-50 dark:bg-[#241D48] border-b border-slate-200 dark:border-[#31275E] text-slate-900 dark:text-slate-50">
                  <th scope="col" className="py-2 px-3 font-black">Plan</th>
                  <th scope="col" className="py-2 px-3 font-black">Price</th>
                  <th scope="col" className="py-2 px-3 font-black">Key Benefits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-[#31275E] text-slate-700 dark:text-slate-200">
                <tr>
                  <th scope="row" className="py-2 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">Free Plan</th>
                  <td className="py-2 px-3 whitespace-nowrap font-semibold">₹0</td>
                  <td className="py-2 px-3">Bilingual PYQs, Topic Quizzes &amp; Demo Live Tests</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">7-Day Trial</th>
                  <td className="py-2 px-3 whitespace-nowrap font-semibold">₹1</td>
                  <td className="py-2 px-3">Ad-Free VIP Practice, Full Series &amp; AI Doubt Tutor</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">Monthly VIP</th>
                  <td className="py-2 px-3 whitespace-nowrap font-semibold">₹10 / mo</td>
                  <td className="py-2 px-3">Unlimited Mock Tests, OMR Tests &amp; AI Solutions</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">Yearly VIP</th>
                  <td className="py-2 px-3 whitespace-nowrap font-semibold">₹149 / yr</td>
                  <td className="py-2 px-3">Full 1-Year VIP Access, State Merit Rank &amp; PDFs</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-2.5 pt-1">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
              अक्सर पूछे जाने वाले प्रश्न (FAQ)
            </h2>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 font-hindi">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100">क्या प्रश्न हिंदी और अंग्रेजी दोनों भाषाओं में हैं?</h3>
                <p>हाँ, प्रश्न, विकल्प और व्याख्या हिंदी तथा अंग्रेजी दोनों में उपलब्ध हैं।</p>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100">क्या इसमें RPSC का 5वां विकल्प (E) OMR नियम शामिल है?</h3>
                <p>हाँ, लाइव मॉक टेस्ट व फुल एग्जाम मोड में 5th Option (E) और 1/3rd नेगेटिव मार्किंग नियम लागू रहता है।</p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-[#31275E] space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quick Exam &amp; Topic Practice Links
            </h2>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              {[
                { href: "/pyq-vault", label: "Official PYQ Vault" },
                { href: "/topics", label: "Topic-Wise MCQs" },
                { href: "/live-tests", label: "Live Mock Tests" },
                { href: "/test-series", label: "Test Series" },
                { href: "/news", label: "Exam News" },
                { href: "/exam/ras", label: "RPSC RAS" },
                { href: "/exam/reet", label: "REET Level 1 & 2" },
                { href: "/exam/cet", label: "Rajasthan CET" },
                { href: "/exam/patwar", label: "Patwar PYQ" },
                { href: "/exam/high-court-ldc", label: "High Court LDC" },
                { href: "/topics/rajasthan-history", label: "Rajasthan History" },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => navigateInApp(link.href, e)}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#241D48] border border-slate-200 dark:border-[#31275E] text-[#7045D8] dark:text-[#A78BFA] hover:border-[#7045D8] transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          <footer aria-label="Platform Information" className="pt-2 border-t border-slate-100 dark:border-[#31275E] flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {[
              { href: "/about", label: "About Us" },
              { href: "/contact", label: "Contact" },
              { href: "/privacy-policy", label: "Privacy Policy" },
              { href: "/terms-of-service", label: "Terms" },
              { href: "/disclaimer", label: "Disclaimer" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => navigateInApp(item.href, e)}
                className="hover:text-[#7045D8] dark:hover:text-[#A78BFA] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </footer>
        </section>
        )}
      </main>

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
  );
};
