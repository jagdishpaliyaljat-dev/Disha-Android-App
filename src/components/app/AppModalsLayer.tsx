import * as React from "react";
import { AlertCircle, Trophy } from "lucide-react";
import {
  ActiveTab,
  AppNotification,
  AppSettings,
  BookmarkReasonTag,
  Chapter,
  MCQSession,
  Question,
  QuestionProgress,
  SubTopic,
  Subject,
  Topic,
  UserProfile,
  UserQuestionsStore,
} from "../../types";
import { FeatureKey } from "../../utils/featureControlService";
import { isKnownTab } from "../../utils/routeNavigation";
import { isProfileAuthenticated, isUserAdmin, saveUserProfile } from "../../utils/userProfileStorage";
import { safeRemoveLocalStorageItem, safeSetLocalStorageItem } from "../../utils/safeStorage";
import { markDirectPopupShown } from "../../utils/notificationsStorage";
import { canAccess } from "../../services/payment/featureAccessService";
import { appConfigService, GlobalAppConfig } from "../../utils/appConfigService";
import { UpdateCheckResult } from "../../utils/versionUtils";
import { OverlayErrorBoundary } from "../OverlayErrorBoundary";
import { WebRewardedAdModal } from "../ads/WebRewardedAdModal";
import { setNativeAdOverlaySuppressed } from "../../utils/nativeAdFeedManager";
import {
  AIImportModal,
  AddChapterModal,
  AddQuestionsModal,
  AddSubTopicModal,
  AddSubjectModal,
  AddTopicModal,
  AppSettingsModal,
  AppUpdateModal,
  ChapterDetailView,
  CustomSmartTestModal,
  DirectNotificationAlertModal,
  DishaAITutorModal,
  ExamPaperAnalyzerModal,
  FullExamModal,
  GlobalSearchModal,
  HTMLImportMCQModal,
  KeyboardShortcutsModal,
  LiveBattleModal,
  LoginPage,
  MCQSessionModal,
  ManageExamCategoriesModal,
  ManageQuestionsModal,
  ManageSyllabusModal,
  PDFExportModal,
  PlayStoreDownloadModal,
  PremiumUpgradeModal,
  QuestionLandingModal,
  StudentNavigationDrawer,
  WeeklyLeaderboard,
  warmAdminChunks,
} from "./lazyViews";

