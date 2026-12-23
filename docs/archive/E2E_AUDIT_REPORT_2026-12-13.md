# DISHA PYQ — Complete E2E Testing & Audit Report

**Date:** 2026-12-13 (IST) · **Branch/HEAD:** `main` @ `5c4c6b5` · **Version:** 1.0.172 (package.json + Android versionName)
**Scope claim:** Har feature cover hai is report me — student app ke saare routes, saare admin pillars/tabs, saare services, 15 Supabase Edge Functions, 8 Vercel APIs, 70 migrations, PWA/SEO/Android config. Koi feature table se bahar nahi rakha gaya.

> **Honest limitation (pehle din se clear):** 262,000 lines ki literal human line-by-line manual reading ek session me possible nahi hoti. Isliye "har line" ka matlab yahan hai: (1) har `.ts/.tsx` file TypeScript compiler se guzri (line-level type/null checks), (2) har file par static security greps chale, (3) 1,373 automated tests execute hue, (4) har feature ke code ko 3 independent audit lanes ne padha, (5) har critical bug ko main agent ne khud dobara code padh kar verify kiya. Live Supabase DB par RLS runtime test aur real-device Cashfree checkout is session me **nahi** hue — neeche "Not Verified" section me saaf likha hai.

---

## 1. Step-Wise Execution Summary (kya chalaya, kya result)

