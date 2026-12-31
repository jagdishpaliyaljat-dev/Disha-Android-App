import * as React from "react";
import { MotionConfig } from 'motion/react';
import { useQuestions } from './context/QuestionsContext';
import { useProgress } from './context/ProgressContext';
import {
  ActiveTab,
  AppSettings,
  UserProfile,
  MCQSession,
  Question,
  QuestionProgress,
  BookmarkReasonTag,
} from './types';
import {
  Home,
  BookOpen,
  Trophy,
  Scan,
  BarChart2,
  ShieldCheck,
  LogIn,
  FileText,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { AppIcon } from './components/ui/AppIcon';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ToastNotificationContainer, ToastMessage } from './components/ToastNotification';
import { AppLogo } from './components/AppLogo';
import { UserAvatar } from './components/ui/UserAvatar';
import { OverlayErrorBoundary } from './components/OverlayErrorBoundary';
import { useNavigation } from './hooks/useNavigation';
import { useCurriculumManager } from './hooks/useCurriculumManager';
import { useAppFeatures } from './utils/featureControlService';
import { isVipProgramEnabled } from './services/payment/premiumConfigService';
import { usePremium } from './hooks/usePremium';
import { SubscriptionProvider } from './context/SubscriptionContext';
import { canAccess } from './services/payment/featureAccessService';
import { loadUserProfile, saveUserProfile, isUserAdmin, isProfileAuthenticated, updateDailyAppStreak } from './utils/userProfileStorage';
import { resolvePathToNavigationState } from './utils/routeNavigation';
import { isLegalInfoTab, isPublicWebSEOTab } from './utils/routeSeoConfig';
import { isNativePlatform, isMobileBrowser } from './utils/mobileAuthService';
import { loadSettingsFromStorage, recordStudyAnswerToHistory, loadStudyHistoryFromStorage } from './utils/storage';
import { getTodayDateString, calculateNextProgress } from './utils/revision';
import { initializeShareIntentReceiver } from './features/aiVideoNotes/lib/shareIntent';
import { appConfigService, GlobalAppConfig } from './utils/appConfigService';

const VideoNotesJobMiniBar = React.lazy(() =>
  import('./features/aiVideoNotes/components/VideoNotesJobMiniBar').then((m) => ({
    default: m.VideoNotesJobMiniBar,
  }))
);
import { CURRENT_APP_VERSION, checkAppUpdateStatus } from './utils/versionUtils';
import { trackQuizStart, trackCustomEvent } from './utils/analytics';
import { triggerHaptic } from './utils/audioFeedback';
import { saveUserQuestionsStore } from './utils/questionsStorage';
import { bufferProgressUpdate, bufferHistoryUpdate } from './utils/studentWriteBuffer';
import { safeRemoveLocalStorageItem, safeSetSessionStorageItem } from './utils/safeStorage';
import { repairLeakedBodyScrollLock } from './utils/bodyScrollLock';
import { PWAUpdateToast } from './components/app/lazyViews';
import { renderAppGate } from './components/app/AppGates';
import { AppTabContent } from './components/app/AppTabContent';
import { AppModalsLayer } from './components/app/AppModalsLayer';
import { useAppNotifications } from './hooks/app/useAppNotifications';
import { usePaymentReturnSync } from './hooks/app/usePaymentReturnSync';
import { useAppLifecycleSync } from './hooks/app/useAppLifecycleSync';
import { useAuthAndRoleSync } from './hooks/app/useAuthAndRoleSync';
import { useCurriculumCloudSync } from './hooks/app/useCurriculumCloudSync';
import { useAppBackNavigation } from './hooks/app/useAppBackNavigation';
import { useAppKeyboardAndUrls } from './hooks/app/useAppKeyboardAndUrls';

export default function App() {
  const [userProfile, setUserProfile] = React.useState<UserProfile | null>(() => loadUserProfile());
  React.useEffect(() => {
    setUserProfile((prev) => {
      if (!prev) return prev;
      const nextStreak = updateDailyAppStreak({
        userId: prev.id,
        currentStreakDays: prev.streakDays ?? prev.streak,
        studyHistory: loadStudyHistoryFromStorage(),
      });
      if (nextStreak === (prev.streakDays ?? 0) && nextStreak === (prev.streak ?? 0)) {
        return prev;
      }
      const updated: UserProfile = { ...prev, streakDays: nextStreak, streak: nextStreak };
      saveUserProfile(updated);
      return updated;
    });
  }, []);
  return (
    <SubscriptionProvider userProfile={userProfile}>
      <AppContent userProfile={userProfile} setUserProfile={setUserProfile} />
    </SubscriptionProvider>
  );
}