export interface AppModalsLayerProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  activeSession: MCQSession | null;
  selectedChapterId: string | null;
  setSelectedChapterId: (id: string | null) => void;
  selectedTopicId: string | null;
  setSelectedTopicId: (id: string | null) => void;
  setSelectedSubjectId: (id: string | null) => void;
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  isAuthenticated: boolean;
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  isAdmin: boolean;
  isUserBlocked: boolean;
  isFeatureEnabled: (featureKey: FeatureKey) => boolean;
  appConfig: GlobalAppConfig;
  updateInfo: UpdateCheckResult;
  isUpdateModalOpen: boolean;
  setIsUpdateDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  progressStore: Record<string, QuestionProgress>;
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  questionsStore: UserQuestionsStore;
  combinedSubjects: Subject[];
  combinedChapters: Chapter[];
  combinedQuestions: Question[];
  chaptersMap: Record<string, Chapter>;
  questionsMap: Record<string, Question>;
  drawerStats: {
    attemptedCount: number;
    correctCount: number;
    accuracy: number;
  };
  notifications: AppNotification[];
  latestUnreadDirectNotification: AppNotification | null;
  vipProgramOn: boolean;
  loginInitialMode: "signin" | "signup" | "reset" | "update-password";
  loginReturnTabRef: React.MutableRefObject<ActiveTab>;
  isLoginOpen: boolean;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isSettingsOpen: boolean;
  setIsSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPDFOpen: boolean;
  setIsPDFOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pdfInitialContext: {
    subjectId?: string | null;
    chapterId?: string | null;
    topicId?: string | null;
    filterType?: "all" | "wrong" | "bookmarked";
  } | null;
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
  battleInitialRoomCode: string;
  setBattleInitialRoomCode: React.Dispatch<React.SetStateAction<string>>;
  isAITutorOpen: boolean;
  setIsAITutorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  aiTutorContextQuestion: Question | null;
  setAiTutorContextQuestion: React.Dispatch<React.SetStateAction<Question | null>>;
  isStudentDrawerOpen: boolean;
  setIsStudentDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isLeaderboardOpen: boolean;
  setIsLeaderboardOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isPremiumModalOpen: boolean;
  setIsPremiumModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  premiumFeatureTrigger:
    | "ai_tutor"
    | "mock_tests"
    | "profile"
    | "general"
    | "pdf_export"
    | "live_battle"
    | "mistake_bank"
    | "state_merit_rank";
  setPremiumFeatureTrigger: React.Dispatch<
    React.SetStateAction<
      "ai_tutor" | "mock_tests" | "profile" | "general" | "pdf_export" | "live_battle" | "mistake_bank" | "state_merit_rank"
    >
  >;
  seoLandingQuestion: Question | null;
  setSeoLandingQuestion: React.Dispatch<React.SetStateAction<Question | null>>;
  closeSeoLandingQuestion: () => void;
  isAddSubjectOpen: boolean;
  setIsAddSubjectOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAddChapterOpen: boolean;
  setIsAddChapterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addChapterSubjectId: string | undefined;
  setAddChapterSubjectId: React.Dispatch<React.SetStateAction<string | undefined>>;
  isAddTopicOpen: boolean;
  setIsAddTopicOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addTopicSubjectId: string | undefined;
  setAddTopicSubjectId: React.Dispatch<React.SetStateAction<string | undefined>>;
  addTopicChapterId: string | undefined;
  setAddTopicChapterId: React.Dispatch<React.SetStateAction<string | undefined>>;
  isAddSubTopicOpen: boolean;
  setIsAddSubTopicOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addSubTopicSubjectId: string | undefined;
  addSubTopicChapterId: string | undefined;
  addSubTopicTopicId: string | undefined;
  isManageSyllabusOpen: boolean;
  setIsManageSyllabusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAddQuestionsOpen: boolean;
  setIsAddQuestionsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addQuestionsSubjectId: string | undefined;
  setAddQuestionsSubjectId: React.Dispatch<React.SetStateAction<string | undefined>>;
  addQuestionsChapterId: string | undefined;
  setAddQuestionsChapterId: React.Dispatch<React.SetStateAction<string | undefined>>;
  addQuestionsTopicId: string | undefined;
  setAddQuestionsTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  addQuestionsSubTopicId: string | undefined;
  setAddQuestionsSubTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  addQuestionsMethod: "json" | "file" | "paste" | "manual";
  setAddQuestionsMethod: React.Dispatch<React.SetStateAction<"json" | "file" | "paste" | "manual">>;
  isManageQuestionsOpen: boolean;
  setIsManageQuestionsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isManageCategoriesOpen: boolean;
  setIsManageCategoriesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAIImportOpen: boolean;
  setIsAIImportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isHTMLImportOpen: boolean;
  setIsHTMLImportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  htmlImportChapterId: string | undefined;
  setHtmlImportChapterId: React.Dispatch<React.SetStateAction<string | undefined>>;
  htmlImportTopicId: string | undefined;
  setHtmlImportTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  htmlImportSubTopicId: string | undefined;
  setHtmlImportSubTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  isGlobalSearchOpen: boolean;
  setIsGlobalSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  globalSearchInitialQuery: string;
  setGlobalSearchInitialQuery: React.Dispatch<React.SetStateAction<string>>;
  isKeyboardShortcutsOpen: boolean;
  setIsKeyboardShortcutsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDirectPopupShownIds: React.Dispatch<React.SetStateAction<string[]>>;
  handleDismissDirectAlert: () => void;
  handleUpdateNotifications: (next: AppNotification[]) => void;
  handleNotificationDestination: (rawTarget?: string | null) => void;
  handleStartSession: (session: MCQSession) => void;
  handleCloseSession: () => void;
  handleUpdateProgress: (questionId: string, isCorrect: boolean, selectedOption: number) => void;
  handleToggleBookmark: (questionId: string, tag?: BookmarkReasonTag | null) => void;
  handleLogout: () => Promise<void>;
  handleSetThemeMode: (mode: "light" | "dark") => void;
  handleCycleTheme: () => void;
  handleNavigateBackTab: () => void;
  maybeShowPlayStorePrompt: () => void;
  maybeShowPostLoginPlayStorePrompt: (profile: UserProfile) => void;
  handleAddSubject: (subject: Subject) => Promise<void> | void;
  handleEditSubject: (subject: Subject) => Promise<void> | void;
  handleDeleteSubject: (subjectId: string) => Promise<void> | void;
  handleAddChapter: (chapter: Chapter) => Promise<void> | void;
  handleEditChapter: (chapter: Chapter) => Promise<void> | void;
  handleDeleteChapter: (chapterId: string) => Promise<void> | void;
  handleAddTopic: (chapterId: string, newTopic: Topic) => Promise<void>;
  handleEditTopic: (updatedTopic: Topic, chapterId?: string) => Promise<void>;
  handleDeleteTopic: (topicId: string, chapterId?: string) => Promise<void>;
  handleAddSubTopic: (topicId: string, newSubTopic: SubTopic) => Promise<void> | void;
  handleImportQuestions: (newQuestions: Question[], alreadyCommitted?: boolean, cloudSynced?: boolean) => Promise<void> | void;
  handleEditQuestion: (updatedQuestion: Question) => Promise<void> | void;
  handleDeleteQuestion: (questionId: string) => Promise<void> | void;
  handleBulkDeleteQuestions: (questionIds: string[]) => Promise<void> | void;
  handleBulkMoveQuestions: (
    questionIds: string[],
    targetChapterId: string,
    targetTopicId: string,
    targetSubTopicId?: string
  ) => Promise<void> | void;
}

