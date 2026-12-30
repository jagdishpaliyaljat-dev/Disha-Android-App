import * as React from "react";
import { motion } from "motion/react";
import { Ban, LogOut } from "lucide-react";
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
import { isKnownTab, safeDecodeURIComponent } from "../../utils/routeNavigation";
import { saveUserProfile } from "../../utils/userProfileStorage";
import { safeSetSessionStorageItem } from "../../utils/safeStorage";
import { showAppToast } from "../../utils/adminToast";
import { canAccess } from "../../services/payment/featureAccessService";
import { HomeTab } from "../HomeTab";
import { RouteErrorBoundary } from "../RouteErrorBoundary";
import { AdminErrorBoundary } from "../admin/AdminErrorBoundary";
import { TabContentSkeleton } from "../ui/LoadingScreen";
import { NotFoundView } from "../NotFoundView";
import { usePremium } from "../../hooks/usePremium";
import { motionGate, motionTokens, pageTransition as pt } from "../../lib/motion-tokens";
import type { TabTransitionSpec } from "../../utils/pageTransition";
import {
  AIVideoNotesTab,
  AboutPage,
  AdminTab,
  AnalyticsTab,
  CheckoutBridgeView,
  ContactUsPage,
  CurrentAffairsTab,
  DisclaimerPage,
  LiveTestsTab,
  NotificationsPage,
  PYQVaultTab,
  PaymentReturnView,
  PricingPage,
  PrivacyPolicyPage,
  ProfileTab,
  TermsOfServicePage,
  TestSeriesPage,
  TopicsTab,
  WrongTab,
} from "./lazyViews";

export interface AppTabContentProps {
  activeTab: ActiveTab;
  tabTransition?: TabTransitionSpec;
  setActiveTab: (tab: ActiveTab) => void;
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isUserBlocked: boolean;
  serverVerifiedAdmin: boolean;
  adminVerifyTimedOut: boolean;
  isFeatureEnabled: (featureKey: FeatureKey) => boolean;
  progressStore: Record<string, QuestionProgress>;
  updateProgress: (fn: (prev: Record<string, QuestionProgress>) => Record<string, QuestionProgress>) => void;
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  questionsStore: UserQuestionsStore;
  setQuestionsStore: React.Dispatch<React.SetStateAction<UserQuestionsStore>>;
  combinedSubjects: Subject[];
  combinedChapters: Chapter[];
  combinedQuestions: Question[];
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
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  vipProgramOn: boolean;
  premium: ReturnType<typeof usePremium>;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
  syncAllNotifications: (options?: { force?: boolean }) => Promise<void>;
  handleUpdateNotifications: (next: AppNotification[]) => void;
  handleNotificationDestination: (rawTarget?: string | null) => void;
  handleNavigateBackTab: () => void;
  handleStartSession: (session: MCQSession) => void;
  handleToggleBookmark: (questionId: string, tag?: BookmarkReasonTag | null) => void;
  handleLogout: () => Promise<void>;
  handleCycleTheme: () => void;
  handleSetThemeMode: (mode: "light" | "dark") => void;
  handleDeleteSubject: (subjectId: string) => Promise<void>;
  handleDeleteChapter: (chapterId: string) => Promise<void>;
  handleDeleteSubTopic: (subTopicId: string) => Promise<void>;
  handleEditSubTopic: (subTopic: SubTopic) => Promise<void>;
  handleEditTopic: (topic: Topic, chapterId?: string) => Promise<void>;
  handleEditQuestion: (question: Question) => Promise<void> | void;
  handleDeleteQuestion: (questionId: string) => Promise<void> | void;
  handleBulkDeleteQuestions: (questionIds: string[]) => Promise<void> | void;
  handleBulkMoveQuestions: (
    questionIds: string[],
    targetChapterId: string,
    targetTopicId: string,
    targetSubTopicId?: string
  ) => Promise<void> | void;
  setExamHubHasPapers: React.Dispatch<React.SetStateAction<boolean | undefined>>;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsStudentDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsFullExamOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsExamAnalyzerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLiveBattleOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setBattleInitialRoomCode: React.Dispatch<React.SetStateAction<string>>;
  setIsPremiumModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPremiumFeatureTrigger: React.Dispatch<
    React.SetStateAction<
      "ai_tutor" | "mock_tests" | "profile" | "general" | "pdf_export" | "live_battle" | "mistake_bank" | "state_merit_rank"
    >
  >;
  setIsPDFOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPdfInitialContext: React.Dispatch<
    React.SetStateAction<{
      subjectId?: string | null;
      chapterId?: string | null;
      topicId?: string | null;
      filterType?: "all" | "wrong" | "bookmarked";
    } | null>
  >;
  setIsAddSubjectOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAddChapterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddChapterSubjectId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setIsAddTopicOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddTopicSubjectId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setAddTopicChapterId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setIsAddSubTopicOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddSubTopicSubjectId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setAddSubTopicChapterId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setAddSubTopicTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setIsManageSyllabusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAddQuestionsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAddQuestionsSubjectId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setAddQuestionsChapterId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setAddQuestionsTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setAddQuestionsSubTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setAddQuestionsMethod: React.Dispatch<React.SetStateAction<"json" | "file" | "paste" | "manual">>;
  setIsManageCategoriesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAIImportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsHTMLImportOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setHtmlImportChapterId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setHtmlImportTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setHtmlImportSubTopicId: React.Dispatch<React.SetStateAction<string | undefined>>;
}