function AppContent({
  userProfile,
  setUserProfile,
}: {
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}) {
  const initialNavState = React.useMemo(() => {
    if (typeof window === 'undefined') {
      return {
        tab: 'home' as ActiveTab,
        articleSlug: null as string | null,
        subjectId: null as string | null,
        chapterId: null as string | null,
        topicId: null as string | null,
        coachingId: null as string | null,
        examId: null as string | null,
        seriesId: null as string | null,
      };
    }
    return resolvePathToNavigationState(window.location.pathname, new URLSearchParams(window.location.search));
  }, []);
  const { 
    activeTab, setActiveTab, selectedArticleSlug, setSelectedArticleSlug,
    selectedSubjectId, setSelectedSubjectId, selectedChapterId, setSelectedChapterId,
    selectedTopicId, setSelectedTopicId,
    selectedCoachingId, setSelectedCoachingId,
    selectedExamId, setSelectedExamId,
    selectedSeriesId, setSelectedSeriesId,
    activeSession, setActiveSession 
  } = useNavigation(initialNavState.tab);
  const [selectedSubTopicId, setSelectedSubTopicId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSelectedSubTopicId(null);
  }, [selectedTopicId]);

  React.useEffect(() => {
    repairLeakedBodyScrollLock();
  }, [activeTab]);

  React.useEffect(() => {
    if (initialNavState.articleSlug) setSelectedArticleSlug(initialNavState.articleSlug);
    if (initialNavState.subjectId) setSelectedSubjectId(initialNavState.subjectId);
    if (initialNavState.chapterId) setSelectedChapterId(initialNavState.chapterId);
    if (initialNavState.topicId) setSelectedTopicId(initialNavState.topicId);
    if (initialNavState.coachingId) setSelectedCoachingId(initialNavState.coachingId);
    if (initialNavState.examId) setSelectedExamId(initialNavState.examId);
    if (initialNavState.seriesId) setSelectedSeriesId(initialNavState.seriesId);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [initialNavState]);

  const { questionsStore, setQuestionsStore } = useQuestions();
  const { progressStore, updateProgress } = useProgress();
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);
  const addToast = React.useCallback((type: 'success' | 'error' | 'info', title: string, message: string) => {
    const id = "toast_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => [...prev, { id, type, title, message }]);
  }, []);

  // Surface cloud-save failures for admin-created content (e.g. live test saved only locally)
  React.useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail || {};
      addToast(
        "error",
        "Cloud save failed",
        `${detail.title ? `"${detail.title}" ` : ""}सिर्फ़ इस device पर saved है — students को नहीं दिखेगा। Internet / admin permission check करके दोबारा save करें।${detail.message ? ` (${detail.message})` : ""}`
      );
    };
    window.addEventListener("disha_live_test_cloud_warning", handler);
    return () => window.removeEventListener("disha_live_test_cloud_warning", handler);
  }, [addToast]);
  
  const {
    handleAddSubject,
    handleEditSubject,
    handleDeleteSubject,
    handleAddChapter,
    handleEditChapter,
    handleDeleteChapter,
    handleAddTopic,
    handleEditTopic,
    handleDeleteTopic
  } = useCurriculumManager(questionsStore, setQuestionsStore, saveUserQuestionsStore, addToast);


  const premium = usePremium(userProfile);
  const [, setConfigSyncTick] = React.useState(0);
  const [isAdMobConfigReady, setIsAdMobConfigReady] = React.useState(false);
  const [adMobConfigTick, setAdMobConfigTick] = React.useState(0);

  // Force immediate UI re-evaluation when Admin updates Free Plan or Feature Matrix (debounced & deduplicated)
  React.useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const lastPayloads: Record<string, string> = {};
    const bump = (e: Event) => {
      const custom = e as CustomEvent;
      let sig = "";
      try {
        sig = custom?.detail !== undefined ? JSON.stringify(custom.detail) : "";
      } catch {
        sig = String(Date.now());
      }
      if (sig && lastPayloads[e.type] === sig) return;
      if (sig) lastPayloads[e.type] = sig;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        setConfigSyncTick((t) => t + 1);
      }, 200);
    };
    window.addEventListener('disha_features_updated', bump);
    window.addEventListener('disha_free_config_updated', bump);
    window.addEventListener('disha_plans_updated', bump);
    const bumpAdMob = () => setAdMobConfigTick((t) => t + 1);
    window.addEventListener('disha_admob_config_changed', bumpAdMob);
    window.addEventListener('disha_app_config_updated', bumpAdMob);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener('disha_features_updated', bump);
      window.removeEventListener('disha_free_config_updated', bump);
      window.removeEventListener('disha_plans_updated', bump);
      window.removeEventListener('disha_admob_config_changed', bumpAdMob);
      window.removeEventListener('disha_app_config_updated', bumpAdMob);
    };
  }, []);

  // Keep userProfile state synchronized with authoritative subscription state
  React.useEffect(() => {
    if (premium.isLoading) return;
    setUserProfile((prev) => {
      if (!prev) return prev;
      const nextPlan = premium.isPremium ? (premium.planId || prev.premiumPlan) : undefined;
      const nextUntil = premium.isPremium ? (premium.expiresAt || prev.premiumUntil) : undefined;
      if (
        Boolean(prev.isPremium) === Boolean(premium.isPremium) &&
        (prev.premiumPlan || undefined) === nextPlan &&
        (prev.premiumUntil || undefined) === nextUntil
      ) {
        return prev;
      }
      const patched: UserProfile = {
        ...prev,
        isPremium: Boolean(premium.isPremium),
        premiumPlan: nextPlan,
        premiumUntil: nextUntil,
      };
      saveUserProfile(patched);
      return patched;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [premium.isLoading, premium.isPremium, premium.planId, premium.expiresAt]);

  const [settings, setSettings] = React.useState<AppSettings>(() => loadSettingsFromStorage());
  const bootHasPendingCallbackRef = React.useRef<boolean | null>(null);
  if (bootHasPendingCallbackRef.current === null) {
    bootHasPendingCallbackRef.current =
      typeof window !== 'undefined' &&
      (window.location.search.includes('order_id=') ||
        window.location.search.includes('subscription_id=') ||
        window.location.search.includes('code=') ||
        window.location.hash.includes('access_token='));
  }
  const [isAuthReady, setIsAuthReady] = React.useState<boolean>(() => {
    safeRemoveLocalStorageItem('disha_guest_mode_active');
    if (bootHasPendingCallbackRef.current) return false;
    const isLocalUserReady = Boolean(userProfile && isProfileAuthenticated(userProfile));
    if (isLocalUserReady) return true;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
            const val = window.localStorage.getItem(k);
            if (val && val !== 'null' && val !== '{}') return false;
          }
        }
      }
    } catch {}
    return true;
  });
  // P1 splash exit transition: 'boot' (splash gate) -> 'exiting' (splash fades
  // as an overlay for 320ms over the next screen) -> 'done'. Phase lives here
  // because App.tsx uses early returns for the auth/update/login gates.
  const [bootSplashPhase, setBootSplashPhase] = React.useState<'boot' | 'exiting' | 'done'>('boot');
  const bootSplashShownRef = React.useRef(false);
  React.useEffect(() => {
    if (!isAuthReady) {
      return;
    }
    if (bootSplashPhase !== 'boot') return;
    if (!bootSplashShownRef.current) {
      setBootSplashPhase('done');
      return;
    }
    setBootSplashPhase('exiting');
    const exitTimer = setTimeout(() => setBootSplashPhase('done'), 100);
    return () => clearTimeout(exitTimer);
  }, [isAuthReady, bootSplashPhase]);

  // P2 splash telemetry: total splash-to-shell duration, once per cold start.
  // performance.now() is ms since navigation start, so it includes the
  // pre-React HTML splash the user actually sat through.
  const splashTelemetrySentRef = React.useRef(false);
  React.useEffect(() => {
    if (bootSplashPhase !== 'done' || splashTelemetrySentRef.current) return;
    splashTelemetrySentRef.current = true;
    if (!bootSplashShownRef.current) return;
    trackCustomEvent('app_splash_duration', {
      splash_duration_ms: Math.round(performance.now()),
    });
  }, [bootSplashPhase]);

  // Splash-gate exemption (audit item 10): on WEB public SEO routes the app
  // shell renders immediately (the pre-React HTML splash already covered the
  // JS-load paint) instead of waiting for the auth check. Native app and
  // protected tabs stay gated, and OAuth/payment return landings are never
  // exempt — the splash covers token processing there. bootSplashShownRef
  // records whether the React splash gate actually rendered, so the exit
  // overlay and telemetry only fire on boots that truly showed it.
  const isBootSplashExempt = () =>
    !bootHasPendingCallbackRef.current &&
    !isNativePlatform() &&
    isPublicWebSEOTab(activeTab);
  React.useEffect(() => {
    if (!isAuthReady && !isBootSplashExempt()) {
      bootSplashShownRef.current = true;
    }
    // isBootSplashExempt reads activeTab/refs only; re-run when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthReady, activeTab]);
  const [isLoginOpen, setIsLoginOpen] = React.useState(false);
  // Tab to return to after login/guest-continue. Captured when the login UI
  // opens (or the deep-linked tab at boot for the mandatory gates), so e.g.
  // opening Mistake Bank while logged out no longer dumps guests on Home.
  const loginReturnTabRef = React.useRef<ActiveTab>(initialNavState.tab || 'home');
  React.useEffect(() => {
    if (isLoginOpen) loginReturnTabRef.current = activeTab;
  }, [isLoginOpen, activeTab]);
  const [loginInitialMode, setLoginInitialMode] = React.useState<'signin' | 'signup' | 'reset' | 'update-password'>('signin');
  React.useEffect(() => {
    if (!isLoginOpen) {
      setLoginInitialMode('signin');
    }
  }, [isLoginOpen]);
  const { isEnabled: isFeatureEnabled } = useAppFeatures();

  // Guard disabled features: redirect to home if current tab is disabled by admin
  React.useEffect(() => {
    if (isUserAdmin(userProfile)) return;
    if (
      (activeTab === 'live_tests' && !isFeatureEnabled('live_tests')) ||
      (activeTab === 'pyq_vault' && !isFeatureEnabled('pyq_vault')) ||
      (activeTab === 'current_affairs' && !isFeatureEnabled('news_articles')) ||
      (activeTab === 'test_series' && !isFeatureEnabled('test_series')) ||
      (activeTab === 'ai_notes' && !isFeatureEnabled('ai_video_notes')) ||
      (activeTab === 'analyzer' && !isFeatureEnabled('omr_scanner'))
    ) {
      setActiveTab('home');
    }
  }, [activeTab, isFeatureEnabled, setActiveTab, userProfile]);

  // Only fetch the background job mini-bar chunk when an active job exists or user opens AI Video Notes
  const [shouldLoadVideoNotesMiniBar, setShouldLoadVideoNotesMiniBar] = React.useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && Boolean(window.localStorage?.getItem('disha_video_notes_active_job_v1'));
    } catch {
      return false;
    }
  });
  React.useEffect(() => {
    if (activeTab === 'ai_notes') {
      setShouldLoadVideoNotesMiniBar(true);
    }
  }, [activeTab]);

  // Open AI Video Notes automatically when a YouTube link is shared to Disha
  React.useEffect(() => {
    return initializeShareIntentReceiver(() => {
      if (isUserAdmin(userProfile) || isFeatureEnabled('ai_video_notes')) {
        setShouldLoadVideoNotesMiniBar(true);
        React.startTransition(() => setActiveTab('ai_notes'));
      }
    });
  }, [isFeatureEnabled, setActiveTab, userProfile]);

  // Remote App Configuration & Version Control State
  const [appConfig, setAppConfig] = React.useState<GlobalAppConfig>(() => appConfigService.getConfig());
  const [isUpdateDismissed, setIsUpdateDismissed] = React.useState(false);

  React.useEffect(() => {
    const unsub = appConfigService.subscribe(setAppConfig);
    const refreshCloudConfig = () => {
      appConfigService.fetchFromCloud().then(setAppConfig).catch(() => {});
    };
    refreshCloudConfig();
    const onVis = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshCloudConfig();
      }
    };
    const onOnline = () => refreshCloudConfig();
    const onConfigEvent = (e?: Event) => {
      const detail = (e as CustomEvent | undefined)?.detail;
      if (e?.type === 'disha_app_config_center_updated' && detail && typeof detail === 'object') {
        return;
      }
      refreshCloudConfig();
    };
    const onStorage = (e: StorageEvent) => {
      if (
        e.key === 'disha_global_app_config_v1' ||
        e.key === 'disha_app_config_center_live_v1' ||
        e.key === 'disha_users_app_control_v2'
      ) {
        refreshCloudConfig();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
      window.addEventListener('storage', onStorage);
      window.addEventListener('disha_app_config_center_updated', onConfigEvent);
      window.addEventListener('disha-users-app-control-updated', onConfigEvent);
    }
    const pollTimer = typeof window !== 'undefined'
      ? window.setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          refreshCloudConfig();
        }, 30 * 60_000)
      : null;
    return () => {
      unsub();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('disha_app_config_center_updated', onConfigEvent);
        window.removeEventListener('disha-users-app-control-updated', onConfigEvent);
        if (pollTimer !== null) window.clearInterval(pollTimer);
      }
    };
  }, []);

  const updateInfo = React.useMemo(() => {
    const platform = isNativePlatform() ? 'android' : 'web';
    return checkAppUpdateStatus(CURRENT_APP_VERSION, appConfig, platform, appConfig.centerVersions);
  }, [appConfig]);

  const isUpdateModalOpen =
    updateInfo.status !== 'UP_TO_DATE' &&
    !(userProfile && isUserAdmin(userProfile) && activeTab === 'admin') &&
    (updateInfo.isHardLock || !isUpdateDismissed);


  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [isPDFOpen, setIsPDFOpen] = React.useState(false);
  const [pdfInitialContext, setPdfInitialContext] = React.useState<{
    subjectId?: string | null;
    chapterId?: string | null;
    topicId?: string | null;
    filterType?: "all" | "wrong" | "bookmarked";
  } | null>(null);
  const [isFullExamOpen, setIsFullExamOpen] = React.useState(false);
  const [isPlayStorePromptOpen, setIsPlayStorePromptOpen] = React.useState(false);
  const [isCustomTestOpen, setIsCustomTestOpen] = React.useState(false);
  const [isExamAnalyzerOpen, setIsExamAnalyzerOpen] = React.useState(false);
  const [isLiveBattleOpen, setIsLiveBattleOpen] = React.useState(false);
  const [battleInitialRoomCode, setBattleInitialRoomCode] = React.useState<string>("");
  const [isAITutorOpen, setIsAITutorOpen] = React.useState(false);
  const [aiTutorContextQuestion, setAiTutorContextQuestion] = React.useState<Question | null>(null);
  const [isStudentDrawerOpen, setIsStudentDrawerOpen] = React.useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = React.useState(false);
  const [isPremiumModalOpen, setIsPremiumModalOpen] = React.useState(false);
  const [vipProgramOn, setVipProgramOn] = React.useState<boolean>(() => isVipProgramEnabled());
  const [seoLandingQuestion, setSeoLandingQuestion] = React.useState<Question | null>(null);
  const [premiumFeatureTrigger, setPremiumFeatureTrigger] = React.useState<"ai_tutor" | "mock_tests" | "profile" | "general" | "pdf_export" | "live_battle" | "mistake_bank" | "state_merit_rank">("general");
  const [, setViewCount] = React.useState<number>(1240);


  const [isAddSubjectOpen, setIsAddSubjectOpen] = React.useState(false);
  const [isAddChapterOpen, setIsAddChapterOpen] = React.useState(false);
  const [addChapterSubjectId, setAddChapterSubjectId] = React.useState<string | undefined>(undefined);
  const [isAddTopicOpen, setIsAddTopicOpen] = React.useState(false);
  const [addTopicSubjectId, setAddTopicSubjectId] = React.useState<string | undefined>(undefined);
  const [addTopicChapterId, setAddTopicChapterId] = React.useState<string | undefined>(undefined);
  const [isAddSubTopicOpen, setIsAddSubTopicOpen] = React.useState(false);
  const [addSubTopicSubjectId, setAddSubTopicSubjectId] = React.useState<string | undefined>(undefined);
  const [addSubTopicChapterId, setAddSubTopicChapterId] = React.useState<string | undefined>(undefined);
  const [addSubTopicTopicId, setAddSubTopicTopicId] = React.useState<string | undefined>(undefined);
  const [isManageSyllabusOpen, setIsManageSyllabusOpen] = React.useState(false);
  const [isAddQuestionsOpen, setIsAddQuestionsOpen] = React.useState(false);
  const [addQuestionsChapterId, setAddQuestionsChapterId] = React.useState<string | undefined>(undefined);
  const [addQuestionsTopicId, setAddQuestionsTopicId] = React.useState<string | undefined>(undefined);
  const [addQuestionsSubjectId, setAddQuestionsSubjectId] = React.useState<string | undefined>(undefined);
  const [addQuestionsSubTopicId, setAddQuestionsSubTopicId] = React.useState<string | undefined>(undefined);
  const [addQuestionsMethod, setAddQuestionsMethod] = React.useState<"json" | "file" | "paste" | "manual">("paste");
  const [isManageQuestionsOpen, setIsManageQuestionsOpen] = React.useState(false);
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = React.useState(false);
  const [isAIImportOpen, setIsAIImportOpen] = React.useState(false);
  const [isHTMLImportOpen, setIsHTMLImportOpen] = React.useState(false);
  const [htmlImportChapterId, setHtmlImportChapterId] = React.useState<string | undefined>(undefined);
  const [htmlImportTopicId, setHtmlImportTopicId] = React.useState<string | undefined>(undefined);
  const [htmlImportSubTopicId, setHtmlImportSubTopicId] = React.useState<string | undefined>(undefined);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = React.useState(false);
  const [globalSearchInitialQuery, setGlobalSearchInitialQuery] = React.useState("");
  const [isKeyboardShortcutsOpen, setIsKeyboardShortcutsOpen] = React.useState(false);


  const maybeShowPlayStorePrompt = React.useCallback(() => {
    if (!isNativePlatform()) {
      setIsPlayStorePromptOpen(true);
    }
  }, []);

  // Show Play Store download popup after explicit login on mobile web for non-admin users
  const maybeShowPostLoginPlayStorePrompt = React.useCallback((profile: UserProfile) => {
    if (!isNativePlatform() && isMobileBrowser() && isProfileAuthenticated(profile) && !isUserAdmin(profile)) {
      setIsPlayStorePromptOpen(true);
    }
  }, []);

  // In-app session close that cleans up URL and selected topic state


  const {
    isAuthenticated,
    setIsAuthenticated,
    serverVerifiedAdmin,
    adminVerifyTimedOut,
    isAdmin,
    isUserBlocked,
    handleLogout,
  } = useAuthAndRoleSync({
    activeTab,
    setActiveTab,
    userProfile,
    setUserProfile,
    isAuthReady,
    setIsAuthReady,
    bootHasPendingCallbackRef,
    loginReturnTabRef,
    setIsLoginOpen,
    setLoginInitialMode,
    setActiveSession,
    setIsFullExamOpen,
    setIsCustomTestOpen,
    setIsExamAnalyzerOpen,
    setIsLiveBattleOpen,
    setIsAITutorOpen,
    setIsPremiumModalOpen,
    setNotifications: (val) => notifBridgeRef.current.setNotifications(val),
    setDirectPopupShownIds: (val) => notifBridgeRef.current.setDirectPopupShownIds(val),
    updateProgress,
    addToast,
    maybeShowPostLoginPlayStorePrompt,
  });

  const notifBridgeRef = React.useRef<{
    setNotifications: React.Dispatch<React.SetStateAction<import('./types').AppNotification[]>>;
    setDirectPopupShownIds: React.Dispatch<React.SetStateAction<string[]>>;
  }>({
    setNotifications: () => {},
    setDirectPopupShownIds: () => {},
  });

  const isPopStateRef = React.useRef(false);
  const isInitialMountRef = React.useRef(true);
  const appOpenBlockedRef = React.useRef(false);

  const {
    notifications,
    setNotifications,
    setDirectPopupShownIds,
    unreadNotificationsCount,
    latestUnreadDirectNotification,
    handleUpdateNotifications,
    handleDismissDirectAlert,
    syncAllNotifications,
    handleNotificationDestination,
    handleNotificationDestinationRef,
  } = useAppNotifications({
    activeTab,
    setActiveTab,
    userProfile,
    isAuthenticated,
    isLoginOpen,
    isFeatureEnabled,
    addToast,
    setPremiumFeatureTrigger,
    setIsSettingsOpen,
    setIsPDFOpen,
    setIsFullExamOpen,
    setIsCustomTestOpen,
    setIsExamAnalyzerOpen,
    setIsLiveBattleOpen,
    setBattleInitialRoomCode,
    setIsAITutorOpen,
    setIsLeaderboardOpen,
    setIsPremiumModalOpen,
    setIsGlobalSearchOpen,
    setIsStudentDrawerOpen,
    setIsLoginOpen,
  });
  notifBridgeRef.current.setNotifications = setNotifications;
  notifBridgeRef.current.setDirectPopupShownIds = setDirectPopupShownIds;

  usePaymentReturnSync({
    userProfile,
    setUserProfile,
    isAuthReady,
    setVipProgramOn,
    setActiveTab,
    setIsLoginOpen,
    setLoginInitialMode,
    setIsPremiumModalOpen,
    setPremiumFeatureTrigger,
    premium,
    addToast,
  });

  useAppLifecycleSync({
    activeTab,
    activeSession,
    userProfile,
    isAuthenticated,
    isAuthReady,
    isLoginOpen,
    isAdMobConfigReady,
    setIsAdMobConfigReady,
    setAdMobConfigTick,
    setConfigSyncTick,
    setVipProgramOn,
    appConfig,
    setAppConfig,
    isUpdateModalOpen,
    updateInfo,
    isFeatureEnabled,
    premium,
    settings,
    progressStore,
    updateProgress,
    questionsStore,
    setQuestionsStore,
    appOpenBlockedRef,
    isFullExamOpen,
    isCustomTestOpen,
    isLiveBattleOpen,
    isExamAnalyzerOpen,
    isAITutorOpen,
    syncAllNotifications,
    addToast,
  });

  const {
    combinedSubjects,
    combinedChapters,
    combinedQuestions,
    chaptersMap,
    questionsMap,
    drawerStats,
    handleAddSubTopic,
    handleEditSubTopic,
    handleDeleteSubTopic,
    handleImportQuestions,
    handleEditQuestion,
    handleDeleteQuestion,
    handleBulkDeleteQuestions,
    handleBulkMoveQuestions,
  } = useCurriculumCloudSync({
    userProfile,
    questionsStore,
    setQuestionsStore,
    progressStore,
    isStudentDrawerOpen,
    setIsStudentDrawerOpen,
    addToast,
  });

  const {
    handleNavigateBackTab,
    handleCloseSession,
    closeSeoLandingQuestion,
    isAnyModalOpen: _isAnyModalOpen,
    tabTransition,
  } = useAppBackNavigation({
    initialTab: initialNavState.tab || 'home',
    activeTab,
    setActiveTab,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedChapterId,
    setSelectedChapterId,
    selectedTopicId,
    setSelectedTopicId,
    selectedSubTopicId,
    setSelectedSubTopicId,
    selectedCoachingId,
    setSelectedCoachingId,
    selectedExamId,
    setSelectedExamId,
    selectedSeriesId,
    setSelectedSeriesId,
    selectedArticleSlug,
    setSelectedArticleSlug,
    activeSession,
    setActiveSession,
    userProfile,
    premium,
    isPopStateRef,
    isInitialMountRef,
    handleNotificationDestinationRef,
    isUpdateModalOpen,
    updateInfo,
    setIsUpdateDismissed,
    maybeShowPlayStorePrompt,
    isLoginOpen,
    setIsLoginOpen,
    isSettingsOpen,
    setIsSettingsOpen,
    isPDFOpen,
    setIsPDFOpen,
    setPdfInitialContext,
    isFullExamOpen,
    setIsFullExamOpen,
    isPlayStorePromptOpen,
    setIsPlayStorePromptOpen,
    isCustomTestOpen,
    setIsCustomTestOpen,
    isExamAnalyzerOpen,
    setIsExamAnalyzerOpen,
    isLiveBattleOpen,
    setIsLiveBattleOpen,
    isAITutorOpen,
    setIsAITutorOpen,
    setAiTutorContextQuestion,
    isStudentDrawerOpen,
    setIsStudentDrawerOpen,
    isLeaderboardOpen,
    setIsLeaderboardOpen,
    isPremiumModalOpen,
    setIsPremiumModalOpen,
    seoLandingQuestion,
    setSeoLandingQuestion,
    isAddSubjectOpen,
    setIsAddSubjectOpen,
    isAddChapterOpen,
    setIsAddChapterOpen,
    isAddTopicOpen,
    setIsAddTopicOpen,
    isAddSubTopicOpen,
    setIsAddSubTopicOpen,
    isManageSyllabusOpen,
    setIsManageSyllabusOpen,
    isAddQuestionsOpen,
    setIsAddQuestionsOpen,
    setAddQuestionsSubTopicId,
    isManageQuestionsOpen,
    setIsManageQuestionsOpen,
    isManageCategoriesOpen,
    setIsManageCategoriesOpen,
    isAIImportOpen,
    setIsAIImportOpen,
    isHTMLImportOpen,
    setIsHTMLImportOpen,
    setHtmlImportSubTopicId,
    isGlobalSearchOpen,
    setIsGlobalSearchOpen,
    setGlobalSearchInitialQuery,
    isKeyboardShortcutsOpen,
    setIsKeyboardShortcutsOpen,
    addToast,
  });

  const { setExamHubHasPapers } = useAppKeyboardAndUrls({
    activeTab,
    setActiveTab,
    selectedArticleSlug,
    selectedSubjectId,
    selectedChapterId,
    selectedTopicId,
    selectedCoachingId,
    selectedExamId,
    selectedSeriesId,
    activeSession,
    seoLandingQuestion,
    setSeoLandingQuestion,
    combinedSubjects,
    combinedChapters,
    combinedQuestions,
    userProfile,
    setUserProfile,
    setSettings,
    isPopStateRef,
    isInitialMountRef,
    handleNotificationDestinationRef,
    setAiTutorContextQuestion,
    setBattleInitialRoomCode,
    setIsLiveBattleOpen,
    setGlobalSearchInitialQuery,
    setIsGlobalSearchOpen,
    setIsKeyboardShortcutsOpen,
    setIsSettingsOpen,
    setIsPDFOpen,
    setIsFullExamOpen,
    setIsCustomTestOpen,
    setIsExamAnalyzerOpen,
    setIsAITutorOpen,
    setIsLeaderboardOpen,
    setIsPremiumModalOpen,
    setIsStudentDrawerOpen,
    setIsLoginOpen,
    handleNotificationDestination,
    addToast,
  });


  const handleUpdateProgress = (
    questionId: string,
    isCorrect: boolean,
    selectedOption: number
  ) => {
    const today = getTodayDateString();
    const nowIso = new Date().toISOString();
    const existing = progressStore[questionId] || ({} as Partial<QuestionProgress>);
    const nextRev = calculateNextProgress(existing as QuestionProgress, isCorrect, selectedOption, today);

    const updatedItem: QuestionProgress = {
      ...existing,
      ...nextRev,
      status: isCorrect ? 'correct' : 'wrong',
      lastAnsweredAt: today,
      timesAttempted: (existing.timesAttempted || 0) + 1,
      lastSelectedOption: selectedOption,
      updatedAt: nowIso,
    } as QuestionProgress;

    updateProgress((prev) => {
      const prevExisting = prev[questionId] as QuestionProgress | undefined;
      return {
        ...prev,
        [questionId]: {
          ...prevExisting,
          ...nextRev,
          status: isCorrect ? 'correct' : 'wrong',
          lastAnsweredAt: today,
          timesAttempted: ((prevExisting?.timesAttempted) || 0) + 1,
          lastSelectedOption: selectedOption,
          updatedAt: nowIso,
        } as QuestionProgress,
      };
    });

    const updatedHistory = recordStudyAnswerToHistory(isCorrect, today);
    const nextStreak = updateDailyAppStreak({
      userId: userProfile?.id,
      currentStreakDays: userProfile?.streakDays ?? userProfile?.streak,
      todayStr: today,
      studyHistory: updatedHistory,
    });
    if (userProfile && nextStreak !== (userProfile.streakDays ?? 0)) {
      const nextProf: UserProfile = { ...userProfile, streakDays: nextStreak, streak: nextStreak };
      setUserProfile(nextProf);
      saveUserProfile(nextProf);
    }
    bufferProgressUpdate(questionId, updatedItem, { userProfile });
    if (updatedHistory && updatedHistory[today]) {
      bufferHistoryUpdate(today, updatedHistory[today], { userProfile });
    }

    import("./utils/localDatabaseEngine").then(({ saveLocalRevisionRecord }) => {
      const uid = userProfile?.id || "guest";
      saveLocalRevisionRecord({
        recordId: `${uid}_${questionId}`,
        questionId,
        userId: uid,
        stage: nextRev.stage,
        nextReviewAt: nextRev.nextReviewAt,
        lastAnsweredAt: today,
        wrongCount: nextRev.wrongCount,
        status: isCorrect ? "correct" : "wrong",
        updatedAt: Date.now(),
        syncStatus: "pending",
      }).catch(() => {});
    }).catch(() => {});
  };

  const handleToggleBookmark = (questionId: string, tag?: BookmarkReasonTag | null) => {
    const nowIso = new Date().toISOString();
    const existing = progressStore[questionId] || ({} as Partial<QuestionProgress>);
    const nextBookmarked = tag !== undefined ? true : !existing.bookmarked;

    // Enforce Free Plan Bookmarks permission & bookmarksMax ONLY when adding a NEW bookmark
    // Removing existing bookmarks is always allowed; existing bookmarks are preserved when cap lowers.
    if (nextBookmarked && !existing.bookmarked) {
      const currentBookmarkCount = Object.values(progressStore).filter((p) => Boolean(p?.bookmarked)).length;
      const access = canAccess("bookmarks", userProfile, { currentBookmarkCount });
      if (!access.allowed) {
        window.dispatchEvent(
          new CustomEvent("disha_open_premium_modal", {
            detail: {
              trigger: "bookmarks",
              message: access.message || "मुफ़्त बुकमार्क सीमा समाप्त। असीमित बुकमार्क हेतु VIP पास लें।",
            },
          })
        );
        return;
      }
    }

    const nextTag =
      tag === null
        ? undefined
        : tag !== undefined
        ? tag
        : nextBookmarked
        ? existing.bookmarkTag
        : undefined;

    const updatedItem: QuestionProgress = {
      ...existing,
      bookmarked: nextBookmarked,
      bookmarkTag: nextTag,
      updatedAt: nowIso,
    } as QuestionProgress;

    updateProgress((prev) => {
      const prevExisting = prev[questionId] || ({} as Partial<QuestionProgress>);
      return {
        ...prev,
        [questionId]: {
          ...prevExisting,
          bookmarked: nextBookmarked,
          bookmarkTag: nextTag,
          updatedAt: nowIso,
        } as QuestionProgress,
      };
    });

    bufferProgressUpdate(questionId, updatedItem, { userProfile });

    import("./utils/localDatabaseEngine").then(({ setLocalBookmark }) => {
      const uid = userProfile?.id || "guest";
      setLocalBookmark(questionId, nextBookmarked, uid, nextTag).catch(() => {});
    }).catch(() => {});
  };

  // Close any open feature-controlled modal immediately if Admin disables that feature
  React.useEffect(() => {
    if (isUserAdmin(userProfile)) return;
    if (isLiveBattleOpen && !isFeatureEnabled('live_battle')) setIsLiveBattleOpen(false);
    if (isExamAnalyzerOpen && !isFeatureEnabled('omr_scanner')) setIsExamAnalyzerOpen(false);
    if (isCustomTestOpen && !isFeatureEnabled('custom_test')) setIsCustomTestOpen(false);
    if (isAITutorOpen && !isFeatureEnabled('disha_ai')) setIsAITutorOpen(false);
    if (isLeaderboardOpen && !isFeatureEnabled('leaderboard')) setIsLeaderboardOpen(false);
    if (isPDFOpen && !isFeatureEnabled('pdf_export')) setIsPDFOpen(false);
  }, [
    userProfile,
    isFeatureEnabled,
    isLiveBattleOpen,
    isExamAnalyzerOpen,
    isCustomTestOpen,
    isAITutorOpen,
    isLeaderboardOpen,
    isPDFOpen,
  ]);

  appOpenBlockedRef.current =
    isLoginOpen ||
    isPremiumModalOpen ||
    isPDFOpen ||
    Boolean(activeSession) ||
    isFullExamOpen ||
    isLiveBattleOpen ||
    isCustomTestOpen ||
    activeTab === "admin" ||
    activeTab === "admin_news" ||
    activeTab === "pricing" ||
    activeTab === "checkout" ||
    activeTab === "payment_return" ||
    isLegalInfoTab(activeTab);

  // Google AdMob Banner Lifecycle Control
  React.useEffect(() => {
    const isPro = Boolean(premium.isPremium);
    const hasSessionAccess = Boolean(userProfile && isProfileAuthenticated(userProfile));
    import('./utils/admobService').then(({ resolveBannerScreenId, showBannerAd, hideBannerAd }) => {
      const bannerScreenId =
        isAuthReady && isAdMobConfigReady && hasSessionAccess
          ? resolveBannerScreenId(activeTab, {
              isLoginOpen,
              isPremiumModalOpen,
              isPDFOpen,
              hasActiveSession: Boolean(activeSession),
              isFullExamOpen,
              isLiveBattleOpen,
              isCustomTestOpen,
            })
          : null;
      if (bannerScreenId) {
        showBannerAd(bannerScreenId, isPro).catch(() => {});
      } else {
        hideBannerAd().catch(() => {});
      }
    });
  }, [
    isAuthReady,
    isAdMobConfigReady,
    adMobConfigTick,
    userProfile?.id,
    userProfile?.email,
    userProfile?.isPremium,
    isLoginOpen,
    activeTab,
    activeSession,
    isFullExamOpen,
    isLiveBattleOpen,
    isCustomTestOpen,
    isPremiumModalOpen,
    isPDFOpen,
    premium.isPremium,
  ]);


  const handleCycleTheme = React.useCallback(() => {
    triggerHaptic('light');
    setSettings((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  }, []);

  const handleSetThemeMode = React.useCallback((mode: "light" | "dark") => {
    triggerHaptic('light');
    setSettings((prev) => ({ ...prev, darkMode: mode === "dark" }));
  }, []);

  React.useEffect(() => {
    let visits = 1240;
    try {
      visits = parseInt(localStorage.getItem('disha2020_visitor_count') || localStorage.getItem('quizpro_visitor_count') || '1240', 10);
    } catch {}
    setViewCount(visits);

    const timer = setTimeout(() => {
      const nextCount = visits + 1;
      try {
        localStorage.setItem('disha2020_visitor_count', String(nextCount));
        setViewCount(nextCount);
      } catch {}
    }, 1500);

    return () => clearTimeout(timer);
  }, []);


  const handleStartSession = (session: MCQSession) => {
    if (Array.isArray(session.extraQuestions) && session.extraQuestions.length > 0) {
      setQuestionsStore((prev) => {
        const existingCache = prev.cloudCacheQuestions || [];
        const cacheMap = new Map<string, Question>();
        existingCache.forEach((q) => {
          if (q && q.id) cacheMap.set(q.id, q);
        });
        let addedOrUpdated = false;
        session.extraQuestions!.forEach((q, idx) => {
          if (!q) return;
          const qId = q.id || session.questionIds?.[idx];
          if (!qId) return;
          const normalized: Question = {
            ...q,
            id: qId,
            topicId: q.topicId || session.topicId || "",
            chapterId: q.chapterId || session.chapterId || "",
          };
          if (!cacheMap.has(qId)) {
            addedOrUpdated = true;
          }
          cacheMap.set(qId, normalized);
        });
        if (!addedOrUpdated) return prev;
        const nextStore = {
          ...prev,
          cloudCacheQuestions: Array.from(cacheMap.values()),
        };
        queueMicrotask(() => saveUserQuestionsStore(nextStore));
        return nextStore;
      });
    }
    setActiveSession(session);
    try {
      const qCount = session.questionIds?.length || session.extraQuestions?.length || 0;
      trackQuizStart(session.topicId || session.chapterId || "session", session.title || "Practice Session", qCount, isAdmin);
    } catch {}
  };


  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Derived combined curriculum state with bulletproof error shielding

  const handleDesktopNavigateTab = (tab: ActiveTab) => {
    if (tab === 'analyzer') {
      setIsExamAnalyzerOpen(true);
      return;
    }
    safeSetSessionStorageItem("disha_admin_view_mode", tab === 'admin' ? "admin" : "student");
    if (tab !== activeTab) {
      React.startTransition(() => {
        setSelectedArticleSlug(null);
        setSelectedSubjectId(null);
        setSelectedChapterId(null);
        setSelectedTopicId(null);
        setActiveSession(null);
        setActiveTab(tab);
      });
    }
  };


  const { gateElement, bootSplashOverlay } = renderAppGate({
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
  });
  if (gateElement !== null) {
    return gateElement;
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-dvh bg-[var(--disha-bg-canvas)] text-[var(--disha-text-primary)] flex flex-col font-sans selection:bg-disha-purple selection:text-white w-full max-w-full overflow-x-clip">
      {bootSplashOverlay}
      <OverlayErrorBoundary viewName="System Overlays" fallbackComponent={null}>
        <ToastNotificationContainer toasts={toasts} onDismiss={handleDismissToast} />
        <React.Suspense fallback={null}>
          <PWAUpdateToast />
        </React.Suspense>
        <OfflineIndicator />
      </OverlayErrorBoundary>

      {/* Desktop website top navbar removed — unified mobile BottomNav app shell on all screens */}
      <OverlayErrorBoundary viewName="Desktop Navigation Header" fallbackComponent={null}>
        <header className="hidden sticky top-0 z-40 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 select-none shadow-xs">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
            {/* Brand Logo */}
            <button
              type="button"
              onClick={() => handleDesktopNavigateTab('home')}
              className="flex items-center gap-2 cursor-pointer transition-transform hover:scale-[1.02] shrink-0 min-h-[44px] px-1 rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Disha PYQ Home"
            >
              <AppLogo size="sm" variant="horizontal" showTagline={false} />
            </button>

            {/* Desktop Navigation Bar — Core Public Pages Only for Strong Site Focus */}
            <nav aria-label="Desktop Navigation" className="hidden md:flex items-center gap-0.5 lg:gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: 'home' as ActiveTab, href: '/', label: 'Home', icon: Home },
                { id: 'topics' as ActiveTab, href: '/topics', label: 'Subjects', icon: BookOpen },
                { id: 'pyq_vault' as ActiveTab, href: '/pyq-vault', label: 'PYQ Vault', icon: FileText },
                { id: 'live_tests' as ActiveTab, href: '/live-tests', label: 'Live Tests', icon: Trophy },
                { id: 'test_series' as ActiveTab, href: '/test-series', label: 'Test Series', icon: Layers },
              ].map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;

                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      handleDesktopNavigateTab(item.id);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[44px] px-2.5 lg:px-3 py-1.5 rounded-[14px] text-xs lg:text-sm font-bold flex items-center gap-1.5 transition-[background-color,border-color,box-shadow] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                      isActive
                        ? 'bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#221B3E]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </nav>

            {/* Desktop Right Quick Actions (Utility & Personal Study Tools outside SEO <nav>) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleDesktopNavigateTab('wrong')}
                className={`min-w-[44px] h-11 px-2.5 xl:px-3 rounded-[14px] border flex items-center justify-center gap-1.5 active:scale-95 transition-[background-color,border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  activeTab === 'wrong'
                    ? 'bg-disha-purple/10 border-disha-purple/40 text-disha-purple dark:text-disha-purple-light'
                    : 'bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-100'
                }`}
                aria-label="Mistake Bank"
                title="Mistake Bank"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline text-xs font-semibold">Mistakes</span>
              </button>

              <button
                type="button"
                onClick={() => handleDesktopNavigateTab('analyzer')}
                className={`min-w-[44px] h-11 px-2.5 xl:px-3 rounded-[14px] border flex items-center justify-center gap-1.5 active:scale-95 transition-[background-color,border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  isExamAnalyzerOpen || activeTab === 'analyzer'
                    ? 'bg-disha-purple/10 border-disha-purple/40 text-disha-purple dark:text-disha-purple-light'
                    : 'bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-100'
                }`}
                aria-label="Paper & OMR Scanner"
                title="Paper & OMR Scanner"
              >
                <Scan className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline text-xs font-semibold">Scanner</span>
              </button>

              <button
                type="button"
                onClick={() => handleDesktopNavigateTab('analytics')}
                className={`min-w-[44px] h-11 px-2.5 xl:px-3 rounded-[14px] border flex items-center justify-center gap-1.5 active:scale-95 transition-[background-color,border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  activeTab === 'analytics'
                    ? 'bg-disha-purple/10 border-disha-purple/40 text-disha-purple dark:text-disha-purple-light'
                    : 'bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-100'
                }`}
                aria-label="Analytics"
                title="Performance Analytics"
              >
                <BarChart2 className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline text-xs font-semibold">Analytics</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleDesktopNavigateTab('admin')}
                  className={`w-11 h-11 rounded-[14px] border flex items-center justify-center active:scale-95 transition-[background-color,border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    activeTab === 'admin'
                      ? 'bg-disha-purple/10 border-disha-purple/40 text-disha-purple dark:text-disha-purple-light'
                      : 'bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-100'
                  }`}
                  aria-label="Admin Dashboard"
                  title="Admin Dashboard"
                >
                  <ShieldCheck className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsGlobalSearchOpen(true)}
                className="w-11 h-11 rounded-[14px] bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-[background-color,border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Search"
                title="Global Search (Ctrl+K)"
              >
                <AppIcon name="search" size={22} />
              </button>

              <button
                type="button"
                onClick={() => handleDesktopNavigateTab('notifications')}
                className="relative w-11 h-11 rounded-[14px] bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-[background-color,border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Notifications"
                title="Notifications"
              >
                <AppIcon name="notifications" size={22} />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-disha-purple dark:bg-disha-purple-light ring-2 ring-white dark:ring-ink-900" />
                )}
              </button>

              <button
                type="button"
                onClick={handleCycleTheme}
                className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-800 dark:text-disha-purple-light active:scale-95 transition-[background-color,border-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label={!settings.darkMode ? 'Switch to Dark mode' : 'Switch to Light mode'}
                title={!settings.darkMode ? 'Switch to Dark mode' : 'Switch to Light mode'}
              >
                {!settings.darkMode ? (
                  <AppIcon name="theme-moon" size={22} />
                ) : (
                  <AppIcon name="theme-sun" size={22} />
                )}
              </button>

              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => setIsLoginOpen(true)}
                  className="flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-[14px] bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold shadow-xs transition-[background-color,transform,box-shadow] active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleDesktopNavigateTab('profile')}
                  className="w-11 h-11 rounded-full ring-2 ring-disha-purple/50 hover:ring-disha-purple flex items-center justify-center overflow-hidden active:scale-95 transition-[transform,box-shadow] cursor-pointer bg-slate-100 dark:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Profile"
                  title={userProfile?.name || 'User Profile'}
                >
                  <UserAvatar
                    name={userProfile?.name}
                    photoURL={userProfile?.photoURL}
                    sizeClassName="w-full h-full"
                  />
                </button>
              )}
            </div>
          </div>
        </header>
      </OverlayErrorBoundary>

      {/* Main Content Rendering (bottom padding clears BottomNav on all screen sizes) */}
      <AppTabContent
        activeTab={activeTab}
        tabTransition={tabTransition}
        setActiveTab={setActiveTab}
        userProfile={userProfile}
        setUserProfile={setUserProfile}
        isAuthenticated={isAuthenticated}
        isAdmin={isAdmin}
        isUserBlocked={isUserBlocked}
        serverVerifiedAdmin={serverVerifiedAdmin}
        adminVerifyTimedOut={adminVerifyTimedOut}
        isFeatureEnabled={isFeatureEnabled}
        progressStore={progressStore}
        updateProgress={updateProgress}
        settings={settings}
        setSettings={setSettings}
        questionsStore={questionsStore}
        setQuestionsStore={setQuestionsStore}
        combinedSubjects={combinedSubjects}
        combinedChapters={combinedChapters}
        combinedQuestions={combinedQuestions}
        selectedSubjectId={selectedSubjectId}
        setSelectedSubjectId={setSelectedSubjectId}
        selectedChapterId={selectedChapterId}
        setSelectedChapterId={setSelectedChapterId}
        selectedTopicId={selectedTopicId}
        setSelectedTopicId={setSelectedTopicId}
        selectedSubTopicId={selectedSubTopicId}
        setSelectedSubTopicId={setSelectedSubTopicId}
        selectedCoachingId={selectedCoachingId}
        setSelectedCoachingId={setSelectedCoachingId}
        selectedExamId={selectedExamId}
        setSelectedExamId={setSelectedExamId}
        selectedSeriesId={selectedSeriesId}
        setSelectedSeriesId={setSelectedSeriesId}
        notifications={notifications}
        unreadNotificationsCount={unreadNotificationsCount}
        vipProgramOn={vipProgramOn}
        premium={premium}
        addToast={addToast}
        syncAllNotifications={syncAllNotifications}
        handleUpdateNotifications={handleUpdateNotifications}
        handleNotificationDestination={handleNotificationDestination}
        handleNavigateBackTab={handleNavigateBackTab}
        handleStartSession={handleStartSession}
        handleToggleBookmark={handleToggleBookmark}
        handleLogout={handleLogout}
        handleCycleTheme={handleCycleTheme}
        handleSetThemeMode={handleSetThemeMode}
        handleDeleteSubject={handleDeleteSubject}
        handleDeleteChapter={handleDeleteChapter}
        handleDeleteSubTopic={handleDeleteSubTopic}
        handleEditSubTopic={handleEditSubTopic}
        handleEditTopic={handleEditTopic}
        handleEditQuestion={handleEditQuestion}
        handleDeleteQuestion={handleDeleteQuestion}
        handleBulkDeleteQuestions={handleBulkDeleteQuestions}
        handleBulkMoveQuestions={handleBulkMoveQuestions}
        setExamHubHasPapers={setExamHubHasPapers}
        setIsLoginOpen={setIsLoginOpen}
        setIsStudentDrawerOpen={setIsStudentDrawerOpen}
        setIsFullExamOpen={setIsFullExamOpen}
        setIsExamAnalyzerOpen={setIsExamAnalyzerOpen}
        setIsLiveBattleOpen={setIsLiveBattleOpen}
        setBattleInitialRoomCode={setBattleInitialRoomCode}
        setIsPremiumModalOpen={setIsPremiumModalOpen}
        setPremiumFeatureTrigger={setPremiumFeatureTrigger}
        setIsPDFOpen={setIsPDFOpen}
        setPdfInitialContext={setPdfInitialContext}
        setIsAddSubjectOpen={setIsAddSubjectOpen}
        setIsAddChapterOpen={setIsAddChapterOpen}
        setAddChapterSubjectId={setAddChapterSubjectId}
        setIsAddTopicOpen={setIsAddTopicOpen}
        setAddTopicSubjectId={setAddTopicSubjectId}
        setAddTopicChapterId={setAddTopicChapterId}
        setIsAddSubTopicOpen={setIsAddSubTopicOpen}
        setAddSubTopicSubjectId={setAddSubTopicSubjectId}
        setAddSubTopicChapterId={setAddSubTopicChapterId}
        setAddSubTopicTopicId={setAddSubTopicTopicId}
        setIsManageSyllabusOpen={setIsManageSyllabusOpen}
        setIsAddQuestionsOpen={setIsAddQuestionsOpen}
        setAddQuestionsSubjectId={setAddQuestionsSubjectId}
        setAddQuestionsChapterId={setAddQuestionsChapterId}
        setAddQuestionsTopicId={setAddQuestionsTopicId}
        setAddQuestionsSubTopicId={setAddQuestionsSubTopicId}
        setAddQuestionsMethod={setAddQuestionsMethod}
        setIsManageCategoriesOpen={setIsManageCategoriesOpen}
        setIsAIImportOpen={setIsAIImportOpen}
        setIsHTMLImportOpen={setIsHTMLImportOpen}
        setHtmlImportChapterId={setHtmlImportChapterId}
        setHtmlImportTopicId={setHtmlImportTopicId}
        setHtmlImportSubTopicId={setHtmlImportSubTopicId}
      />

      {/* Bottom Navigation (Student view only; Admin has its own specialized management bottom bar) */}
      {activeTab !== 'admin' && !isUserBlocked && (
        <OverlayErrorBoundary viewName="Bottom Navigation" fallbackComponent={null}>
          <BottomNav
            activeTab={activeTab}
            onChangeTab={(tab: ActiveTab) => {
              if (tab === activeTab) {
                // Re-tapping current active tab resets drill-down state to section root
                setSelectedArticleSlug(null);
                setSelectedSubjectId(null);
                setSelectedChapterId(null);
                setSelectedTopicId(null);
                setSelectedCoachingId(null);
                setSelectedExamId(null);
                setSelectedSeriesId(null);
                setActiveSession(null);
                return;
              }
              setSelectedArticleSlug(null);
              setSelectedSubjectId(null);
              setSelectedChapterId(null);
              setSelectedTopicId(null);
              setSelectedCoachingId(null);
              setSelectedExamId(null);
              setSelectedSeriesId(null);
              setActiveSession(null);
              setActiveTab(tab);
            }}
            isAdmin={isAdmin}
            onOpenDishaAI={() => {
              setAiTutorContextQuestion(null);
              setIsAITutorOpen(true);
            }}
            isDishaAIOpen={isAITutorOpen}
          />
        </OverlayErrorBoundary>
      )}

      {/* Global floating progress pill when AI Video Notes runs in the background */}
      {!isUserBlocked && shouldLoadVideoNotesMiniBar && (
        <OverlayErrorBoundary viewName="Video Notes Progress" fallbackComponent={null}>
          <React.Suspense fallback={null}>
            <VideoNotesJobMiniBar
              isOnVideoNotesTab={activeTab === 'ai_notes'}
              onOpenVideoNotes={() => React.startTransition(() => setActiveTab('ai_notes'))}
            />
          </React.Suspense>
        </OverlayErrorBoundary>
      )}

      {/* Center Disha AI lives inside BottomNav on all screen sizes (no duplicate floating button) */}

      <AppModalsLayer
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activeSession={activeSession}
        selectedChapterId={selectedChapterId}
        setSelectedChapterId={setSelectedChapterId}
        selectedTopicId={selectedTopicId}
        setSelectedTopicId={setSelectedTopicId}
        setSelectedSubjectId={setSelectedSubjectId}
        userProfile={userProfile}
        setUserProfile={setUserProfile}
        isAuthenticated={isAuthenticated}
        setIsAuthenticated={setIsAuthenticated}
        isAdmin={isAdmin}
        isUserBlocked={isUserBlocked}
        isFeatureEnabled={isFeatureEnabled}
        appConfig={appConfig}
        updateInfo={updateInfo}
        isUpdateModalOpen={isUpdateModalOpen}
        setIsUpdateDismissed={setIsUpdateDismissed}
        progressStore={progressStore}
        settings={settings}
        setSettings={setSettings}
        questionsStore={questionsStore}
        combinedSubjects={combinedSubjects}
        combinedChapters={combinedChapters}
        combinedQuestions={combinedQuestions}
        chaptersMap={chaptersMap}
        questionsMap={questionsMap}
        drawerStats={drawerStats}
        notifications={notifications}
        latestUnreadDirectNotification={latestUnreadDirectNotification}
        vipProgramOn={vipProgramOn}
        loginInitialMode={loginInitialMode}
        loginReturnTabRef={loginReturnTabRef}
        isLoginOpen={isLoginOpen}
        setIsLoginOpen={setIsLoginOpen}
        isSettingsOpen={isSettingsOpen}
        setIsSettingsOpen={setIsSettingsOpen}
        isPDFOpen={isPDFOpen}
        setIsPDFOpen={setIsPDFOpen}
        pdfInitialContext={pdfInitialContext}
        setPdfInitialContext={setPdfInitialContext}
        isFullExamOpen={isFullExamOpen}
        setIsFullExamOpen={setIsFullExamOpen}
        isPlayStorePromptOpen={isPlayStorePromptOpen}
        setIsPlayStorePromptOpen={setIsPlayStorePromptOpen}
        isCustomTestOpen={isCustomTestOpen}
        setIsCustomTestOpen={setIsCustomTestOpen}
        isExamAnalyzerOpen={isExamAnalyzerOpen}
        setIsExamAnalyzerOpen={setIsExamAnalyzerOpen}
        isLiveBattleOpen={isLiveBattleOpen}
        setIsLiveBattleOpen={setIsLiveBattleOpen}
        battleInitialRoomCode={battleInitialRoomCode}
        setBattleInitialRoomCode={setBattleInitialRoomCode}
        isAITutorOpen={isAITutorOpen}
        setIsAITutorOpen={setIsAITutorOpen}
        aiTutorContextQuestion={aiTutorContextQuestion}
        setAiTutorContextQuestion={setAiTutorContextQuestion}
        isStudentDrawerOpen={isStudentDrawerOpen}
        setIsStudentDrawerOpen={setIsStudentDrawerOpen}
        isLeaderboardOpen={isLeaderboardOpen}
        setIsLeaderboardOpen={setIsLeaderboardOpen}
        isPremiumModalOpen={isPremiumModalOpen}
        setIsPremiumModalOpen={setIsPremiumModalOpen}
        premiumFeatureTrigger={premiumFeatureTrigger}
        setPremiumFeatureTrigger={setPremiumFeatureTrigger}
        seoLandingQuestion={seoLandingQuestion}
        setSeoLandingQuestion={setSeoLandingQuestion}
        closeSeoLandingQuestion={closeSeoLandingQuestion}
        isAddSubjectOpen={isAddSubjectOpen}
        setIsAddSubjectOpen={setIsAddSubjectOpen}
        isAddChapterOpen={isAddChapterOpen}
        setIsAddChapterOpen={setIsAddChapterOpen}
        addChapterSubjectId={addChapterSubjectId}
        setAddChapterSubjectId={setAddChapterSubjectId}
        isAddTopicOpen={isAddTopicOpen}
        setIsAddTopicOpen={setIsAddTopicOpen}
        addTopicSubjectId={addTopicSubjectId}
        setAddTopicSubjectId={setAddTopicSubjectId}
        addTopicChapterId={addTopicChapterId}
        setAddTopicChapterId={setAddTopicChapterId}
        isAddSubTopicOpen={isAddSubTopicOpen}
        setIsAddSubTopicOpen={setIsAddSubTopicOpen}
        addSubTopicSubjectId={addSubTopicSubjectId}
        addSubTopicChapterId={addSubTopicChapterId}
        addSubTopicTopicId={addSubTopicTopicId}
        isManageSyllabusOpen={isManageSyllabusOpen}
        setIsManageSyllabusOpen={setIsManageSyllabusOpen}
        isAddQuestionsOpen={isAddQuestionsOpen}
        setIsAddQuestionsOpen={setIsAddQuestionsOpen}
        addQuestionsSubjectId={addQuestionsSubjectId}
        setAddQuestionsSubjectId={setAddQuestionsSubjectId}
        addQuestionsChapterId={addQuestionsChapterId}
        setAddQuestionsChapterId={setAddQuestionsChapterId}
        addQuestionsTopicId={addQuestionsTopicId}
        setAddQuestionsTopicId={setAddQuestionsTopicId}
        addQuestionsSubTopicId={addQuestionsSubTopicId}
        setAddQuestionsSubTopicId={setAddQuestionsSubTopicId}
        addQuestionsMethod={addQuestionsMethod}
        setAddQuestionsMethod={setAddQuestionsMethod}
        isManageQuestionsOpen={isManageQuestionsOpen}
        setIsManageQuestionsOpen={setIsManageQuestionsOpen}
        isManageCategoriesOpen={isManageCategoriesOpen}
        setIsManageCategoriesOpen={setIsManageCategoriesOpen}
        isAIImportOpen={isAIImportOpen}
        setIsAIImportOpen={setIsAIImportOpen}
        isHTMLImportOpen={isHTMLImportOpen}
        setIsHTMLImportOpen={setIsHTMLImportOpen}
        htmlImportChapterId={htmlImportChapterId}
        setHtmlImportChapterId={setHtmlImportChapterId}
        htmlImportTopicId={htmlImportTopicId}
        setHtmlImportTopicId={setHtmlImportTopicId}
        htmlImportSubTopicId={htmlImportSubTopicId}
        setHtmlImportSubTopicId={setHtmlImportSubTopicId}
        isGlobalSearchOpen={isGlobalSearchOpen}
        setIsGlobalSearchOpen={setIsGlobalSearchOpen}
        globalSearchInitialQuery={globalSearchInitialQuery}
        setGlobalSearchInitialQuery={setGlobalSearchInitialQuery}
        isKeyboardShortcutsOpen={isKeyboardShortcutsOpen}
        setIsKeyboardShortcutsOpen={setIsKeyboardShortcutsOpen}
        setDirectPopupShownIds={setDirectPopupShownIds}
        handleDismissDirectAlert={handleDismissDirectAlert}
        handleUpdateNotifications={handleUpdateNotifications}
        handleNotificationDestination={handleNotificationDestination}
        handleStartSession={handleStartSession}
        handleCloseSession={handleCloseSession}
        handleUpdateProgress={handleUpdateProgress}
        handleToggleBookmark={handleToggleBookmark}
        handleLogout={handleLogout}
        handleSetThemeMode={handleSetThemeMode}
        handleCycleTheme={handleCycleTheme}
        handleNavigateBackTab={handleNavigateBackTab}
        maybeShowPlayStorePrompt={maybeShowPlayStorePrompt}
        maybeShowPostLoginPlayStorePrompt={maybeShowPostLoginPlayStorePrompt}
        handleAddSubject={handleAddSubject}
        handleEditSubject={handleEditSubject}
        handleDeleteSubject={handleDeleteSubject}
        handleAddChapter={handleAddChapter}
        handleEditChapter={handleEditChapter}
        handleDeleteChapter={handleDeleteChapter}
        handleAddTopic={handleAddTopic}
        handleEditTopic={handleEditTopic}
        handleDeleteTopic={handleDeleteTopic}
        handleAddSubTopic={handleAddSubTopic}
        handleImportQuestions={handleImportQuestions}
        handleEditQuestion={handleEditQuestion}
        handleDeleteQuestion={handleDeleteQuestion}
        handleBulkDeleteQuestions={handleBulkDeleteQuestions}
        handleBulkMoveQuestions={handleBulkMoveQuestions}
      />
    </div>
    </MotionConfig>
  );
}
