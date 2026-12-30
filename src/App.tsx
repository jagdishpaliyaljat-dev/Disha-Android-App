import * as React from "react";
import { MotionConfig, motion } from 'motion/react';
import { useQuestions } from './context/QuestionsContext';
import { useProgress } from './context/ProgressContext';
import { 
  ActiveTab, 
  AppSettings, 
  UserProfile, 
  MCQSession,
  Subject,
  Chapter,
  Topic,
  SubTopic,
  Question,
  QuestionProgress,
  ProgressStore,
  UserQuestionsStore,
  AppNotification,
  BookmarkReasonTag,
} from './types';
import { 
  Home, 
  BookOpen, 
  Trophy, 
  Scan, 
  BarChart2, 
  User, 
  ShieldCheck, 
  Search, 
  Sun, 
  Moon,
  LogIn, 
  Bell,
  Ban,
  LogOut,
  Video,
  AlertCircle,
  Crown,
  FileText,
  RotateCcw,
  Layers,
  Newspaper,
} from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { AppIcon } from './components/ui/AppIcon';
import { classifyExternalUrl, openExternalUrl } from './utils/externalLink';
import { WebRewardedAdModal } from './components/ads/WebRewardedAdModal';
const StudentNavigationDrawer = safeLazy<typeof import('./components/StudentNavigationDrawer').StudentNavigationDrawer>(() => import('./components/StudentNavigationDrawer').then((m) => ({ default: m.StudentNavigationDrawer })), 'StudentNavigationDrawer');
const FloatingAIAssistant = safeLazy<typeof import('./components/FloatingAIAssistant').FloatingAIAssistant>(() => import('./components/FloatingAIAssistant').then((m) => ({ default: m.FloatingAIAssistant })), 'FloatingAIAssistant');
import { OfflineIndicator } from './components/OfflineIndicator';
import { crossTabSync } from './utils/crossTabSync';
import { ToastNotificationContainer, ToastMessage } from './components/ToastNotification';
import { getNotificationDestination, isValidNotificationModalTarget } from './utils/notificationDestinations';
const PWAUpdateToast = safeLazy<typeof import('./components/PWAUpdateToast').PWAUpdateToast>(() => import('./components/PWAUpdateToast').then((m) => ({ default: m.PWAUpdateToast })), 'PWAUpdateToast');
const QuestionLandingModal = React.lazy(() =>
  import('./components/QuestionLandingModal').then((m) => ({ default: m.QuestionLandingModal }))
);
import { AppLogo } from './components/AppLogo';
import { UserAvatar } from './components/ui/UserAvatar';
import { BootSplashScreen, ContentLoader, TabContentSkeleton } from './components/ui/LoadingScreen';
import { AdminErrorBoundary } from './components/admin/AdminErrorBoundary';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { OverlayErrorBoundary } from './components/OverlayErrorBoundary';
import { NotFoundView } from './components/NotFoundView';
const CheckoutBridgeView = safeLazy<typeof import('./components/payment/CheckoutBridgeView').CheckoutBridgeView>(() => import('./components/payment/CheckoutBridgeView').then((m) => ({ default: m.CheckoutBridgeView })), 'CheckoutBridgeView');
const PaymentReturnView = safeLazy<typeof import('./components/payment/PaymentReturnView').PaymentReturnView>(() => import('./components/payment/PaymentReturnView').then((m) => ({ default: m.PaymentReturnView })), 'PaymentReturnView');
import { useNavigation } from './hooks/useNavigation';
import { useCurriculumManager } from './hooks/useCurriculumManager';
import { useAppFeatures } from './utils/featureControlService';
import {
  isFeatureVipLocked,
  isVipProgramEnabled,
  fetchPremiumConfigFromCloud,
  fetchMonetizationConfigFromCloud,
} from './services/payment/premiumConfigService';
import { usePremium } from './hooks/usePremium';
import { SubscriptionProvider } from './contexts/SubscriptionContext';
import {
  canAccess,
  fetchFeatureRulesFromCloud,
  setupFeatureAccessRealtimeSubscription,
  syncEntitlementSnapshotFromServer,
  isAdFreeEntitled,
} from './services/payment/featureAccessService';
import { fetchFreePlanConfig, fetchSubscriptionPlans } from './services/payment/planManagementService';
import { showAppToast, showAdminToast, triggerAdminToast, triggerDatabaseSavedToast } from './utils/adminToast';
import {
  getSupabaseSessionIssuedAtMs,
  isAccountCurrentlyRestricted,
  isSessionRevoked,
  mergeRemoteEnforcementIntoProfile,
} from './utils/accountEnforcement';
import { loadUserProfile, saveUserProfile, isUserAdmin, isSuperAdmin, isProfileAuthenticated, updateDailyAppStreak } from './utils/userProfileStorage';
import { createGuestUserProfile, migrateGuestDataToCloudOnAuth } from './utils/guestManager';
import { setSentryUser, clearSentryUser } from './utils/sentryInit';
import { identifyPostHogUser, resetPostHogUser, setPostHogAdminOptOut } from './utils/posthogInit';
import { resolvePathToNavigationState, buildCanonicalPath, isKnownTab, safeDecodeURIComponent } from './utils/routeNavigation';
import { getCanonicalOrigin, updateSEOHead, buildQuestionQAPageSchemas } from './utils/seoHelper';
import { getSEOForRoute, isLegalInfoTab, isPublicWebSEOTab } from './utils/routeSeoConfig';
import { 
  isNativePlatform, 
  isMobileBrowser, 
  getAppDeepLinkFromSession, 
  registerMobileDeepLinkListener, 
  checkLaunchUrlForAuth,
  parseAuthTokensFromUrl
} from './utils/mobileAuthService';
import { syncNativeStatusBar } from './utils/statusBarSync';
import {
  registerCapacitorBackListener,
  hasActiveLocalBackHandler,
  consumeTopLocalBackHandler,
  markIgnoreNextSentinelPop,
  consumeIgnoreNextSentinelPop,
} from './utils/hardwareBackButton';
import { prefetchCoreRoutes } from './utils/routePrefetcher';
import { loadSettingsFromStorage, saveSettingsToStorage, loadProgressFromStorage, saveProgressToStorage, recordStudyAnswerToHistory, loadStudyHistoryFromStorage, saveStudyHistoryToStorage, mergeRealtimeProgressDelta } from './utils/storage';
import { clearNotificationsStorage, loadNotifications, saveNotifications, loadDirectPopupShownIds, markDirectPopupShown } from './utils/notificationsStorage';
import { getTodayDateString, calculateNextProgress } from './utils/revision';
import { appConfigService, GlobalAppConfig } from './utils/appConfigService';
const AppUpdateModal = safeLazy<typeof import('./components/AppUpdateModal').AppUpdateModal>(() => import('./components/AppUpdateModal').then((m) => ({ default: m.AppUpdateModal })), 'AppUpdateModal');
const PlayStoreDownloadModal = safeLazy<typeof import('./components/PlayStoreDownloadModal').PlayStoreDownloadModal>(() => import('./components/PlayStoreDownloadModal').then((m) => ({ default: m.PlayStoreDownloadModal })), 'PlayStoreDownloadModal');
import { CURRENT_APP_VERSION, checkAppUpdateStatus } from './utils/versionUtils';
import { trackPageView, detectAndCacheDistrict, trackQuizStart, trackQuizComplete, trackCustomEvent } from './utils/analytics';
import { triggerHaptic } from './utils/audioFeedback';
import { 
  loadUserQuestionsStore, 
  saveUserQuestionsStore, 
  getCombinedSubjects, 
  getCombinedChapters, 
  getCombinedQuestions, 
  getCombinedChaptersMap, 
  getCombinedQuestionsMap,
  addSubject, 
  editSubject, 
  deleteSubject, 
  editChapter, 
  deleteChapter, 
  editTopic, 
  deleteTopic, 
  addSubTopic,
  editSubTopic,
  deleteSubTopic,
  bulkDeleteQuestions, 
  bulkMoveQuestions 
} from './utils/questionsStorage';
import {
  bufferProgressUpdate,
  bufferHistoryUpdate,
  flushStudentWriteBuffer,
  hasPendingStudentWrites,
  rehydrateStudentWriteBuffer,
} from './utils/studentWriteBuffer';
import {
  safeGetSessionStorageItem,
  safeSetSessionStorageItem,
  safeRemoveSessionStorageItem,
  safeGetLocalStorageItem,
  safeSetLocalStorageItem,
  safeRemoveLocalStorageItem,
} from './utils/safeStorage';

// Helper for resilient dynamic imports with clean React 19 reconciler compatibility, retry with backoff, and chunk auto-recovery
function safeLazy<T extends React.ComponentType<any>>(
  importFn: () => Promise<any>,
  exportName?: string
): T {
  return React.lazy(() => {
    const attemptImport = (attemptsLeft: number): Promise<any> => {
      return importFn().catch((err) => {
        if (attemptsLeft <= 0) throw err;
        console.warn(`[safeLazy] Retrying dynamic import (${attemptsLeft} tries left)...`, err);
        return new Promise((resolve) => setTimeout(resolve, 600)).then(() => attemptImport(attemptsLeft - 1));
      });
    };

    return attemptImport(2)
      .catch((err) => {
        console.warn('[safeLazy] Dynamic import failed after retries, checking chunk error...', err);
        const errMsg = String(err?.message || '');
        const isChunkFail =
          errMsg.includes('dynamically imported module') ||
          errMsg.includes('Loading chunk') ||
          errMsg.includes('ChunkLoadError') ||
          err?.name === 'ChunkLoadError';

        const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
        if (isChunkFail && isOnline && typeof window !== 'undefined') {
          const RELOAD_KEY = 'disha_chunk_reload_lock';
          const lastReload = safeGetSessionStorageItem(RELOAD_KEY);
          if (!lastReload || Date.now() - Number(lastReload) > 15000) {
            safeSetSessionStorageItem(RELOAD_KEY, String(Date.now()));
            const targetUrl = `/?recovery=1&_t=${Date.now()}`;
            const cleanupPromises: Promise<unknown>[] = [];
            if (typeof caches !== 'undefined') {
              cleanupPromises.push(
                caches.keys().then((names) =>
                  Promise.all(
                    names
                      .filter((n) => n !== 'static-quiz-data-cache')
                      .map((n) => caches.delete(n))
                  )
                )
              );
            }
            if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
              cleanupPromises.push(navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister()))));
            }
            if (cleanupPromises.length > 0) {
              Promise.all(cleanupPromises).finally(() => {
                (window as Window).location.replace(targetUrl);
              });
              return new Promise(() => {});
            } else {
              (window as Window).location.replace(targetUrl);
              return new Promise(() => {});
            }
          }
        }
        throw err;
      })
      .then((mod) => {
        const component = exportName ? mod[exportName] || mod.default : mod.default || Object.values(mod)[0];
        if (!component) {
          throw new Error(`Module export '${exportName || 'default'}' not found`);
        }
        return { default: component };
      });
  }) as unknown as T;
}