export function AppModalsLayer(props: AppModalsLayerProps) {
  const {
    activeTab,
    setActiveTab,
    activeSession,
    selectedChapterId,
    setSelectedChapterId,
    selectedTopicId,
    setSelectedTopicId,
    setSelectedSubjectId,
    userProfile,
    setUserProfile,
    isAuthenticated,
    setIsAuthenticated,
    isAdmin,
    isUserBlocked,
    isFeatureEnabled,
    appConfig,
    updateInfo,
    isUpdateModalOpen,
    setIsUpdateDismissed,
    progressStore,
    settings,
    setSettings,
    questionsStore,
    combinedSubjects,
    combinedChapters,
    combinedQuestions,
    chaptersMap,
    questionsMap,
    drawerStats,
    notifications,
    latestUnreadDirectNotification,
    vipProgramOn,
    loginInitialMode,
    loginReturnTabRef,
    isLoginOpen,
    setIsLoginOpen,
    isSettingsOpen,
    setIsSettingsOpen,
    isPDFOpen,
    setIsPDFOpen,
    pdfInitialContext,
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
    battleInitialRoomCode,
    setBattleInitialRoomCode,
    isAITutorOpen,
    setIsAITutorOpen,
    aiTutorContextQuestion,
    setAiTutorContextQuestion,
    isStudentDrawerOpen,
    setIsStudentDrawerOpen,
    isLeaderboardOpen,
    setIsLeaderboardOpen,
    isPremiumModalOpen,
    setIsPremiumModalOpen,
    premiumFeatureTrigger,
    setPremiumFeatureTrigger,
    seoLandingQuestion,
    setSeoLandingQuestion,
    closeSeoLandingQuestion,
    isAddSubjectOpen,
    setIsAddSubjectOpen,
    isAddChapterOpen,
    setIsAddChapterOpen,
    addChapterSubjectId,
    setAddChapterSubjectId,
    isAddTopicOpen,
    setIsAddTopicOpen,
    addTopicSubjectId,
    setAddTopicSubjectId,
    addTopicChapterId,
    setAddTopicChapterId,
    isAddSubTopicOpen,
    setIsAddSubTopicOpen,
    addSubTopicSubjectId,
    addSubTopicChapterId,
    addSubTopicTopicId,
    isManageSyllabusOpen,
    setIsManageSyllabusOpen,
    isAddQuestionsOpen,
    setIsAddQuestionsOpen,
    addQuestionsSubjectId,
    addQuestionsChapterId,
    setAddQuestionsChapterId,
    addQuestionsTopicId,
    setAddQuestionsTopicId,
    addQuestionsSubTopicId,
    setAddQuestionsSubTopicId,
    addQuestionsMethod,
    setAddQuestionsMethod,
    isManageQuestionsOpen,
    setIsManageQuestionsOpen,
    isManageCategoriesOpen,
    setIsManageCategoriesOpen,
    isAIImportOpen,
    setIsAIImportOpen,
    isHTMLImportOpen,
    setIsHTMLImportOpen,
    htmlImportChapterId,
    setHtmlImportChapterId,
    htmlImportTopicId,
    setHtmlImportTopicId,
    htmlImportSubTopicId,
    setHtmlImportSubTopicId,
    isGlobalSearchOpen,
    setIsGlobalSearchOpen,
    globalSearchInitialQuery,
    setGlobalSearchInitialQuery,
    isKeyboardShortcutsOpen,
    setIsKeyboardShortcutsOpen,
    setDirectPopupShownIds,
    handleDismissDirectAlert,
    handleUpdateNotifications,
    handleNotificationDestination,
    handleStartSession,
    handleCloseSession,
    handleUpdateProgress,
    handleToggleBookmark,
    handleLogout,
    handleSetThemeMode,
    handleCycleTheme,
    handleNavigateBackTab,
    maybeShowPlayStorePrompt,
    maybeShowPostLoginPlayStorePrompt,
    handleAddSubject,
    handleEditSubject,
    handleDeleteSubject,
    handleAddChapter,
    handleEditChapter,
    handleDeleteChapter,
    handleAddTopic,
    handleEditTopic,
    handleDeleteTopic,
    handleAddSubTopic,
    handleImportQuestions,
    handleEditQuestion,
    handleDeleteQuestion,
    handleBulkDeleteQuestions,
    handleBulkMoveQuestions,
  } = props;

  const isNativeAdOverlayModalOpen = Boolean(
    isLoginOpen || (isPremiumModalOpen && vipProgramOn)
  );
  React.useEffect(() => {
    if (!isNativeAdOverlayModalOpen) return;
    setNativeAdOverlaySuppressed(true);
    return () => {
      setNativeAdOverlaySuppressed(false);
    };
  }, [isNativeAdOverlayModalOpen]);

  return (
    <>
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
    </>
  );
}
