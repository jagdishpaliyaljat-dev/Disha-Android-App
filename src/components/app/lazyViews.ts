import * as React from "react";
import { safeGetSessionStorageItem, safeSetSessionStorageItem } from "../../utils/safeStorage";

// Helper for resilient dynamic imports with clean React 19 reconciler compatibility, retry with backoff, and chunk auto-recovery
export function safeLazy<T extends React.ComponentType<any>>(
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

export const TopicsTab = safeLazy<typeof import('../TopicsTab').TopicsTab>(() => import('../TopicsTab'), 'TopicsTab');
export const ProfileTab = safeLazy<typeof import('../ProfileTab').ProfileTab>(() => import('../ProfileTab'), 'ProfileTab');
export const AdminTab = safeLazy<typeof import('../AdminTab').AdminTab>(() => import('../AdminTab'), 'AdminTab');
export const warmAdminChunks = () => {
  void import('../AdminTab').catch(() => {});
  void import('../admin/AdminDashboardSection').catch(() => {});
};
export const PYQVaultTab = safeLazy<typeof import('../PYQVaultTab').PYQVaultTab>(() => import('../PYQVaultTab'), 'PYQVaultTab');
export const CurrentAffairsTab = safeLazy<typeof import('../currentAffairs/CurrentAffairsTab').CurrentAffairsTab>(() => import('../currentAffairs/CurrentAffairsTab'), 'CurrentAffairsTab');
export const LiveTestsTab = safeLazy<typeof import('../LiveTestsTab').LiveTestsTab>(() => import('../LiveTestsTab'), 'LiveTestsTab');
export const AIVideoNotesTab = safeLazy<typeof import('../../features/aiVideoNotes/components/AIVideoNotesTab').AIVideoNotesTab>(() => import('../../features/aiVideoNotes/components/AIVideoNotesTab'), 'AIVideoNotesTab');
export const WrongTab = safeLazy<typeof import('../WrongTab').WrongTab>(() => import('../WrongTab'), 'WrongTab');
export const NotificationsPage = safeLazy<typeof import('../NotificationsPage').NotificationsPage>(() => import('../NotificationsPage'), 'NotificationsPage');
export const AnalyticsTab = safeLazy<typeof import('../AnalyticsTab').AnalyticsTab>(() => import('../AnalyticsTab'), 'AnalyticsTab');
export const PricingPage = safeLazy<typeof import('../PricingPage').PricingPage>(() => import('../PricingPage'), 'PricingPage');
export const AboutPage = safeLazy<typeof import('../AboutPage').AboutPage>(() => import('../AboutPage'), 'AboutPage');
export const PrivacyPolicyPage = safeLazy<typeof import('../PrivacyPolicyPage').PrivacyPolicyPage>(() => import('../PrivacyPolicyPage'), 'PrivacyPolicyPage');
export const TermsOfServicePage = safeLazy<typeof import('../TermsOfServicePage').TermsOfServicePage>(() => import('../TermsOfServicePage'), 'TermsOfServicePage');
export const ContactUsPage = safeLazy<typeof import('../ContactUsPage').ContactUsPage>(() => import('../ContactUsPage'), 'ContactUsPage');
export const DisclaimerPage = safeLazy<typeof import('../DisclaimerPage').DisclaimerPage>(() => import('../DisclaimerPage'), 'DisclaimerPage');
export const LoginPage = safeLazy<typeof import('../LoginPage').LoginPage>(() => import('../LoginPage'), 'LoginPage');
export const AppSettingsModal = safeLazy<typeof import('../AppSettingsModal').AppSettingsModal>(() => import('../AppSettingsModal'), 'AppSettingsModal');
export const PDFExportModal = safeLazy<typeof import('../PDFExportModal').PDFExportModal>(() => import('../PDFExportModal'), 'PDFExportModal');
export const FullExamModal = safeLazy<typeof import('../FullExamModal').FullExamModal>(() => import('../FullExamModal'), 'FullExamModal');
export const CustomSmartTestModal = safeLazy<typeof import('../CustomSmartTestModal').CustomSmartTestModal>(() => import('../CustomSmartTestModal'), 'CustomSmartTestModal');
export const MCQSessionModal = safeLazy<typeof import('../MCQSessionModal').MCQSessionModal>(() => import('../MCQSessionModal'), 'MCQSessionModal');
export const ChapterDetailView = safeLazy<typeof import('../ChapterDetailView').ChapterDetailView>(() => import('../ChapterDetailView'), 'ChapterDetailView');
export const ExamPaperAnalyzerModal = safeLazy<typeof import('../analyzer/ExamPaperAnalyzerModal').ExamPaperAnalyzerModal>(() => import('../analyzer/ExamPaperAnalyzerModal'), 'ExamPaperAnalyzerModal');
export const AddSubjectModal = safeLazy<typeof import('../AddSubjectModal').AddSubjectModal>(() => import('../AddSubjectModal'), 'AddSubjectModal');
export const AddChapterModal = safeLazy<typeof import('../AddChapterModal').AddChapterModal>(() => import('../AddChapterModal'), 'AddChapterModal');
export const AddTopicModal = safeLazy<typeof import('../AddTopicModal').AddTopicModal>(() => import('../AddTopicModal'), 'AddTopicModal');
export const AddSubTopicModal = safeLazy<typeof import('../AddSubTopicModal').AddSubTopicModal>(() => import('../AddSubTopicModal'), 'AddSubTopicModal');
export const AddQuestionsModal = safeLazy<typeof import('../AddQuestionsModal').AddQuestionsModal>(() => import('../AddQuestionsModal'), 'AddQuestionsModal');
export const ManageSyllabusModal = safeLazy<typeof import('../ManageSyllabusModal').ManageSyllabusModal>(() => import('../ManageSyllabusModal'), 'ManageSyllabusModal');
export const ManageQuestionsModal = safeLazy<typeof import('../ManageQuestionsModal').ManageQuestionsModal>(() => import('../ManageQuestionsModal'), 'ManageQuestionsModal');
export const ManageExamCategoriesModal = safeLazy<typeof import('../ManageExamCategoriesModal').ManageExamCategoriesModal>(() => import('../ManageExamCategoriesModal'), 'ManageExamCategoriesModal');
export const AIImportModal = safeLazy<typeof import('../AIImportModal').AIImportModal>(() => import('../AIImportModal'), 'AIImportModal');
export const TestSeriesPage = safeLazy<typeof import('../TestSeriesPage').TestSeriesPage>(() => import('../TestSeriesPage'), 'TestSeriesPage');
export const HTMLImportMCQModal = safeLazy<typeof import('../admin/HTMLImportMCQModal').HTMLImportMCQModal>(() => import('../admin/HTMLImportMCQModal'), 'HTMLImportMCQModal');
export const GlobalSearchModal = safeLazy<typeof import('../GlobalSearchModal').GlobalSearchModal>(() => import('../GlobalSearchModal'), 'GlobalSearchModal');
export const LiveBattleModal = safeLazy<typeof import('../battle/LiveBattleModal').LiveBattleModal>(() => import('../battle/LiveBattleModal'), 'LiveBattleModal');
export const PremiumUpgradeModal = safeLazy<typeof import('../payment/PremiumUpgradeModal').PremiumUpgradeModal>(() => import('../payment/PremiumUpgradeModal'), 'PremiumUpgradeModal');
export const WeeklyLeaderboard = safeLazy<typeof import('../WeeklyLeaderboard').WeeklyLeaderboard>(() => import('../WeeklyLeaderboard'), 'WeeklyLeaderboard');
export const DishaAITutorModal = safeLazy<typeof import('../DishaAITutorModal').DishaAITutorModal>(() => import('../DishaAITutorModal'), 'DishaAITutorModal');
export const KeyboardShortcutsModal = safeLazy<typeof import('../KeyboardShortcutsModal').KeyboardShortcutsModal>(() => import('../KeyboardShortcutsModal'), 'KeyboardShortcutsModal');
export const DirectNotificationAlertModal = safeLazy<typeof import('../notifications/DirectNotificationAlertModal').DirectNotificationAlertModal>(() => import('../notifications/DirectNotificationAlertModal'), 'DirectNotificationAlertModal');

// Shell & overlay lazy views (moved from top of App.tsx)
export const StudentNavigationDrawer = safeLazy<typeof import('../StudentNavigationDrawer').StudentNavigationDrawer>(() => import('../StudentNavigationDrawer').then((m) => ({ default: m.StudentNavigationDrawer })), 'StudentNavigationDrawer');
export const FloatingAIAssistant = safeLazy<typeof import('../FloatingAIAssistant').FloatingAIAssistant>(() => import('../FloatingAIAssistant').then((m) => ({ default: m.FloatingAIAssistant })), 'FloatingAIAssistant');
export const PWAUpdateToast = safeLazy<typeof import('../PWAUpdateToast').PWAUpdateToast>(() => import('../PWAUpdateToast').then((m) => ({ default: m.PWAUpdateToast })), 'PWAUpdateToast');
export const QuestionLandingModal = React.lazy(() =>
  import('../QuestionLandingModal').then((m) => ({ default: m.QuestionLandingModal }))
);
export const CheckoutBridgeView = safeLazy<typeof import('../payment/CheckoutBridgeView').CheckoutBridgeView>(() => import('../payment/CheckoutBridgeView').then((m) => ({ default: m.CheckoutBridgeView })), 'CheckoutBridgeView');
export const PaymentReturnView = safeLazy<typeof import('../payment/PaymentReturnView').PaymentReturnView>(() => import('../payment/PaymentReturnView').then((m) => ({ default: m.PaymentReturnView })), 'PaymentReturnView');
export const AppUpdateModal = safeLazy<typeof import('../AppUpdateModal').AppUpdateModal>(() => import('../AppUpdateModal').then((m) => ({ default: m.AppUpdateModal })), 'AppUpdateModal');
export const PlayStoreDownloadModal = safeLazy<typeof import('../PlayStoreDownloadModal').PlayStoreDownloadModal>(() => import('../PlayStoreDownloadModal').then((m) => ({ default: m.PlayStoreDownloadModal })), 'PlayStoreDownloadModal');