export function AppTabContent(props: AppTabContentProps) {
  const {
    activeTab,
    tabTransition = { mode: "fade", direction: 0 },
    setActiveTab,
    userProfile,
    setUserProfile,
    isAuthenticated,
    isAdmin,
    isUserBlocked,
    serverVerifiedAdmin,
    adminVerifyTimedOut,
    isFeatureEnabled,
    progressStore,
    updateProgress,
    settings,
    setSettings,
    questionsStore,
    setQuestionsStore,
    combinedSubjects,
    combinedChapters,
    combinedQuestions,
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
    notifications,
    unreadNotificationsCount,
    vipProgramOn,
    premium,
    addToast,
    syncAllNotifications,
    handleUpdateNotifications,
    handleNotificationDestination,
    handleNavigateBackTab,
    handleStartSession,
    handleToggleBookmark,
    handleLogout,
    handleCycleTheme,
    handleSetThemeMode,
    handleDeleteSubject,
    handleDeleteChapter,
    handleDeleteSubTopic,
    handleEditSubTopic,
    handleEditTopic,
    handleEditQuestion,
    handleDeleteQuestion,
    handleBulkDeleteQuestions,
    handleBulkMoveQuestions,
    setExamHubHasPapers,
    setIsLoginOpen,
    setIsStudentDrawerOpen,
    setIsFullExamOpen,
    setIsExamAnalyzerOpen,
    setIsLiveBattleOpen,
    setBattleInitialRoomCode,
    setIsPremiumModalOpen,
    setPremiumFeatureTrigger,
    setIsPDFOpen,
    setPdfInitialContext,
    setIsAddSubjectOpen,
    setIsAddChapterOpen,
    setAddChapterSubjectId,
    setIsAddTopicOpen,
    setAddTopicSubjectId,
    setAddTopicChapterId,
    setIsAddSubTopicOpen,
    setAddSubTopicSubjectId,
    setAddSubTopicChapterId,
    setAddSubTopicTopicId,
    setIsManageSyllabusOpen,
    setIsAddQuestionsOpen,
    setAddQuestionsSubjectId,
    setAddQuestionsChapterId,
    setAddQuestionsTopicId,
    setAddQuestionsSubTopicId,
    setAddQuestionsMethod,
    setIsManageCategoriesOpen,
    setIsAIImportOpen,
    setIsHTMLImportOpen,
    setHtmlImportChapterId,
    setHtmlImportTopicId,
    setHtmlImportSubTopicId,
  } = props;

  const isAdminTab = activeTab === 'admin';
  const renderTabContent = () => (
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
            onResetProgress={() => updateProgress(() => ({}))}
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
  );

  return (
      <main className={isAdminTab ? "flex-1 min-h-0 flex flex-col" : "flex-1 pb-28"}>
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
        {isAdminTab ? (
          <div className="flex-1 min-h-0 flex flex-col">
            {renderTabContent()}
          </div>
        ) : (() => {
          const prefersReduced = motionGate.prefersReduced();
          const useSlide = !prefersReduced && tabTransition.mode === "slide" && tabTransition.direction !== 0;
          const initialAnim =
            activeTab === 'home' && tabTransition.direction === 0 && tabTransition.mode === "fade"
              ? false
              : useSlide
              ? { opacity: 0, x: tabTransition.direction * pt.tabSlidePx }
              : { opacity: 0 };
          const duration = prefersReduced
            ? pt.reducedFadeDuration
            : useSlide
            ? pt.tabDuration
            : pt.crossFadeDuration;
          return (
            <motion.div
              key={activeTab}
              initial={initialAnim}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration, ease: motionTokens.easing.expoOut }}
            >
              {renderTabContent()}
            </motion.div>
          );
        })()}
        </RouteErrorBoundary>
        )}
      </main>
  );
}
