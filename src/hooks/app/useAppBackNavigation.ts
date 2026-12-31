import * as React from "react";
import { ActiveTab, MCQSession, Question, UserProfile } from "../../types";
import { UpdateCheckResult } from "../../utils/versionUtils";
import {
  registerCapacitorBackListener,
  hasActiveLocalBackHandler,
  consumeTopLocalBackHandler,
  markIgnoreNextSentinelPop,
  consumeIgnoreNextSentinelPop,
} from "../../utils/hardwareBackButton";
import { resolvePathToNavigationState } from "../../utils/routeNavigation";
import { isNativePlatform } from "../../utils/mobileAuthService";
import { isValidNotificationModalTarget } from "../../utils/notificationDestinations";
import { usePremium } from "../usePremium";
import { getTabTransitionKind, type TabTransitionSpec } from "../../utils/pageTransition";

export interface UseAppBackNavigationParams {
  initialTab: ActiveTab;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedSubjectId: string | null;
  setSelectedSubjectId: (id: string | null) => void;
  selectedChapterId: string | null;
  setSelectedChapterId: (id: string | null) => void;
  selectedTopicId: string | null;
  setSelectedTopicId: (id: string | null) => void;
  selectedSubTopicId: string | null;
  setSelectedSubTopicId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedCoachingId: string | null;
  setSelectedCoachingId: (id: string | null) => void;
  selectedExamId: string | null;
  setSelectedExamId: (id: string | null) => void;
  selectedSeriesId: string | null;
  setSelectedSeriesId: (id: string | null) => void;
  selectedArticleSlug: string | null;
  setSelectedArticleSlug: (slug: string | null) => void;
  activeSession: MCQSession | null;
  setActiveSession: (session: MCQSession | null) => void;
  userProfile: UserProfile | null;
  premium: ReturnType<typeof usePremium>;
  isPopStateRef: React.MutableRefObject<boolean>;
  isInitialMountRef: React.MutableRefObject<boolean>;
  handleNotificationDestinationRef: React.MutableRefObject<(target?: string | null) => void>;
  isUpdateModalOpen: boolean;
  updateInfo: UpdateCheckResult;
  setIsUpdateDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  maybeShowPlayStorePrompt: () => void;
  isLoginOpen: boolean;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isSettingsOpen: boolean;
  setIsSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPDFOpen: boolean;
  setIsPDFOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPdfInitialContext: React.Dispatch<
    React.SetStateAction<{
      subjectId?: string | null;
      chapterId?: string | null;
      topicId?: string | null;
      filterType?: "all" | "wrong" | "bookmarked";
    } | null>
  >;
  isFullExamOpen: boolean;
  setIsFullExamOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPlayStorePromptOpen: boolean;
  setIsPlayStorePromptOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCustomTestOpen: boolean;
  setIsCustomTestOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isExamAnalyzerOpen: boolean;
  setIsExamAnalyzerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isLiveBattleOpen: boolean;
  setIsLiveBattleOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAITutorOpen: boolean;
  setIsAITutorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAiTutorContextQuestion: React.Dispatch<React.SetStateAction<Question | null>>;
  isStudentDrawerOpen: boolean;
  setIsStudentDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isLeaderboardOpen: boolean;
  setIsLeaderboardOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPremiumModalOpen: boolean;
  setIsPremiumModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  seoLandingQuestion: Question | null;
  setSeoLandingQuestion: React.Dispatch<React.SetStateAction<Question | null>>;
  isAddSubjectOpen: boolean;
  setIsAddSubjectOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAddChapterOpen: boolean;
  setIsAddChapterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAddTopicOpen: boolean;
  setIsAddTopicOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAddSubTopicOpen: boolean;
  setIsAddSubTopicOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isManageSyllabusOpen: boolean;
  setIsManageSyllabusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAddQuestionsOpen: boolean;
  setIsAddQuestionsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddQuestionsSubTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  isManageQuestionsOpen: boolean;
  setIsManageQuestionsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isManageCategoriesOpen: boolean;
  setIsManageCategoriesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAIImportOpen: boolean;
  setIsAIImportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isHTMLImportOpen: boolean;
  setIsHTMLImportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setHtmlImportSubTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  isGlobalSearchOpen: boolean;
  setIsGlobalSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setGlobalSearchInitialQuery: React.Dispatch<React.SetStateAction<string>>;
  isKeyboardShortcutsOpen: boolean;
  setIsKeyboardShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
}

