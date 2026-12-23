# DISHA PYQ — Full Application Audit Report

Date: 2026-12-01  
Scope: Frontend (React 19 + TypeScript + Vite), Admin Panel (7-Pillar Architecture), Supabase Backend (PostgreSQL + RLS + RPCs + 13 Edge Functions), Android/Capacitor 8, Security, and Data Integrity.

## A. Executive Summary
A full end-to-end audit of DISHA PYQ (`eaidivceejkdqsshlraj`) was conducted across all layers. Critical production blockers in Free/Premium plan synchronization, Admin Panel persistence, PDF export gating, Edge Function payment/security validation, exam engine accuracy, XSS sanitization, and stale profile data (`22` stale `is_premium` rows -> `0`) were identified and repaired. Remaining open items (live device Cashfree Sandbox checkout, Edge Function redeployment for the latest local security patches, production AdMob App ID in `AndroidManifest.xml`, and pre-existing AdMob TS/legacy test mismatches) are transparently documented.

## B. Complete Module Inventory
- **User App (`src/App.tsx` + `src/components/`)**: Auth (`LoginPage`), Home (`HomeTab`), Curriculum (`TopicsTab`, `ChapterDetailView`), Practice/Exams (`PYQVaultTab`, `MCQSessionModal`, `FullExamModal`, `LiveTestsTab`, `CreateTestModal`, `WrongTab`), Analytics/Rank (`AnalyticsTab`, `WeeklyLeaderboard`), AI & Scanner (`DishaAITutorModal`, `ExamAnalyzer`), Export (`PDFExportModal`), Monetization (`PremiumUpgradeModal`, `SubscriptionContext`, `usePremium`), Notifications (`NotificationsPage`, `sw-push-handler.js`).
- **Admin Panel (`src/components/AdminTab.tsx` — 7 Pillars)**: `dashboard`, `academic` (`syllabus`, `questions`, `qa`), `tests` (`mock`, `battle`), `editorial` (`news`, `banners`, `directory`, `doubts`, `SmartNotificationHub`), `ai` (`tokens`), `revenue` (`MonetizationHub`, `PlanManagementDashboard`, `AdminAdMobControlSection`), `system` (`staff`, `database`, `crashes`, `backups`, `features`, `AppConfigurationHub`, `StudentCrmHub`).
- **Backend (`supabase/functions/` — 13 Edge Functions & PostgreSQL)**: `create-cashfree-order`, `verify-cashfree-order`, `cashfree-webhook`, `cashfree-subscription`, `cashfree-activate-premium`, `cashfree-payment-status`, `cashfree-payment-history`, `cashfree-reconcile`, `admin-manage-orders`, `admin-crm-config`, `admob-reporting-sync`, `entitlement-guard`, `smart-notification-dispatcher`.

## C. Database & Security Findings
- **RLS Coverage**: `0` public tables without RLS (`pg_tables` verified).
- **Financial Integrity**: `0` duplicate `order_id` rows; `0` users with multiple concurrent active subscriptions.
- **Realtime**: Added `public.app_settings` to `supabase_realtime` publication (`enable_realtime_app_settings`).
- **Edge Function Security**:
  - Verified no unauthenticated client-supplied premium activation bypass exists and no service-role/Cashfree secret leaks in responses.
  - Fixed `verify-cashfree-order` `₹1` tolerance bypass, `create-cashfree-order` `0` coupon reset, `cashfree-webhook` PostgREST `.or()` filter injection, and `admin-manage-orders` `update_coupon` mass-assignment.
- **Frontend Security**:
  - Upgraded `svgSanitizer.ts` to `DOMPurify` (SVG profile) and escaped/sanitized `RawHtmlArticleViewer.tsx` FAQ DOM writes.
  - Added `noopener,noreferrer` to external `window.open(..., "_blank")` calls in `ProfileTab.tsx`, `PlayStoreReviewPromptModal.tsx`, and `MeritListPdfModal.tsx`.

## D. Performance & Android Findings
- Replaced `FullExamModal.tsx` `setInterval(prev - 1)` with drift-free `Date.now()` timestamp calculation + `visibilitychange` resync + `beforeunload`/`disha:sessionHardwareBack` protection.
- `AndroidManifest.xml` still carries Google's test AdMob App ID (`ca-app-pub-3940256099942544~3347511713`) and `android:allowBackup="true"`; `capacitor.config.ts` has `allowMixedContent: true`.