| Step | Kaam | Result | Double-verification |
|---|---|---|---|
| 0 | Inventory | 423 src files (232 components), 152 test files, 15 Edge Fns, 8 APIs, 70 migrations, ~262k LOC | — |
| 1 | `tsc --noEmit --skipLibCheck` | ✅ 0 errors | └ |
| 1b | `tsc --noEmit` (full, bina skip) | ✅ 0 errors (exit 0, empty log) | ✅ Dono modes se 0 — type safety pakki |
| 2 | Static greps (TODO, console, eval, dangerouslySetInnerHTML, window.open, secrets) | TODO/FIXME = **0**, eval = **0**, service_role client me = **sirf detector string** (QATestRunnerModal) | Subagent grep + main grep cross-check |
| 3 | Full Vitest — pehla run (default isolate, sequential) | ⚠️ 30-min timeout kill — har file par ~14.5s worker spawn overhead, 152 files is machine par 36+ min sirf spawn | Wajah mili, tareeka badla |
| 4 | Full Vitest — 4 batches × 38 files (`--isolate=false`) | 147 passed / 5 failed files · 1354 passed / 19 failed tests (1373 total) | └ |
| 4b | Failed 5 files ki **isolate mode me individual re-run** | 3 files **PASS** (30/30) — wo batch failures `--isolate=false` pollution the, real bugs nahi. 2 files phir FAIL | ✅ Teesri baar bhi wahi 2 fail |
| 5 | `node --check` saare `api/*.js` (8) + `sw-push-handler.js` | ✅ 8/8 OK | — |
| 6 | `vercel.json` parse | ✅ Valid JSON, koi redirect loop nahi | Subagent + main |
| 7 | Code-lock verify | ❌ **FAIL** — 3 modified locked files unsealed (`AIImportModal.tsx`, `admin-navigation-menu.test.tsx`, `import-sync-data-loss-regression.test.ts`) | `code-lock.test.ts` bhi fail (real failure #1) |
| 8 | ESLint | ❌ Config hi saare `*.ts/*.tsx` ignore karta hai (`eslint.config.js:17-18`) + koi npm script nahi — **lint gate dead hai**. `api/*.js` par chalaya: 0 errors, 1 warning | — |
| 9 | Production build (`vite build`) — local | ⚠️ Bundling ✅ "✓ built in 20.92s / 22.14s" (3584 modules, 0 errors) **lekin process exit nahi hota, `dist/sw.js` generate nahi hua** — 2 baar reproduce (900s + 240s timeouts, exit 124) | └ |
| 9b | Build — GitHub CI (Node 22) | ✅ **Success 55s** (run 49026740350, HEAD 5c4c6b5) | ✅ Local hang = is machine ke Node **v26.13.1** ki problem; CI Node 22 par prod build theek hai |
| 10 | `cap sync android` | ✅ Exit 0, 2.99s, 5 plugins found | — |
| 11 | Feature-wise code audit (3 parallel lanes) | Student 21 features + Admin 7 pillars + Backend/Security + SEO/PWA/Android — sab cover | Critical claims main agent ne file:line dobara padh ke confirm kiye |

**Adjusted final test count (double-verification ke baad):**
- **Test Files: 150 passed / 152** (2 real failures neeche)
- **Tests: 1371 passed / 1373** (99.85%)
- Batch me dikhe 17 extra failures (admin-user-management 5, subtopics-cloud-sync 11, supabase-database-optimization 1) **false alarms the** — isolate mode me teeno files 30/30 pass. Ye isliye hua kyuki `--isolate=false` me ek file ke mocks dusri file me leak ho jate hain. Isi liye har failure ko isolate me dobara chalaya — bina is step ke report galat hoti.

---

## 2. Feature-Wise Coverage Table (koi feature piche nahi)

### 2.1 Student App — saare routes/features

| # | Feature | Files | Test coverage | Status |
|---|---|---|---|---|
| 1 | Home | `HomeTab.tsx`, `BannerSlides.tsx` | `webapp-improvements`, `mobile-header-*`, `seo-audit-fixes` | ⚠️ Dead props (P2-14) |
| 2 | Topics / Syllabus / Chapter / Topic / SubTopic | `TopicsTab.tsx` (1716 lines), `ChapterDetailView.tsx`, `TopicInteractionModal.tsx` | `subtopics-*` ×6, `topic-name-loading-backnav-fix` | ❌ **P0-2 hooks crash** + test fail #2 |
| 3 | Practice / MCQ Session (instant reveal + test mode, timer, palette, Option E) | `MCQSessionModal.tsx` (5663 lines) | `practice-mcq-submit-and-back`, `student-learning-ux`, `back-navigation-*`, `mcq-timer-*` | ⚠️ P2-18 sessionKey |
| 4 | Full Exam (OMR mock) | `FullExamModal.tsx`, `fullExamGenerator.ts` | Sirf `audit-20261208` + `e2e-comprehensive` mentions | ❌ P1-8 fabricated time |
| 5 | PYQ Practice screen | `PyqPracticeScreen.tsx` | `pyq-practice-screen` | ❌ **Dead code** — kahin import nahi (P2-14) |
| 6 | Wrong / Mistakes revision | `WrongTab.tsx` | `student-learning-ux`, `smart-bookmark-tags` | ⚠️ P2-19 |
| 7 | Analytics (accuracy, streak, weakness) | `AnalyticsTab.tsx`, `utils/analytics.ts` | `accuracy-heatmap`, `daily-streak`, `dau-*` | ✅ Batch pass |
| 8 | PYQ Vault (official papers) | `PYQVaultTab.tsx`, `pyqStorage.ts` | `pyq-full-regression`, `pyq-metadata-*`, `session-fixes-*` | ❌ P1-7 silent fail, P2 PDF fabricated answers |
| 9 | Live Tests | `LiveTestsTab.tsx`, `liveTestStorage.ts` | `session-fixes`, `webapp-improvements` | ❌ P1-6 upcoming startable |
| 10 | Test Series (coaching hierarchy) | `TestSeriesPage.tsx`, `coachingHierarchyStorage.ts` | **Component-name coverage ZERO** | ❌❌ **P0-1 wrong questions** |
| 11 | Current Affairs | `currentAffairs/CurrentAffairsTab.tsx`, `currentAffairsService.ts` | `current-affairs`, `current-affairs-subject` | ⚠️ P1 admin UI missing, P2 race |
| 12 | Disha AI Tutor | `DishaAITutorModal.tsx`, `aiTutorService.ts`, `FloatingAIAssistant.tsx` | `disha-ai-*` ×4, `ai-message-renderer` | ⚠️ P2-17 Stop bubble |
| 13 | Exam Paper Analyzer (OCR) | `analyzer/*` (5), `examOcrExtractor.ts`, `examMatcher.ts` | `exam-paper-analyzer-redesign`, `analysis-report-summary-ui` | ❌ P1-10 silent page loss |
| 14 | Live Battle + Scheduled Battles | `battle/*` (6), `realtimeBattleService.ts`, `scheduledBattleService.ts` | `realtime-battle`, `battle-scoring-*`, `scheduled-live-battle`, `battle-arena-*` | ⚠️ P2-20 cloned questions |
| 15 | Bookmarks + tags | `SmartBookmarkButton.tsx`, `bookmarkTags.ts` | `smart-bookmark-tags` + ~34 mentions | ✅ Sabse achha covered |
| 16 | Profile / Settings / Backup restore | `ProfileTab.tsx`, `AppSettingsModal.tsx`, `studentBackupService.ts` | `profile-tab-ui`, `offline-and-backup` | ❌ P1-11, P1-12 |
| 17 | Notifications (in-app + push) | `NotificationsPage.tsx`, `notifications/*`, `webPushService.ts` | `direct-notification`, `smart-notification-*` | ⚠️ P2 toast timer |
| 18 | Global Search | `GlobalSearchModal.tsx`, `ultraFastSearchEngine.ts` | **Dedicated suite ZERO** | ❌ P1-9 sticky empty index |
| 19 | Login / Signup / Guest | `LoginPage.tsx`, `guestManager.ts`, `mobileAuthService.ts` | `login-system`, `mandatory-login-gate`, `login-native-fallback`, `mobile-auth-*` | ❌❌ **P0-3 guest data loss** |
| 20 | Offline / PWA / install / update | `OfflineIndicator.tsx`, `PWAUpdateToast.tsx`, `studentWriteBuffer.ts`, snapshot services | `offline-and-backup`, `bulk-import-offline-*`, `snapshot-*` | ⚠️ P2-21 banner; build hang §5 |
| 21 | PDF Export | `PDFExportModal.tsx`, `pdfGenerator.ts` (2199 lines), `pdfConfigService.ts` | **Naam se ZERO coverage** (`pdfBookLayout.test.ts` src ke andar hai) | ❌ P1-5 blank start |
| 22 | Share / deep links | `ShareModal.tsx`, `shareService.ts` | Mentions only | ❌ P1-13 URIError crash |
| 23 | Leaderboards (weekly/session) | `WeeklyLeaderboard.tsx`, `SessionLeaderboard.tsx`, `leaderboardManagerService.ts` | `app-config-leaderboard` | ❌ P1-4 local-only |
| 24 | News / Articles reader | `news/NewsPage.tsx`, `GfmMarkdown.tsx`, `RawHtmlArticleViewer.tsx` | `seo-audit-fixes` | ✅ DOMPurify sahi |
| 25 | Legal pages (About/Privacy/Terms/Disclaimer/Contact/404) | `AboutPage.tsx` aadi 6 files | Naam se ZERO (component test nahi) | ✅ Static, low risk |
| 26 | Paywall / Premium / Checkout | `payment/PremiumUpgradeModal.tsx`, `CheckoutBridgeView.tsx`, `PaymentReturnView.tsx`, `cashfreeService.ts` | `monetization-e2e-*`, `premium-plans-*`, `cashfree-in-app-*`, `payment-gateway` | ✅ Batch pass (runtime device test pending §6) |
| 27 | Ads (AdMob student side) | `ads/NativeInFeedAdCard.tsx`, `admobService.ts` | `admob-service/system`, `admob-pause-sync` | ✅ Exam-mode suppression sahi |
| 28 | Onboarding / Splash / Review prompt / Update prompt | `BrandSplashAndOnboarding.tsx` aadi | Naam se ZERO | ⚠️ Play policy fix pehle ho chuka (STATE) |

### 2.2 Admin Panel — saare pillars/tabs

| Pillar | Tabs/Sections | Test coverage | Status |
|---|---|---|---|
| Dashboard | Overview, Analytics, Live Pulse, DB status | `dashboard-functional-audit`, `live-velocity-*` | ✅ |
| Academic → Syllabus | Subject/Chapter/Topic/SubTopic CRUD | `admin-curriculum-crud`, `admin-*-management`, `subtopics-admin-*` | ✅ (RLS admin-only writes) |
| Academic → Questions | Bank, bulk delete, duplicates, recycle bin | `admin-mcq-management`, `questionSimilarity` | ✅ |
| Academic → Import | Excel/CSV, HTML, AI parser, templates | `ai-mcq-*`, `html-mcq-*`, `bulk-import-offline-*` | ✅ |
| Academic → Health | Question health, outdated archiver, heatmap | `content-health-*`, `outdated-fact-*` | ✅ |
| Tests | Live Battle dashboard, coaching hierarchy | `scheduled-live-battle`, `realtime-battle` | ✅ |
| Editorial → News CMS | Articles, block editor, SEO panel, DnD reorder | `admin-panel-content`, `google-seo-*` | ✅ |
| Editorial → Banners | Banner management | `admin-panel-content` | ✅ |
| Editorial → Students (CRM) | Directory, 360° profile, support desk, segments, governance | `app-config-center-and-crm` (8/8), `live-students-presence` | ⚠️ Hub ka direct test nahi; P1-3/P1-5 backend |
| Editorial → Doubt Desk | Question reports | `question-report-*` | ⚠️ Spam surface (P2) |
| Editorial → Notifications | SmartNotificationHub (8 tabs) + broadcast | `smart-notification-manager`, `admin-notification-broadcast` | ⚠️ Unthrottled dispatcher (P1-3) |
| Editorial → Inbox | Contact messages | `admin-contact-inbox`, `contact-submission` | ⚠️ Auth-less submit (P2) |
| Revenue → MonetizationHub | 20 tabs: overview, conversions, subscription-intel, plan-performance, cashfree-intel, alerts, orders, subscriptions, plans, expiry-renewals, coupons, refunds, invoices, campaigns, student-insights, abandoned, referrals, reports, reconcile, gateway, audit | `monetization-system`, `monetization-intelligence`, `monetization-e2e-repair`, `payment-gateway` | ⚠️ Zyada tar tests **source-string** hain (P2-24) |
| Revenue → Plans | PlanManagement 8 tabs: overview, free editor, feature matrix, limits, assignment, analytics, history, preview | `dynamic-plan-*`, `free-plan-enforcement`, `premium-plans-config` | ✅ Batch pass |
| AI | DishaAI dashboard, API keys vault | `disha-ai-*`, `code-lock` | ✅ Vault exemplary (server-only keys, masked) |
| System → App Config | Global settings, feature control, home manager, version publishing | `app-config-*`, `version-control-*` | ⚠️ Direct client upserts (P1-5) |
| System → AdMob | Overview, units, placements, limits (live UI) + 8 orphan tabs | `admob-*` ×5 | ❌ 8 dead components (P2-15) |
| System → PDF control | PDF config | Indirect | ⚠️ window.open (P2) |
| System → Staff & RBAC | Staff management (1192 lines), 23 categories | `enterprise-rbac-*`, `adminPromotionSecurity` | ⚠️ Client gate only (P1-5) |
| System → Crash reports | CrashReportsSection | `crashReportingService`, `audit-20261208` | ✅ |
| System → Backup & Export | Full JSON export/restore (profiles+orders included) | `offline-and-backup` | ⚠️ Client-side bulk export, no server audit (P2) |
| System → Cloud/Sync/Diagnostics | Sync health, QA modal (`QATestRunnerModal` **src me exist karta hai** — purani report ka "removed" claim stale) | `cloud-sync-recovery`, `snapshot-*` | ✅ |

### 2.3 Backend — Edge Functions (15), APIs (8), DB (70 migrations)

| Function | Auth | Rate-limit | Runtime test |
|---|---|---|---|
| `admin-crm-config` | JWT + per-action permission ✅ | ✅ Haan | ❌ Sirf string/indirect |
| `admin-manage-orders` | JWT + role ✅ | ❌ Nahi (P1-3) | ❌ |
| `admob-reporting-sync` | JWT + admin ✅ | ❌ | ❌ |
| `ai-gateway` | Optional JWT (guest limited) ✅ | ✅ | ❌ |
| `cashfree-activate-premium` | JWT + ownership + gateway re-verify ✅ | ❌ | ❌ |
| `cashfree-reconcile` | Cron secret, constant-time ✅ | Secret-gated | ❌ |
| `cashfree-subscription` | JWT + ownership ✅ | ❌ | ❌ |
| `cashfree-webhook` | **HMAC raw-body + 5-min freshness + idempotency** ✅✅ | Signature-gated | ❌ (string asserts) |
| `create-cashfree-order` | Mandatory JWT ✅ | ❌ (order-spam) | ❌ |
| `delete-account` | JWT ✅ | ❌ | ❌ |
| `entitlement-guard` | JWT, caller-scoped ✅ | ❌ | ❌ |
| `phone-email-login` | Public bridge, generic errors ✅ | ✅ IP+phone | ❌ |
| `send-fcm-push` | JWT + admin role ✅ | ❌ (push-spam) | ❌ |
| `smart-notification-dispatcher` | JWT+RBAC ya cron secret ✅ | ❌ | ❌ |
| `verify-cashfree-order` | Mandatory JWT + gateway re-verify ✅ | ❌ | ❌ |

API routes: `ai-proxy.js` (JWT + IP limit, par quota-burn P1-6) · `payment-fn.js` (allowlist + 40/min ✅) · `sb.js` (**open proxy P1-2**) · `curriculum-sync.js` (public by design, no limit) · `og-crawler.js` / `question-seo.js` / `sitemap.js` (bot, no limit; deleted-question bug P1-10) · `indexnow.js` (P2-18).

Migrations: 70 files, **har table par RLS enabled** (script-verified ∅ diff) ✅. Purani "rollback" migrations (`20261116_rollback_curriculum_rls.sql` anon ko GRANT ALL) **kabhi prod par mat chalana** (P2-23).

### 2.4 Test Coverage Gaps (honest numbers)

- **423 src files me se 193 (46%) ka naam kisi test me aata hi nahi** — isme 10 `src/utils/__tests__/` ke andar ke test/helper files bhi hain, asal uncovered ~183.
  - Top-level components bina naam-coverage: **25** (AddChapter/AddSubject/AddTopicModal, AppUpdateModal, BrandSplash, ContactUsPage, DisclaimerPage, MathText, PDFExportModal, TestSeriesPage, ToastNotification, VirtualizedQuestionList, PrivacyPolicyPage, TermsOfServicePage, NotFoundView, QuestionLandingModal, QuestionReportModal, QuestionTable, RouteErrorBoundary, PlayStoreReviewPromptModal, MotionConfettiCelebration, CoachingHierarchySection, ManageQuestionRow, ManageSyllabusModal, ParsedQuestion)
  - Utils bina coverage: **28** (pdfGenerator, pdfConfigService (!), examOcrExtractor, examMatcher, fullExamGenerator, smartTestGenerator, webPushService, nativePushService, svgSanitizer, routePrefetcher, ...)
  - Poora admin subtree (monetization 21 files, planManagement 9, admob 12, crm 6, notifications 9, configCenter 5) naam-se uncovered hai — unke behaviours dusre naam wale tests me partially assert hote hain.
- **38 test files `readFileSync` source-string assertions** hain — ye "code me string exist karti hai" prove karte hain, runtime behaviour nahi.
- **15 Edge Functions + 8 APIs ka ek bhi direct runtime/integration test nahi.**
- CI gate (`build-check.yml`) sirf **6 test files** chalata hai — baaki 146 CI me kabhi nahi chalte.

---

## 3. Bugs — Ranked (P0 = launch rokne wale, P1 = fix first, P2 = hardening)

### 🔴 P0 — 3 bugs (sab main-agent verified, code padh kar)

**P0-1 · Test Series galat questions ke saath scored test shuru karta hai**
`TestSeriesPage.tsx:155-159` filter me `|| true` hai → **har live test har series me dikhta hai**. Phir `:209-222` par agar test ke apne questions na milein to pehle category pool, phir **saare local MCQs** bhar diye jate hain, bina empty-guard/toast ke, aur bina us VIP/quota check ke jo `LiveTestsTab.tsx:181` lagata hai. Student ko "us test" ke naam par random questions par marks milenge.
*Fix:* `|| true` hatao; questions na milein to toast "Is test me abhi questions nahi hain" aur stop; LiveTests wala VIP check lagao.

**P0-2 · `ChapterDetailView` hooks-order crash**
`ChapterDetailView.tsx:84-96` par `if (!chapter) return …` early-return hai, **uske baad** `:113` par `useState` aur `:118-122` par `useBackHandler` hooks hain. Agar `chapterId` pehle render par resolve na ho (async chapters load) to React "hooks order changed" crash karega.
*Fix:* Saare hooks early-return se **pehle** le jao; `chapter` null-check rendering section me rakho.

**P0-3 · Guest progress bina bheje delete**
`guestManager.ts:151-155` — progress ko "migrated" count karke localStorage keys hata deta hai, **lekin ek bhi cloud write nahi hoti** (sirf attempts insert hote hain `:140`, wo bhi sirf pehle 50, `:124`). Guest → signup karne wale student ki saari progress chup-chaap gayab.
*Fix:* Progress ko `progress` table / user store me actually upsert karo, **phir** delete karo; attempts ka 50-limit hatao ya batch karo.

### 🟠 P1 — Fix first (launch se pehle security + data-loss wale)

| # | Bug | Proof | Impact |
|---|---|---|---|
| P1-1 | **Cross-user profile update** — final RLS `USING(true)` + `WITH CHECK (role='student' OR uid=id OR admin)`. Victim ka row `role='student'` rehne par WITH CHECK pass → koi bhi authenticated caller dusre student ke profile fields (naam, contact, prefs) badal sakta hai. Role/premium escalation triggers se blocked hai, lekin ye hole open hai. | `20261119_security_and_cloud_sync.sql:256-259` (purani strict policy `20261118:89-99` overwrite ho gayi) | Account data tampering |
| P1-2 | **`live_test_submissions` world-readable** — `user_email` + `answers JSONB` ke saath `USING(true)` public SELECT | `20261207_create_live_test_submissions.sql:41-44` | PII + answers leak |
| P1-3 | **Open Supabase proxy + unthrottled functions** — `api/sb.js` koi bhi method/path/auth-header aage bhej deta hai (sirf `..` check), **koi rate-limit nahi**. Same: `send-fcm-push`, `smart-notification-dispatcher`, `admin-manage-orders`, `create-cashfree-order` aadi 9 Edge Functions par zero throttle — staff push-spam, student order-spam kar sakta hai | `api/sb.js:46,89,98`; grep `rateLimit` = 0 in 9 functions | Spam, cost, abuse |
| P1-4 | **Release keystore git history me hai** — `android/app/release.keystore` commit `ee85718` me add hua tha, HEAD se `f845dd5` me hata lekin **history se reachable hai**. Clone access + password-guess = Play upload key. | `git log --all -- android/app/release.keystore` | Play signing compromise → **key rotate karo**, sirf history-rewrite kaafi nahi |
| P1-5 | **Client-only admin gate** — AdminTab local profile (`role/staffRole` + hardcoded emails) se khulta hai. Forged localStorage = pura admin UI khul jata hai; protection sirf DB/RPC checks par hai, aur kayi services **direct client RPC/table writes** karti hain (`studentCrmService.ts:155,360,1260`, `planManagementService.ts:674-1532`, `appConfigCenterService.ts:406,656`). Har admin RPC ka server-side role-check staging par verify karna zaroori hai. | `App.tsx:4233`, `userProfileStorage.ts:11-22,214-251` | Privilege escalation risk |
| P1-6 | **Server AI quota burn** — `api/ai-proxy.js`: koi bhi valid student JWT server ke Gemini/OpenRouter keys use kar sakta hai; limit sirf per-IP in-memory hai (cold-start par reset) | `api/ai-proxy.js:22,51-82` | Cost abuse |
| P1-7 | **Leaderboard "live" hai hi nahi** — student `WeeklyLeaderboard` sirf localStorage padhta hai (`:53-56`), `fetchWeeklyLeaderboardAsync` ko kabhi call nahi karta; `leaderboard_entries` me **likhne wala code src/api me exist hi nahi karta**. `SessionLeaderboard` "• live" label lagata hai (`:184`) lekin cloud write kabhi use nahi hoti | Verified by grep | Students ko galat ranking dikhti hai |
| P1-8 | **Teeno test-launchers par silent failure** — catch blocks sirf `console.error`: `PYQVaultTab.tsx:255`, `LiveTestsTab.tsx:278`, `TestSeriesPage.tsx:247`. Network/fetch error par student ko kuch nahi dikhta, button dabne par kuch nahi hota | Code read verified | Dead-end UX |
| P1-9 | **FullExam per-question time fabricated** — `timeSpentSeconds` init `0` (`:322`), kabhi increment nahi hota (grep: sirf preserve `:267`), submit par hamesha 25s/q record (`:433`). Analytics polluted. Empty bank start bhi silent return (`:305`) | Grep verified | Wrong analytics |
| P1-10 | **Deleted questions SEO par serve hote hain** — `api/question-seo.js` main query (`:48-50`) me `deleted_at=is.null` **missing** hai (related query `:166` aur sitemap me hai) | Line read verified | Deleted/private content indexable |
| P1-11 | **Upcoming live tests startable, expired kabhi expire nahi hote** — filter sirf live+upcoming milata hai, koi ticking clock nahi; start button/handler `startTime` check hi nahi karta | `LiveTestsTab.tsx:142-150,181` | Time-se-pehle test |
| P1-12 | **Account delete jhoothi success** — Edge fn result ignore + `catch{}` (`ProfileTab.tsx:1524-1532`), phir bhi local wipe + "Account & data purged" toast (`:1534`) | Verified | Server par account rehta hai, user samajhta hai gaya |
| P1-13 | **Search index ek baar fail = session bhar khaali** — IDB error par resolve + `isIndexReady=true` (`ultraFastSearchEngine.ts:107,180`); `GlobalSearchModal` sirf `!isReady()` par banata hai, rebuild kabhi nahi | Code read | Search permanently empty |
| P1-14 | **PDF export PYQ/mock selector blank** — selected IDs `pyqPapers[0]` se init hote hain jabki initial arrays `[]` hain (`PDFExportModal.tsx:107-108`); async load ke baad sync nahi hota | Verified | Count 0, export fail jaisa lagega |
| P1-15 | **Analyzer chup-chaap page udata hai** — per-page failure skip (`ExamPaperAnalyzerModal.tsx:134-152`); 5-page paper 3-page report ban sakta hai bina warning ke | Code read | Wrong analysis report |
| P1-16 | **Backup restore under-validated** — sirf schema+progress-object check; `null` progress entry par crash (`studentBackupService.ts:40,114`); exported settings/profile restore ignore karta hai (`:110-112`) | Code read | Restore fail/lossy |
| P1-17 | **Share deep-link crash** — unguarded `decodeURIComponent` (`shareService.ts:54,67`) par `/share/pyq/%ZZ` jaisi malformed URL `URIError` throw karegi | Verified | Crash on crafted link |

### 🟡 P2 — Hardening / hygiene (15)

1. **2 real test failures on HEAD** (neeche §4 detail) — `code-lock` (3 unsealed files → `code_lock.mjs seal` karo ya `--allow` ke saath verify karo) aur `subtopics-student-ui` (AnimatedCount animation ke beech snapshot; test me `waitFor`/reduced-motion mock karo — prod me count-up intentional hai, lekin `-103260` jaisa garbled text test env me dikha, WebView variants par bhi check karna).
2. **ESLint dead**: config saare ts/tsx ignore karta hai + koi script nahi (`eslint.config.js:17-18`) — lint gate sirf `tsc` hai. Ya config sahi karo ya eslint hatao.
3. **Local build hang (Node 26)**: `vite build` "✓ built" ke baad exit nahi hota, `dist/sw.js` nahi banta — 2× reproduce. CI (Node 22) green hai, lekin koi `.nvmrc` pin nahi hai — **`.nvmrc` me `22` pin karo** taaki har dev same environment par build kare.
4. **CI sirf 6/152 test files** chalata hai (`build-check.yml:35`) — baaki suites (incl. dono failing tests) CI me detect hi nahi hote.
5. **Duplicate notification crons**: `smart-notifications-cron.yml` (hourly) aur `notification-scheduled-dispatch.yml` (10-min) dono ek hi dispatcher ko `run_scheduled` bhejte hain — double-dispatch risk; dono me secret missing par `exit 0` (green-nothing).
6. **Soft-404 doorway pages**: koi bhi `/exam/<kuch-bhi>` / `/topics/<kuch-bhi>` 200 + fabricated SEO deta hai (`og-crawler.js:161-181`) — thin/duplicate content index hoga.
7. **Dead sitemap path**: `sitemapGenerator.ts:351` POST karta hai `/api/sitemap/generate` — **aisi API exist hi nahi karti**; har article save par silently fail. Generator me `/question/*` URLs bhi nahi, priorities `api/sitemap.js` se drift (5 mismatches).
8. **`vercel.json` immutable cache unhashed images par**: `og-preview.png`, PWA icons par 1-year immutable — OG card badlo to edge purana serve karega.
9. **IndexNow authorization**: koi bhi authenticated Supabase user IndexNow submit kar sakta hai (`indexnow.js:52` sirf `authRes.ok`), secret compare non-constant-time, rate-limit per-instance in-memory XFF-based.
10. **Version/docs drift**: `package.json` + Android = **1.0.172**, lekin `README.md:9,13` badge/link = **v1.0.103**; README claim "build-apk.yml tags par release karta hai" galat hai (wo sirf main push + debug APK hai, `contents: write` har push par).
11. **`.env.example` stale domain**: `VITE_APP_URL=https://disha-2020.vercel.app` (jo vercel.json se canonical par 308 hota hai) Cashfree return URLs me redirect traverse karega; publishable anon key 4 APIs + 3 workflows me fallback hardcoded hai (rotation mushkil).
12. **Dead code pile**: `PyqPracticeScreen.tsx` (kabhi import nahi), **8 AdMob tabs** orphan (`AdMobAnalytics/Experiments/Governance/OptimizationSuite/PrivacyCompliance/RewardedEconomy/SmartAlerts/TestConsole` — grep = sirf self-definition), `seo.ts:updateDocumentHead` zero callers, `HomeTab` dead props. ~Hazaaron lines maintenance burden.
13. **`window.open` bina `noopener`**: `invoiceService.ts:213` (+ `document.write`), `pdfGenerator.ts:2086`, Cashfree `_system` opens (`cashfreeService.ts:279,488,904`) — content escaped hai, risk opener-tabnabbing hai. Saath me `alert()` 3 jagah, `window.confirm()` 16 jagah (custom dialog better hoga, kuch jagah pehle hi fix ho chuka hai).
14. **Console noise**: `console.log` 111 hits / 19 files, `console.error` 147 / 73 files — prod me chalta rahega, perf + leak risk (kuch logs me data). Report me: P1-8 wale silent catches inhi ka hissa hain.
15. **Current Affairs admin gap + draft leak**: CA module ka AdminTab me koi entry hi nahi (sirf indirectly manage hota hai), aur CA MCQs table par `USING(true)` public read hai jabki subtopics `is_published` filter karte hain — drafts anon ko dikh sakte hain.

### Baaki chhote P2 (student lane)
- `MCQSessionModal` sessionKey me `questionIds/subTopicId` missing (`:655-672`) — normally App unmount kar deta hai isliye mostly safe.
- `WrongTab` unbounded `.in()` query — PostgREST URL-length risk bade accounts par.
- Battle pool chhota ho to questions clone karke fake IDs (`realtimeBattleService.ts:802-809`) — progress fake IDs par record hoga.
- Offline banner `dismissed` reset nahi hota (`OfflineIndicator.tsx:8,23`) — dusri baar offline par banner nahi dikhega.
- Week-boundary TZ: Monday subah 05:30 IST se pehle Sunday ki date (`WeeklyLeaderboard.tsx:16-22`).
- DishaAI Stop dabane par error bubble aata hai (`DishaAITutorModal.tsx:712-730`) — silent end hona chahiye tha.
- CurrentAffairs count-fetch fail = count 0 = Practice disable "No MCQs Yet" (network error par galat message) + rapid clicks par race.
- LoginPage last email/phone plaintext localStorage (`:55-66`); wrong-password par auto-signup mode switch.
- Notifications toast timer unmount par clear nahi (`NotificationsPage.tsx:119-121`).
- `routeNavigation.ts` prefix overmatching: `/pyq-anything` jaise typos 404 ki jagah tab par jayenge.
- `android/` me sirf template tests hain jinme purana package `com.getcapacitor.myapp` hai — native taraf ek bhi real test nahi.
- Rollback migrations khatarnak: `20261116_rollback_curriculum_rls.sql:43-46` anon/authenticated ko GRANT ALL deta hai — kabhi prod par mat chalana.
- `svgSanitizer.ts:18-24` fallback regex-only hai jab DOMPurify available na ho — fail-closed karo.
- `SECURITY DEFINER` functions me kuch me abhi bhi `search_path` missing ho sakta hai (125 definer vs 101 search_path within 3 lines) — live `pg_proc` audit zaroori hai.

---

## 4. 2 Real Test Failures — Detail

### Fail #1 — `tests/code-lock.test.ts` (verifyLock)
```
AssertionError: expected false to be true  (verifyLock ok=false)
Modified locked files (3): src/components/AIImportModal.tsx,
tests/admin-navigation-menu.test.tsx, tests/import-sync-data-loss-regression.test.ts
```
**2 independent runs me fail** (batch + isolate 4-file run) + `node scripts/code_lock.mjs verify` bhi exit 1. Matlab: code-lock seal ke baad 3 files badli gayin lekin reseal nahi hua. **Fix:** changes user-approved hain to `node scripts/code_lock.mjs seal <files>`, warna files revert/allowlist karo.

### Fail #2 — `tests/subtopics-student-ui.test.tsx:247`
```
Expected: "2 Sub-Topics · 2 Questions"
Received: "...Chauhan2 Sub-Topics · -103260 Questions2Legacy Topic-51632 Question..."
```
**3 independent runs me fail** (pehla full run, 4-file run, isolate re-run). Root-cause hypothesis (code-verified): `TopicsTab.tsx:883` count `AnimatedCount` (`motion/AnimatedCount.tsx`) se render hota hai — value 0 se 600ms me count-up hoti hai, test turant assert karta hai; jsdom me rAF timestamps se beech ka garbled text snapshot hota hai. **Prod impact:** asli browser me count-up intentional hai, lekin negative/garbled intermediate value WebView variants par dikh sakti hai — `AnimatedCount` me progress clamp `Math.max(0,…)` lagao, aur test me completion ka wait karo.

**False-alarm failures (double-verified PASS):** `admin-user-management` (5), `subtopics-cloud-sync` (11), `supabase-database-optimization` (1) — batch (`--isolate=false`) me fail, isolate me **30/30 pass**. Inhe bug report me nahi gina gaya.

---

## 5. Build / Release Verification

| Check | Result |
|---|---|
| `tsc --noEmit` (full) | ✅ 0 errors |
| `vite build` bundles | ✅ 3584 modules, "✓ built in ~21s", 0 errors, dist 19MB / 246 files |
| `vite build` PWA (local Node 26) | ❌ Hang after ✓, `dist/sw.js` missing — 2× reproduce |
| GitHub CI build (Node 22, HEAD) | ✅ Success 55s — prod build OK |
| `cap sync android` | ✅ Exit 0 (2.99s) |
| `node --check` APIs | ✅ 8/8 |
| Code-lock | ❌ 3 files unsealed |
| AdMob App ID (manifest) | ✅ Real ID hai (`ca-app-pub-8710…~5967`), purana test-ID wala BUG-015 ab band |
| Assetlinks path/package | ✅ `public/.well-known/assetlinks.json` + `com.rajexam.prep` match — lekin fingerprints repo se verify nahi ho sakte (keystore history issue P1-4 se jura) |

**⚠️ Android assets caveat:** local `cap sync` hamari incomplete dist (sw.js missing) ko copy karta hai — release APK hamesha CI (Node 22) se hi banao, local Node 26 wali sync use mat karo.

---

## 6. Verified-Good (jo sahi mila — report ka dusra hissa)

- Cashfree webhook: raw-body HMAC-SHA256 + constant-time compare + 5-min freshness + idempotency ledger — **repo ki sabse mazboot control**.
- Client code me **koi service_role/provider secret nahi**; AI keys vault RLS deny-all + masked admin view.
- CORS `*` kahin nahi — har Edge/API me allowlist pattern.
- Saare 6 `dangerouslySetInnerHTML` sinks DOMPurify/SVG-profile se sanitized; `eval`/`new Function` = 0.
- 70 migrations ki **har table par RLS enabled** (script diff ∅)।
- Premium self-grant aur role escalation triggers se blocked; Free/Premium feature gating (21 features) wired hai.
- AdMob exam-integrity rule sahi: active test/checkout par ads suppress; test AdMob ID replaced.
- SEO: trailingSlash/canonical normalization consistent; redirect loops nahi; HSTS + CSP headers maujud (CSP `unsafe-inline` ke saath, P2).
- CI: HEAD ka Build & Typecheck + dono APK workflows success (ek purani AAB failure `49024954659` uske baad ke runs se fix).

## 7. Not Verified (is session me nahi hue — jhooth nahi bolunga)

1. **Live Supabase runtime RLS checks** — staging par anon/authenticated queries chala kar P1-1/P1-2 ko live confirm karna baaki hai (code se proof pakka hai, live DB state alag ho sakta hai agar baad me migrations lagi hon).
2. **Real-device Android Cashfree checkout** E2E (sandbox) — physical phone par kabhi nahi hua (purani reports me bhi pending).
3. **Poora suite default-isolate mode me** — Termux spawn overhead (14.5s/file) ki wajah se 152 files ka isolate run ~40+ min leta hai; failures sab isolate me re-verify kiye, passes isolate=false wale hain (residual risk bahut kam, lekin zero nahi).
4. **iOS** — project Android-only hai.
5. **Play Console / AdMob console / Cashfree dashboard** side ki settings — repo se bahar hain.

---

## 8. Fix Priority (launch ~2026-12-20 se pehle)

**Week 1 — launch blockers:**
1. P0-1, P0-2, P0-3 fix + regression tests (teeno ke liye existing suites me case add karo).
2. P1-1 profiles RLS policy tight karo (migration: `USING/WITH CHECK auth.uid()=id OR is_admin()`), P1-2 `live_test_submissions` SELECT owner-or-admin.
3. P1-4 Play signing key **rotate** karo (history wala key compromised maano).
4. P1-10 `question-seo.js` me `deleted_at=is.null` lagao.
5. Code-lock reseal karo (Fail #1 khatam) + `.nvmrc` pin 22.

**Week 2 — P1 baaki:** P1-3 rate-limits (khaas kar order/push), P1-8 silent catches par toast, P1-12 delete-account result check, P1-13 search rebuild, P1-14 PDF init sync, P1-7 leaderboard writer ya "live" label hatao.

**Backlog:** P2 list — khaas kar dead code (~8 AdMob tabs + PyqPracticeScreen + seo.ts), CI me saare tests chalana, duplicate cron hatao, `sb.js` proxy par allowlist ya hatao, README version 1.0.172 sync.

---

*Methodology note: 3 parallel audit lanes (student / admin+backend+security / SEO+PWA+Android) ne code-inspection kiya; main agent ne tsc, full test batches, API syntax, build ×2, cap sync, code-lock, ESLint aur har P0/P1 claim ki khud file:line re-verification execute ki. Purani reports (`TEST_REPORT.md`, `BUG_REGISTER.md`, `AUDIT_REPORT.md` — 2026-12-01/09) is HEAD se stale hain; ye report unhe supersede karti hai.*