export function useAppBackNavigation(params: UseAppBackNavigationParams) {
  const {
    initialTab,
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
    premium,
    isPopStateRef,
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
    isFullExamOpen,
    isCustomTestOpen,
    setIsCustomTestOpen,
    isExamAnalyzerOpen,
    setIsExamAnalyzerOpen,
    isLiveBattleOpen,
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
  } = params;

  const pendingSessionUrlCleanupRef = React.useRef<string | null>(null);
  const tabHistoryRef = React.useRef<ActiveTab[]>([initialTab || 'home']);
  const lastNavWasBackRef = React.useRef(false);
  const prevTransitionTabRef = React.useRef<ActiveTab>(activeTab);
  const [tabTransition, setTabTransition] = React.useState<TabTransitionSpec>({
    mode: "fade",
    direction: 0,
  });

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

  // Compute direction-aware tab transition spec before paint (reverses on back).
  React.useLayoutEffect(() => {
    const prevTab = prevTransitionTabRef.current;
    if (prevTab !== activeTab) {
      const nextSpec = getTabTransitionKind(prevTab, activeTab, lastNavWasBackRef.current);
      prevTransitionTabRef.current = activeTab;
      lastNavWasBackRef.current = false;
      setTabTransition(nextSpec);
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
    lastNavWasBackRef.current = true;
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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [premium.isPremium, setActiveSession, setSelectedTopicId]);

  const closeSeoLandingQuestion = React.useCallback(() => {
    setSeoLandingQuestion(null);
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/question/')) {
      window.history.replaceState({}, document.title, '/topics');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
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
  const activeSessionRef = React.useRef(activeSession);
  activeSessionRef.current = activeSession;

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isAnyModalOpen) {
      if (!modalHistoryPushedRef.current) {
        modalHistoryPushedRef.current = true;
        try {
          window.history.pushState({ dishaModalOpen: true }, '', window.location.href);
        } catch {}
      }
    } else {
      if (modalHistoryPushedRef.current) {
        modalHistoryPushedRef.current = false;
        // When a modal closes directly into a new quiz session (e.g. Weak Topics Test from AI Tutor),
        // never call history.back() — that would pop the new session's entry and immediately open
        // the "Submit Practice?" exit prompt on Question 1.
        if (window.history.state?.dishaModalOpen && !activeSessionRef.current) {
          try {
            markIgnoreNextSentinelPop();
            window.history.back();
          } catch {}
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
        event.stopImmediatePropagation();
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

      // 0. Disha AI Tutor renders at z-[250] above MCQSessionModal/FullExamModal;
      // always close Disha AI first before touching any underlying test screen.
      if (s.isAITutorOpen) {
        setIsAITutorOpen(false);
        setAiTutorContextQuestion(null);
        return;
      }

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
      lastNavWasBackRef.current = true;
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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [closeSeoLandingQuestion, handleNavigateBackTab, setActiveSession, setActiveTab, setSelectedArticleSlug, setSelectedChapterId, setSelectedCoachingId, setSelectedExamId, setSelectedSeriesId, setSelectedSubjectId, setSelectedTopicId]);

  // Store updates (disha2020_store_updated / quizpro_store_updated) are handled centrally
  // by QuestionsContext using React.startTransition and skipBackgroundHydration.


  // Hardware Back Button listener for native Android devices (registered ONCE via ref to avoid bridge churn)
  const backContextBuilderRef = React.useRef<() => ReturnType<Parameters<typeof registerCapacitorBackListener>[0]>>(() => ({
    activeModal: null,
    hasLocalBack: false,
    isDrawerOpen: false,
    activeTab: 'home',
    hasSubView: false,
    canGoBackTab: false,
    onCloseModal: () => {},
    onCloseDrawer: () => {},
    onNavigateHome: () => {},
    onExitApp: () => {},
  }));
  const addToastRef = React.useRef(addToast);
  addToastRef.current = addToast;

  backContextBuilderRef.current = () => {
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
    else if (isAITutorOpen) activeModal = 'isAITutorOpen';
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
  };

  React.useEffect(() => {
    return registerCapacitorBackListener(
      () => backContextBuilderRef.current(),
      (msg) => {
        addToastRef.current('info', 'DishaPYQ', msg);
      }
    );
  }, []);


  return {
    handleNavigateBackTab,
    handleCloseSession,
    closeSeoLandingQuestion,
    isAnyModalOpen,
    tabTransition,
  };
}