import { HomeTab } from './components/HomeTab';
const TopicsTab = safeLazy<typeof import('./components/TopicsTab').TopicsTab>(() => import('./components/TopicsTab'), 'TopicsTab');
const ProfileTab = safeLazy<typeof import('./components/ProfileTab').ProfileTab>(() => import('./components/ProfileTab'), 'ProfileTab');
const AdminTab = safeLazy<typeof import('./components/AdminTab').AdminTab>(() => import('./components/AdminTab'), 'AdminTab');
const warmAdminChunks = () => {
  void import('./components/AdminTab').catch(() => {});
  void import('./components/admin/AdminDashboardSection').catch(() => {});
};
const PYQVaultTab = safeLazy<typeof import('./components/PYQVaultTab').PYQVaultTab>(() => import('./components/PYQVaultTab'), 'PYQVaultTab');
const CurrentAffairsTab = safeLazy<typeof import('./components/currentAffairs/CurrentAffairsTab').CurrentAffairsTab>(() => import('./components/currentAffairs/CurrentAffairsTab'), 'CurrentAffairsTab');
const LiveTestsTab = safeLazy<typeof import('./components/LiveTestsTab').LiveTestsTab>(() => import('./components/LiveTestsTab'), 'LiveTestsTab');
const AIVideoNotesTab = safeLazy<typeof import('./features/aiVideoNotes/components/AIVideoNotesTab').AIVideoNotesTab>(() => import('./features/aiVideoNotes/components/AIVideoNotesTab'), 'AIVideoNotesTab');
const WrongTab = safeLazy<typeof import('./components/WrongTab').WrongTab>(() => import('./components/WrongTab'), 'WrongTab');
const NotificationsPage = safeLazy<typeof import('./components/NotificationsPage').NotificationsPage>(() => import('./components/NotificationsPage'), 'NotificationsPage');
const AnalyticsTab = safeLazy<typeof import('./components/AnalyticsTab').AnalyticsTab>(() => import('./components/AnalyticsTab'), 'AnalyticsTab');
const PricingPage = safeLazy<typeof import('./components/PricingPage').PricingPage>(() => import('./components/PricingPage'), 'PricingPage');
const AboutPage = safeLazy<typeof import('./components/AboutPage').AboutPage>(() => import('./components/AboutPage'), 'AboutPage');
const PrivacyPolicyPage = safeLazy<typeof import('./components/PrivacyPolicyPage').PrivacyPolicyPage>(() => import('./components/PrivacyPolicyPage'), 'PrivacyPolicyPage');
const TermsOfServicePage = safeLazy<typeof import('./components/TermsOfServicePage').TermsOfServicePage>(() => import('./components/TermsOfServicePage'), 'TermsOfServicePage');
const ContactUsPage = safeLazy<typeof import('./components/ContactUsPage').ContactUsPage>(() => import('./components/ContactUsPage'), 'ContactUsPage');
const DisclaimerPage = safeLazy<typeof import('./components/DisclaimerPage').DisclaimerPage>(() => import('./components/DisclaimerPage'), 'DisclaimerPage');
const LoginPage = safeLazy<typeof import('./components/LoginPage').LoginPage>(() => import('./components/LoginPage'), 'LoginPage');
const AppSettingsModal = safeLazy<typeof import('./components/AppSettingsModal').AppSettingsModal>(() => import('./components/AppSettingsModal'), 'AppSettingsModal');
const PDFExportModal = safeLazy<typeof import('./components/PDFExportModal').PDFExportModal>(() => import('./components/PDFExportModal'), 'PDFExportModal');
const FullExamModal = safeLazy<typeof import('./components/FullExamModal').FullExamModal>(() => import('./components/FullExamModal'), 'FullExamModal');
const CustomSmartTestModal = safeLazy<typeof import('./components/CustomSmartTestModal').CustomSmartTestModal>(() => import('./components/CustomSmartTestModal'), 'CustomSmartTestModal');
const MCQSessionModal = safeLazy<typeof import('./components/MCQSessionModal').MCQSessionModal>(() => import('./components/MCQSessionModal'), 'MCQSessionModal');
const ChapterDetailView = safeLazy<typeof import('./components/ChapterDetailView').ChapterDetailView>(() => import('./components/ChapterDetailView'), 'ChapterDetailView');
const ExamPaperAnalyzerModal = safeLazy<typeof import('./components/analyzer/ExamPaperAnalyzerModal').ExamPaperAnalyzerModal>(() => import('./components/analyzer/ExamPaperAnalyzerModal'), 'ExamPaperAnalyzerModal');
const AddSubjectModal = safeLazy<typeof import('./components/AddSubjectModal').AddSubjectModal>(() => import('./components/AddSubjectModal'), 'AddSubjectModal');
const AddChapterModal = safeLazy<typeof import('./components/AddChapterModal').AddChapterModal>(() => import('./components/AddChapterModal'), 'AddChapterModal');
const AddTopicModal = safeLazy<typeof import('./components/AddTopicModal').AddTopicModal>(() => import('./components/AddTopicModal'), 'AddTopicModal');
const AddSubTopicModal = safeLazy<typeof import('./components/AddSubTopicModal').AddSubTopicModal>(() => import('./components/AddSubTopicModal'), 'AddSubTopicModal');
const AddQuestionsModal = safeLazy<typeof import('./components/AddQuestionsModal').AddQuestionsModal>(() => import('./components/AddQuestionsModal'), 'AddQuestionsModal');
const ManageSyllabusModal = safeLazy<typeof import('./components/ManageSyllabusModal').ManageSyllabusModal>(() => import('./components/ManageSyllabusModal'), 'ManageSyllabusModal');
const ManageQuestionsModal = safeLazy<typeof import('./components/ManageQuestionsModal').ManageQuestionsModal>(() => import('./components/ManageQuestionsModal'), 'ManageQuestionsModal');
const ManageExamCategoriesModal = safeLazy<typeof import('./components/ManageExamCategoriesModal').ManageExamCategoriesModal>(() => import('./components/ManageExamCategoriesModal'), 'ManageExamCategoriesModal');
const AIImportModal = safeLazy<typeof import('./components/AIImportModal').AIImportModal>(() => import('./components/AIImportModal'), 'AIImportModal');
const TestSeriesPage = safeLazy<typeof import('./components/TestSeriesPage').TestSeriesPage>(() => import('./components/TestSeriesPage'), 'TestSeriesPage');
const HTMLImportMCQModal = safeLazy<typeof import('./components/admin/HTMLImportMCQModal').HTMLImportMCQModal>(() => import('./components/admin/HTMLImportMCQModal'), 'HTMLImportMCQModal');
const GlobalSearchModal = safeLazy<typeof import('./components/GlobalSearchModal').GlobalSearchModal>(() => import('./components/GlobalSearchModal'), 'GlobalSearchModal');
const LiveBattleModal = safeLazy<typeof import('./components/battle/LiveBattleModal').LiveBattleModal>(() => import('./components/battle/LiveBattleModal'), 'LiveBattleModal');
const PremiumUpgradeModal = safeLazy<typeof import('./components/payment/PremiumUpgradeModal').PremiumUpgradeModal>(() => import('./components/payment/PremiumUpgradeModal'), 'PremiumUpgradeModal');
const WeeklyLeaderboard = safeLazy<typeof import('./components/WeeklyLeaderboard').WeeklyLeaderboard>(() => import('./components/WeeklyLeaderboard'), 'WeeklyLeaderboard');
const DishaAITutorModal = safeLazy<typeof import('./components/DishaAITutorModal').DishaAITutorModal>(() => import('./components/DishaAITutorModal'), 'DishaAITutorModal');
const KeyboardShortcutsModal = safeLazy<typeof import('./components/KeyboardShortcutsModal').KeyboardShortcutsModal>(() => import('./components/KeyboardShortcutsModal'), 'KeyboardShortcutsModal');
const DirectNotificationAlertModal = safeLazy<typeof import('./components/notifications/DirectNotificationAlertModal').DirectNotificationAlertModal>(() => import('./components/notifications/DirectNotificationAlertModal'), 'DirectNotificationAlertModal');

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
    activeSession, setActiveSession, navigateTo 
  } = useNavigation(initialNavState.tab);
  const [selectedSubTopicId, setSelectedSubTopicId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSelectedSubTopicId(null);
  }, [selectedTopicId]);

  React.useEffect(() => {
    if (initialNavState.articleSlug) setSelectedArticleSlug(initialNavState.articleSlug);
    if (initialNavState.subjectId) setSelectedSubjectId(initialNavState.subjectId);
    if (initialNavState.chapterId) setSelectedChapterId(initialNavState.chapterId);
    if (initialNavState.topicId) setSelectedTopicId(initialNavState.topicId);
    if (initialNavState.coachingId) setSelectedCoachingId(initialNavState.coachingId);
    if (initialNavState.examId) setSelectedExamId(initialNavState.examId);
    if (initialNavState.seriesId) setSelectedSeriesId(initialNavState.seriesId);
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

  const isPopStateRef = React.useRef(false);
  const isInitialMountRef = React.useRef(true);
  const pendingSessionUrlCleanupRef = React.useRef<string | null>(null);
  const tabHistoryRef = React.useRef<ActiveTab[]>([initialNavState.tab || 'home']);

  // Mark root element strictly on native Android APK builds so native-only
  // CSS polish (overscroll/touch scrolling) never alters desktop web behavior.
  React.useEffect(() => {
    if (!isNativePlatform() || typeof document === 'undefined') return;
    document.documentElement.classList.add('native-android');
    return () => {
      document.documentElement.classList.remove('native-android');
    };
  }, []);

  // Preserve per-tab scroll positions like native Android BottomNavigationView.
  const tabScrollPositionsRef = React.useRef<Map<string, number>>(new Map());
  const prevScrollTabRef = React.useRef<string>(activeTab);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      tabScrollPositionsRef.current.set(prevScrollTabRef.current, window.scrollY || 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  React.useEffect(() => {
    const prevTab = prevScrollTabRef.current;
    if (prevTab !== activeTab && typeof window !== 'undefined') {
      prevScrollTabRef.current = activeTab;
      const savedY = tabScrollPositionsRef.current.get(activeTab) ?? 0;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: 'auto' });
      });
    }
  }, [activeTab]);

  // Keep track of visited tabs for native Android and browser back navigation.
  // Returning to 'home' resets the stack so Home always acts as the clean root exit point.
  React.useEffect(() => {
    if (activeTab === 'home') {
      tabHistoryRef.current = ['home'];
      return;
    }
    const history = tabHistoryRef.current;
    const last = history[history.length - 1];
    if (last !== activeTab) {
      tabHistoryRef.current = [...history.slice(-19), activeTab];
    }
  }, [activeTab]);

  const handleNavigateBackTab = React.useCallback(() => {
    const history = tabHistoryRef.current;
    if (history.length > 1) {
      const newHistory = history.slice(0, -1);
      const previousTab = newHistory[newHistory.length - 1];
      tabHistoryRef.current = newHistory;
      React.startTransition(() => {
        setActiveTab(previousTab);
      });
    } else {
      React.startTransition(() => {
        setActiveTab('home');
      });
    }
  }, [setActiveTab]);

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
  }, [premium.isLoading, premium.isPremium, premium.planId, premium.expiresAt]);
  const [isAuthenticated, setIsAuthenticated] = React.useState<boolean>(() => isProfileAuthenticated(userProfile));
  // Audit P1-5: the Admin panel must not open on the basis of the locally
  // stored profile alone (localStorage is forgeable). serverVerifiedAdmin
  // becomes true only after a LIVE Supabase session whose uid matches the
  // profile AND whose server-side profile/metadata confirms a staff role.
  const verifiedAdminSessionRef = React.useRef<{ userId: string; verifiedAt: number } | null>(null);
  const [serverVerifiedAdmin, setServerVerifiedAdmin] = React.useState<boolean>(false);
  const [adminVerifyTimedOut, setAdminVerifyTimedOut] = React.useState<boolean>(false);
  React.useEffect(() => {
    let cancelled = false;
    const profileClaimsAdmin = Boolean(userProfile && isUserAdmin(userProfile));
    if (!profileClaimsAdmin || !userProfile?.id) {
      setServerVerifiedAdmin(false);
      setAdminVerifyTimedOut(false);
      return;
    }
    warmAdminChunks();
    (async () => {
      try {
        const { supabase, isSupabaseConfigured } = await import('./lib/supabase');
        if (!isSupabaseConfigured()) {
          if (!cancelled) setServerVerifiedAdmin(false);
          return;
        }
        // Fast path: if the live local Supabase session already matches this uid
        // and carries a signed admin JWT claim, super-admin identity, or a
        // recently-verified remote profile, open the admin UI immediately while
        // still validating session integrity in the background.
        const { data: { session } } = await supabase.auth.getSession();
        const sessionUser: any = session?.user;
        if (sessionUser && sessionUser.id === userProfile.id) {
          const sessionMetaAdmin =
            sessionUser.app_metadata?.role === 'admin' || sessionUser.app_metadata?.role === 'super_admin';
          const sessionSuperAdmin =
            isSuperAdmin(sessionUser.email) || isSuperAdmin(sessionUser.id);
          const verifiedAdmin = verifiedAdminSessionRef.current;
          const recentlyVerifiedRemote =
            verifiedAdmin !== null &&
            verifiedAdmin.userId === sessionUser.id &&
            Date.now() - verifiedAdmin.verifiedAt < 60_000;

          if (sessionMetaAdmin || sessionSuperAdmin || recentlyVerifiedRemote) {
            if (!cancelled) {
              setAdminVerifyTimedOut(false);
              setServerVerifiedAdmin(true);
            }
            // Non-blocking background check to revoke UI if server session was invalidated
            void supabase.auth.getUser().then(({ data, error }) => {
              if (!cancelled && !error && (!data?.user || data.user.id !== userProfile.id)) {
                setServerVerifiedAdmin(false);
              }
            }).catch(() => {});
            return;
          }
        }

        // Parallel verification for staff roles stored only in profiles table:
        // bound total wait to 4s so slow networks never trap admins.
        const verifyWithServer = (async () => {
          const { fetchUserProfileFromSupabase } = await import('./utils/supabaseSyncService');
          const prefetchedProfile = fetchUserProfileFromSupabase(userProfile.id).catch(() => null);
          const { data: { user } } = await supabase.auth.getUser();
          if (!user || user.id !== userProfile.id) return false;
          const remote: any = await (user.id === userProfile.id
            ? prefetchedProfile
            : fetchUserProfileFromSupabase(user.id).catch(() => null));
          const metaIsAdmin =
            user.app_metadata?.role === 'admin' || user.app_metadata?.role === 'super_admin';
          const isVerified = Boolean(
            (remote && isUserAdmin(remote)) ||
            metaIsAdmin ||
            isSuperAdmin(user.email) ||
            isSuperAdmin(user.id)
          );
          if (isVerified) {
            verifiedAdminSessionRef.current = { userId: user.id, verifiedAt: Date.now() };
          }
          return isVerified;
        })();
        const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 4000));
        const result = await Promise.race([verifyWithServer.then((v) => (v ? 'ok' as const : 'no' as const)), timeout]);
        if (cancelled) return;
        if (result === 'timeout') {
          setAdminVerifyTimedOut(true);
          if (sessionUser && sessionUser.id === userProfile.id) {
            const localMetaAdmin =
              sessionUser.app_metadata?.role === 'admin' || sessionUser.app_metadata?.role === 'super_admin';
            if (localMetaAdmin || isSuperAdmin(sessionUser.email) || isSuperAdmin(sessionUser.id)) {
              setServerVerifiedAdmin(true);
            }
          }
          return;
        }
        setAdminVerifyTimedOut(false);
        setServerVerifiedAdmin(result === 'ok');
      } catch {
        if (!cancelled) setServerVerifiedAdmin(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userProfile?.id, userProfile?.role, userProfile?.staffRole]);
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
    if (bootHasPendingCallbackRef.current) return false;
    const isLocalUserReady =
      Boolean(userProfile && isProfileAuthenticated(userProfile)) ||
      userProfile?.id === 'guest' ||
      safeGetLocalStorageItem('disha_guest_mode_active') === 'true';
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
    const exitTimer = setTimeout(() => setBootSplashPhase('done'), 150);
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

  const [notifications, setNotifications] = React.useState<AppNotification[]>(() =>
    isProfileAuthenticated(loadUserProfile()) ? loadNotifications() : []
  );
  const unreadNotificationsCount = React.useMemo(() => {
    return isAuthenticated ? notifications.filter((n) => !n.read).length : 0;
  }, [notifications, isAuthenticated]);

  const handleUpdateNotifications = React.useCallback((next: AppNotification[]) => {
    setNotifications(next);
    saveNotifications(next);
  }, []);

  // Direct alert popup policy: only a FRESH direct notification (created after
  // this app session started) pops up, and each one pops at most once per
  // device per user (persisted shown-ids). Older unread directs stay in the
  // Notifications list only, instead of re-popping on every app open.
  const directSessionStartRef = React.useRef<number>(Date.now());
  const [directPopupShownIds, setDirectPopupShownIds] = React.useState<string[]>([]);
  const latestUnreadDirectNotification = React.useMemo(() => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest" || isLoginOpen) {
      return null;
    }
    return (
      notifications.find((n) => {
        if (!n.id.startsWith("direct_") || n.read) return false;
        if (directPopupShownIds.includes(n.id)) return false;
        const ts = Date.parse(n.timestamp || "");
        return Number.isFinite(ts) && ts >= directSessionStartRef.current;
      }) || null
    );
  }, [notifications, directPopupShownIds, isAuthenticated, userProfile?.id, isLoginOpen]);

  const handleDismissDirectAlert = React.useCallback(() => {
    if (!latestUnreadDirectNotification || !userProfile?.id) return;
    setDirectPopupShownIds(markDirectPopupShown(userProfile.id, latestUnreadDirectNotification.id));
  }, [latestUnreadDirectNotification, userProfile?.id]);

  // Clear notifications from view when user is not logged in; reload when logged in
  React.useEffect(() => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
      setNotifications([]);
      setDirectPopupShownIds([]);
    } else {
      directSessionStartRef.current = Date.now();
      setNotifications(loadNotifications());
      setDirectPopupShownIds(loadDirectPopupShownIds(userProfile.id));
    }
    import("./utils/nativePushService")
      .then(({ syncFcmTokenUser }) => syncFcmTokenUser(isAuthenticated && userProfile?.id && userProfile.id !== "guest" ? userProfile.id : null))
      .catch(() => {});
    import("./utils/webPushService")
      .then(({ syncWebPushSubscription }) => syncWebPushSubscription(isAuthenticated && userProfile?.id && userProfile.id !== "guest" ? userProfile.id : null))
      .catch(() => {});
  }, [isAuthenticated, userProfile?.id]);

  // Ref allows the once-on-boot FCM listener to call the latest destination handler without TDZ or re-subscribing
  const handleNotificationDestinationRef = React.useRef<(target?: string | null) => void>(() => {
    setActiveTab("notifications");
  });

  // Register Android FCM background push notifications once on native boot (deferred past first paint to avoid TalkBack/WebView ANR)
  React.useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    const pushInitTimer = setTimeout(() => {
      if (cancelled) return;
      import("./utils/nativePushService")
        .then(({ initNativePushNotifications }) =>
          initNativePushNotifications({
            userId: isAuthenticated && userProfile?.id && userProfile.id !== "guest" ? userProfile.id : null,
            onForegroundNotification: () => {
              syncAllNotifications({ force: true }).catch(() => {});
            },
            onNotificationTap: (target?: string) => {
              if (target) {
                handleNotificationDestinationRef.current(target);
              } else {
                setActiveTab("notifications");
              }
            },
          })
        )
        .then((fn) => {
          if (cancelled) {
            fn?.();
          } else {
            cleanup = fn;
          }
        })
        .catch(() => {});
    }, 1400);
    return () => {
      cancelled = true;
      clearTimeout(pushInitTimer);
      cleanup?.();
    };
  }, []);

  // React to live notifications from student objection resolutions & broadcasts
  React.useEffect(() => {
    const handleNotificationsUpdate = () => {
      if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
        setNotifications([]);
        return;
      }
      setNotifications(loadNotifications());
    };
    window.addEventListener("disha_notifications_updated", handleNotificationsUpdate);
    window.addEventListener("storage", handleNotificationsUpdate);
    return () => {
      window.removeEventListener("disha_notifications_updated", handleNotificationsUpdate);
      window.removeEventListener("storage", handleNotificationsUpdate);
    };
  }, [isAuthenticated, userProfile?.id]);

  // Fetch active Supabase broadcast announcements and direct user notifications
  const syncAllNotifications = React.useCallback(async (options?: { force?: boolean }) => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
      return;
    }
    try {
      const [
        { fetchActiveBroadcasts, mergeBroadcastsIntoUserNotifications },
        { fetchUserDirectNotifications, mergeDirectNotificationsIntoUserNotifications }
      ] = await Promise.all([
        import("./utils/broadcastNotificationService"),
        import("./utils/directNotificationService")
      ]);

      const [cloudBroadcasts, directNotifs] = await Promise.all([
        fetchActiveBroadcasts(options?.force ? { force: true } : undefined),
        userProfile?.id ? fetchUserDirectNotifications(userProfile.id) : Promise.resolve([])
      ]);

      setNotifications((prev) => {
        let current = prev;
        let changed = false;

        if (Array.isArray(cloudBroadcasts)) {
          const res = mergeBroadcastsIntoUserNotifications(
            current,
            cloudBroadcasts,
            userProfile?.targetExam,
            userProfile?.createdAt,
            { pruneInactive: true }
          );
          if (res.newCount > 0 || res.changed || res.updatedNotifications.length !== current.length) {
            current = res.updatedNotifications;
            changed = true;
          }
        }

        if (directNotifs && directNotifs.length > 0) {
          const res = mergeDirectNotificationsIntoUserNotifications(current, directNotifs);
          if (res.newCount > 0 || res.changed || res.updatedNotifications.length !== current.length) {
            current = res.updatedNotifications;
            changed = true;
          }
        }

        if (changed) {
          saveNotifications(current);
          return current;
        }
        return prev;
      });
    } catch (err) {
      console.warn("[App] Notification sync note:", err);
    }
  }, [isAuthenticated, userProfile?.id, userProfile?.targetExam, userProfile?.createdAt]);

  // Initial sync & Real-Time Supabase broadcast & direct notification listeners
  React.useEffect(() => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
      return;
    }
    syncAllNotifications();

    let cancelled = false;
    let unsubscribeBroadcast: (() => void) | undefined;
    let unsubscribeDirect: (() => void) | undefined;

    (async () => {
      try {
        const { subscribeToBroadcastAnnouncements, mergeBroadcastsIntoUserNotifications } = await import("./utils/broadcastNotificationService");
        if (cancelled) return;
        const unsub = subscribeToBroadcastAnnouncements(
          (newBroadcast) => {
            setNotifications((prev) => {
              const { updatedNotifications, newCount } = mergeBroadcastsIntoUserNotifications(
                prev,
                [newBroadcast],
                userProfile?.targetExam,
                userProfile?.createdAt
              );
              if (newCount > 0) {
                saveNotifications(updatedNotifications);
                import("./utils/webPushService").then(({ triggerLocalNotification }) => {
                  triggerLocalNotification({
                    title: newBroadcast.title || newBroadcast.hindiTitle,
                    body: newBroadcast.message || newBroadcast.hindiMessage,
                    url: newBroadcast.actionUrl || "/",
                    tag: newBroadcast.id,
                  }).catch(() => {});
                });
                return updatedNotifications;
              }
              return prev;
            });
          },
          (deletedId) => {
            setNotifications((prev) => {
              const filtered = prev.filter((n) => n.id !== deletedId);
              if (filtered.length !== prev.length) {
                saveNotifications(filtered);
                return filtered;
              }
              return prev;
            });
          }
        );
        if (cancelled) {
          unsub();
        } else {
          unsubscribeBroadcast = unsub;
        }
      } catch (err) {
        console.warn("[App] Realtime broadcast setup error:", err);
      }

      // Direct notifications listener for this specific user
      if (!cancelled && userProfile?.id) {
        try {
          const { subscribeToUserDirectNotifications, mergeDirectNotificationsIntoUserNotifications } = await import("./utils/directNotificationService");
          if (cancelled) return;
          const unsubDirect = subscribeToUserDirectNotifications(userProfile.id, (newDirectNotif) => {
            setNotifications((prev) => {
              const { updatedNotifications, newCount } = mergeDirectNotificationsIntoUserNotifications(prev, [newDirectNotif]);
              if (newCount > 0) {
                saveNotifications(updatedNotifications);
                import("./utils/webPushService").then(({ triggerLocalNotification }) => {
                  triggerLocalNotification({
                    title: newDirectNotif.title,
                    body: newDirectNotif.message,
                    url: newDirectNotif.actionData?.url || "/",
                    tag: newDirectNotif.id,
                  }).catch(() => {});
                });
                return updatedNotifications;
              }
              return prev;
            });
          });
          if (cancelled) {
            unsubDirect();
          } else {
            unsubscribeDirect = unsubDirect;
          }
        } catch (err) {
          console.warn("[App] Realtime direct notif setup error:", err);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribeBroadcast) unsubscribeBroadcast();
      if (unsubscribeDirect) unsubscribeDirect();
    };
  }, [isAuthenticated, syncAllNotifications, userProfile?.id, userProfile?.targetExam]);

  // Global Cloud Config Sync (AdMob + Free/Premium Plans + Feature Rules) & Live Realtime Listener
  // Runs for BOTH authenticated students and Guest mode so admin AdMob Pause & config changes apply everywhere
  React.useEffect(() => {
    let isCancelled = false;
    let settingsChannel: any = null;
    let removeListener: (() => void) | null = null;

    // Defer heavy AdMob native SDK init + cloud sync briefly past initial render & Guest transition to prevent cold-start ANR on low-end / TalkBack devices
    const startupSyncTimer = setTimeout(() => {
      if (isCancelled) return;

      (async () => {
        // Google AdMob cloud config sync FIRST, then SDK initialization (prevents paused ads flashing at boot)
        try {
          const { initializeAdMob, fetchAdMobConfigFromCloud } = await import("./utils/admobService");
          await fetchAdMobConfigFromCloud();
          const isPro = isAdFreeEntitled(userProfile);
          await initializeAdMob(isPro);
        } catch (err) {
          console.warn("[App] AdMob background init error:", err);
        } finally {
          if (!isCancelled) {
            setIsAdMobConfigReady(true);
          }
        }

        // Sync Admin-controlled Free Plan, Premium Plans & Feature Access Rules from Supabase Cloud
        // Note: syncEntitlementSnapshotFromServer already returns free_plan_config so we avoid double-fetching it at boot.
        try {
          await Promise.all([
            syncEntitlementSnapshotFromServer().catch(() => {}),
            fetchSubscriptionPlans().catch(() => {}),
            fetchFeatureRulesFromCloud().catch(() => {}),
            fetchPremiumConfigFromCloud().catch(() => {}),
            fetchMonetizationConfigFromCloud().catch(() => {}),
          ]);
        } catch (err) {
          console.warn("[App] Cloud feature rules sync note:", err);
        }
      })();

      // Zero-Realtime design (50k MAU): public config updates propagate via R2 config.json
      // (s-maxage=300) + client TTL caches instead of holding 1 persistent WebSocket per student
      // against Supabase Free's 200 concurrent Realtime connection cap.
      removeListener = () => {};
    }, 900);

    return () => {
      isCancelled = true;
      clearTimeout(startupSyncTimer);
      if (removeListener) removeListener();
    };
  }, [userProfile?.id, userProfile?.isPremium]);

  // Re-sync notifications whenever user opens the Notifications tab. Direct
  // notifications are marked read ONLY on card tap/Acknowledge (NotificationsPage
  // handleMarkAsRead + alert modal), never merely for opening the list — so the
  // admin "Seen" state always means the student actually tapped the card.
  React.useEffect(() => {
    if (activeTab === "notifications") {
      syncAllNotifications({ force: true });
    }
  }, [activeTab, syncAllNotifications]);

  // Allow mobile Pull-to-Refresh on HomeTab to force-refresh broadcasts & notifications.
  React.useEffect(() => {
    const onRefreshRequested = () => {
      syncAllNotifications({ force: true });
    };
    window.addEventListener("disha_broadcast_refresh_requested", onRefreshRequested);
    return () => window.removeEventListener("disha_broadcast_refresh_requested", onRefreshRequested);
  }, [syncAllNotifications]);

  // Periodic background heartbeat (2m fallback when Realtime is unavailable; skips when hidden)
  React.useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      syncAllNotifications();
      if (typeof navigator === "undefined" || navigator.onLine !== false) {
        import("./utils/admobService")
          .then(({ fetchAdMobConfigFromCloud }) => fetchAdMobConfigFromCloud().catch(() => {}))
          .catch(() => {});
        import("./services/payment/entitlementEngine")
          .then(({ refreshUserEntitlements }) => refreshUserEntitlements().catch(() => {}))
          .catch(() => {});
      }
    }, 10 * 60_000);
    return () => clearInterval(timer);
  }, [syncAllNotifications]);

  // Re-sync on app foreground / focus resume (15s cooldown to prevent focus+visibilitychange double-fire lag).
  // App Open Ad only fires on true background->foreground visibility resume, never on native dialog window.focus returns.
  const lastForegroundSyncRef = React.useRef<number>(0);
  const wasBackgroundedRef = React.useRef<boolean>(false);
  const coldStartAppOpenAttemptedRef = React.useRef<boolean>(false);
  const appOpenBlockedRef = React.useRef<boolean>(false);
  React.useEffect(() => {
    const handleForeground = async (event?: Event) => {
      if (document.visibilityState === "hidden") {
        wasBackgroundedRef.current = true;
        return;
      }
      if (document.visibilityState === "visible") {
        const isResumeFromBackground =
          event?.type === "visibilitychange" && wasBackgroundedRef.current;
        if (event?.type === "visibilitychange") {
          wasBackgroundedRef.current = false;
        }
        const now = Date.now();
        if (now - lastForegroundSyncRef.current < 5 * 60_000) return;
        lastForegroundSyncRef.current = now;
        syncAllNotifications();
        import("./services/payment/entitlementEngine")
          .then(({ refreshUserEntitlements }) => refreshUserEntitlements().catch(() => {}))
          .catch(() => {});
        const isPro = Boolean(premium.isPremium);
        const hasSessionAccess =
          Boolean(userProfile && isProfileAuthenticated(userProfile)) ||
          userProfile?.id === "guest" ||
          safeGetLocalStorageItem("disha_guest_mode_active") === "true";
        if (isResumeFromBackground && isAuthReady && hasSessionAccess && !appOpenBlockedRef.current) {
          try {
            const { fetchAdMobConfigFromCloud, showAppOpenAd } = await import("./utils/admobService");
            await fetchAdMobConfigFromCloud().catch(() => {});
            setIsAdMobConfigReady(true);
            await showAppOpenAd(isPro, { trigger: "resume", isBlockedContext: appOpenBlockedRef.current }).catch(() => {});
          } catch {}
        }
      }
    };
    document.addEventListener("visibilitychange", handleForeground);
    window.addEventListener("focus", handleForeground);
    return () => {
      document.removeEventListener("visibilitychange", handleForeground);
      window.removeEventListener("focus", handleForeground);
    };
  }, [syncAllNotifications, premium.isPremium, isAuthReady, userProfile, isLoginOpen]);

  // Google AdMob App Open Ad on Cold Start (only after cloud AdMob config + login/guest access are ready, once per launch)
  React.useEffect(() => {
    const hasSessionAccess =
      Boolean(userProfile && isProfileAuthenticated(userProfile)) ||
      userProfile?.id === "guest" ||
      safeGetLocalStorageItem("disha_guest_mode_active") === "true";
    if (
      coldStartAppOpenAttemptedRef.current ||
      !isAuthReady ||
      !isAdMobConfigReady ||
      !hasSessionAccess ||
      isLoginOpen
    ) {
      return;
    }

    const timer = setTimeout(() => {
      if (coldStartAppOpenAttemptedRef.current) return;
      coldStartAppOpenAttemptedRef.current = true;
      if (appOpenBlockedRef.current) return;
      const isPro = Boolean(premium.isPremium);
      import("./utils/admobService").then(async ({ recordAppLaunch, fetchAdMobConfigFromCloud, showAppOpenAd }) => {
        recordAppLaunch();
        await fetchAdMobConfigFromCloud().catch(() => {});
        await showAppOpenAd(isPro, { trigger: "cold_start", isBlockedContext: appOpenBlockedRef.current }).catch(() => {});
      });
    }, 3000);
    return () => clearTimeout(timer);
  }, [premium.isPremium, isAuthReady, isAdMobConfigReady, userProfile, isLoginOpen]);

  // Real-Time Online Presence Tracking via Supabase + Last App Open timestamp
  React.useEffect(() => {
    let cleanup: (() => void) | undefined;
    const pingLastActive = () => {
      if (!isAuthenticated || !userProfile?.id) return;
      import("./utils/supabaseSyncService")
        .then(({ recordUserLastActive }) => recordUserLastActive(userProfile.id))
        .catch(() => {});
    };

    pingLastActive();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        pingLastActive();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    (async () => {
      try {
        const { initStudentPresence } = await import("./utils/presenceService");
        cleanup = initStudentPresence({
          page: activeTab,
          isLoggedIn: isAuthenticated,
          targetExam: userProfile?.targetExam,
          userName: userProfile?.name,
        });
      } catch (err) {
        console.warn("[App] Presence init note:", err);
      }
    })();
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (cleanup) cleanup();
    };
  }, [isAuthenticated, userProfile?.id, userProfile?.targetExam, userProfile?.name]);

  // Update presence active page on tab change
  React.useEffect(() => {
    import("./utils/presenceService")
      .then(({ updateStudentPresencePage }) => {
        updateStudentPresencePage(activeTab);
      })
      .catch(() => {});
  }, [activeTab]);

  // Background district detection for regional Rajasthan analytics (deferred past cold start)
  React.useEffect(() => {
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      try {
        detectAndCacheDistrict();
      } catch {}
    };
    if (typeof idleWin.requestIdleCallback === "function") {
      idleId = idleWin.requestIdleCallback(run, { timeout: 3000 });
    } else {
      timerId = setTimeout(run, 2000);
    }
    return () => {
      if (idleId !== null && typeof idleWin.cancelIdleCallback === "function") {
        idleWin.cancelIdleCallback(idleId);
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, []);

  // Sync URL with Tab, Subject, Chapter, Topic and Session changes
  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    // Keep /question/:id clean permalink intact while viewing a question landing page
    if (seoLandingQuestion && /^\/question\/[^/]+\/?$/i.test(window.location.pathname)) {
      return;
    }

    // Preserve OAuth callback parameters (?code= / #access_token=) until Supabase finishes session exchange
    if (
      window.location.search.includes('code=') ||
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('error_description=') ||
      window.location.hash.includes('error_description=')
    ) {
      return;
    }

    const targetPath = buildCanonicalPath(
      activeTab,
      selectedArticleSlug,
      selectedSubjectId,
      selectedChapterId,
      selectedTopicId,
      selectedCoachingId,
      selectedExamId,
      selectedSeriesId,
      Boolean(activeSession)
    );

    const currentPath = window.location.pathname + window.location.search;

    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    if (isPopStateRef.current) {
      // Transition was caused by browser popstate (back/forward button)
      isPopStateRef.current = false;
      return;
    }

    if (currentPath !== targetPath) {
      window.history.pushState(
        {
          tab: activeTab,
          slug: selectedArticleSlug,
          subjectId: selectedSubjectId,
          chapterId: selectedChapterId,
          topicId: selectedTopicId,
          coachingId: selectedCoachingId,
          examId: selectedExamId,
          seriesId: selectedSeriesId,
          hasSession: Boolean(activeSession),
        },
        '',
        targetPath
      );
    }
  }, [activeTab, selectedArticleSlug, selectedSubjectId, selectedChapterId, selectedTopicId, selectedCoachingId, selectedExamId, selectedSeriesId, activeSession]);

  // First-time app open notification permission request
  React.useEffect(() => {
    try {
      const prompted = safeGetLocalStorageItem("disha2020_notification_prompted") || safeGetLocalStorageItem("quizpro_notification_prompted");
      if (!prompted && typeof window !== "undefined" && "Notification" in window) {
        safeSetLocalStorageItem("disha2020_notification_prompted", "true");
        const timer = setTimeout(async () => {
          try {
            if (Notification.permission === "default") {
              const perm = await Notification.requestPermission();
              if (perm === "granted") {
                new Notification("Disha PYQ — Welcome!", {
                  body: "You will now receive important exam updates, daily study reminders, and live test alerts.",
                  icon: "/pwa-192x192.png"
                });
              }
            }
          } catch (e) {
            console.warn("Notification permission request error:", e);
          }
        }, 2500);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, []);

  // Offline-first local notifications persistence
  React.useEffect(() => {
    // Loaded from loadNotifications(), synced locally via saveNotifications()
  }, []);

  const handleUpdateProgress = (
    questionId: string,
    isCorrect: boolean,
    selectedOption: number
  ) => {
    const today = getTodayDateString();
    const nowIso = new Date().toISOString();
    let updatedItem: QuestionProgress | null = null;
    let computedRev: ReturnType<typeof calculateNextProgress> | null = null;

    updateProgress((prev) => {
      const prevExisting = (prev[questionId] || {}) as Partial<QuestionProgress>;
      const nextRev = calculateNextProgress(prevExisting as QuestionProgress, isCorrect, selectedOption, today);
      computedRev = nextRev;
      const nextItem: QuestionProgress = {
        ...prevExisting,
        ...nextRev,
        status: isCorrect ? 'correct' : 'wrong',
        lastAnsweredAt: today,
        timesAttempted: (prevExisting.timesAttempted || 0) + 1,
        lastSelectedOption: selectedOption,
        updatedAt: nowIso,
      } as QuestionProgress;
      updatedItem = nextItem;
      return {
        ...prev,
        [questionId]: nextItem,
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
    if (updatedItem) {
      bufferProgressUpdate(questionId, updatedItem, { userProfile });
    }
    if (updatedHistory && updatedHistory[today]) {
      bufferHistoryUpdate(today, updatedHistory[today], { userProfile });
    }

    if (computedRev) {
      const revSnapshot: ReturnType<typeof calculateNextProgress> = computedRev;
      import("./utils/localDatabaseEngine").then(({ saveLocalRevisionRecord }) => {
        const uid = userProfile?.id || "guest";
        saveLocalRevisionRecord({
          recordId: `${uid}_${questionId}`,
          questionId,
          userId: uid,
          stage: revSnapshot.stage,
          nextReviewAt: revSnapshot.nextReviewAt,
          lastAnsweredAt: today,
          wrongCount: revSnapshot.wrongCount,
          status: isCorrect ? "correct" : "wrong",
          updatedAt: Date.now(),
          syncStatus: "pending",
        }).catch(() => {});
      }).catch(() => {});
    }
  };

  const handleToggleBookmark = (questionId: string, tag?: BookmarkReasonTag | null) => {
    const nowIso = new Date().toISOString();
    let blockedByLimit = false;
    let updatedItem: QuestionProgress | null = null;
    let resolvedNextBookmarked = false;
    let resolvedNextTag: BookmarkReasonTag | undefined = undefined;
    let limitMessage = "मुफ़्त बुकमार्क सीमा समाप्त। असीमित बुकमार्क हेतु VIP पास लें।";

    updateProgress((prev) => {
      const prevExisting = (prev[questionId] || {}) as Partial<QuestionProgress>;
      const nextBookmarked = tag !== undefined ? true : !prevExisting.bookmarked;

      // Enforce Free Plan Bookmarks permission & bookmarksMax ONLY when adding a NEW bookmark
      // Removing existing bookmarks is always allowed; existing bookmarks are preserved when cap lowers.
      if (nextBookmarked && !prevExisting.bookmarked) {
        const currentBookmarkCount = Object.values(prev).filter((p) => Boolean(p?.bookmarked)).length;
        const access = canAccess("bookmarks", userProfile, { currentBookmarkCount });
        if (!access.allowed) {
          blockedByLimit = true;
          if (access.message) limitMessage = access.message;
          return prev;
        }
      }

      const nextTag =
        tag === null
          ? undefined
          : tag !== undefined
          ? tag
          : nextBookmarked
          ? prevExisting.bookmarkTag
          : undefined;

      const nextItem: QuestionProgress = {
        ...prevExisting,
        bookmarked: nextBookmarked,
        bookmarkTag: nextTag,
        updatedAt: nowIso,
      } as QuestionProgress;
      updatedItem = nextItem;
      resolvedNextBookmarked = nextBookmarked;
      resolvedNextTag = nextTag;

      return {
        ...prev,
        [questionId]: nextItem,
      };
    });

    if (blockedByLimit) {
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: {
            trigger: "bookmarks",
            message: limitMessage,
          },
        })
      );
      return;
    }

    if (updatedItem) {
      bufferProgressUpdate(questionId, updatedItem, { userProfile });
    }

    import("./utils/localDatabaseEngine").then(({ setLocalBookmark }) => {
      const uid = userProfile?.id || "guest";
      setLocalBookmark(questionId, resolvedNextBookmarked, uid, resolvedNextTag).catch(() => {});
    }).catch(() => {});
  };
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
  const [viewCount, setViewCount] = React.useState<number>(1240);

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
    const hasSessionAccess =
      Boolean(userProfile && isProfileAuthenticated(userProfile)) ||
      userProfile?.id === 'guest' ||
      safeGetLocalStorageItem('disha_guest_mode_active') === 'true';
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
    userProfile,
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

  // Check for direct battle invite link (?battle=CODE or ?room=CODE)
  React.useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const urlParams = new URLSearchParams(window.location.search);
        let battleCode = urlParams.get("battle") || urlParams.get("room") || urlParams.get("quiz");

        if (!battleCode && window.location.hash) {
          const hashMatch = window.location.hash.match(/(?:battle|room)=([A-Za-z0-9]{4,8})/i);
          if (hashMatch) {
            battleCode = hashMatch[1];
          }
        }

        if (battleCode && battleCode.trim().length >= 4) {
          const cleanCode = battleCode.trim().toUpperCase();
          setBattleInitialRoomCode(cleanCode);
          setIsLiveBattleOpen(true);
        }
      }
    } catch (e) {
      console.error("[Battle Link] Error parsing URL query params:", e);
    }
  }, []);
  React.useEffect(() => {
    const handleOpenAITutor = (e: any) => {
      if (e?.detail?.question) {
        setAiTutorContextQuestion(e.detail.question);
      }
      setIsAITutorOpen(true);
    };

    window.addEventListener("disha2020_open_ai_tutor", handleOpenAITutor);
    window.addEventListener("quizpro_open_ai_tutor", handleOpenAITutor);

    return () => {
      window.removeEventListener("disha2020_open_ai_tutor", handleOpenAITutor);
      window.removeEventListener("quizpro_open_ai_tutor", handleOpenAITutor);
    };
  }, []);

  // Global event listener to sync tier upgrades and VIP subscriptions
  React.useEffect(() => {
    // Loop guards (2026-12-16 flood fix): subscription events can be
    // self-triggered (profile upsert -> realtime -> refresh -> event).
    // Coalesce bursts, enforce a cooldown, and never mint a new profile
    // object when the remote data is unchanged — a fresh object identity
    // re-runs the [userProfile] sync effect and closes the cycle.
    let subscriptionSyncInFlight = false;
    let subscriptionSyncPending = false;
    let lastSubscriptionSyncAt = 0;

    const handleTierUpdated = () => setUserProfile(loadUserProfile());

    const handleOpenPremium = (e: any) => {
      if (!isVipProgramEnabled()) {
        showAppToast(
          e?.detail?.message || "यह सुविधा वर्तमान में उपलब्ध नहीं है।",
          "info",
          e?.detail?.title || "Notice"
        );
        return;
      }
      setPremiumFeatureTrigger(e?.detail?.trigger || "general");
      setIsPremiumModalOpen(true);
    };

    const handleMonetizationSync = () => {
      const enabled = isVipProgramEnabled();
      setVipProgramOn(enabled);
      if (!enabled) {
        setIsPremiumModalOpen(false);
      }
    };

    const handleSubscriptionUpdated = async () => {
      if (subscriptionSyncInFlight) {
        subscriptionSyncPending = true;
        return;
      }
      if (Date.now() - lastSubscriptionSyncAt < 3000) return;
      subscriptionSyncInFlight = true;
      try {
        do {
          subscriptionSyncPending = false;
          lastSubscriptionSyncAt = Date.now();
          await premium.refresh().catch(() => {});
          await syncEntitlementSnapshotFromServer().catch(() => {});
          if (userProfile?.id) {
            try {
              const { fetchUserProfileFromSupabase } = await import("./utils/supabaseSyncService");
              const remote = await fetchUserProfileFromSupabase(userProfile.id);
              if (remote) {
                const isUnchangedValue = (key: string, a: any, b: any) => {
                  if (key === "premiumUntil") {
                    const na = a ? String(a) : null;
                    const nb = b ? String(b) : null;
                    if (!na && !nb) return true;
                    if (!na || !nb) return false;
                    const ta = Date.parse(na);
                    const tb = Date.parse(nb);
                    return Number.isFinite(ta) && Number.isFinite(tb) ? ta === tb : na === nb;
                  }
                  if (a && b && typeof a === "object" && typeof b === "object") {
                    return JSON.stringify(a) === JSON.stringify(b);
                  }
                  return a === b;
                };
                let mergedChanged = false;
                setUserProfile((prev: any) => {
                  if (!prev) {
                    mergedChanged = true;
                    return remote;
                  }
                  const unchanged = Object.keys(remote).every(
                    (key) => key === "updatedAt" || isUnchangedValue(key, prev[key], remote[key])
                  );
                  if (unchanged) return prev;
                  mergedChanged = true;
                  return { ...prev, ...remote };
                });
                if (mergedChanged) {
                  saveUserProfile(remote);
                }
              }
            } catch {}
          } else {
            setUserProfile(loadUserProfile());
          }
        } while (subscriptionSyncPending);
      } finally {
        subscriptionSyncInFlight = false;
      }
    };

    const handleOpenAiNotes = () => {
      React.startTransition(() => setActiveTab('ai_notes'));
    };

    const handleOpenLogin = () => {
      setLoginInitialMode('signin');
      setIsLoginOpen(true);
    };

    window.addEventListener('disha2020-user-tier-updated', handleTierUpdated);
    window.addEventListener('quizpro-user-tier-updated', handleTierUpdated);
    window.addEventListener('disha_open_premium_modal', handleOpenPremium);
    window.addEventListener('open_premium_modal', handleOpenPremium);
    window.addEventListener('open_ai_notes_tab', handleOpenAiNotes);
    window.addEventListener('open_login_modal', handleOpenLogin);
    window.addEventListener('disha_subscription_updated', handleSubscriptionUpdated);
    window.addEventListener('disha_monetization_updated', handleMonetizationSync);

    const cleanupRealtime = setupFeatureAccessRealtimeSubscription();

    return () => {
      window.removeEventListener('disha2020-user-tier-updated', handleTierUpdated);
      window.removeEventListener('quizpro-user-tier-updated', handleTierUpdated);
      window.removeEventListener('disha_open_premium_modal', handleOpenPremium);
      window.removeEventListener('open_premium_modal', handleOpenPremium);
      window.removeEventListener('open_ai_notes_tab', handleOpenAiNotes);
      window.removeEventListener('open_login_modal', handleOpenLogin);
      window.removeEventListener('disha_subscription_updated', handleSubscriptionUpdated);
      window.removeEventListener('disha_monetization_updated', handleMonetizationSync);
      if (typeof cleanupRealtime === 'function') cleanupRealtime();
    };
  }, [userProfile?.id]);

  // Check for return from Cashfree official hosted payment page or pending local order
  // (?order_id=... for one-time orders, ?subscription_id=... for AutoPay)
  // Wait for isAuthReady so Supabase JWT is restored before Edge Function verification runs.
  React.useEffect(() => {
    if (!isAuthReady) return;
    try {
      if (typeof window === "undefined") return;
      const urlParams = new URLSearchParams(window.location.search);
      const returnedOrderId = urlParams.get("order_id");
      const returnedSubscriptionId = urlParams.get("subscription_id");
      if (returnedOrderId || returnedSubscriptionId) {
        import("./services/payment/cashfreeService").then(
          async ({ verifyCashfreeOrder, verifyCashfreeSubscription, clearPendingOrder }) => {
            const res = returnedSubscriptionId
              ? await verifyCashfreeSubscription(returnedSubscriptionId)
              : await verifyCashfreeOrder(returnedOrderId || "");
            if (res.success || res.isPremium) {
              clearPendingOrder();
              await premium.refresh().catch(() => {});
              await syncEntitlementSnapshotFromServer().catch(() => {});
              addToast('success', 'VIP पास सक्रिय!', 'बधाई हो! आपका Disha VIP पास आधिकारिक रूप से सक्रिय हो गया है!');
            }
            const deepLinkParams: string[] = [];
            if (returnedOrderId) deepLinkParams.push(`order_id=${encodeURIComponent(returnedOrderId)}`);
            if (returnedSubscriptionId) deepLinkParams.push(`subscription_id=${encodeURIComponent(returnedSubscriptionId)}`);
            const isFromNativeApp = urlParams.get("platform") === "app";
            // Only redirect back to native app if the checkout was initiated from the native app
            if (isFromNativeApp && window.location.hostname !== "localhost" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
              setTimeout(() => {
                try {
                  window.location.href = `disha2020://payment-callback?${deepLinkParams.join("&")}`;
                } catch (_) {}
              }, 1200);
            } else {
              // Clean payment params from browser URL without reloading
              const cleanUrl = new URL(window.location.href);
              cleanUrl.searchParams.delete("order_id");
              cleanUrl.searchParams.delete("subscription_id");
              cleanUrl.searchParams.delete("autopay");
              cleanUrl.searchParams.delete("platform");
              window.history.replaceState({}, document.title, cleanUrl.pathname + (cleanUrl.search ? cleanUrl.search : ""));
            }
          }
        );
      } else {
        // Check for any pending in-app order on startup
        import("./services/payment/cashfreeService").then(async ({ recoverPendingOrder }) => {
          const recovered = await recoverPendingOrder();
          if (recovered.success) {
            await premium.refresh().catch(() => {});
            await syncEntitlementSnapshotFromServer().catch(() => {});
            addToast('success', 'VIP पास सक्रिय!', 'आपका पिछला भुगतान सत्यापित हो गया और VIP पास सक्रिय कर दिया गया!');
          }
        }).catch(() => {});
      }
    } catch (e) {
      console.warn("[Cashfree Return] Error checking payment return params:", e);
    }
  }, [isAuthReady]);

  // Check pending order on app resume from background (e.g. returning from UPI app)
  // Also register appUrlOpen listener to handle disha2020://payment-callback deep links
  React.useEffect(() => {
    let stateSub: any = null;
    let urlSub: any = null;

    const cap = typeof window !== "undefined" ? (window as any)?.Capacitor : undefined;
    const canUseAppPlugin =
      Boolean(cap?.isNativePlatform?.()) &&
      (typeof cap?.isPluginAvailable !== "function" || Boolean(cap.isPluginAvailable("App")));
    if (!canUseAppPlugin) {
      return;
    }

    import("@capacitor/app").then(({ App: CapApp }) => {
      // 1. On App Resume
      CapApp.addListener("appStateChange", async (state) => {
        if (state.isActive) {
          const { recoverPendingOrder } = await import("./services/payment/cashfreeService");
          const recovered = await recoverPendingOrder();
          if (recovered.success) {
            await premium.refresh().catch(() => {});
            await syncEntitlementSnapshotFromServer().catch(() => {});
            addToast('success', 'VIP पास सक्रिय!', 'बधाई हो! आपका Disha VIP पास आधिकारिक रूप से सक्रिय हो गया है!');
          }
        }
      }).then((h) => { stateSub = h; }).catch(() => {});

      // 2. On App Deep Link (disha2020://payment-callback or disha2020://auth-callback)
      CapApp.addListener("appUrlOpen", async (event) => {
        try {
          if (!event?.url) return;
          const parsed = new URL(event.url);
          const orderId = parsed.searchParams.get("order_id");
          const subscriptionId = parsed.searchParams.get("subscription_id");

          if (orderId || subscriptionId) {
            try {
              const { Browser } = await import("@capacitor/browser");
              await Browser.close().catch(() => {});
            } catch {}

            const {
              verifyCashfreeOrder,
              verifyCashfreeSubscription,
              clearPendingOrder,
              shouldProcessPaymentCallback,
            } = await import("./services/payment/cashfreeService");
            const cbKey = `app_cb:${subscriptionId || orderId}`;
            if (!shouldProcessPaymentCallback(cbKey, 4000)) {
              return;
            }
            const res = subscriptionId
              ? await verifyCashfreeSubscription(subscriptionId)
              : await verifyCashfreeOrder(orderId || "");

            if (res.success || res.isPremium) {
              clearPendingOrder();
              await premium.refresh().catch(() => {});
              await syncEntitlementSnapshotFromServer().catch(() => {});
              addToast('success', 'VIP पास सक्रिय!', 'बधाई हो! आपका Disha VIP पास आधिकारिक रूप से सक्रिय हो गया है!');
            }
          }
        } catch (err) {
          console.warn("[App DeepLink] Error handling deep link payment callback:", err);
        }
      }).then((h) => { urlSub = h; }).catch(() => {});
    }).catch(() => {});

    return () => {
      if (stateSub && typeof stateSub.remove === "function") stateSub.remove();
      if (urlSub && typeof urlSub.remove === "function") urlSub.remove();
    };
  }, []);

  // Curriculum Admin Modal States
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

  const handleNotificationDestination = React.useCallback((rawTarget?: string | null) => {
    if (typeof rawTarget === 'string') {
      const battleCodeMatch = rawTarget.trim().match(/^live_battle:([A-Za-z0-9]{4,8})$/i);
      if (battleCodeMatch) {
        if (!isFeatureEnabled('live_battle')) {
          addToast('info', 'Feature Unavailable', 'Live Battle अभी उपलब्ध नहीं है।');
          return;
        }
        setBattleInitialRoomCode(battleCodeMatch[1].toUpperCase());
        setIsLiveBattleOpen(true);
        return;
      }
    }
    const external = typeof rawTarget === 'string' ? classifyExternalUrl(rawTarget) : null;
    if (external) {
      void openExternalUrl(external.url);
      return;
    }
    const spec = getNotificationDestination(rawTarget);
    if (!spec) {
      React.startTransition(() => setActiveTab('notifications'));
      return;
    }

    if (spec.featureKey && !isFeatureEnabled(spec.featureKey as any)) {
      addToast('info', 'Feature Unavailable', `${spec.label} अभी उपलब्ध नहीं है।`);
      React.startTransition(() => setActiveTab('home'));
      return;
    }

    if (spec.kind === 'tab' && spec.tab) {
      if (spec.tab === 'analyzer') {
        const access = canAccess('omr_scanner', userProfile);
        if (!access.allowed) {
          window.dispatchEvent(new CustomEvent('disha_open_premium_modal', { detail: { trigger: 'omr_scanner', message: access.message } }));
          return;
        }
        setIsExamAnalyzerOpen(true);
        return;
      }
      React.startTransition(() => setActiveTab(spec.tab!));
      return;
    }

    switch (spec.modal) {
      case 'full_exam':
        setIsFullExamOpen(true);
        break;
      case 'custom_test':
        setIsCustomTestOpen(true);
        break;
      case 'live_battle': {
        const access = canAccess('live_battle', userProfile);
        if (!access.allowed) {
          setPremiumFeatureTrigger('live_battle');
          setIsPremiumModalOpen(true);
          return;
        }
        setBattleInitialRoomCode('');
        setIsLiveBattleOpen(true);
        break;
      }
      case 'leaderboard':
        setIsLeaderboardOpen(true);
        break;
      case 'ai_tutor':
        setIsAITutorOpen(true);
        break;
      case 'search':
        setIsGlobalSearchOpen(true);
        break;
      case 'pdf_export': {
        const access = canAccess('pdf_export', userProfile);
        if (!access.allowed && !(userProfile && isUserAdmin(userProfile))) {
          setPremiumFeatureTrigger('pdf_export');
          setIsPremiumModalOpen(true);
          return;
        }
        setIsPDFOpen(true);
        break;
      }
      case 'settings':
        setIsSettingsOpen(true);
        break;
      case 'premium_modal':
        setPremiumFeatureTrigger('general');
        setIsPremiumModalOpen(true);
        break;
      default:
        React.startTransition(() => setActiveTab('home'));
    }
  }, [addToast, isFeatureEnabled, setActiveTab, setBattleInitialRoomCode, setIsAITutorOpen, setIsCustomTestOpen, setIsExamAnalyzerOpen, setIsFullExamOpen, setIsGlobalSearchOpen, setIsLeaderboardOpen, setIsLiveBattleOpen, setIsPDFOpen, setIsPremiumModalOpen, setIsSettingsOpen, setPremiumFeatureTrigger, userProfile]);

  React.useEffect(() => {
    handleNotificationDestinationRef.current = handleNotificationDestination;
  }, [handleNotificationDestination]);

  // Open modal overlay if Web Push SW navigated to /?open=<modalKey>
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const openParam = params.get('open');
    if (openParam && isValidNotificationModalTarget(openParam)) {
      params.delete('open');
      const nextQs = params.toString();
      const nextUrl = window.location.pathname + (nextQs ? `?${nextQs}` : '') + window.location.hash;
      window.history.replaceState({}, document.title, nextUrl);
      handleNotificationDestinationRef.current(openParam);
    }
  }, []);

  // Global Desktop Keyboard Shortcuts Listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl?.tagName === "INPUT" ||
        activeEl?.tagName === "TEXTAREA" ||
        (activeEl as HTMLElement)?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
      } else if (!isInput && (e.key === "?" || (e.shiftKey && e.key === "/"))) {
        e.preventDefault();
        setIsKeyboardShortcutsOpen((prev) => !prev);
      } else if (!isInput && e.altKey && e.key === "1") {
        e.preventDefault();
        setActiveTab("home");
      } else if (!isInput && e.altKey && e.key === "2") {
        e.preventDefault();
        setActiveTab("topics");
      } else if (!isInput && e.altKey && e.key === "3") {
        e.preventDefault();
        setActiveTab("live_tests");
      } else if (!isInput && e.altKey && e.key === "4") {
        e.preventDefault();
        setActiveTab("pyq_vault");
      } else if (!isInput && e.altKey && e.key === "5") {
        e.preventDefault();
        setActiveTab("wrong");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setActiveTab]);

  // Cross-Tab Synchronization Listener (BroadcastChannel + storage event fallback)
  React.useEffect(() => {
    return crossTabSync.subscribe((event) => {
      if (event.type === "THEME_CHANGED") {
        setSettings((prev) => {
          if (prev.darkMode !== event.darkMode) {
            return { ...prev, darkMode: event.darkMode };
          }
          return prev;
        });
      } else if (event.type === "AUTH_STATE_CHANGED") {
        const fresh = loadUserProfile();
        setUserProfile(fresh);
      }
    });
  }, []);

  // Detect URL query parameter for Sitelinks Searchbox (e.g. ?q=ras or ?search=geography)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const query = params.get('q') || params.get('search');
      if (query && query.trim()) {
        setGlobalSearchInitialQuery(query.trim());
        setIsGlobalSearchOpen(true);
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, []);

  // Detect URL query parameter for Live Quiz Battle (e.g. ?battle=849201 via WhatsApp invite)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const battleCode = params.get('battle');
      if (battleCode) {
        setBattleInitialRoomCode(battleCode.toUpperCase().trim());
        setIsLiveBattleOpen(true);
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, []);

  // Show Play Store download popup in web app when a test/practice session closes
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
  const handleCloseSession = React.useCallback(() => {
    maybeShowPlayStorePrompt();
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('session')) {
        url.searchParams.delete('session');
      }
      const cleanSearch = url.searchParams.toString();
      // Strip trailing topic slug so back navigation returns cleanly to chapter
      const cleanPath = url.pathname.replace(/\/topic_[^/?#]+|\/custom-topic-[^/?#]+/, '');
      const cleanUrl = cleanPath + (cleanSearch ? `?${cleanSearch}` : '');

      if (window.history.state?.dishaTestActive || window.history.state?.quizProTestActive) {
        // Pop the extra in-exam sentinel entry so no duplicate URL entry remains in history
        isPopStateRef.current = true;
        pendingSessionUrlCleanupRef.current = cleanUrl;
        setActiveSession(null);
        setSelectedTopicId(null);
        try {
          window.history.back();
        } catch {
          pendingSessionUrlCleanupRef.current = null;
          window.history.replaceState(
            { ...window.history.state, hasSession: false, topicId: null, dishaTestActive: false, quizProTestActive: false },
            '',
            cleanUrl
          );
        }
        return;
      }

      setActiveSession(null);
      setSelectedTopicId(null);
      window.history.replaceState(
        { ...window.history.state, hasSession: false, topicId: null, dishaTestActive: false, quizProTestActive: false },
        '',
        cleanUrl
      );
      return;
    }

    setActiveSession(null);
    setSelectedTopicId(null);
  }, [premium.isPremium, setActiveSession, setSelectedTopicId]);

  const closeSeoLandingQuestion = React.useCallback(() => {
    setSeoLandingQuestion(null);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/question/')) {
      window.history.replaceState({}, document.title, '/topics');
    }
  }, []);

  const isAnyModalOpen = Boolean(
    seoLandingQuestion ||
    isAITutorOpen || isStudentDrawerOpen || isLeaderboardOpen || isLoginOpen || isSettingsOpen || isPDFOpen ||
    isFullExamOpen || isCustomTestOpen || isExamAnalyzerOpen || activeTab === 'analyzer' ||
    isLiveBattleOpen || isPremiumModalOpen || isAddSubjectOpen || isAddChapterOpen ||
    isAddTopicOpen || isAddSubTopicOpen || isAddQuestionsOpen || isManageSyllabusOpen || isManageQuestionsOpen ||
    isManageCategoriesOpen ||
    isAIImportOpen || isHTMLImportOpen || isGlobalSearchOpen || isKeyboardShortcutsOpen
  );

  const modalHistoryPushedRef = React.useRef(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isAnyModalOpen) {
      if (!modalHistoryPushedRef.current) {
        modalHistoryPushedRef.current = true;
        try {
          window.history.pushState({ dishaModalOpen: true }, '', window.location.href);
        } catch (_) {}
      }
    } else {
      if (modalHistoryPushedRef.current) {
        modalHistoryPushedRef.current = false;
        if (window.history.state?.dishaModalOpen) {
          try {
            markIgnoreNextSentinelPop();
            window.history.back();
          } catch (_) {}
        }
      }
    }
  }, [isAnyModalOpen]);

  const popStateContextRef = React.useRef<any>(null);
  popStateContextRef.current = {
    activeTab,
    activeSession,
    seoLandingQuestion,
    isStudentDrawerOpen,
    isLeaderboardOpen,
    isAITutorOpen,
    isLoginOpen,
    isSettingsOpen,
    isPDFOpen,
    isFullExamOpen,
    isCustomTestOpen,
    isExamAnalyzerOpen,
    isLiveBattleOpen,
    isPremiumModalOpen,
    isAddSubjectOpen,
    isAddChapterOpen,
    isAddTopicOpen,
    isAddSubTopicOpen,
    isAddQuestionsOpen,
    isManageSyllabusOpen,
    isManageQuestionsOpen,
    isManageCategoriesOpen,
    isAIImportOpen,
    isHTMLImportOpen,
    isGlobalSearchOpen,
    isKeyboardShortcutsOpen,
  };

  // Handle Android Back button, browser Back button and gesture PopState navigation
  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = (event: PopStateEvent) => {
      // Programmatic sentinel cleanup (e.g., modal closed via UI 'X' or hardware back)
      if (consumeIgnoreNextSentinelPop()) {
        return;
      }

      // Deferred cleanup of MCQSessionModal's dishaTestActive sentinel
      if (pendingSessionUrlCleanupRef.current !== null) {
        const cleanUrl = pendingSessionUrlCleanupRef.current;
        pendingSessionUrlCleanupRef.current = null;
        window.history.replaceState(
          { ...window.history.state, hasSession: false, topicId: null, dishaTestActive: false, quizProTestActive: false },
          '',
          cleanUrl
        );
        return;
      }

      isPopStateRef.current = true;
      if (modalHistoryPushedRef.current && !window.history.state?.dishaModalOpen) {
        modalHistoryPushedRef.current = false;
      }

      const s = popStateContextRef.current;
      const path = window.location.pathname;
      const searchParams = new URLSearchParams(window.location.search);
      const hasSessionParam = searchParams.get('session') === '1';
      const wasSessionActive = Boolean(s.activeSession);

      // If MCQSessionModal is actively running with ?session=1 still in URL,
      // an in-session sentinel was popped; let MCQSessionModal's own popstate handler decide.
      if (s.activeSession && hasSessionParam) {
        return;
      }

      // 1. If URL no longer has session=1, clear activeSession immediately
      if (!hasSessionParam && s.activeSession) {
        setActiveSession(null);
        setSelectedTopicId(null);
        return;
      }

      // 2. If this is a sentinel state from MCQSessionModal (Back button protection)
      if (event.state && (event.state.dishaTestActive || event.state.quizProTestActive)) {
        return;
      }

      // 3. Close open global modal overlays first to prevent unwanted page navigation
      if (s.seoLandingQuestion) { closeSeoLandingQuestion(); return; }
      if (s.isFullExamOpen) {
        window.dispatchEvent(new CustomEvent('disha:sessionHardwareBack'));
        // Re-push modal sentinel in case FullExamModal opened exit confirmation and stayed mounted
        try {
          window.history.pushState({ dishaModalOpen: true }, '', window.location.href);
          modalHistoryPushedRef.current = true;
        } catch {}
        return;
      }
      if (s.isLiveBattleOpen) {
        window.dispatchEvent(new CustomEvent('disha:battleHardwareBack'));
        try {
          window.history.pushState({ dishaModalOpen: true }, '', window.location.href);
          modalHistoryPushedRef.current = true;
        } catch {}
        return;
      }
      if (s.isPremiumModalOpen) { setIsPremiumModalOpen(false); return; }
      if (s.isLoginOpen) { setIsLoginOpen(false); return; }
      if (s.isGlobalSearchOpen) { setIsGlobalSearchOpen(false); setGlobalSearchInitialQuery(''); return; }
      if (s.isAITutorOpen) { setIsAITutorOpen(false); setAiTutorContextQuestion(null); return; }
      if (s.isLeaderboardOpen) { setIsLeaderboardOpen(false); return; }
      if (s.isSettingsOpen) { setIsSettingsOpen(false); return; }
      if (s.isKeyboardShortcutsOpen) { setIsKeyboardShortcutsOpen(false); return; }
      if (s.isPDFOpen) { setIsPDFOpen(false); return; }
      if (s.isCustomTestOpen) { setIsCustomTestOpen(false); return; }
      if (s.isExamAnalyzerOpen || s.activeTab === 'analyzer') {
        setIsExamAnalyzerOpen(false);
        if (s.activeTab === 'analyzer') handleNavigateBackTab();
        return;
      }
      if (s.isAddSubjectOpen) { setIsAddSubjectOpen(false); return; }
      if (s.isAddChapterOpen) { setIsAddChapterOpen(false); return; }
      if (s.isAddTopicOpen) { setIsAddTopicOpen(false); return; }
      if (s.isAddSubTopicOpen) { setIsAddSubTopicOpen(false); return; }
      if (s.isAddQuestionsOpen) { setIsAddQuestionsOpen(false); setAddQuestionsSubTopicId(undefined); return; }
      if (s.isManageSyllabusOpen) { setIsManageSyllabusOpen(false); return; }
      if (s.isManageQuestionsOpen) { setIsManageQuestionsOpen(false); return; }
      if (s.isManageCategoriesOpen) { setIsManageCategoriesOpen(false); return; }
      if (s.isAIImportOpen) { setIsAIImportOpen(false); return; }
      if (s.isHTMLImportOpen) { setIsHTMLImportOpen(false); setHtmlImportSubTopicId(undefined); return; }

      // 4. Close component-local modals/subviews registered via useBackHandler
      if (hasActiveLocalBackHandler() && consumeTopLocalBackHandler()) {
        return;
      }

      if (s.isStudentDrawerOpen) { setIsStudentDrawerOpen(false); return; }

      // 5. Parse new URL after back/forward action using centralized resolver
      const parsed = resolvePathToNavigationState(path, searchParams);
      setActiveTab(parsed.tab);
      setSelectedArticleSlug(parsed.articleSlug);
      setSelectedSubjectId(parsed.subjectId);
      setSelectedChapterId(parsed.chapterId);
      // If user backed out of an active session, do not re-open the topic modal
      if (!wasSessionActive) {
        setSelectedTopicId(parsed.topicId);
      } else {
        setSelectedTopicId(null);
      }
      setSelectedCoachingId(parsed.coachingId);
      setSelectedExamId(parsed.examId);
      setSelectedSeriesId(parsed.seriesId);
      if (parsed.searchQuery) {
        setGlobalSearchInitialQuery(parsed.searchQuery);
        setIsGlobalSearchOpen(true);
      }
      const openModalParam = searchParams.get('open');
      if (openModalParam && isValidNotificationModalTarget(openModalParam)) {
        searchParams.delete('open');
        const nextQs = searchParams.toString();
        window.history.replaceState({}, document.title, path + (nextQs ? `?${nextQs}` : '') + window.location.hash);
        handleNotificationDestinationRef.current(openModalParam);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [closeSeoLandingQuestion, handleNavigateBackTab, setActiveSession, setActiveTab, setSelectedArticleSlug, setSelectedChapterId, setSelectedCoachingId, setSelectedExamId, setSelectedSeriesId, setSelectedSubjectId, setSelectedTopicId]);

  // Store updates (disha2020_store_updated / quizpro_store_updated) are handled centrally
  // by QuestionsContext using React.startTransition and skipBackgroundHydration.

  // Pre-warm primary student tab & MCQ session chunks during idle time for instant tab switching
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    const warmChunks = () => {
      if (cancelled) return;
      void import('./components/TopicsTab').catch(() => {});
      void import('./components/PYQVaultTab').catch(() => {});
      void import('./components/LiveTestsTab').catch(() => {});
      void import('./components/WrongTab').catch(() => {});
      void import('./components/AnalyticsTab').catch(() => {});
      void import('./components/ProfileTab').catch(() => {});
      void import('./components/MCQSessionModal').catch(() => {});
    };
    const ric = (window as any).requestIdleCallback;
    if (typeof ric === 'function') {
      const handle = ric(warmChunks, { timeout: 6000 });
      return () => {
        cancelled = true;
        (window as any).cancelIdleCallback?.(handle);
      };
    }
    const timer = window.setTimeout(warmChunks, 3500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Initialize DishaPYQ Local-First Engine (Migration + Strict 24h Sync Coordinator)
  React.useEffect(() => {
    Promise.all([
      import('./utils/localDatabaseEngine').then(({ migrateLegacyLocalStorageToIndexedDB }) => {
        migrateLegacyLocalStorageToIndexedDB(userProfile?.id || "guest").catch(() => {});
      }),
      import('./utils/syncCoordinator').then(({ syncCoordinator }) => {
        syncCoordinator.initializeSync().catch(() => {});
      }),
      import('./utils/questionBankCache').then(({ warmQuestionBankCache }) => {
        warmQuestionBankCache().catch(() => {});
      }),
    ]).catch(() => {});
  }, [userProfile?.id]);

  // Mobile/Android background-to-foreground lifecycle persistence guard + crash-recovery flush
  const latestLifecycleStateRef = React.useRef({
    progressStore,
    settings,
    updateProgress,
    userProfile,
  });
  latestLifecycleStateRef.current = { progressStore, settings, updateProgress, userProfile };

  React.useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const flushStateOnBackground = () => {
      try {
        const s = latestLifecycleStateRef.current;
        saveProgressToStorage(s.progressStore);
        saveSettingsToStorage(s.settings);
        if (hasPendingStudentWrites()) {
          flushStudentWriteBuffer({ trigger: 'background_hide', userProfile: s.userProfile }).catch(() => {});
        }
      } catch {}
    };

    const handleVisibilityChange = () => {
      const s = latestLifecycleStateRef.current;
      if (document.visibilityState === 'hidden') {
        flushStateOnBackground();
      } else if (document.visibilityState === 'visible') {
        try {
          const diskProgress = loadProgressFromStorage();
          s.updateProgress((prev) => {
            const { merged, changedCount } = mergeRealtimeProgressDelta(prev, diskProgress);
            return changedCount > 0 ? merged : prev;
          });
          rehydrateStudentWriteBuffer()
            .then(async () => {
              if (hasPendingStudentWrites()) {
                await flushStudentWriteBuffer({ trigger: 'app_resume', userProfile: latestLifecycleStateRef.current.userProfile });
              }
            })
            .catch(() => {});
        } catch {}
      }
    };

    // Attempt recovery flush once on mount if previous session left pending buffered data
    rehydrateStudentWriteBuffer()
      .then(async () => {
        if (hasPendingStudentWrites()) {
          flushStudentWriteBuffer({ trigger: 'app_resume', userProfile: latestLifecycleStateRef.current.userProfile }).catch(() => {});
        }
      })
      .catch(() => {});

    const pushPendingAdminData = () => {
      if (!isUserAdmin(latestLifecycleStateRef.current.userProfile)) return;
      import('./utils/supabaseSyncService')
        .then(async ({ getPendingCloudSyncCount, executeSupabaseBulkSync }) => {
          const pending = await getPendingCloudSyncCount();
          if (pending > 0) {
            const res = await executeSupabaseBulkSync();
            if (res?.updatedStore) {
              setQuestionsStore(res.updatedStore);
            }
          }
        })
        .catch(() => {});
    };

    const handleOnline = () => {
      rehydrateStudentWriteBuffer()
        .then(async () => {
          if (hasPendingStudentWrites()) {
            await flushStudentWriteBuffer({ trigger: 'online_resume', userProfile: latestLifecycleStateRef.current.userProfile });
          }
          pushPendingAdminData();
        })
        .catch(() => {});
    };

    const handleCloudSyncCompleted = (ev: Event) => {
      const updatedStore = (ev as CustomEvent)?.detail?.updatedStore;
      if (updatedStore) {
        setQuestionsStore(updatedStore);
      }
    };

    const handleImportCloudSynced = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const syncedIds = new Set<string>(Array.isArray(detail?.questionIds) ? detail.questionIds : []);
      if (syncedIds.size === 0) return;
      setQuestionsStore((prev) => {
        const cacheMap = new Map<string, Question>();
        (prev.cloudCacheQuestions || []).forEach((q) => q?.id && cacheMap.set(q.id, q));
        (prev.customQuestions || []).forEach((q) => {
          if (q?.id && syncedIds.has(q.id)) {
            cacheMap.set(q.id, { ...q, syncStatus: "synced" });
          }
        });
        const existing = cacheMap;
        syncedIds.forEach((id) => {
          const cur = existing.get(id);
          if (cur) existing.set(id, { ...cur, syncStatus: "synced" });
        });
        const nextStore: UserQuestionsStore = {
          ...prev,
          cloudCacheQuestions: Array.from(cacheMap.values()),
          customQuestions: (prev.customQuestions || []).filter((q) => !syncedIds.has(q.id)),
        };
        saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
        return nextStore;
      });
      addToast('success', 'Cloud Sync Complete', `${detail?.count || syncedIds.size} question(s) synced to Supabase!`);
    };

    const handleImportCloudFailed = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const errMsg = detail?.error || 'Saved locally; check admin login / internet and run Cloud Sync.';
      addToast('error', 'Cloud Sync Pending', errMsg);
    };

    const handleVideoNotesJobEvent = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail?.title) return;
      addToast(
        detail.type === 'error' ? 'error' : 'success',
        String(detail.title),
        String(detail.message || '')
      );
    };

    const startupSyncTimer =
      typeof navigator !== 'undefined' && navigator.onLine
        ? setTimeout(pushPendingAdminData, 4000)
        : null;

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushStateOnBackground);
    window.addEventListener('online', handleOnline);
    window.addEventListener('disha_cloud_sync_completed', handleCloudSyncCompleted);
    window.addEventListener('disha2020_import_cloud_synced', handleImportCloudSynced);
    window.addEventListener('disha2020_import_cloud_failed', handleImportCloudFailed);
    window.addEventListener('disha_video_notes_job_event', handleVideoNotesJobEvent);
    return () => {
      if (startupSyncTimer) clearTimeout(startupSyncTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushStateOnBackground);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('disha_cloud_sync_completed', handleCloudSyncCompleted);
      window.removeEventListener('disha2020_import_cloud_synced', handleImportCloudSynced);
      window.removeEventListener('disha2020_import_cloud_failed', handleImportCloudFailed);
      window.removeEventListener('disha_video_notes_job_event', handleVideoNotesJobEvent);
    };
  }, []);

  React.useEffect(() => {
    saveSettingsToStorage(settings);
  }, [settings]);

  React.useEffect(() => {
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    void syncNativeStatusBar(Boolean(settings.darkMode));
  }, [settings.darkMode]);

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

  // Idle background prefetcher for core application routes and heavy components
  React.useEffect(() => {
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const run = () => prefetchCoreRoutes();
    if (typeof idleWin.requestIdleCallback === "function") {
      idleId = idleWin.requestIdleCallback(run, { timeout: 3500 });
    } else {
      timerId = setTimeout(run, 2500);
    }
    return () => {
      if (idleId !== null && typeof idleWin.cancelIdleCallback === "function") {
        idleWin.cancelIdleCallback(idleId);
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, []);

  // 🛡️ GUARANTEED SPLASH SCREEN SAFETY TIMEOUT:
  // Never allow boot splash to hang indefinitely.
  // If local user or Guest session is already saved (without pending OAuth/payment return), unlock after a
  // 250ms minimum display; otherwise 1.2s max.
  React.useEffect(() => {
    const isLocalUserReady =
      Boolean(userProfile && isProfileAuthenticated(userProfile)) ||
      userProfile?.id === 'guest' ||
      safeGetLocalStorageItem('disha_guest_mode_active') === 'true';
    const hasPendingCallback =
      typeof window !== 'undefined' &&
      (window.location.search.includes('order_id=') ||
        window.location.search.includes('subscription_id=') ||
        window.location.search.includes('code=') ||
        window.location.hash.includes('access_token='));
    const delay = isLocalUserReady && !hasPendingCallback ? 250 : 1200;
    const safetyTimer = setTimeout(() => {
      setIsAuthReady(true);
    }, delay);

    return () => clearTimeout(safetyTimer);
  }, [userProfile]);

  // Supabase Auth & Session Lifecycle Listener
  React.useEffect(() => {
    let unsub = () => {};
    import('./lib/supabase').then(({ supabase, isSupabaseConfigured }) => {
      if (!isSupabaseConfigured()) {
        setIsAuthReady(true);
        return;
      }

      let lastProcessedSessionKey = '';
      const processSession = async (session: any, preserveLoginModal = false) => {
        setIsAuthReady(true);
        if (session?.user) {
          const u = session.user;
          const sessionKey = `${u.id}:${session.access_token ? session.access_token.slice(-16) : ''}`;
          if (sessionKey === lastProcessedSessionKey) {
            return;
          }
          lastProcessedSessionKey = sessionKey;

          const emailLower = (u.email || "").trim().toLowerCase();
          const [
            { isSuperAdmin, KNOWN_STAFF_ROLES, saveUserProfile: saveProfile, loadUserProfile: loadLocalProfile },
            { fetchUserProfileFromSupabase }
          ] = await Promise.all([
            import('./utils/userProfileStorage'),
            import('./utils/supabaseSyncService'),
          ]);

          // 1. Check if user is Super Admin or has JWT admin/staff metadata
          const isSuper = isSuperAdmin(emailLower) || isSuperAdmin(u.id);
          const localCached = loadLocalProfile();
          const sameUserCache = localCached?.id === u.id ? localCached : null;
          const jwtRole = typeof u.app_metadata?.role === "string" ? u.app_metadata.role : "";
          const cachedStaffRole =
            (sameUserCache?.staffRole && KNOWN_STAFF_ROLES.includes(sameUserCache.staffRole) ? sameUserCache.staffRole : "") ||
            (sameUserCache?.role && KNOWN_STAFF_ROLES.includes(sameUserCache.role) ? sameUserCache.role : "");
          const fastResolvedRole = isSuper
            ? "super_admin"
            : KNOWN_STAFF_ROLES.includes(jwtRole)
              ? jwtRole
              : cachedStaffRole || "student";
          const hasFastAdminRole = Boolean(
            isSuper ||
            fastResolvedRole === "admin" ||
            fastResolvedRole === "super_admin" ||
            KNOWN_STAFF_ROLES.includes(fastResolvedRole)
          );

          // Establish UI session immediately without blocking on remote profile fetch
          const localCachedStreak = sameUserCache ? (sameUserCache.streakDays ?? sameUserCache.streak ?? 0) : 0;
          const fastStreak = updateDailyAppStreak({
            userId: u.id,
            currentStreakDays: localCachedStreak,
            studyHistory: loadStudyHistoryFromStorage(),
          });
          const fastProfile: UserProfile = {
            id: u.id,
            name: (sameUserCache?.name && sameUserCache.name !== "Guest Aspirant" ? sameUserCache.name : "") || u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split("@")[0] || "Student",
            email: u.email || "",
            photoURL: sameUserCache?.photoURL || u.user_metadata?.avatar_url || u.user_metadata?.picture || "",
            role: fastResolvedRole as UserProfile["role"],
            ...(KNOWN_STAFF_ROLES.includes(fastResolvedRole) ? { staffRole: fastResolvedRole as UserProfile["staffRole"] } : {}),
            status: sameUserCache?.status || "active",
            isPremium: Boolean(sameUserCache?.isPremium),
            ...(sameUserCache?.premiumPlan ? { premiumPlan: sameUserCache.premiumPlan } : {}),
            ...(sameUserCache?.premiumUntil ? { premiumUntil: sameUserCache.premiumUntil } : {}),
            ...(sameUserCache?.blocked !== undefined ? { blocked: sameUserCache.blocked } : {}),
            ...(sameUserCache?.accountRestrictedUntil ? { accountRestrictedUntil: sameUserCache.accountRestrictedUntil } : {}),
            ...(sameUserCache?.restrictionReason ? { restrictionReason: sameUserCache.restrictionReason } : {}),
            ...(sameUserCache?.sessionRevokedAt ? { sessionRevokedAt: sameUserCache.sessionRevokedAt } : {}),
            ...(sameUserCache?.deletionStatus ? { deletionStatus: sameUserCache.deletionStatus } : {}),
            targetExam: sameUserCache?.targetExam,
            streakDays: fastStreak,
            streak: fastStreak,
            totalScore: sameUserCache?.totalScore,
            createdAt: u.created_at || new Date().toISOString(),
          };
          setUserProfile(fastProfile);
          setIsAuthenticated(true);
          saveProfile(fastProfile);
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("disha_profile_updated", { detail: fastProfile }));
          }
          setSentryUser(fastProfile.id);
          if (fastProfile.role === 'admin' || fastProfile.role === 'super_admin') {
            setPostHogAdminOptOut(true);
          } else {
            setPostHogAdminOptOut(false);
            identifyPostHogUser(fastProfile.id, { role: fastProfile.role });
          }
          if (!preserveLoginModal) {
            setIsLoginOpen(false);
          }

          const preferStudentView = safeGetSessionStorageItem("disha_admin_view_mode") === "student";
          // Never hijack an explicit deep link (e.g. /pyq-vault, /wrong):
          // auto-promotion to the admin tab only applies on the root/admin paths.
          const onRootOrAdminPath =
            typeof window === "undefined" ||
            window.location.pathname === "/" ||
            window.location.pathname === "/admin";
          if (hasFastAdminRole) {
            warmAdminChunks();
            if (!preferStudentView && onRootOrAdminPath) {
              setActiveTab("admin");
            }
          }

          // 2. Fetch remote profile from Supabase in background to merge persistent database role & fields
          let remoteProfile: any = null;
          try {
            remoteProfile = await fetchUserProfileFromSupabase(u.id);
          } catch (fetchErr) {
            console.warn("Could not fetch remote profile on session restore:", fetchErr);
          }

          if (remoteProfile && isUserAdmin(remoteProfile)) {
            verifiedAdminSessionRef.current = { userId: u.id, verifiedAt: Date.now() };
            warmAdminChunks();
          }

          const remoteStaffRole =
            typeof remoteProfile?.staffRole === "string" && KNOWN_STAFF_ROLES.includes(remoteProfile.staffRole)
              ? remoteProfile.staffRole
              : typeof remoteProfile?.role === "string" && KNOWN_STAFF_ROLES.includes(remoteProfile.role)
                ? remoteProfile.role
                : "";
          const resolvedRole = isSuper
            ? "super_admin"
            : remoteStaffRole || (KNOWN_STAFF_ROLES.includes(fastResolvedRole) ? fastResolvedRole : "student");
          const hasAdminRole = Boolean(isSuper || KNOWN_STAFF_ROLES.includes(resolvedRole));

          const resolvedStreak = updateDailyAppStreak({
            userId: u.id,
            currentStreakDays: Math.max(
              typeof remoteProfile?.streakDays === "number" ? remoteProfile.streakDays : 0,
              typeof remoteProfile?.streak === "number" ? remoteProfile.streak : 0,
              fastStreak
            ),
            studyHistory: loadStudyHistoryFromStorage(),
          });
          const profile: UserProfile = {
            ...(remoteProfile || {}),
            id: u.id,
            name: remoteProfile?.name || remoteProfile?.displayName || fastProfile.name,
            email: u.email || "",
            photoURL: remoteProfile?.photoURL || fastProfile.photoURL,
            role: resolvedRole as UserProfile["role"],
            ...(KNOWN_STAFF_ROLES.includes(resolvedRole)
              ? { staffRole: (remoteProfile?.staffRole || resolvedRole) as UserProfile["staffRole"] }
              : {}),
            status: remoteProfile?.status || fastProfile.status || "active",
            isPremium:
              typeof remoteProfile?.isPremium === "boolean"
                ? remoteProfile.isPremium
                : Boolean(fastProfile.isPremium),
            premiumPlan: remoteProfile?.premiumPlan ?? fastProfile.premiumPlan,
            premiumUntil: remoteProfile?.premiumUntil ?? fastProfile.premiumUntil,
            blocked: remoteProfile?.blocked ?? fastProfile.blocked,
            accountRestrictedUntil: remoteProfile?.accountRestrictedUntil ?? fastProfile.accountRestrictedUntil,
            restrictionReason: remoteProfile?.restrictionReason ?? fastProfile.restrictionReason,
            sessionRevokedAt: remoteProfile?.sessionRevokedAt ?? fastProfile.sessionRevokedAt,
            deletionStatus: remoteProfile?.deletionStatus ?? fastProfile.deletionStatus,
            targetExam: remoteProfile?.targetExam || fastProfile.targetExam,
            streakDays: resolvedStreak,
            streak: resolvedStreak,
            totalScore: typeof remoteProfile?.totalScore === "number" ? remoteProfile.totalScore : fastProfile.totalScore,
            createdAt: remoteProfile?.createdAt || fastProfile.createdAt,
          };
          if (remoteProfile) {
            setUserProfile(profile);
            saveProfile(profile);
            if (typeof window !== "undefined") {
              window.dispatchEvent(new CustomEvent("disha_profile_updated", { detail: profile }));
            }
            if (hasAdminRole && !preferStudentView && onRootOrAdminPath) {
              setActiveTab("admin");
            }
          }

          // Immediate background sync to Supabase database & user directory on login
          try {
            const [{ syncUserProfileToSupabase }, { registerUserToDirectory }] = await Promise.all([
              import('./utils/supabaseSyncService'),
              import('./utils/userManagementStorage'),
            ]);
            syncUserProfileToSupabase(profile).catch(() => {});
            registerUserToDirectory(profile, { skipCloudWrite: true }).catch(() => {});
          } catch (syncErr) {
            console.warn("Immediate profile sync note:", syncErr);
          }

          // Migrate any legacy guest attempts/progress into this account.
          // Fire-and-forget: migration failure must never block login.
          // (Audit P0-3: this engine existed but was never called, and its
          // progress block deleted data without writing it anywhere.)
          try {
            const guestMigration = await migrateGuestDataToCloudOnAuth(u.id).catch(() => null);
            if (guestMigration && guestMigration.migratedProgress > 0) {
              // Pull the merged guest progress into the in-memory store.
              // In-memory (newer, current-session) entries win per question.
              updateProgress((prev) => ({ ...loadProgressFromStorage(), ...prev }));
            }
          } catch (guestMigErr) {
            console.warn("Guest data migration note:", guestMigErr);
          }

          // Restore and merge bookmarks + test attempts from Supabase PostgreSQL
          try {
            const [
              { fetchUserBookmarksFromSupabase, fetchUserAttemptsFromSupabase },
              { loadSmartTestHistory, saveSmartTestRecord },
            ] = await Promise.all([
              import('./utils/supabaseSyncService'),
              import('./utils/performanceStorage'),
            ]);

            const [bookmarkedIds, cloudAttempts] = await Promise.all([
              fetchUserBookmarksFromSupabase(u.id),
              fetchUserAttemptsFromSupabase(u.id),
            ]);

            if (bookmarkedIds.length > 0) {
              updateProgress((prev) => {
                const merged = { ...prev };
                bookmarkedIds.forEach((qId) => {
                  merged[qId] = {
                    ...(merged[qId] || {
                      status: "unattempted",
                      stage: 0,
                      nextReviewAt: "",
                      wrongCount: 0,
                      bookmarked: true,
                      lastAnsweredAt: null,
                    }),
                    bookmarked: true,
                  };
                });
                return merged;
              });
            }

            if (Array.isArray(cloudAttempts) && cloudAttempts.length > 0) {
              const existingIds = new Set(loadSmartTestHistory().map((t) => t.testId));
              cloudAttempts
                .slice()
                .reverse()
                .forEach((att: any) => {
                  if (!att?.id || existingIds.has(att.id)) return;
                  const totalQ = Number(att.total_questions || 0);
                  const score = Number(att.score || 0);
                  const acc = totalQ > 0 ? Math.max(0, Math.min(100, Math.round((score / totalQ) * 100))) : 0;
                  saveSmartTestRecord({
                    testId: att.id,
                    userId: u.id,
                    type: att.topic_id ? "topic" : "custom_smart",
                    subjectId: att.subject_id || undefined,
                    topicId: att.topic_id || undefined,
                    questionCount: totalQ,
                    totalQuestions: totalQ,
                    smartPriorityEnabled: false,
                    createdAt: att.created_at || new Date().toISOString(),
                    completedAt: att.created_at || new Date().toISOString(),
                    status: "completed",
                    score,
                    accuracy: acc,
                    averageTimeSeconds: totalQ > 0 && att.time_spent_seconds ? Math.round(Number(att.time_spent_seconds) / totalQ) : 0,
                    timeSpentSeconds: Number(att.time_spent_seconds || 0),
                  }, { skipCloud: true });
                });
            }
          } catch {}

          // If running in mobile browser and this was an OAuth redirect with established session:
          try {
            const wasOAuthRedirect =
              safeGetSessionStorageItem("disha_oauth_redirect_pending") === "true" ||
              (typeof window !== "undefined" && (
                window.location.hash.includes("access_token=") ||
                window.location.search.includes("code=") ||
                window.location.pathname.includes("auth-callback")
              ));

            if (!isNativePlatform() && isMobileBrowser() && session?.access_token && session?.refresh_token && safeGetSessionStorageItem("disha_oauth_redirect_pending") === "true") {
              safeRemoveSessionStorageItem("disha_oauth_redirect_pending");
              const deepLink = getAppDeepLinkFromSession(session.access_token, session.refresh_token);
              // Automatic handover to the installed Disha PYQ native app only when initiated by native app
              console.info("[App] Handing over session to native app via deep link:", deepLink.split("#")[0]);
              window.location.href = deepLink;
            }
          } catch {}
        } else {
          // Restore local cached profile if user was previously in guest/offline mode
          const currentProfile = loadUserProfile();
          if (currentProfile && isProfileAuthenticated(currentProfile)) {
            setUserProfile(currentProfile);
            setIsAuthenticated(true);
            setSentryUser(currentProfile.id);
            if (currentProfile.role === 'admin' || currentProfile.role === 'super_admin') {
              setPostHogAdminOptOut(true);
            } else {
              setPostHogAdminOptOut(false);
              identifyPostHogUser(currentProfile.id, { role: currentProfile.role });
            }
          } else {
            setUserProfile(currentProfile);
            setIsAuthenticated(false);
            clearSentryUser();
            resetPostHogUser();
          }
        }
      };

      // Native Capacitor Deep Link Listener & Cold-Start check
      let cleanupDeepLink = () => {};
      try {
        const cap = typeof window !== "undefined" ? (window as any)?.Capacitor : undefined;
        const canUseAppPlugin =
          Boolean(cap?.isNativePlatform?.()) &&
          (typeof cap?.isPluginAvailable !== "function" || Boolean(cap.isPluginAvailable("App")));
        if (canUseAppPlugin) {
          cleanupDeepLink = registerMobileDeepLinkListener((session) => {
            processSession(session).catch(() => {});
          });
          checkLaunchUrlForAuth((session) => {
            processSession(session).catch(() => {});
          });
        }
      } catch {}

      const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
      const hasOAuthCallbackParams = Boolean(
        currentUrl &&
        (currentUrl.includes('code=') ||
          currentUrl.includes('access_token=') ||
          currentUrl.includes('error_description='))
      );

      if (hasOAuthCallbackParams && currentUrl.includes('error_description=')) {
        const parsedErr = parseAuthTokensFromUrl(currentUrl);
        if (parsedErr.errorDescription) {
          addToast('error', 'Sign-In Failed', parsedErr.errorDescription);
          setIsLoginOpen(true);
        }
      }

      const sessionTimeout = new Promise<{ data: { session: null } }>((resolve) =>
        setTimeout(() => resolve({ data: { session: null } }), hasOAuthCallbackParams ? 8000 : 1200)
      );

      Promise.race([supabase.auth.getSession(), sessionTimeout])
        .then(async ({ data: { session } }: any) => {
          let resolvedSession = session;
          if (!resolvedSession && hasOAuthCallbackParams && currentUrl) {
            try {
              const parsed = parseAuthTokensFromUrl(currentUrl);
              if (parsed.code) {
                const { data: exData, error: exErr } = await supabase.auth.exchangeCodeForSession(parsed.code);
                if (exErr) addToast('error', 'Sign-In Failed', exErr.message);
                else if (exData?.session) resolvedSession = exData.session;
              } else if (parsed.accessToken && parsed.refreshToken) {
                const { data: setData, error: setErr } = await supabase.auth.setSession({
                  access_token: parsed.accessToken,
                  refresh_token: parsed.refreshToken,
                });
                if (setErr) addToast('error', 'Sign-In Failed', setErr.message);
                else if (setData?.session) resolvedSession = setData.session;
              }
            } catch {}
          }
          await processSession(resolvedSession).catch(() => {});
          if (resolvedSession?.user && hasOAuthCallbackParams && typeof window !== 'undefined') {
            try {
              const cleanUrl = new URL(window.location.href);
              cleanUrl.searchParams.delete('code');
              cleanUrl.searchParams.delete('state');
              cleanUrl.searchParams.delete('error');
              cleanUrl.searchParams.delete('error_description');
              window.history.replaceState(
                window.history.state,
                document.title,
                cleanUrl.pathname + (cleanUrl.search ? cleanUrl.search : '')
              );
            } catch {}
          }
        })
        .catch(() => {
          setIsAuthReady(true);
        })
        .finally(() => {
          setIsAuthReady(true);
        });

      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY' && session?.user) {
          setLoginInitialMode('update-password');
          setIsLoginOpen(true);
          processSession(session, true).catch(() => {});
          return;
        }
        processSession(session).catch(() => {});
      });

      unsub = () => {
        try { cleanupDeepLink(); } catch {}
        subscription?.unsubscribe();
      };
    }).catch(() => {
      setIsAuthReady(true);
    });

    return () => {
      try {
        unsub();
      } catch {}
    };
  }, [updateProgress]);

  // Ensure every logged-in user immediately gets & syncs their 10-coin starter wallet
  // (works regardless of which tab they land on after login/signup/OAuth).
  React.useEffect(() => {
    const uid = userProfile?.id;
    if (!isAuthenticated || !uid) return;
    let cancelled = false;
    const toastKey = `disha_starter_coins_toast_${uid}`;
    const onStarterCredited = (e: Event) => {
      if (cancelled) return;
      const detail = (e as CustomEvent<{ userId?: string; amount?: number }>).detail;
      if (detail?.userId && detail.userId !== uid) return;
      try {
        if (localStorage.getItem(toastKey)) return;
        localStorage.setItem(toastKey, '1');
      } catch {}
      addToast(
        'success',
        '10 Coins Added',
        `Welcome! Aapke wallet me ${detail?.amount ?? 10} free coins credit ho gaye hain.`
      );
    };
    window.addEventListener('disha_starter_coins_credited', onStarterCredited);
    void import('./features/aiVideoNotes/lib/coins')
      .then(({ syncCoinWalletFromCloud }) => syncCoinWalletFromCloud(uid))
      .catch(() => {});
    return () => {
      cancelled = true;
      window.removeEventListener('disha_starter_coins_credited', onStarterCredited);
    };
  }, [addToast, isAuthenticated, userProfile?.id]);

  // Hardware Back Button listener for native Android devices
  React.useEffect(() => {
    return registerCapacitorBackListener(() => {
      if (isUpdateModalOpen && updateInfo.isHardLock) {
        return {
          activeModal: 'hardUpdate',
          hasLocalBack: false,
          isDrawerOpen: false,
          activeTab: 'home',
          hasSubView: false,
          canGoBackTab: false,
          onCloseModal: () => {},
          onCloseDrawer: () => {},
          onNavigateHome: () => {},
          onExitApp: () => {},
        };
      }

      let activeModal: string | null = null;
      if (isUpdateModalOpen) activeModal = 'softUpdate';
      else if (activeSession) activeModal = 'activeSession';
      else if (seoLandingQuestion) activeModal = 'seoLandingQuestion';
      else if (isLoginOpen) activeModal = 'isLoginOpen';
      else if (isSettingsOpen) activeModal = 'isSettingsOpen';
      else if (isKeyboardShortcutsOpen) activeModal = 'isKeyboardShortcutsOpen';
      else if (isGlobalSearchOpen) activeModal = 'isGlobalSearchOpen';
      else if (isPDFOpen) activeModal = 'isPDFOpen';
      else if (isFullExamOpen) activeModal = 'isFullExamOpen';
      else if (isCustomTestOpen) activeModal = 'isCustomTestOpen';
      else if (isExamAnalyzerOpen || activeTab === 'analyzer') activeModal = 'isExamAnalyzerOpen';
      else if (isLiveBattleOpen) activeModal = 'isLiveBattleOpen';
      else if (isAITutorOpen) activeModal = 'isAITutorOpen';
      else if (isLeaderboardOpen) activeModal = 'isLeaderboardOpen';
      else if (isPremiumModalOpen) activeModal = 'isPremiumModalOpen';
      else if (isAddSubjectOpen) activeModal = 'isAddSubjectOpen';
      else if (isAddChapterOpen) activeModal = 'isAddChapterOpen';
      else if (isAddTopicOpen) activeModal = 'isAddTopicOpen';
      else if (isAddSubTopicOpen) activeModal = 'isAddSubTopicOpen';
      else if (isAddQuestionsOpen) activeModal = 'isAddQuestionsOpen';
      else if (isManageSyllabusOpen) activeModal = 'isManageSyllabusOpen';
      else if (isManageQuestionsOpen) activeModal = 'isManageQuestionsOpen';
      else if (isManageCategoriesOpen) activeModal = 'isManageCategoriesOpen';
      else if (isAIImportOpen) activeModal = 'isAIImportOpen';
      else if (isHTMLImportOpen) activeModal = 'isHTMLImportOpen';

      const hasSubView = Boolean(
        (activeTab === 'topics' && (selectedSubTopicId || selectedTopicId || selectedChapterId || selectedSubjectId)) ||
        (activeTab === 'news' && selectedArticleSlug) ||
        (activeTab === 'test_series' && (selectedSeriesId || selectedExamId || selectedCoachingId)) ||
        (activeTab !== 'topics' && selectedChapterId)
      );

      const onBackSubView = () => {
        if (activeTab === 'topics') {
          if (selectedSubTopicId) {
            setSelectedSubTopicId(null);
            return true;
          }
          if (selectedTopicId) {
            setSelectedTopicId(null);
            return true;
          }
          if (selectedChapterId) {
            setSelectedChapterId(null);
            return true;
          }
          if (selectedSubjectId) {
            setSelectedSubjectId(null);
            return true;
          }
        } else if (activeTab === 'news') {
          if (selectedArticleSlug) {
            setSelectedArticleSlug(null);
            return true;
          }
        } else if (activeTab === 'test_series') {
          if (selectedSeriesId) {
            setSelectedSeriesId(null);
            return true;
          }
          if (selectedExamId) {
            setSelectedExamId(null);
            return true;
          }
          if (selectedCoachingId) {
            setSelectedCoachingId(null);
            return true;
          }
        } else if (selectedChapterId) {
          setSelectedTopicId(null);
          setSelectedChapterId(null);
          return true;
        }
        return false;
      };

      const canGoBackTab = tabHistoryRef.current.length > 1;
      const onNavigateBackTab = handleNavigateBackTab;

      return {
        activeModal,
        hasLocalBack: hasActiveLocalBackHandler(),
        isDrawerOpen: isStudentDrawerOpen,
        activeTab,
        hasSubView,
        canGoBackTab,
        onCloseModal: (modalName: string) => {
          if (modalName === 'softUpdate') {
            setIsUpdateDismissed(true);
            return;
          }
          if (modalName === 'activeSession') {
            window.dispatchEvent(new CustomEvent('disha:sessionHardwareBack'));
          } else if (modalName === 'seoLandingQuestion') {
            closeSeoLandingQuestion();
          } else if (modalName === 'isLiveBattleOpen') {
            window.dispatchEvent(new CustomEvent('disha:battleHardwareBack'));
          } else if (modalName === 'isLoginOpen') {
            setIsLoginOpen(false);
          } else if (modalName === 'isSettingsOpen') {
            setIsSettingsOpen(false);
          } else if (modalName === 'isKeyboardShortcutsOpen') {
            setIsKeyboardShortcutsOpen(false);
          } else if (modalName === 'isGlobalSearchOpen') {
            setIsGlobalSearchOpen(false);
            setGlobalSearchInitialQuery('');
          } else if (modalName === 'isPDFOpen') {
            setIsPDFOpen(false);
          } else if (modalName === 'isFullExamOpen') {
            window.dispatchEvent(new CustomEvent('disha:sessionHardwareBack'));
          } else if (modalName === 'isCustomTestOpen') {
            setIsCustomTestOpen(false);
          } else if (modalName === 'isExamAnalyzerOpen') {
            setIsExamAnalyzerOpen(false);
            if (activeTab === 'analyzer') handleNavigateBackTab();
          } else if (modalName === 'isAITutorOpen') {
            setIsAITutorOpen(false);
            setAiTutorContextQuestion(null);
          } else if (modalName === 'isLeaderboardOpen') {
            setIsLeaderboardOpen(false);
          } else if (modalName === 'isPremiumModalOpen') {
            setIsPremiumModalOpen(false);
          } else if (modalName === 'isAddSubjectOpen') {
            setIsAddSubjectOpen(false);
          } else if (modalName === 'isAddChapterOpen') {
            setIsAddChapterOpen(false);
          } else if (modalName === 'isAddTopicOpen') {
            setIsAddTopicOpen(false);
          } else if (modalName === 'isAddSubTopicOpen') {
            setIsAddSubTopicOpen(false);
          } else if (modalName === 'isAddQuestionsOpen') {
            setIsAddQuestionsOpen(false);
            setAddQuestionsSubTopicId(undefined);
          } else if (modalName === 'isManageSyllabusOpen') {
            setIsManageSyllabusOpen(false);
          } else if (modalName === 'isManageQuestionsOpen') {
            setIsManageQuestionsOpen(false);
          } else if (modalName === 'isManageCategoriesOpen') {
            setIsManageCategoriesOpen(false);
          } else if (modalName === 'isAIImportOpen') {
            setIsAIImportOpen(false);
          } else if (modalName === 'isHTMLImportOpen') {
            setIsHTMLImportOpen(false);
            setHtmlImportSubTopicId(undefined);
          }
        },
        onLocalBack: consumeTopLocalBackHandler,
        onCloseDrawer: () => setIsStudentDrawerOpen(false),
        onBackSubView,
        onNavigateBackTab,
        onNavigateHome: () => setActiveTab('home'),
        onExitApp: () => {},
      };
    }, (msg) => {
      addToast('info', 'DishaPYQ', msg);
    });
  }, [
    activeSession,
    seoLandingQuestion,
    isLoginOpen,
    isSettingsOpen,
    isKeyboardShortcutsOpen,
    isGlobalSearchOpen,
    isPDFOpen,
    isFullExamOpen,
    isCustomTestOpen,
    isExamAnalyzerOpen,
    isLiveBattleOpen,
    isAITutorOpen,
    isLeaderboardOpen,
    isPremiumModalOpen,
    isAddSubjectOpen,
    isAddChapterOpen,
    isAddTopicOpen,
    isAddSubTopicOpen,
    isAddQuestionsOpen,
    isManageSyllabusOpen,
    isManageQuestionsOpen,
    isManageCategoriesOpen,
    isAIImportOpen,
    isHTMLImportOpen,
    isStudentDrawerOpen,
    activeTab,
    selectedSubTopicId,
    selectedTopicId,
    selectedChapterId,
    selectedSubjectId,
    selectedArticleSlug,
    selectedSeriesId,
    selectedExamId,
    selectedCoachingId,
    addToast,
    closeSeoLandingQuestion,
    handleNavigateBackTab,
    setSelectedTopicId,
    setSelectedChapterId,
    setSelectedSubjectId,
    setSelectedArticleSlug,
    setSelectedSeriesId,
    setSelectedExamId,
    setSelectedCoachingId,
    setActiveTab,
  ]);

  // Real-time listener for user profile role updates (e.g., Super Admin promotes user)
  React.useEffect(() => {
    if (!isAuthenticated || !userProfile?.id) return;
    const currentUserId = userProfile.id;
    let channel: any = null;
    let isDisposed = false;
    let cleanupInner: (() => void) | null = null;
    let lastKnownRole = userProfile?.role;
    let promotionToastShown = lastKnownRole === "admin";
    let forcedLogoutTriggered = false;

    import('./lib/supabase').then(({ supabase, isSupabaseConfigured }) => {
      if (isDisposed || !isSupabaseConfigured() || !supabase) return;

      const refreshCurrentProfile = async () => {
        try {
          const { fetchUserProfileFromSupabase } = await import('./utils/supabaseSyncService');
          const [remote, sessionRes] = await Promise.all([
            fetchUserProfileFromSupabase(currentUserId),
            supabase.auth.getSession().catch(() => ({ data: { session: null } })),
          ]);
          if (isDisposed) return;
          if (!remote) {
            // Distinguish "profile deleted by admin" from a transient fetch failure:
            // fetchUserProfileFromSupabase returns null in both cases, so probe the row
            // directly — only a confirmed missing row (no error) forces logout.
            try {
              const { data: probe, error: probeError } = await supabase
                .from("profiles")
                .select("id")
                .eq("id", currentUserId)
                .maybeSingle();
              if (isDisposed || probeError || probe) return;
            } catch {
              return;
            }
            if (!forcedLogoutTriggered) {
              forcedLogoutTriggered = true;
              showAppToast("Your account was deleted by an administrator.", "error");
              handleLogout();
            }
            return;
          }

          const activeSessionObj = sessionRes?.data?.session || null;
          const sessionIssuedMs = getSupabaseSessionIssuedAtMs(activeSessionObj);
          if (!forcedLogoutTriggered && isSessionRevoked(remote.sessionRevokedAt, sessionIssuedMs)) {
            forcedLogoutTriggered = true;
            showAppToast("Your session was revoked by an administrator. Please sign in again.", "error");
            handleLogout();
            return;
          }

          const { isSuperAdmin, saveUserProfile: saveProfile } = await import('./utils/userProfileStorage');
          const isSuper = isSuperAdmin(remote.email) || isSuperAdmin(remote.id);
          const authoritativeRole = (isSuper || remote.role === "admin") ? "admin" : "student";

          const wasAdmin = lastKnownRole === "admin";
          lastKnownRole = authoritativeRole;

          setUserProfile((prev) => {
            if (!prev) return null;
            const { changed, next } = mergeRemoteEnforcementIntoProfile(prev, remote, authoritativeRole);
            if (!changed) return prev;
            saveProfile(next);
            return next;
          });

          if (authoritativeRole === "admin" && !wasAdmin && !promotionToastShown) {
            promotionToastShown = true;
            try {
              showAdminToast("Congratulations! You have been granted Admin privileges. Admin Panel is now active.", "success");
            } catch {}
          }
        } catch (e) {
          console.warn("[ProfileSync] Auto-refresh check note:", e);
        }
      };

      // 1. Zero-Realtime design for normal students (Supabase Free 200-socket cap).
      // Only admins keep a live profiles Realtime channel; students sync on boot + 5m focus/resume.
      if (lastKnownRole === "admin") {
        try {
          channel = supabase
            .channel(`user-profile-sync-${currentUserId}`)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'profiles',
                filter: `id=eq.${currentUserId}`,
              },
              () => {
                refreshCurrentProfile();
              }
            )
            .on(
              'postgres_changes',
              {
                event: 'DELETE',
                schema: 'public',
                table: 'profiles',
              },
              (payload) => {
                const deletedId = (payload?.old as any)?.id;
                if (deletedId && deletedId !== currentUserId) return;
                refreshCurrentProfile();
              }
            )
            .subscribe();
        } catch (subErr) {
          console.warn("[Supabase Realtime] Profile subscription error:", subErr);
        }
      }

      // 2. Also refresh on window focus / app return (visible only, 5m cooldown to avoid focus storms)
      let lastProfileFocusCheckTs = 0;
      const handleAppFocus = () => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        const now = Date.now();
        if (now - lastProfileFocusCheckTs < 5 * 60_000) return;
        lastProfileFocusCheckTs = now;
        refreshCurrentProfile();
      };
      window.addEventListener("focus", handleAppFocus);
      document.addEventListener("visibilitychange", handleAppFocus);

      // 3. Initial check right now in case promotion or restriction happened just before
      refreshCurrentProfile();

      cleanupInner = () => {
        window.removeEventListener("focus", handleAppFocus);
        document.removeEventListener("visibilitychange", handleAppFocus);
        if (channel && supabase) {
          try { supabase.removeChannel(channel); } catch {}
        }
      };
    }).catch(() => {});

    return () => {
      isDisposed = true;
      if (cleanupInner) cleanupInner();
    };
  }, [isAuthenticated, userProfile?.id]);

  // Background fetch of curriculum from Supabase on startup (non-destructive merge, single run)
  // Admins keep live Supabase sync. Students/guests load curriculum from local cache +
  // Cloudflare R2 (via questionsStorage hydration) — no full-bank Supabase pull on startup.
  React.useEffect(() => {
    let isSubscribed = true;
    let syncThrottleTimeout: any = null;

    if (!isUserAdmin(loadUserProfile())) {
      return () => {
        isSubscribed = false;
      };
    }

    const syncFromSupabase = async (force: boolean = false) => {
      try {
        const { fetchCurriculumMetadataFromCacheOrCloud } = await import('./utils/supabaseSyncService');
        const { subjects: subs, chapters: chaps, topics: tops, subTopics: subTops } = await fetchCurriculumMetadataFromCacheOrCloud({ force });
        const mcqs: Question[] = [];
        if (!isSubscribed) return;
        if (subs && subs.length > 0) {
          setQuestionsStore((prev) => {
            const prevSubCount = new Map((prev.customSubjects || []).map((s) => [s.id, s.questionCount || 0]));
            const prevChapCount = new Map((prev.customChapters || []).map((c) => [c.id, c.questionCount || 0]));
            const prevTopCount = new Map((prev.customTopics || []).map((t) => [t.id, t.questionCount || 0]));
            const prevSubTopCount = new Map((prev.customSubTopics || []).map((st) => [st.id, st.questionCount || 0]));

            // 1. Non-destructive merge: preserve local user-added subjects not yet on server
            const existingUserSubs = (prev.customSubjects || []).filter(
              (s) => (s.isUserAdded || String(s.id).startsWith("subj-")) && !subs.some((sub) => sub.id === s.id)
            );
            const mergedSubs = [
              ...subs.map((s) => ({ ...s, questionCount: s.questionCount || prevSubCount.get(s.id) || 0 })),
              ...existingUserSubs,
            ];

            // 2. Non-destructive merge for chapters
            const existingUserChaps = (prev.customChapters || []).filter(
              (c) => (c.isUserAdded || String(c.id).startsWith("custom-ch-")) && !chaps.some((ch) => ch.id === c.id)
            );
            const mergedChaps = [
              ...(chaps && chaps.length > 0
                ? chaps.map((c) => ({ ...c, questionCount: c.questionCount || prevChapCount.get(c.id) || 0 }))
                : prev.customChapters || []),
              ...existingUserChaps,
            ];

            // 3. Non-destructive merge for topics
            const existingUserTops = (prev.customTopics || []).filter(
              (t) => (t.isUserAdded || String(t.id).startsWith("custom-topic-")) && !tops.some((top) => top.id === t.id)
            );
            const mergedTops = [
              ...(tops && tops.length > 0
                ? tops.map((t) => ({ ...t, questionCount: t.questionCount || prevTopCount.get(t.id) || 0 }))
                : prev.customTopics || []),
              ...existingUserTops,
            ];

            // 3b. Non-destructive merge for sub-topics (preserving deletedSubTopicIds & pending local drafts)
            const deletedSubTopSet = new Set(prev.deletedSubTopicIds || []);
            const serverSubTops = (subTops || [])
              .filter((st) => st && st.id && !deletedSubTopSet.has(st.id))
              .map((st) => ({ ...st, questionCount: st.questionCount || prevSubTopCount.get(st.id) || 0 }));
            const existingUserSubTops = (prev.customSubTopics || []).filter(
              (st) =>
                st &&
                st.id &&
                !deletedSubTopSet.has(st.id) &&
                (st.isUserAdded || st.syncStatus === "pending" || String(st.id).startsWith("subtopic-")) &&
                !serverSubTops.some((sst) => sst.id === st.id)
            );
            const mergedSubTops = [
              ...(serverSubTops.length > 0 ? serverSubTops : (prev.customSubTopics || []).filter((st) => st && !deletedSubTopSet.has(st.id))),
              ...existingUserSubTops,
            ];

            // 4. Server questions take authoritative place in cloudCacheQuestions, respecting local deletions
            const deletedSet = new Set(prev.deletedQuestionIds || []);
            const serverMcqsMap = new Map<string, Question>();
            const pendingCustomMap = new Map<string, Question>();
            (mcqs || []).forEach(q => {
              if (!q || !q.id || deletedSet.has(q.id)) return;
              if (q.isUserAdded || q.syncStatus === "pending") {
                pendingCustomMap.set(q.id, q);
              } else {
                serverMcqsMap.set(q.id, q);
              }
            });
            (prev.customQuestions || []).forEach(q => {
              if (q && q.id && !deletedSet.has(q.id) && !serverMcqsMap.has(q.id)) {
                pendingCustomMap.set(q.id, q);
              }
            });
            (prev.cloudCacheQuestions || []).forEach(q => {
              if (q && q.id && !deletedSet.has(q.id) && !serverMcqsMap.has(q.id)) {
                if (q.syncStatus === "pending" || q.isUserAdded) {
                  pendingCustomMap.set(q.id, { ...q, isUserAdded: true, syncStatus: q.syncStatus || "pending" });
                } else {
                  serverMcqsMap.set(q.id, q);
                }
              }
            });
            const mergedMcqs = Array.from(serverMcqsMap.values());
            const mergedCustomQs = Array.from(pendingCustomMap.values());

            // 5. Full-array O(N) hash signature comparison so edits/additions anywhere in the list are never missed
            const arrSig = (arr: any[], pick: (x: any) => string) => {
              let h = 2166136261;
              for (let i = 0; i < arr.length; i++) {
                const s = pick(arr[i]);
                for (let j = 0; j < s.length; j++) {
                  h ^= s.charCodeAt(j);
                  h = Math.imul(h, 16777619);
                }
                h ^= 124; // '|'
                h = Math.imul(h, 16777619);
              }
              return `${arr.length}:${h >>> 0}`;
            };
            const subsEqual =
              arrSig(mergedSubs, (s) => `${s.id}:${s.name}:${s.order}`) ===
              arrSig(prev.customSubjects || [], (s) => `${s.id}:${s.name}:${s.order}`);
            const chapsEqual =
              arrSig(mergedChaps, (c) => `${c.id}:${c.title}:${c.number}:${c.subjectId || ""}`) ===
              arrSig(prev.customChapters || [], (c) => `${c.id}:${c.title}:${c.number}:${c.subjectId || ""}`);
            const topsEqual =
              arrSig(mergedTops, (t) => `${t.id}:${t.title}:${t.number}:${t.chapterId || ""}`) ===
              arrSig(prev.customTopics || [], (t) => `${t.id}:${t.title}:${t.number}:${t.chapterId || ""}`);
            const subTopsEqual =
              arrSig(mergedSubTops, (st) => `${st.id}:${st.title}:${st.number || 0}:${st.topicId || ""}`) ===
              arrSig(prev.customSubTopics || [], (st) => `${st.id}:${st.title}:${st.number || 0}:${st.topicId || ""}`);
            const mcqsEqual =
              arrSig(mergedMcqs, (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`) ===
              arrSig(prev.cloudCacheQuestions || [], (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`);
            const customQsEqual =
              arrSig(mergedCustomQs, (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`) ===
              arrSig(prev.customQuestions || [], (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`);

            if (subsEqual && chapsEqual && topsEqual && subTopsEqual && mcqsEqual && customQsEqual) {
              return prev; // No state change -> prevents re-render cascade
            }

            const next = {
              ...prev,
              customSubjects: mergedSubs,
              customChapters: mergedChaps,
              customTopics: mergedTops,
              customSubTopics: mergedSubTops,
              customQuestions: mergedCustomQs,
              cloudCacheQuestions: mergedMcqs,
            };
            queueMicrotask(() => saveUserQuestionsStore(next));
            return next;
          });
        }
      } catch (syncErr) {
        console.warn("[App] Background Supabase sync notice:", syncErr);
      }
    };

    // Initial startup fetch (uses delta cursor + 6h cooldown instead of forcing a 25MB full dump)
    syncFromSupabase(false);

    // Guarded metadata-only event handler (NEVER triggers a full 15k-question download)
    let lastHandledSync = 0;
    const handleCurriculumSynced = () => {
      const now = Date.now();
      if (now - lastHandledSync < 30000) return; // 30s cooldown
      lastHandledSync = now;
      clearTimeout(syncThrottleTimeout);
      syncThrottleTimeout = setTimeout(() => {
        if (!isSubscribed) return;
        import("./utils/supabaseSyncService")
          .then(({ syncCurriculumMetadataOnly }) => syncCurriculumMetadataOnly())
          .catch(() => {});
      }, 1500);
    };

    // Static curriculum tables (subjects/chapters/topics) no longer hold open a
    // Realtime WebSocket channel per student (saves WAL CPU & Supabase Log Ingestion).
    // Curriculum updates sync via R2 manifest hash + foreground/cooldown refresh.
    return () => {
      isSubscribed = false;
      clearTimeout(syncThrottleTimeout);
    };
  }, [setQuestionsStore]);

  const isAdmin = userProfile ? isUserAdmin(userProfile) : false;
  const isUserBlocked = isAccountCurrentlyRestricted(userProfile);

  // Immediately close any open study/exam/AI/battle overlays if account becomes restricted
  React.useEffect(() => {
    if (!isUserBlocked) return;
    setActiveSession(null);
    setIsFullExamOpen(false);
    setIsCustomTestOpen(false);
    setIsExamAnalyzerOpen(false);
    setIsLiveBattleOpen(false);
    setIsAITutorOpen(false);
    setIsPremiumModalOpen(false);
  }, [isUserBlocked]);

  // Track page views dynamically on activeTab navigation
  React.useEffect(() => {
    const path = activeTab === 'home' ? '/' : `/${activeTab}`;
    const title = `Disha PYQ — ${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`;
    trackPageView(path, title, { isUserAdmin: isAdmin, isLoggedIn: isAuthenticated }).catch(() => {});
    if (!isAdmin && isAuthenticated) {
      import('./utils/userActivityTracker')
        .then(({ trackUserActivity }) => {
          const screenMap: Record<string, string> = {
            home: 'Home',
            topics: 'Subjects',
            pyq_vault: 'PYQ (Exam Wise)',
            test_series: 'Test Series',
            live_tests: 'Live Tests',
            profile: 'Profile',
            wrong: 'Wrong Questions',
            bookmarks: 'Bookmarks',
            news: 'News & Updates',
            analyzer: 'Exam Paper Analyzer',
          };
          trackUserActivity(screenMap[activeTab] || activeTab, 'Opened screen').catch(() => {});
        })
        .catch(() => {});
    }
  }, [activeTab, isAdmin, isAuthenticated]);

  // Sync profile to Supabase ONLY for authenticated users with a valid profile
  React.useEffect(() => {
    if (isAuthenticated && userProfile && userProfile.id && isProfileAuthenticated(userProfile)) {
      Promise.all([
        import('./utils/supabaseSyncService'),
        import('./utils/userManagementStorage'),
      ]).then(([{ syncUserProfileToSupabase }, { registerUserToDirectory }]) => {
        syncUserProfileToSupabase(userProfile).catch(err => {
          console.warn("Background profile sync note:", err?.message || err);
        });
        registerUserToDirectory(userProfile, { skipCloudWrite: true }).catch(() => {});
      }).catch(() => {});
    }
  }, [userProfile, isAuthenticated]);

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

  const handleLogout = async () => {
    try {
      const { supabase } = await import('./lib/supabase');
      await supabase.auth.signOut();
    } catch {}
    const { clearUserProfile } = await import('./utils/userProfileStorage');
    clearUserProfile();
    safeRemoveSessionStorageItem("disha_admin_view_mode");
    safeRemoveLocalStorageItem("disha_user_progress_v2");
    safeRemoveLocalStorageItem("disha2020_progress");
    safeRemoveLocalStorageItem("disha2020_user_bookmarks_v1");
    safeRemoveLocalStorageItem("disha2020_student_reported_qids_v1");
    // BUG-06: Clear per-user test data to prevent leakage to next user on same device
    safeRemoveLocalStorageItem("remix_rajprep_live_submissions_v1");
    safeRemoveLocalStorageItem("remix_rajprep_pyq_attempts_v2");
    safeRemoveLocalStorageItem("economic_survey_test_history_v1");
    safeRemoveLocalStorageItem("economic_survey_smart_tests_v1");
    safeRemoveLocalStorageItem("economic_survey_question_perf_v1");
    safeRemoveLocalStorageItem("disha2020_smart_test_records_v1");
    safeRemoveLocalStorageItem("disha_active_subscription_v1");
    safeRemoveLocalStorageItem("disha_battle_guest_identity_v1");
    safeRemoveLocalStorageItem("disha_guest_mode_active");
    // Clear user-scoped IndexedDB records safely without deleting shared curriculum stores
    if (typeof window !== "undefined" && window.indexedDB) {
      try {
        const req = window.indexedDB.open("disha2020-db-v1");
        req.onsuccess = () => {
          try {
            const db = req.result;
            const userStores = [
              "user_attempts",
              "wrong_questions",
              "bookmarks",
              "test_results",
              "revision_history",
              "study_logs",
              "syllabus_progress",
              "sync_queue",
            ].filter((name) => db.objectStoreNames.contains(name));
            if (userStores.length > 0) {
              const tx = db.transaction(userStores, "readwrite");
              userStores.forEach((name) => {
                try {
                  tx.objectStore(name).clear();
                } catch {}
              });
            }
            db.close();
          } catch {}
        };
      } catch {}
    }
    updateProgress(() => ({}));
    clearNotificationsStorage();
    setNotifications([]);
    setDirectPopupShownIds([]);
    setUserProfile(null);
    setIsAuthenticated(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("disha_profile_updated", { detail: null }));
    }
    clearSentryUser();
    resetPostHogUser();
    setActiveTab('home');
  };

  // Toast Notifications State
  // Toast Notifications Handlers
  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Derived combined curriculum state with bulletproof error shielding
  const combinedSubjects = React.useMemo(() => {
    try {
      return getCombinedSubjects(questionsStore);
    } catch (e) {
      console.error("[Curriculum] Failed to derive combinedSubjects:", e);
      return [];
    }
  }, [questionsStore]);

  const combinedChapters = React.useMemo(() => {
    try {
      return getCombinedChapters(questionsStore);
    } catch (e) {
      console.error("[Curriculum] Failed to derive combinedChapters:", e);
      return [];
    }
  }, [questionsStore]);

  const [examHubHasPapers, setExamHubHasPapers] = React.useState<boolean | undefined>(undefined);

  // Update dynamic SEO <head> tags on route/curriculum navigation
  React.useEffect(() => {
    const path = typeof window !== "undefined" ? window.location.pathname || "/" : "/";
    // Question permalink view manages its own <head>, canonical URL & Schema.org markup
    if (/^\/question\/[^/]+\/?$/i.test(path)) {
      return;
    }

    const selectedSub = selectedSubjectId
      ? combinedSubjects.find((s) => s.id === selectedSubjectId)?.name || null
      : null;
    const selectedChap = selectedChapterId
      ? combinedChapters.find((c) => c.id === selectedChapterId)?.title || null
      : null;

    // For individual articles, NewsPage sets rich NewsArticle/FAQPage JSON-LD & meta tags directly
    if (!(activeTab === 'news' && selectedArticleSlug)) {
      const cleanPath = path.length > 1 ? path.replace(/\/+$/, "") : "/";
      const topicMatch = cleanPath.match(/^\/topics\/([^/]+)$/i);
      const examMatch = cleanPath.match(/^\/exam\/(.+)$/i);

      const seoOptions = getSEOForRoute(activeTab, {
        subjectName: selectedSub,
        chapterTitle: selectedChap,
        articleSlug: selectedArticleSlug,
        topicSlug: activeTab === "topics" && topicMatch ? safeDecodeURIComponent(topicMatch[1]) : null,
        examSlug: activeTab === "pyq_vault" && examMatch ? safeDecodeURIComponent(examMatch[1]) : null,
        hasExamPapers: activeTab === "pyq_vault" && examMatch ? examHubHasPapers : undefined,
      });

      // Preserve deep /exam/:slug and /topics/:slug canonicals against localhost/production origin
      if (
        (topicMatch && activeTab === "topics") ||
        (examMatch && activeTab === "pyq_vault")
      ) {
        seoOptions.canonicalUrl = `${getCanonicalOrigin()}${cleanPath}`;
      }

      updateSEOHead(seoOptions);
    }
  }, [activeTab, selectedArticleSlug, selectedSubjectId, selectedChapterId, selectedExamId, examHubHasPapers, combinedSubjects, combinedChapters]);

  const deferredQuestionsStore = React.useDeferredValue(questionsStore);
  const deferredCombinedChapters = React.useDeferredValue(combinedChapters);

  const combinedQuestions = React.useMemo(() => {
    try {
      return getCombinedQuestions(deferredCombinedChapters, deferredQuestionsStore);
    } catch (e) {
      console.error("[Curriculum] Failed to derive combinedQuestions:", e);
      return [];
    }
  }, [deferredCombinedChapters, deferredQuestionsStore]);

  // Resolve /question/:id deep-link for Testbook-style Google Search landing
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const path = window.location.pathname || '';
    const hasQuestionPath = path.startsWith('/question/');
    const hasQuestionQuery = window.location.search.includes('question=');
    if (!hasQuestionPath && !hasQuestionQuery) return;
    const match = path.match(/^\/question\/([^/]+)\/?$/i);
    const paramQ = new URLSearchParams(window.location.search).get('question');
    const rawId = match?.[1] ? safeDecodeURIComponent(match[1]) : paramQ ? paramQ.trim() : '';
    if (!rawId) return;

    let cancelled = false;
    const localMatch = combinedQuestions.find((q) => q.id === rawId);
    if (localMatch) {
      setSeoLandingQuestion(localMatch);
      updateSEOHead({
        title: `${localMatch.text.slice(0, 44).trim()}… | DishaPYQ`,
        description: `${localMatch.text.slice(0, 105).trim()} — Official answer & Hindi explanation on DishaPYQ.`,
        canonicalUrl: `https://dishapyq.online/question/${encodeURIComponent(localMatch.id)}`,
        ogType: 'article',
        jsonLdSchemas: buildQuestionQAPageSchemas(localMatch, 'https://dishapyq.online'),
      });
      return;
    }

    (async () => {
      try {
        const { supabase } = await import('./lib/supabase');
        const { CORE_QUESTION_SELECT, STRUCTURED_QUESTION_SELECT, isMissingColumnError, mapSupabaseQuestionRow } = await import('./utils/supabaseSyncService');
        let { data, error }: { data: any[] | null; error: any } = await supabase
          .from('questions')
          .select(STRUCTURED_QUESTION_SELECT)
          .eq('id', rawId)
          .limit(1);
        if (error && isMissingColumnError(error)) {
          const retry = await supabase
            .from('questions')
            .select(CORE_QUESTION_SELECT)
            .eq('id', rawId)
            .limit(1);
          data = retry.data as any[] | null;
        }
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          const mapped: Question = mapSupabaseQuestionRow(data[0]);
          setSeoLandingQuestion(mapped);
          updateSEOHead({
            title: `${mapped.text.slice(0, 44).trim()}… | DishaPYQ`,
            description: `${mapped.text.slice(0, 105).trim()} — Official answer & Hindi explanation on DishaPYQ.`,
            canonicalUrl: `https://dishapyq.online/question/${encodeURIComponent(mapped.id)}`,
            ogType: 'article',
            jsonLdSchemas: buildQuestionQAPageSchemas(mapped, 'https://dishapyq.online'),
          });
        }
      } catch (err) {
        console.warn('[SEO Question Landing] Failed to fetch question:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [combinedQuestions]);

  const chaptersMap = React.useMemo(() => {
    try {
      return getCombinedChaptersMap(combinedChapters);
    } catch (e) {
      console.error("[Curriculum] Failed to derive chaptersMap:", e);
      return {} as Record<string, Chapter>;
    }
  }, [combinedChapters]);

  const questionsMap = React.useMemo(() => {
    try {
      return getCombinedQuestionsMap(combinedQuestions);
    } catch (e) {
      console.error("[Curriculum] Failed to derive questionsMap:", e);
      return {} as Record<string, Question>;
    }
  }, [combinedQuestions]);

  React.useEffect(() => {
    const openDrawer = () => setIsStudentDrawerOpen(true);
    window.addEventListener("disha_open_student_drawer", openDrawer);
    return () => window.removeEventListener("disha_open_student_drawer", openDrawer);
  }, []);

  const drawerStats = React.useMemo(() => {
    if (!isStudentDrawerOpen) {
      return { attemptedCount: 0, correctCount: 0, accuracy: 0 };
    }
    let attempted = 0;
    let correct = 0;
    for (let i = 0; i < combinedQuestions.length; i++) {
      const q = combinedQuestions[i];
      if (!q?.id) continue;
      const p = progressStore?.[q.id];
      if (p && p.status !== "unattempted") {
        attempted++;
        if (p.status === "correct") correct++;
      }
    }
    return {
      attemptedCount: attempted,
      correctCount: correct,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
    };
  }, [isStudentDrawerOpen, combinedQuestions, progressStore]);

  // Curriculum handlers are now managed by useCurriculumManager

  const handleAddSubTopic = React.useCallback(async (topicId: string, newSubTopic: SubTopic) => {
    const subTopicToSave: SubTopic = {
      ...newSubTopic,
      topicId: topicId || newSubTopic.topicId,
      isUserAdded: true,
    };
    addToast('info', 'Saving...', 'Saving sub-topic...');
    const { saveSubTopicToSupabase } = await import('./utils/supabaseSyncService');
    const res = await saveSubTopicToSupabase(subTopicToSave);
    if (res.success) {
      setQuestionsStore((prev) => {
        const nextStore = addSubTopic(prev, subTopicToSave, topicId);
        saveUserQuestionsStore(nextStore);
        return nextStore;
      });
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', res.message);
        triggerDatabaseSavedToast({
          title: 'Sub-Topic Saved!',
          message: `Sub-Topic "${subTopicToSave.title || subTopicToSave.hindiTitle}" saved to Supabase and live!`,
          itemName: subTopicToSave.title,
        });
      } else {
        addToast('info', 'Saved Locally', res.message);
      }
    } else {
      addToast('error', 'Save Error', res.message);
      throw new Error(res.message);
    }
  }, [setQuestionsStore, addToast]);

  const handleEditSubTopic = React.useCallback(async (updatedSubTopic: SubTopic) => {
    const subTopicToSave: SubTopic = {
      ...updatedSubTopic,
      isUserAdded: true,
    };
    addToast('info', 'Saving...', 'Saving sub-topic...');
    const { saveSubTopicToSupabase } = await import('./utils/supabaseSyncService');
    const res = await saveSubTopicToSupabase(subTopicToSave);
    if (res.success) {
      setQuestionsStore((prev) => {
        const nextStore = editSubTopic(prev, subTopicToSave);
        saveUserQuestionsStore(nextStore);
        return nextStore;
      });
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', res.message);
        triggerDatabaseSavedToast({
          title: 'Sub-Topic Updated!',
          message: `Sub-Topic "${subTopicToSave.title || subTopicToSave.hindiTitle}" updated in Supabase!`,
          itemName: subTopicToSave.title,
        });
      } else {
        addToast('info', 'Saved Locally', res.message);
      }
    } else {
      addToast('error', 'Save Error', res.message);
    }
  }, [setQuestionsStore, addToast]);

  const handleDeleteSubTopic = React.useCallback(async (subTopicId: string) => {
    addToast('info', 'Deleting...', 'Deleting sub-topic...');
    const { deleteSubTopicFromSupabase } = await import('./utils/supabaseSyncService');
    const res = await deleteSubTopicFromSupabase(subTopicId);
    if (res.success) {
      setQuestionsStore((prev) => {
        const nextStore = deleteSubTopic(prev, subTopicId);
        saveUserQuestionsStore(nextStore);
        return nextStore;
      });
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', res.message);
        triggerAdminToast(
          'delete',
          'Sub-Topic Removed',
          'The sub-topic was removed and its MCQs remain safely in the parent Topic.'
        );
      } else {
        addToast('info', 'Deleted Locally', res.message);
      }
    } else {
      addToast('error', 'Delete Error', res.message);
    }
  }, [setQuestionsStore, addToast]);

  const handleImportQuestions = async (newQuestions: Question[], alreadyCommitted: boolean = false, cloudSynced?: boolean) => {
    const isConfirmedCloudSynced =
      alreadyCommitted &&
      cloudSynced !== false &&
      newQuestions.every((q) => q.syncStatus !== "pending");

    if (isConfirmedCloudSynced) {
      // Confirmed in Supabase: place in cloudCacheQuestions and remove from customQuestions
      setQuestionsStore((prev) => {
        const currentCache = prev.cloudCacheQuestions || [];
        const cacheMap = new Map<string, Question>();
        currentCache.forEach((q) => cacheMap.set(q.id, q));
        newQuestions.forEach((q) => cacheMap.set(q.id, { ...q, syncStatus: "synced" }));
        const dedupedCache = Array.from(cacheMap.values());

        const newIds = new Set(newQuestions.map((q) => q.id));
        const updatedCustom = (prev.customQuestions || []).filter((q) => !newIds.has(q.id));

        const nextStore = {
          ...prev,
          cloudCacheQuestions: dedupedCache,
          customQuestions: updatedCustom,
        };
        saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
        return nextStore;
      });
      addToast('success', 'Import Success', `${newQuestions.length} question(s) added and synced!`);
      triggerDatabaseSavedToast({
        type: "add",
        title: "Questions Live in Supabase!",
        message: `${newQuestions.length} new question(s) saved to Supabase and live in the app.`,
        count: newQuestions.length,
      });
      return;
    }

    if (alreadyCommitted) {
      // Committed locally FIRST (background cloud sync may be in flight): keep safely in customQuestions
      const pendingQuestions: Question[] = newQuestions.map((q) => ({
        ...q,
        isUserAdded: true,
        syncStatus: "pending",
      }));
      setQuestionsStore((prev) => {
        const customMap = new Map<string, Question>();
        (prev.customQuestions || []).forEach((q) => q?.id && customMap.set(q.id, q));
        pendingQuestions.forEach((q) => q?.id && customMap.set(q.id, q));
        const nextStore = {
          ...prev,
          customQuestions: Array.from(customMap.values()),
        };
        saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
        return nextStore;
      });
      addToast(
        'info',
        'Saved Locally (Syncing...)',
        `${newQuestions.length} question(s) saved locally. Cloud sync is running in the background.`
      );
      return;
    }

    const pendingDrafts: Question[] = newQuestions.map((q) => ({
      ...q,
      isUserAdded: true,
      syncStatus: "pending",
    }));
    setQuestionsStore((prev) => {
      const customMap = new Map<string, Question>();
      (prev.customQuestions || []).forEach((q) => q?.id && customMap.set(q.id, q));
      pendingDrafts.forEach((q) => q?.id && customMap.set(q.id, q));
      const nextStore = {
        ...prev,
        customQuestions: Array.from(customMap.values()),
      };
      saveUserQuestionsStore(nextStore, { changedQuestions: pendingDrafts });
      return nextStore;
    });

    import('./utils/supabaseSyncService').then(async ({ upsertQuestionsToSupabase }) => {
      const commitRes = await upsertQuestionsToSupabase(pendingDrafts);
      const syncedIdSet = new Set<string>(
        commitRes.cloudSynced
          ? pendingDrafts.map((q) => q.id)
          : Array.isArray(commitRes.syncedIds)
          ? commitRes.syncedIds
          : []
      );
      if (syncedIdSet.size > 0) {
        setQuestionsStore((prev) => {
          const cacheMap = new Map<string, Question>();
          (prev.cloudCacheQuestions || []).forEach((q) => q?.id && cacheMap.set(q.id, q));
          pendingDrafts.forEach((q) => {
            if (q?.id && syncedIdSet.has(q.id)) {
              cacheMap.set(q.id, { ...q, syncStatus: "synced" });
            }
          });
          const nextStore = {
            ...prev,
            cloudCacheQuestions: Array.from(cacheMap.values()),
            customQuestions: (prev.customQuestions || []).filter((q) => !syncedIdSet.has(q.id)),
          };
          saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
          return nextStore;
        });
      }
      if (commitRes.success && commitRes.cloudSynced) {
        addToast('success', 'Backend Sync Success', commitRes.message);
        triggerDatabaseSavedToast({
          type: "add",
          title: "Questions Live in Supabase!",
          message: `${newQuestions.length} new question(s) saved to Supabase and live in the app.`,
          count: newQuestions.length,
        });
      } else if (commitRes.success) {
        addToast('info', 'Saved Locally (Auto-Syncing...)', commitRes.message || 'Saved locally; background sync will retry automatically.');
      } else {
        addToast('error', 'Save Notice', commitRes.message || 'Failed to save questions');
      }
    }).catch((saveErr: any) => {
      addToast('error', 'Save Error', saveErr?.message || 'Error saving questions to cloud');
    });
  };

  const handleEditQuestion = async (updatedQuestion: Question) => {
    const { editQuestionInStore } = await import('./utils/questionsStorage');
    const nextStore = editQuestionInStore(questionsStore, updatedQuestion);
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);
    const { upsertQuestionsToSupabase } = await import('./utils/supabaseSyncService');
    const res = await upsertQuestionsToSupabase([updatedQuestion]);
    if (res.success) {
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', 'Question updated in Supabase!');
        triggerDatabaseSavedToast({
          type: "update",
          title: "Question Updated in Supabase!",
          message: "Question details have been updated live in Supabase.",
        });
      } else {
        addToast('info', 'Saved Locally', res.message);
      }
    } else {
      addToast('error', 'Save Error', res.message);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    const nextStore = bulkDeleteQuestions(questionsStore, [questionId]);
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);

    const { deleteQuestionFromSupabase } = await import('./utils/supabaseSyncService');
    const res = await deleteQuestionFromSupabase(questionId);
    if (res.success) {
      if (res.cloudSynced) {
        addToast('success', 'Moved to Recycle Bin', 'Question moved to Recycle Bin (Supabase synced)!');
        triggerAdminToast(
          "delete",
          "Question Moved to Recycle Bin",
          "The question has been safely moved to Question Recycle Bin for recovery.",
        );
      } else {
        addToast('info', 'Moved to Recycle Bin Locally', res.message);
      }
    } else {
      addToast('error', 'Delete Error', res.message);
    }
  };

  const handleBulkDeleteQuestions = async (questionIds: string[]) => {
    if (!questionIds || questionIds.length === 0) return;

    const nextStore = bulkDeleteQuestions(questionsStore, questionIds);
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);

    const { deleteQuestionsBulkFromSupabase } = await import('./utils/supabaseSyncService');
    const res = await deleteQuestionsBulkFromSupabase(questionIds);
    if (res.success) {
      if (res.cloudSynced) {
        addToast('success', 'Moved to Recycle Bin', `${questionIds.length} question(s) moved to Recycle Bin!`);
        triggerAdminToast(
          "delete",
          "Questions Moved to Recycle Bin",
          `${questionIds.length} question(s) moved to Recycle Bin. You can restore them anytime.`,
          { count: questionIds.length }
        );
      } else {
        addToast('info', 'Moved to Recycle Bin Locally', res.message || `${questionIds.length} question(s) moved to Recycle Bin.`);
      }
    } else {
      addToast('error', 'Delete Error', res.message || 'Failed to delete questions');
    }
  };

  const handleBulkMoveQuestions = async (
    questionIds: string[],
    targetChapterId: string,
    targetTopicId: string,
    targetSubTopicId?: string
  ) => {
    const questionsMap = getCombinedQuestionsMap(combinedQuestions);
    const targetChapter = combinedChapters.find(c => c.id === targetChapterId);
    const targetSubjectId = targetChapter?.subjectId;
    const normalizedSubTopicId = targetSubTopicId || null;

    // 1. Move questions in Supabase using authoritative update
    const { moveQuestionsInSupabase } = await import('./utils/supabaseSyncService');
    const cloudRes = await moveQuestionsInSupabase(
      questionIds,
      targetChapterId,
      targetTopicId,
      targetSubjectId,
      questionsMap,
      normalizedSubTopicId
    );

    // 2. Synchronize store locally only after cloud execution
    const nextStore = bulkMoveQuestions(
      questionsStore,
      questionIds,
      targetChapterId,
      targetTopicId,
      questionsMap,
      targetSubjectId,
      normalizedSubTopicId
    );
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);

    if (cloudRes.success) {
      addToast(
        'success',
        'Supabase Move',
        `${cloudRes.movedCount} question(s) moved to "${targetChapter?.title || "selected chapter"}" successfully!`
      );
    } else {
      addToast('error', 'Move Error', cloudRes.message);
    }
  };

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

  // ─── ROOT AUTH GATE ──────────────────────────────────────────────────────────
  // 1. Session check in-flight: Show unified branded splash screen (matches #initial-app-splash seamlessly).
  //    Exempt: web public SEO routes (see isBootSplashExempt) — shell renders now,
  //    auth resolves in the background (profile is already sync-loaded above).
  if (!isAuthReady && !isBootSplashExempt()) {
    return (
      <BootSplashScreen
        message="Loading your study space..."
        onContinue={() => setIsAuthReady(true)}
        showContinueAfterMs={1000}
      />
    );
  }

  // P1 splash exit overlay: rendered over whichever gate/shell appears next
  // while the splash fades out (320ms), replacing the previous hard cut.
  const bootSplashOverlay = bootSplashPhase === 'exiting' ? (
    <BootSplashScreen key="boot-splash-exit" exiting message="Loading your study space..." />
  ) : null;

  // 2. Access & Authentication Gate:
  // - Authenticated cloud users have full access across the entire app.
  // - Guest users (when guest_mode feature flag is enabled) have access to study materials (Home, Syllabus, Practice, etc.).
  // - Protected administrative routes ('admin') strictly require authenticated staff credentials.
  // - Legal/policy routes (Terms, Privacy, Disclaimer, Contact, About) remain accessible for Play Store & Cashfree compliance.
  const isProfileAuth = Boolean(userProfile && isProfileAuthenticated(userProfile));
  const isGuestActive = Boolean(
    (userProfile && userProfile.id === 'guest') ||
    safeGetLocalStorageItem('disha_guest_mode_active') === 'true'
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
          setActiveTab('admin');
        }
      : undefined;
    const hardLockFallback = (
      <div className="max-w-sm w-full mx-4 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-6 text-center space-y-4 shadow-2xl">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {updateInfo.title || 'Critical Update Required'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {updateInfo.message || 'Please update DishaPYQ to continue using the app.'}
        </p>
        <a
          href={updateInfo.downloadUrl || 'https://play.google.com/store/apps/details?id=com.rajexam.prep'}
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
    return (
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
    );
  }

  // If unauthenticated user tries to open the Admin Panel:
  if (activeTab === 'admin' && !isProfileAuth) {
    return (
      <>
        {bootSplashOverlay}
      <React.Suspense fallback={<TabContentSkeleton className="min-h-[60dvh] py-8" />}>
        <ToastNotificationContainer toasts={toasts} onDismiss={handleDismissToast} />
        <LoginPage
          isMandatory={false}
          allowGuestMode={isFeatureEnabled('guest_mode')}
          onClose={() => setActiveTab('home')}
          onLoginSuccess={(profile: UserProfile) => {
            setUserProfile(profile);
            const isAuth = isProfileAuthenticated(profile);
            setIsAuthenticated(isAuth);
            saveUserProfile(profile);
            if (isAuth) {
              safeRemoveLocalStorageItem('disha_guest_mode_active');
            } else {
              safeSetLocalStorageItem('disha_guest_mode_active', 'true');
            }
            setIsLoginOpen(false);
            if (isUserAdmin(profile)) {
              warmAdminChunks();
              setActiveTab('admin');
            } else {
              const returnTab = loginReturnTabRef.current && loginReturnTabRef.current !== 'admin' ? loginReturnTabRef.current : 'home';
              setActiveTab(returnTab);
              maybeShowPostLoginPlayStorePrompt(profile);
            }
          }}
        />
      </React.Suspense>
      </>
    );
  }

  // Login / Guest Gate: Splash -> Sign In / Create Account (or Continue as Guest when enabled).
  if (!hasAppAccess && !allowLegalRoute) {
    const guestAllowed = isFeatureEnabled('guest_mode');
    return (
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
                  safeSetLocalStorageItem('disha_guest_mode_active', 'true');
                  setIsAuthenticated(false);
                  setActiveTab(loginReturnTabRef.current || 'home');
                }
              : undefined
          }
          onLoginSuccess={(profile: UserProfile) => {
            setUserProfile(profile);
            const isAuth = isProfileAuthenticated(profile);
            setIsAuthenticated(isAuth);
            saveUserProfile(profile);
            if (!isAuth) {
              safeSetLocalStorageItem('disha_guest_mode_active', 'true');
            } else {
              safeRemoveLocalStorageItem('disha_guest_mode_active');
            }
            setIsLoginOpen(false);
            if (isUserAdmin(profile)) {
              warmAdminChunks();
              setActiveTab('admin');
            } else {
              const returnTab = loginReturnTabRef.current && loginReturnTabRef.current !== 'admin' ? loginReturnTabRef.current : 'home';
              setActiveTab(returnTab);
              maybeShowPostLoginPlayStorePrompt(profile);
            }
          }}
        />
      </React.Suspense>
      </>
    );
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
      <main className="flex-1 pb-28">
        {isUserBlocked ? (
          <div className="max-w-xl mx-auto my-12 px-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 sm:p-8 bg-white dark:bg-ink-800 rounded-3xl border-2 border-rose-500/30 shadow-2xl text-center space-y-6">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-center text-rose-600 dark:text-rose-400 shadow-sm">
                <Ban className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {userProfile?.accountRestrictedUntil && Date.parse(userProfile.accountRestrictedUntil) > Date.now() && !userProfile?.blocked
                    ? "Account Temporarily Restricted"
                    : "Account Suspended"}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Your student account has been restricted under administrative review or security policy. You cannot currently access quizzes, live tests, or AI services.
                </p>
                {userProfile?.restrictionReason && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Reason: {userProfile.restrictionReason}
                  </p>
                )}
                {userProfile?.accountRestrictedUntil && Date.parse(userProfile.accountRestrictedUntil) > Date.now() && (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Restricted until: {new Date(userProfile.accountRestrictedUntil).toLocaleString()}
                  </p>
                )}
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1.5 text-left">
                <p className="font-semibold text-slate-700 dark:text-slate-300">Contact for Support & Appeals:</p>
                <p className="tabular-nums text-disha-purple dark:text-disha-purple-light select-all">disha2020prep@gmail.com</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-ui cursor-pointer inline-flex items-center gap-2 shadow-md"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
        <RouteErrorBoundary tabName={activeTab} onNavigateHome={() => React.startTransition(() => setActiveTab('home'))}>
        <motion.div
          key={activeTab}
          initial={activeTab === 'home' ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.14, ease: [0.2, 0, 0, 1] }}
        >
        <React.Suspense fallback={<TabContentSkeleton className="min-h-[60dvh] py-8" />}>
        {activeTab === 'home' && (
          <HomeTab
            progressStore={progressStore}
            settings={settings}
            subjects={combinedSubjects}
            questions={combinedQuestions}
            chapters={combinedChapters}
            userProfile={userProfile}
            isAuthenticated={isAuthenticated}
            unreadNotificationsCount={unreadNotificationsCount}
            notifications={notifications}
            onOpenNotifications={() => React.startTransition(() => setActiveTab('notifications'))}
            onOpenNotificationTarget={handleNotificationDestination}
            onOpenLogin={() => setIsLoginOpen(true)}
            onStartSession={handleStartSession}
            onNavigateToChapter={(chapId) => {
              const targetChapter = combinedChapters.find((c) => c.id === chapId);
              React.startTransition(() => {
                setSelectedSubjectId(targetChapter?.subjectId || null);
                setSelectedChapterId(chapId);
                setActiveTab('topics');
              });
            }}
            onSelectSubject={(subId) => {
              React.startTransition(() => {
                setSelectedSubjectId(subId);
                setSelectedChapterId(null);
                setActiveTab('topics');
              });
            }}
            onShowAddSubject={() => setIsAddSubjectOpen(true)}
            onNavigateTab={(tab) => React.startTransition(() => setActiveTab(tab))}
            onOpenExamAnalyzer={() => {
              const access = canAccess('omr_scanner', userProfile);
              if (!access.allowed) {
                window.dispatchEvent(new CustomEvent('disha_open_premium_modal', { detail: { trigger: 'omr_scanner', message: access.message } }));
                return;
              }
              setIsExamAnalyzerOpen(true);
            }}
            onOpenLiveBattle={() => {
              const access = canAccess('live_battle', userProfile);
              if (!access.allowed) {
                window.dispatchEvent(new CustomEvent('disha_open_premium_modal', { detail: { trigger: 'live_battle', message: access.message } }));
                return;
              }
              setBattleInitialRoomCode('');
              setIsLiveBattleOpen(true);
            }}
            onOpenScheduledBattle={(roomCode) => {
              if (!isFeatureEnabled('live_battle')) {
                addToast('info', 'Feature Unavailable', 'Live Battle अभी उपलब्ध नहीं है।');
                return;
              }
              setBattleInitialRoomCode(roomCode);
              setIsLiveBattleOpen(true);
            }}
            onOpenPremium={() => {
              setPremiumFeatureTrigger('general');
              setIsPremiumModalOpen(true);
            }}
            onOpenMenu={() => setIsStudentDrawerOpen(true)}
            onToggleDarkMode={handleCycleTheme}
            onLogout={handleLogout}
          />
        )}

        {activeTab === 'topics' && (
          <TopicsTab
            progressStore={progressStore}
            subjects={combinedSubjects}
            chapters={combinedChapters}
            questionsStore={questionsStore}
            selectedSubjectId={selectedSubjectId}
            onSelectSubject={(subId: string | null) => setSelectedSubjectId(subId)}
            selectedChapterId={selectedChapterId}
            onSelectChapter={(chapId: string | null) => setSelectedChapterId(chapId)}
            selectedTopicId={selectedTopicId}
            onSelectTopic={(topId: string | null) => setSelectedTopicId(topId)}
            selectedSubTopicId={selectedSubTopicId}
            onSelectSubTopic={(subTopId: string | null) => setSelectedSubTopicId(subTopId)}
            onStartSession={handleStartSession}
            onOpenPDFExport={(config) => {
              if (!isFeatureEnabled('pdf_export') && !isAdmin) {
                showAppToast(
                  "PDF डाउनलोड सुविधा अभी अस्थायी रूप से बंद है। कृपया कुछ देर बाद पुनः प्रयास करें।",
                  "info",
                  "PDF Export"
                );
                return;
              }
              const access = canAccess('pdf_export', userProfile);
              if (!access.allowed && !isAdmin) {
                window.dispatchEvent(new CustomEvent('disha_open_premium_modal', { detail: { trigger: 'pdf_export', message: access.message } }));
                return;
              }
              setPdfInitialContext(config || null);
              setIsPDFOpen(true);
            }}
            isAdmin={isAdmin}
            isPremiumUser={premium.isPremium}
            onOpenPremium={() => setIsPremiumModalOpen(true)}
            onEditTopic={(topic: Topic) => handleEditTopic(topic)}
            onOpenPYQVault={() => React.startTransition(() => setActiveTab('pyq_vault'))}
            onBack={() => {
              // Hierarchical state-aware back navigation
              if (selectedSubTopicId) {
                setSelectedSubTopicId(null);
              } else if (selectedTopicId) {
                setSelectedTopicId(null);
              } else if (selectedChapterId) {
                setSelectedChapterId(null);
              } else if (selectedSubjectId) {
                setSelectedSubjectId(null);
              } else {
                handleNavigateBackTab();
              }
            }}
          />
        )}

        {activeTab === 'pyq_vault' && (
          <PYQVaultTab
            onStartSession={handleStartSession}
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onBack={handleNavigateBackTab}
            isAdmin={isAdmin}
            onOpenAdminManage={() => setActiveTab('admin')}
            examSlug={(() => {
              if (typeof window === "undefined") return null;
              const m = window.location.pathname.replace(/\/+$/, "").match(/^\/exam\/(.+)$/i);
              return m ? safeDecodeURIComponent(m[1]) : null;
            })()}
            onExamPapersAvailabilityChange={setExamHubHasPapers}
          />
        )}

        {activeTab === 'current_affairs' && (
          <CurrentAffairsTab
            onStartSession={handleStartSession}
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onBack={handleNavigateBackTab}
            isAdmin={isAdmin}
            onOpenAdminManage={() => setActiveTab('admin')}
          />
        )}

        {activeTab === 'live_tests' && (
          <LiveTestsTab
            onStartSession={handleStartSession}
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onBack={handleNavigateBackTab}
            isAdmin={isAdmin}
            onOpenAdminManage={() => setActiveTab('admin')}
            onOpenScheduledBattle={(roomCode) => {
              if (!isFeatureEnabled('live_battle')) {
                addToast('info', 'Feature Unavailable', 'Live Battle अभी उपलब्ध नहीं है।');
                return;
              }
              setBattleInitialRoomCode(roomCode);
              setIsLiveBattleOpen(true);
            }}
            userProfile={userProfile}
          />
        )}

        {activeTab === 'test_series' && (
          <TestSeriesPage
            coachingId={selectedCoachingId}
            examId={selectedExamId}
            seriesId={selectedSeriesId}
            onNavigate={(cId, eId, sId) => {
              setSelectedCoachingId(cId || null);
              setSelectedExamId(eId || null);
              setSelectedSeriesId(sId || null);
            }}
            onStartSession={handleStartSession}
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onBack={handleNavigateBackTab}
            isAdmin={isAdmin}
            onOpenAdminManage={() => setActiveTab('admin')}
            userProfile={userProfile}
          />
        )}

        {activeTab === 'wrong' && (
          <WrongTab
            progressStore={progressStore}
            questions={combinedQuestions}
            chapters={combinedChapters}
            onStartSession={handleStartSession}
            onBack={handleNavigateBackTab}
            onToggleBookmark={handleToggleBookmark}
            onSelectWrongChapter={(chapId: string) => setSelectedChapterId(chapId)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            user={userProfile}
            isAuthenticated={isAuthenticated}
            onOpenLogin={() => setIsLoginOpen(true)}
            progressStore={progressStore}
            settings={settings}
            questions={combinedQuestions}
            onUpdateSettings={(newSettings: Partial<AppSettings>) => setSettings(prev => ({ ...prev, ...newSettings }))}
            onUpdateProfile={(updatedProfile: UserProfile) => {
              setUserProfile(updatedProfile);
              saveUserProfile(updatedProfile);
            }}
            onResetProgress={() => {
              updateProgress(() => ({}));
              safeRemoveLocalStorageItem("disha_user_progress_v2");
              safeRemoveLocalStorageItem("disha2020_progress");
              safeRemoveLocalStorageItem("economic_survey_progress_v2");
              safeRemoveLocalStorageItem("economic_survey_study_history_v2");
              safeRemoveLocalStorageItem("economic_survey_question_perf_v1");
              safeRemoveLocalStorageItem("economic_survey_attempts_log_v1");
              safeRemoveLocalStorageItem("economic_survey_smart_tests_v1");
              safeRemoveLocalStorageItem("economic_survey_test_history_v1");
              safeRemoveLocalStorageItem("disha2020_smart_test_records_v1");
              safeRemoveLocalStorageItem("remix_rajprep_live_submissions_v1");
              safeRemoveLocalStorageItem("remix_rajprep_pyq_attempts_v2");
              const uid = userProfile?.id && userProfile.id !== "student_default" ? userProfile.id : "guest";
              safeRemoveLocalStorageItem(`disha_daily_streak_v1_${uid}`);
              if (userProfile) {
                const resetProf: UserProfile = { ...userProfile, streakDays: 0, streak: 0 };
                setUserProfile(resetProf);
                saveUserProfile(resetProf);
              }
            }}
            onLogout={handleLogout}
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onBack={handleNavigateBackTab}
            onOpenPremium={() => {
              setPremiumFeatureTrigger('profile');
              setIsPremiumModalOpen(true);
            }}
          />
        )}

        {activeTab === 'admin' && isAdmin && !serverVerifiedAdmin && (
          <div className="min-h-[50dvh] flex flex-col items-center justify-center gap-4 px-4 text-center">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {adminVerifyTimedOut ? "Server verification is taking too long…" : "Verifying staff access…"}
            </p>
            <button
              type="button"
              onClick={() => {
                safeSetSessionStorageItem("disha_admin_view_mode", "student");
                setActiveTab('home');
              }}
              className="min-h-[44px] px-4 rounded-xl bg-disha-purple text-white text-xs font-bold cursor-pointer"
            >
              Continue to student app
            </button>
          </div>
        )}

        {activeTab === 'admin' && isAdmin && serverVerifiedAdmin && (
          <AdminErrorBoundary>
            <AdminTab
              themeMode={settings.darkMode ? "dark" : "light"}
              onCycleTheme={handleCycleTheme}
              onSetThemeMode={handleSetThemeMode}
              userProfile={userProfile}
              subjects={combinedSubjects}
              chapters={combinedChapters}
              questionsStore={questionsStore}
              onStoreUpdated={(next: any) => {
                 setQuestionsStore(next);
                 saveUserQuestionsStore(next);
              }}
              onDeleteSubject={handleDeleteSubject}
              onDeleteChapter={handleDeleteChapter}
              onDeleteSubTopic={handleDeleteSubTopic}
              onEditSubTopic={handleEditSubTopic}
              onShowAddSubject={() => setIsAddSubjectOpen(true)}
              onShowAddChapter={(subId?: string) => {
                setAddChapterSubjectId(subId || undefined);
                setIsAddChapterOpen(true);
              }}
              onShowAddTopic={(subId?: string, chapId?: string) => {
                setAddTopicSubjectId(subId || undefined);
                setAddTopicChapterId(chapId || undefined);
                setIsAddTopicOpen(true);
              }}
              onShowAddSubTopic={(subId?: string, chapId?: string, topId?: string) => {
                setAddSubTopicSubjectId(subId || undefined);
                setAddSubTopicChapterId(chapId || undefined);
                setAddSubTopicTopicId(topId || undefined);
                setIsAddSubTopicOpen(true);
              }}
              onShowManageSyllabus={() => setIsManageSyllabusOpen(true)}
              onShowAddQuestions={(chapId?: string, topId?: string, subId?: string, method?: any, subtopicId?: string) => {
                setAddQuestionsChapterId(chapId || undefined);
                setAddQuestionsTopicId(topId || undefined);
                setAddQuestionsSubjectId(subId || undefined);
                setAddQuestionsSubTopicId(subtopicId || undefined);
                setAddQuestionsMethod((method as any) || "paste");
                setIsAddQuestionsOpen(true);
              }}
              onShowAIImport={() => setIsAIImportOpen(true)}
              onShowHTMLImport={() => {
                setHtmlImportChapterId(undefined);
                setHtmlImportTopicId(undefined);
                setHtmlImportSubTopicId(undefined);
                setIsHTMLImportOpen(true);
              }}
              onShowManageExamCategories={() => setIsManageCategoriesOpen(true)}
              onBulkDeleteQuestions={(ids: string[]) => handleBulkDeleteQuestions(ids)}
              onEditQuestion={(q: any) => handleEditQuestion(q)}
              onDeleteQuestion={(id: string) => handleDeleteQuestion(id)}
              onBulkMoveQuestions={(ids: string[], targetChId: string, targetTopId: string, targetSubId?: string) =>
                handleBulkMoveQuestions(ids, targetChId, targetTopId, targetSubId)
              }
              onLogout={handleLogout}
              onExitAdmin={() => {
                safeSetSessionStorageItem("disha_admin_view_mode", "student");
                setActiveTab('home');
              }}
            />
          </AdminErrorBoundary>
        )}

        {activeTab === 'notifications' && (
          <NotificationsPage
            notifications={notifications}
            onUpdateNotifications={handleUpdateNotifications}
            onRefresh={syncAllNotifications}
            onBack={handleNavigateBackTab}
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onOpenTarget={handleNotificationDestination}
            onStartSession={handleStartSession}
            onOpenFullExam={() => setIsFullExamOpen(true)}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsTab
            progressStore={progressStore}
            settings={settings}
            subjects={combinedSubjects}
            chapters={combinedChapters}
            questions={combinedQuestions}
            userProfile={userProfile}
            onStartSession={handleStartSession}
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onSelectSubject={(subId: string) => {
              setSelectedSubjectId(subId);
              setSelectedChapterId(null);
              setActiveTab('topics');
            }}
            onBack={handleNavigateBackTab}
          />
        )}

        {activeTab === 'ai_notes' && (
          <AIVideoNotesTab
            onNavigateTab={(tab: ActiveTab) => setActiveTab(tab)}
            onBack={handleNavigateBackTab}
            personalGeminiKey={
              settings.aiMode === 'personal_keys'
                ? (settings.geminiApiKey?.trim() ||
                  settings.personalAiKeys?.find((k) => k.enabled && k.provider === 'gemini')?.apiKey)
                : undefined
            }
          />
        )}

        {activeTab === 'pricing' && (
          <PricingPage
            onNavigateHome={() => setActiveTab('home')}
            onStartPracticing={() => setActiveTab('topics')}
            onOpenPremium={() => setIsPremiumModalOpen(true)}
            vipEnabled={vipProgramOn}
          />
        )}

        {activeTab === 'about' && (
          <AboutPage
            onNavigateHome={() => setActiveTab('home')}
            onStartPracticing={() => setActiveTab('topics')}
            onOpenPrivacyPolicy={() => setActiveTab('privacy-policy')}
            onOpenTerms={() => setActiveTab('terms-of-service')}
            onOpenContact={() => setActiveTab('contact')}
            onOpenDisclaimer={() => setActiveTab('disclaimer')}
          />
        )}

        {activeTab === 'privacy-policy' && (
          <PrivacyPolicyPage
            onNavigateHome={() => setActiveTab('home')}
            onStartPracticing={() => setActiveTab('topics')}
            onOpenAbout={() => setActiveTab('about')}
            onOpenTerms={() => setActiveTab('terms-of-service')}
            onOpenContact={() => setActiveTab('contact')}
            onOpenDisclaimer={() => setActiveTab('disclaimer')}
          />
        )}

        {activeTab === 'terms-of-service' && (
          <TermsOfServicePage
            onNavigateHome={() => setActiveTab('home')}
            onStartPracticing={() => setActiveTab('topics')}
            onOpenAbout={() => setActiveTab('about')}
            onOpenPrivacyPolicy={() => setActiveTab('privacy-policy')}
            onOpenContact={() => setActiveTab('contact')}
            onOpenDisclaimer={() => setActiveTab('disclaimer')}
          />
        )}

        {activeTab === 'contact' && (
          <ContactUsPage
            onNavigateHome={() => setActiveTab('home')}
            onStartPracticing={() => setActiveTab('topics')}
            onOpenAbout={() => setActiveTab('about')}
            onOpenPrivacyPolicy={() => setActiveTab('privacy-policy')}
            onOpenTerms={() => setActiveTab('terms-of-service')}
            onOpenDisclaimer={() => setActiveTab('disclaimer')}
          />
        )}

        {activeTab === 'disclaimer' && (
          <DisclaimerPage
            onNavigateHome={() => setActiveTab('home')}
            onStartPracticing={() => setActiveTab('topics')}
            onOpenAbout={() => setActiveTab('about')}
            onOpenPrivacyPolicy={() => setActiveTab('privacy-policy')}
            onOpenTerms={() => setActiveTab('terms-of-service')}
            onOpenContact={() => setActiveTab('contact')}
          />
        )}

        {activeTab === 'checkout' && (
          <CheckoutBridgeView onNavigateHome={() => setActiveTab('home')} />
        )}

        {activeTab === 'payment_return' && (
          <PaymentReturnView onNavigateHome={() => setActiveTab('home')} />
        )}

        {(activeTab === 'not_found' || (!isKnownTab(activeTab) && activeTab !== 'analyzer')) && (
          <NotFoundView onNavigateTab={(tab) => setActiveTab(tab)} />
        )}
        </React.Suspense>
        </motion.div>
        </RouteErrorBoundary>
        )}
      </main>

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

      {/* Center Disha AI lives inside BottomNav on all screen sizes (no duplicate floating button) */}

      {/* Disha AI Tutor Drawer / Modal */}
      {isAITutorOpen && !isUserBlocked && isFeatureEnabled('disha_ai') && (
        <OverlayErrorBoundary viewName="Disha AI Tutor" onReset={() => setIsAITutorOpen(false)}>
          <DishaAITutorModal
            isOpen={isAITutorOpen}
            onClose={() => {
              setIsAITutorOpen(false);
              setAiTutorContextQuestion(null);
            }}
            contextQuestion={aiTutorContextQuestion}
            onClearContextQuestion={() => setAiTutorContextQuestion(null)}
            progressStore={progressStore}
            chapters={combinedChapters}
            subjects={combinedSubjects}
            questions={combinedQuestions}
            onStartSession={handleStartSession}
            onNavigateTab={(tab) => {
              if (isKnownTab(tab)) {
                setActiveTab(tab as ActiveTab);
              }
            }}
          />
        </OverlayErrorBoundary>
      )}

      {/* Modals & Overlays */}
      <React.Suspense fallback={null}>
      {isLoginOpen && (
        <OverlayErrorBoundary viewName="Login Modal" onClose={() => setIsLoginOpen(false)}>
          <LoginPage
            initialMode={loginInitialMode}
            isMandatory={false}
            allowGuestMode={isFeatureEnabled('guest_mode')}
            onClose={() => setIsLoginOpen(false)}
            onLoginSuccess={(profile: any) => {
              setUserProfile(profile);
              const isAuth = isProfileAuthenticated(profile);
              setIsAuthenticated(isAuth);
              saveUserProfile(profile);
              if (isAuth) {
                safeRemoveLocalStorageItem('disha_guest_mode_active');
              } else {
                safeSetLocalStorageItem('disha_guest_mode_active', 'true');
              }
              setIsLoginOpen(false);
              if (isUserAdmin(profile)) {
                warmAdminChunks();
                setActiveTab('admin');
              } else {
                const returnTab = loginReturnTabRef.current && loginReturnTabRef.current !== 'admin' ? loginReturnTabRef.current : 'home';
                setActiveTab(returnTab);
                maybeShowPostLoginPlayStorePrompt(profile);
              }
            }}
          />
        </OverlayErrorBoundary>
      )}

      {isSettingsOpen && (
        <OverlayErrorBoundary viewName="App Settings Modal" onClose={() => setIsSettingsOpen(false)}>
          <AppSettingsModal
            settings={settings}
            onUpdateSettings={(newSettings: Partial<AppSettings>) => setSettings(prev => ({ ...prev, ...newSettings }))}
            onClose={() => setIsSettingsOpen(false)}
            userProfile={userProfile}
            onUpdateProfile={(updated) => {
              if (userProfile) {
                const merged = { ...userProfile, ...updated };
                setUserProfile(merged);
                saveUserProfile(merged);
              }
            }}
            onNavigateTab={(tab) => {
              setIsSettingsOpen(false);
              setActiveTab(tab);
            }}
            onOpenAbout={() => {
              setIsSettingsOpen(false);
              setActiveTab("about");
            }}
          />
        </OverlayErrorBoundary>
      )}

      {isPDFOpen && (isFeatureEnabled('pdf_export') || isAdmin) && (canAccess('pdf_export', userProfile).allowed || isAdmin) && (
        <OverlayErrorBoundary viewName="PDF Export Modal" onClose={() => { setIsPDFOpen(false); setPdfInitialContext(null); }}>
          <PDFExportModal
            subjects={combinedSubjects}
            chapters={combinedChapters}
            progressStore={progressStore}
            initialSubjectId={pdfInitialContext?.subjectId ?? null}
            initialChapterId={pdfInitialContext?.chapterId ?? null}
            initialTopicId={pdfInitialContext?.topicId ?? null}
            initialFilterType={pdfInitialContext?.filterType || "all"}
            onClose={() => { setIsPDFOpen(false); setPdfInitialContext(null); }}
          />
        </OverlayErrorBoundary>
      )}

      {isPlayStorePromptOpen && (
        <PlayStoreDownloadModal
          isOpen={isPlayStorePromptOpen}
          onClose={() => setIsPlayStorePromptOpen(false)}
        />
      )}

      {isFullExamOpen && (
        <OverlayErrorBoundary
          viewName="Full Exam Simulation"
          onClose={() => setIsFullExamOpen(false)}
        >
          <FullExamModal
            isOpen={isFullExamOpen}
            onClose={() => {
              setIsFullExamOpen(false);
              maybeShowPlayStorePrompt();
            }}
            allQuestions={combinedQuestions}
            chapters={combinedChapters}
            subjects={combinedSubjects}
            progressStore={progressStore}
            settings={settings}
            userProfile={userProfile}
            onOpenLogin={() => setIsLoginOpen(true)}
            onUpdateProgress={handleUpdateProgress}
            onToggleBookmark={handleToggleBookmark}
          />
        </OverlayErrorBoundary>
      )}

      {isCustomTestOpen && (
        <OverlayErrorBoundary
          viewName="Custom Test"
          onClose={() => setIsCustomTestOpen(false)}
        >
          <CustomSmartTestModal
            chapters={combinedChapters}
            allQuestions={combinedQuestions}
            perfStore={{}}
            onClose={() => setIsCustomTestOpen(false)}
            onStartTest={handleStartSession}
          />
        </OverlayErrorBoundary>
      )}

      {isLiveBattleOpen && !isUserBlocked && isFeatureEnabled('live_battle') && (
        <OverlayErrorBoundary
          viewName="Live Quiz Battle"
          onClose={() => setIsLiveBattleOpen(false)}
        >
          <LiveBattleModal
            isOpen={isLiveBattleOpen}
            initialRoomCode={battleInitialRoomCode}
            onClose={() => setIsLiveBattleOpen(false)}
          />
        </OverlayErrorBoundary>
      )}

      {isPremiumModalOpen && vipProgramOn && (
        <OverlayErrorBoundary
          viewName="Disha VIP Premium Upgrade"
          onClose={() => setIsPremiumModalOpen(false)}
        >
          <PremiumUpgradeModal
            isOpen={isPremiumModalOpen}
            onClose={() => setIsPremiumModalOpen(false)}
            currentUser={userProfile}
            featureTrigger={premiumFeatureTrigger}
            onSuccess={() => {
              setIsPremiumModalOpen(false);
            }}
            onOpenLogin={() => {
              setIsPremiumModalOpen(false);
              setIsLoginOpen(true);
            }}
          />
        </OverlayErrorBoundary>
      )}

      {!activeSession && selectedChapterId && activeTab !== 'topics' && (
        <OverlayErrorBoundary
          viewName="Chapter Detail"
          onClose={() => setSelectedChapterId(null)}
          onReset={() => setSelectedChapterId(null)}
        >
          <ChapterDetailView
            chapterId={selectedChapterId}
            chaptersMap={chaptersMap}
            selectedTopicId={selectedTopicId}
            onSelectTopic={(topId: string | null) => setSelectedTopicId(topId)}
            onBack={() => {
              // Hierarchical back: return to subject view cleanly
              setSelectedTopicId(null);
              if (selectedChapterId) {
                setSelectedChapterId(null);
              } else if (typeof window !== 'undefined' && window.history.length > 1) {
                window.history.back();
              }
            }}

            onStartSession={handleStartSession}
            onAddTopic={(chapId: string, topic: any) => handleAddTopic(chapId, topic)}
            onEditTopic={(topic: any) => handleEditTopic(topic)}
            onRemoveTopic={(topicId: string) => handleDeleteTopic(topicId)}
            onAddQuestions={(chapId?: string, topId?: string) => {
              setAddQuestionsChapterId(chapId || undefined);
              setAddQuestionsTopicId(topId || undefined);
              setAddQuestionsSubTopicId(undefined);
              setIsAddQuestionsOpen(true);
            }}
            isAdmin={isAdmin}
          />
        </OverlayErrorBoundary>
      )}

      {activeSession && (
        <OverlayErrorBoundary
          viewName="MCQ Practice Session"
          onClose={handleCloseSession}
          onReset={handleCloseSession}
        >
          <MCQSessionModal
            session={activeSession}
            settings={settings}
            userProfile={userProfile}
            questionsMap={questionsMap}
            chaptersMap={chaptersMap}
            onOpenLogin={() => setIsLoginOpen(true)}
            onUpdateProgress={handleUpdateProgress}
            onToggleBookmark={handleToggleBookmark}
            onClose={handleCloseSession}
            onStartNewSession={handleStartSession}
            onUpdateSettings={(newSet: Partial<AppSettings>) => setSettings(prev => ({ ...prev, ...newSet }))}
          />
        </OverlayErrorBoundary>
      )}

      {(activeTab === 'analyzer' || isExamAnalyzerOpen) && canAccess('omr_scanner', userProfile).allowed && (
        <OverlayErrorBoundary
          viewName="Exam Paper Analyzer"
          onClose={() => {
            setIsExamAnalyzerOpen(false);
            if (activeTab === 'analyzer') handleNavigateBackTab();
          }}
        >
          <ExamPaperAnalyzerModal
            isOpen={true}
            onClose={() => {
              setIsExamAnalyzerOpen(false);
              if (activeTab === 'analyzer') handleNavigateBackTab();
            }}
            subjects={combinedSubjects}
            chapters={combinedChapters}
            questions={combinedQuestions}
            onStartSession={handleStartSession}
            onNavigateToChapter={(chapId: string) => {
              const targetChapter = combinedChapters.find((c) => c.id === chapId);
              setSelectedSubjectId(targetChapter?.subjectId || null);
              setSelectedChapterId(chapId);
              setIsExamAnalyzerOpen(false);
              if (activeTab === 'analyzer') setActiveTab('topics');
            }}
          />
        </OverlayErrorBoundary>
      )}

      {/* Curriculum Admin Modals */}
      {isAddSubjectOpen && (
        <OverlayErrorBoundary viewName="Add Subject Modal" onClose={() => setIsAddSubjectOpen(false)}>
          <AddSubjectModal
            existingSubjectsCount={combinedSubjects.length}
            existingSubjects={combinedSubjects}
            onAddSubject={(subject: any) => handleAddSubject(subject)}
            onClose={() => setIsAddSubjectOpen(false)}
            fullPage={activeTab === 'admin'}
          />
        </OverlayErrorBoundary>
      )}

      {isAddChapterOpen && (
        <OverlayErrorBoundary viewName="Add Chapter Modal" onClose={() => setIsAddChapterOpen(false)}>
          <AddChapterModal
            chapters={combinedChapters}
            subjects={combinedSubjects}
            initialSubjectId={addChapterSubjectId}
            onAddChapter={(chapter: any) => handleAddChapter(chapter)}
            onClose={() => setIsAddChapterOpen(false)}
            fullPage={activeTab === 'admin'}
          />
        </OverlayErrorBoundary>
      )}

      {isAddTopicOpen && (
        <OverlayErrorBoundary viewName="Add Topic Modal" onClose={() => setIsAddTopicOpen(false)}>
          <AddTopicModal
            subjects={combinedSubjects}
            chapters={combinedChapters}
            initialSubjectId={addTopicSubjectId}
            initialChapterId={addTopicChapterId}
            onAddTopic={(chapId: string, topic: any) => handleAddTopic(chapId, topic)}
            onClose={() => setIsAddTopicOpen(false)}
            onOpenAddChapter={(subId?: string) => {
              setIsAddTopicOpen(false);
              setAddChapterSubjectId(subId || undefined);
              setIsAddChapterOpen(true);
            }}
            fullPage={activeTab === 'admin'}
          />
        </OverlayErrorBoundary>
      )}

      {isAddSubTopicOpen && (
        <OverlayErrorBoundary viewName="Add Sub-Topic Modal" onClose={() => setIsAddSubTopicOpen(false)}>
          <AddSubTopicModal
            subjects={combinedSubjects}
            chapters={combinedChapters}
            initialSubjectId={addSubTopicSubjectId}
            initialChapterId={addSubTopicChapterId}
            initialTopicId={addSubTopicTopicId}
            onAddSubTopic={(topId: string, subTopic: SubTopic) => handleAddSubTopic(topId, subTopic)}
            onClose={() => setIsAddSubTopicOpen(false)}
            fullPage={activeTab === 'admin'}
          />
        </OverlayErrorBoundary>
      )}

      {isManageSyllabusOpen && (
        <OverlayErrorBoundary viewName="Manage Syllabus Modal" onClose={() => setIsManageSyllabusOpen(false)}>
          <ManageSyllabusModal
            subjects={combinedSubjects}
            chapters={combinedChapters}
            onClose={() => setIsManageSyllabusOpen(false)}
            onEditSubject={(subject: any) => handleEditSubject(subject)}
            onRemoveSubject={(id: string) => handleDeleteSubject(id)}
            onEditChapter={(chapter: any) => handleEditChapter(chapter)}
            onRemoveChapter={(id: string) => handleDeleteChapter(id)}
            onEditTopic={(topic: any) => handleEditTopic(topic)}
            onRemoveTopic={(id: string, chapterId?: string) => handleDeleteTopic(id, chapterId)}
            onShowAddTopic={(subId?: string, chapId?: string) => {
              setIsManageSyllabusOpen(false);
              setAddTopicSubjectId(subId || undefined);
              setAddTopicChapterId(chapId || undefined);
              setIsAddTopicOpen(true);
            }}
            onShowAddChapter={(subId?: string) => {
              setIsManageSyllabusOpen(false);
              setAddChapterSubjectId(subId || undefined);
              setIsAddChapterOpen(true);
            }}
            fullPage={activeTab === 'admin'}
          />
        </OverlayErrorBoundary>
      )}

      {isAddQuestionsOpen && (
        <OverlayErrorBoundary
          viewName="Add Questions Modal"
          onClose={() => {
            setIsAddQuestionsOpen(false);
            setAddQuestionsSubTopicId(undefined);
          }}
        >
          <AddQuestionsModal
            chapters={combinedChapters}
            subjects={combinedSubjects}
            initialSubjectId={addQuestionsSubjectId}
            initialChapterId={addQuestionsChapterId}
            initialTopicId={addQuestionsTopicId}
            initialSubTopicId={addQuestionsSubTopicId}
            initialMethod={addQuestionsMethod}
            fullScreen={activeTab === 'admin'}
            onClose={() => {
              setIsAddQuestionsOpen(false);
              setAddQuestionsSubTopicId(undefined);
            }}
            onImportQuestions={(questions: any, committed?: boolean, cloudSynced?: boolean) =>
              handleImportQuestions(questions, !!committed, cloudSynced)
            }
          />
        </OverlayErrorBoundary>
      )}

      {isManageQuestionsOpen && (
        <OverlayErrorBoundary viewName="Manage Questions Modal" onClose={() => setIsManageQuestionsOpen(false)}>
          <ManageQuestionsModal
            chapters={combinedChapters}
            onClose={() => setIsManageQuestionsOpen(false)}
            onEditQuestion={(q: any) => handleEditQuestion(q)}
            onDeleteQuestion={(id: string) => handleDeleteQuestion(id)}
            onBulkDeleteQuestions={(ids: string[]) => handleBulkDeleteQuestions(ids)}
            onBulkMoveQuestions={(ids: string[], targetChId: string, targetTopId: string, targetSubId?: string) =>
              handleBulkMoveQuestions(ids, targetChId, targetTopId, targetSubId)
            }
            onAddQuestions={(chapId?: string, topId?: string, method?: any, subtopicId?: string) => {
              setIsManageQuestionsOpen(false);
              setAddQuestionsChapterId(chapId || undefined);
              setAddQuestionsTopicId(topId || undefined);
              setAddQuestionsSubTopicId(subtopicId || undefined);
              setAddQuestionsMethod((method as any) || "paste");
              setIsAddQuestionsOpen(true);
            }}
            onShowHTMLImport={(chapId?: string, topId?: string, subtopicId?: string) => {
              setIsManageQuestionsOpen(false);
              setHtmlImportChapterId(chapId);
              setHtmlImportTopicId(topId);
              setHtmlImportSubTopicId(subtopicId || undefined);
              setIsHTMLImportOpen(true);
            }}
          />
        </OverlayErrorBoundary>
      )}

      {isHTMLImportOpen && (
        <OverlayErrorBoundary
          viewName="HTML Import Modal"
          onClose={() => {
            setIsHTMLImportOpen(false);
            setHtmlImportSubTopicId(undefined);
          }}
        >
          <HTMLImportMCQModal
            isOpen={isHTMLImportOpen}
            chapters={combinedChapters}
            subjects={combinedSubjects}
            questionsStore={questionsStore}
            initialChapterId={htmlImportChapterId}
            initialTopicId={htmlImportTopicId}
            initialSubTopicId={htmlImportSubTopicId}
            onClose={() => {
              setIsHTMLImportOpen(false);
              setHtmlImportSubTopicId(undefined);
            }}
            onImportQuestions={(questions: any, committed?: boolean, cloudSynced?: boolean) =>
              handleImportQuestions(questions, !!committed, cloudSynced)
            }
          />
        </OverlayErrorBoundary>
      )}

      {isManageCategoriesOpen && (
        <OverlayErrorBoundary viewName="Manage Exam Categories Modal" onClose={() => setIsManageCategoriesOpen(false)}>
          <ManageExamCategoriesModal onClose={() => setIsManageCategoriesOpen(false)} fullPage={activeTab === 'admin'} />
        </OverlayErrorBoundary>
      )}

      {isAIImportOpen && (
        <OverlayErrorBoundary viewName="AI MCQ Importer Modal" onClose={() => setIsAIImportOpen(false)}>
          <AIImportModal
            isOpen={isAIImportOpen}
            questionsStore={questionsStore}
            chapters={combinedChapters}
            subjects={combinedSubjects}
            onClose={() => setIsAIImportOpen(false)}
            onImportQuestions={(questions: any, committed?: boolean, cloudSynced?: boolean) =>
              handleImportQuestions(questions, !!committed, cloudSynced)
            }
          />
        </OverlayErrorBoundary>
      )}

      {isGlobalSearchOpen && (
        <OverlayErrorBoundary viewName="Global Search Modal" onClose={() => { setIsGlobalSearchOpen(false); setGlobalSearchInitialQuery(""); }}>
          <GlobalSearchModal
            isOpen={isGlobalSearchOpen}
            onClose={() => {
              setIsGlobalSearchOpen(false);
              setGlobalSearchInitialQuery("");
            }}
            initialQuery={globalSearchInitialQuery}
            onSelectQuestion={(q: any) => {
              handleStartSession({
                title: "Targeted Question Practice",
                subtitle: `${q.examCategory || "General"} • Quick Practice`,
                questionIds: [q.id],
                extraQuestions: [q],
                source: "all-chapters",
              });
            }}
            onSelectTopic={(t: any) => {
              setSelectedTopicId(t.id);
              setActiveTab("topics");
            }}
            onSelectPaper={() => {
              setActiveTab("pyq_vault");
            }}
          />
        </OverlayErrorBoundary>
      )}

      {/* Remote Version Control & Force Update Modal */}
      {isUpdateModalOpen && (
        <OverlayErrorBoundary viewName="App Update" onReset={() => setIsUpdateDismissed(true)}>
          <React.Suspense fallback={null}>
            <AppUpdateModal
              isOpen={isUpdateModalOpen}
              updateInfo={updateInfo}
              onDismiss={() => setIsUpdateDismissed(true)}
            />
          </React.Suspense>
        </OverlayErrorBoundary>
      )}

      {/* Global Maintenance Mode Gate (Respects admin bypass & active test safety) */}
      {appConfig.maintenance?.enabled &&
        !activeSession &&
        appConfigService.isMaintenanceActive(userProfile?.email) &&
        !isAdmin && (
          <div className="fixed inset-0 z-[150] bg-slate-950/90 md:backdrop-blur-xs flex items-center justify-center p-5">
            <div className="max-w-md w-full rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-6 sm:p-8 text-center shadow-2xl space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {appConfig.maintenance.title || 'Scheduled Maintenance'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {appConfig.maintenance.message}
              </p>
              {appConfig.maintenance.estimatedEndTime && (
                <p className="text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                  Estimated Resume: {appConfig.maintenance.estimatedEndTime}
                </p>
              )}
              {appConfig.maintenance.contactSupportUrl && (
                <a
                  href={appConfig.maintenance.contactSupportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center px-4 py-2 rounded-xl bg-disha-purple text-white text-xs font-bold"
                >
                  Contact Support
                </a>
              )}
            </div>
          </div>
        )}

      {/* Global Desktop Keyboard Shortcuts Modal */}
      {isKeyboardShortcutsOpen && (
        <OverlayErrorBoundary viewName="Keyboard Shortcuts" onReset={() => setIsKeyboardShortcutsOpen(false)}>
          <KeyboardShortcutsModal
            isOpen={isKeyboardShortcutsOpen}
            onClose={() => setIsKeyboardShortcutsOpen(false)}
          />
        </OverlayErrorBoundary>
      )}



      {/* Eye Comfort Warm Reading Shield */}
      {settings.eyeComfort && (
        <div
          id="eye-comfort-shield-layer"
          aria-hidden="true"
          className="eye-comfort-filter-layer pointer-events-none"
        />
      )}

      {/* Global Student Navigation Drawer (Accessible from any tab) */}
      {isStudentDrawerOpen && (
        <React.Suspense fallback={null}>
          <StudentNavigationDrawer
            isOpen={isStudentDrawerOpen}
            onClose={() => setIsStudentDrawerOpen(false)}
            activeTab={activeTab}
            userProfile={userProfile}
            isAuthenticated={isAuthenticated}
            isAdmin={isAdmin}
            settings={settings}
            attemptedCount={drawerStats.attemptedCount}
            accuracy={drawerStats.accuracy}
            correctCount={drawerStats.correctCount}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenLiveBattle={() => {
              const access = canAccess('live_battle', userProfile);
              if (!access.allowed) {
                setPremiumFeatureTrigger('live_battle');
                setIsPremiumModalOpen(true);
                return;
              }
              setBattleInitialRoomCode('');
              setIsLiveBattleOpen(true);
            }}
            onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
            onOpenExamAnalyzer={() => setIsExamAnalyzerOpen(true)}
            onToggleDarkMode={handleCycleTheme}
            onSetThemeMode={handleSetThemeMode}
            onOpenLogin={() => setIsLoginOpen(true)}
            onLogout={handleLogout}
          />
        </React.Suspense>
      )}

      {/* Global Weekly Leaderboard Modal */}
      {isLeaderboardOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-label="Weekly Rankings">
          <div
            className="hidden sm:block fixed inset-0 bg-slate-950/70 md:backdrop-blur-xs"
            onClick={() => setIsLeaderboardOpen(false)}
          />
          <div className="relative w-full h-full sm:h-auto sm:max-w-lg sm:max-h-[88dvh] bg-[#FAFAFC] dark:bg-ink-900 sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col sm:border border-slate-200 dark:border-ink-600 z-10">
            <div className="px-5 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-3.5 border-b border-slate-200/80 dark:border-ink-600 flex items-center justify-between bg-white dark:bg-ink-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Trophy size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                    Weekly Rankings
                  </h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                    Disha PYQ Top Aspirants
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLeaderboardOpen(false)}
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Close leaderboard"
              >
                <span className="text-lg leading-none font-medium">×</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              <WeeklyLeaderboard userProfile={userProfile || undefined} />
            </div>
            <div className="px-5 pt-3 pb-[calc(14px+env(safe-area-inset-bottom,0px))] border-t border-slate-200/80 dark:border-ink-600 bg-white dark:bg-ink-800 shrink-0">
              <button
                type="button"
                onClick={() => setIsLeaderboardOpen(false)}
                className="w-full min-h-[44px] py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-2xl text-xs font-bold tracking-wide active:scale-[0.98] transition-ui cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Direct Notification Interactive Alert Modal */}
      <OverlayErrorBoundary
        viewName="Direct Notification"
        onReset={() => {
          handleDismissDirectAlert();
        }}
      >
        <DirectNotificationAlertModal
          notification={latestUnreadDirectNotification}
          onDismiss={handleDismissDirectAlert}
          onMarkAsRead={(id) => {
            const next = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
            handleUpdateNotifications(next);
            if (userProfile?.id) {
              setDirectPopupShownIds(markDirectPopupShown(userProfile.id, id));
            }
          }}
          onNavigateTab={(tab) => React.startTransition(() => setActiveTab(tab))}
          onOpenTarget={handleNotificationDestination}
        />
      </OverlayErrorBoundary>

      {/* Testbook-style Single Question SEO Deep-Link Landing */}
      {seoLandingQuestion && (
        <OverlayErrorBoundary viewName="SEO Question Landing" onReset={closeSeoLandingQuestion}>
          <QuestionLandingModal
            question={seoLandingQuestion}
            onClose={closeSeoLandingQuestion}
            onExplainWithAI={(q) => {
              setAiTutorContextQuestion(q);
              setIsAITutorOpen(true);
            }}
            onPracticeTopic={(topicId, chapterId, subjectId) => {
              setSeoLandingQuestion(null);
              if (subjectId) setSelectedSubjectId(subjectId);
              if (chapterId) setSelectedChapterId(chapterId);
              if (topicId) setSelectedTopicId(topicId);
              setActiveTab("topics");
              if (typeof window !== "undefined") {
                window.history.replaceState({}, document.title, "/topics");
              }
            }}
          />
        </OverlayErrorBoundary>
      )}

      <WebRewardedAdModal />

      </React.Suspense>
    </div>
    </MotionConfig>
  );
}
