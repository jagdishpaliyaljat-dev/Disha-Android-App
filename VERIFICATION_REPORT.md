# DISHA App — Supabase Usage Verification Report

**Date:** 2026-12-12  
**Scope:** Full codebase audit to verify if static content (MCQs, Subjects, Chapters, Topics, PYQs) has been fully migrated off Supabase to Cloudflare R2/CDN, and Supabase is now limited to lightweight user data only.

---

## 🎯 FINAL VERDICT: **FAIL — System has NOT fully shifted to Cloudflare + Lightweight Supabase**

### Summary
| Area | Status | Notes |
|------|--------|-------|
| **Static Content (MCQ/Subject/Chapter/Topic/PYQ) Source** | ❌ **FAIL** | Still primarily loaded from Supabase PostgreSQL via `supabaseSyncService.ts`; Cloudflare R2 loader (`r2CurriculumLoader.ts`) exists but is **never used** in the app. |
| **Supabase Usage Scope** | ⚠️ **PARTIAL** | Supabase used for auth, user progress, bookmarks, test submissions, admin CRUD, AI gateway, entitlements, payments, notifications, presence — **but also for full curriculum/question sync**. |
| **Heavy Queries / Egress Risk** | ❌ **FAIL** | `syncCurriculumAuthoritative()` fetches ALL questions in 1,000-row batches; `fetchAllServerQuestions()` paginates entire question bank; `downloadContentChanges()` pulls full curriculum hierarchy. |
| **Background Sync Loops** | ⚠️ **WARNING** | `syncCoordinator` has 24h gate (good), but `syncCurriculumAuthoritative()` can be triggered by multiple UI components on demand; `syncRemoteVercelSnapshotIfUpdated` has 12h cooldown. |
| **Excessive Logging** | ✅ **PASS** | Edge functions log errors/warnings only; no large object dumps detected. |

---

## 1. MCQ / Subject / PYQ / Static Content Reads — **FAIL**

| File | Line(s) | Function / Pattern | Status | Details |
|------|---------|-------------------|--------|---------|
| `src/utils/supabaseSyncService.ts` | 75–115 | `fetchAllCurriculumRows()` | ❌ FAIL | Fetches subjects, chapters, topics, subtopics from Supabase with pagination (1,000 rows/page). |
| `src/utils/supabaseSyncService.ts` | 121–165 | `fetchAllServerQuestions()` | ❌ FAIL | Paginates through **entire questions table** (count + 1,000-row batches). |
| `src/utils/supabaseSyncService.ts` | 175–529 | `syncCurriculumAuthoritative()` | ❌ FAIL | **Primary curriculum sync** — fetches ALL subjects, chapters, topics, subtopics, AND all questions from Supabase, then writes to IndexedDB. Called on app startup, force-refresh, and by admin panels. |
| `src/utils/supabaseSyncService.ts` | 535–658 | `fetchFullAuthoritativeCurriculum()` | ❌ FAIL | Calls `syncCurriculumAuthoritative()` then falls back to direct Supabase fetch if IndexedDB empty. |
| `src/utils/supabaseSyncService.ts` | 660–689 | `fetchSubjects()` | ❌ FAIL | Triggers `syncCurriculumAuthoritative()` on forceRefresh or empty cache. |
| `src/utils/supabaseSyncService.ts` | 691–721 | `fetchChapters()` | ❌ FAIL | Same pattern — triggers full sync if local cache empty. |
| `src/utils/supabaseSyncService.ts` | 723–753 | `fetchTopics()` | ❌ FAIL | Same pattern. |
| `src/utils/supabaseSyncService.ts` | 755–787 | `fetchSubTopicsFromSupabase()` | ❌ FAIL | Direct Supabase query for subtopics. |
| `src/utils/supabaseSyncService.ts` | 793–860 | `fetchQuestionsByTopic()` | ❌ FAIL | Direct Supabase query for topic questions (with in-flight deduplication). |
| `src/utils/supabaseSyncService.ts` | 862–923 | `fetchQuestionsBySubTopic()` | ❌ FAIL | Direct Supabase query for subtopic questions. |
| `src/utils/supabaseSyncService.ts` | 925–985 | `fetchQuestionsByChapter()` | ❌ FAIL | Direct Supabase query for chapter questions. |
| `src/utils/questionsStorage.ts` | 505–584 | `hydrateUserQuestionsStoreFromIndexedDB()` | ❌ FAIL | **Fallback to Supabase** if local cache has `< 5000 questions` — calls `fetchFullAuthoritativeCurriculum({ force: true })`. |
| `src/components/TopicsTab.tsx` | 1102–1103, 1146–1147 | `fetchQuestionsBySubTopic`, `fetchQuestionsByTopic` | ❌ FAIL | UI components directly call Supabase sync functions. |
| `src/components/ChapterDetailView.tsx` | 225–226, 267–268 | `fetchQuestionsBySubTopic`, `fetchQuestionsByTopic` | ❌ FAIL | UI components directly call Supabase sync functions. |
| `src/components/ManageQuestionsModal.tsx` | 198–199 | `fetchQuestionsByTopic` | ❌ FAIL | Admin UI calls Supabase. |
| `src/components/AddQuestionsModal.tsx` | 215–219 | `fetchSubjects`, `fetchChapters`, `fetchTopics` | ❌ FAIL | Admin UI calls Supabase. |
| `src/components/AIImportModal.tsx` | 241–245 | `fetchSubjects`, `fetchChapters`, `fetchTopics` | ❌ FAIL | Admin UI calls Supabase. |
| `src/components/QATestRunnerModal.tsx` | 133–135 | `fetchSubjects`, `fetchChapters`, `fetchTopics` (forceRefresh) | ❌ FAIL | QA tool forces full Supabase sync. |

### Cloudflare R2 Loader — **EXISTS BUT UNUSED**
| File | Status | Notes |
|------|--------|-------|
| `src/utils/r2CurriculumLoader.ts` | ⚠️ UNUSED | Defines `fetchR2Manifest()`, `fetchR2Curriculum()`, `fetchR2TopicQuestions()` but **zero imports** found in codebase. Not wired into `questionsStorage.ts`, `supabaseSyncService.ts`, or any UI component. |

---

## 2. Supabase Limited Usage (Only Lightweight User Data) — **PARTIAL FAIL**

### ✅ Legitimate Lightweight Supabase Usage (PASS)
| File | Purpose | Pattern |
|------|---------|---------|
| `src/lib/supabase.ts` | Client setup with proxy/failover | Auth, session management |
| `src/contexts/SubscriptionContext.tsx` | Subscription status via RPC | `get_student_subscription_summary`, `profiles` |
| `src/components/payment/PremiumUpgradeModal.tsx` | Payment flow, subscription checks | `abandoned_checkouts`, `profiles`, `user_subscriptions` |
| `src/utils/supabaseSyncService.ts` (lines 2410–2554) | Attempts, bookmarks, profile sync | `attempts`, `bookmarks`, `profiles` — selective columns, limits |
| `src/utils/supabaseSyncService.ts` (lines 2728–2759) | `recordUserLastActive` | Throttled 2-min update to `profiles.last_active_at` |
| `src/utils/presenceService.ts` | Live presence via Realtime | Lightweight presence channel |
| `supabase/functions/entitlement-guard/index.ts` | Feature access, quotas, bookmarks | RPC calls, single-row upserts/deletes |
| `supabase/functions/ai-gateway/index.ts` | AI chat proxy (server-side keys) | No student data reads |
| `supabase/functions/*-cashfree*.ts` | Payment webhooks, orders | Transactional, not bulk reads |
| `supabase/functions/smart-notification-dispatcher/index.ts` | Notification delivery | Targeted, batched |
| `supabase/functions/admin-crm-config/index.ts` | Admin user management | Admin-only, low volume |

### ❌ Heavy / Non-Lightweight Supabase Usage (FAIL)
| File | Lines | Operation | Why It's Heavy |
|------|-------|-----------|----------------|
| `src/utils/supabaseSyncService.ts` | 175–529 | `syncCurriculumAuthoritative()` | Fetches **entire curriculum + all questions** (thousands of rows) |
| `src/utils/supabaseSyncService.ts` | 121–165 | `fetchAllServerQuestions()` | Paginates full questions table |
| `src/utils/supabaseSyncService.ts` | 400–495 | `downloadContentChanges()` (in syncCoordinator) | Fetches full curriculum hierarchy on every sync |
| `src/utils/supabaseSyncService.ts` | 2848–2923 | `fetchPaginatedQuestions()` | Admin dashboard — but uses `count: exact` + range |
| `src/utils/supabaseSyncService.ts` | 2951–3041 | `fetchQuestionsCursorPaginated()` | Cursor pagination — still hits Supabase for student-facing exam/practice if local cache miss |
| `src/services/admin/studentCrmService.ts` | 206, 403–406, 752, 909, 1015, 1311 | Admin CRM | `select('*')` with limits — admin only, but still heavy |
| `src/services/payment/monetizationIntelligenceService.ts` | 1057–1061 | Analytics | Bulk `select('*')` with 2000/1000/500 limits |

---

## 3. Heavy Queries & Background Sync Loops — **FAIL / WARNING**

### 3.1 `select('*')` Without Limits — **FAIL**
| File | Line | Query | Risk |
|------|------|-------|------|
| `src/utils/contactStorage.ts` | 97 | `.select("*")` | No limit |
| `src/utils/broadcastNotificationService.ts` | 327 | `.select("*")` | No limit |
| `src/utils/battleTracker.ts` | 505 | `.select("*")` | No limit |
| `src/utils/bannerStorage.ts` | 139, 168 | `.select("*")` | No limit |
| `src/utils/articleStorage.ts` | 412, 464, 496 | `.select("*")` | No limit |
| `src/utils/aiUsageTracker.ts` | 432 | `.select("*")` | No limit |
| `src/utils/admobService.ts` | 1316 | `.select('*')` | No limit |
| `src/utils/staffManagementService.ts` | 235, 586 | `.select("*")` | No limit |
| `src/utils/questionReportService.ts` | 582, 625, 787 | `.select("*")` | No limit |
| `src/utils/pyqStorage.ts` | 233 | `.select("*")` | No limit |
| `src/utils/liveTestStorage.ts` | 126, 513 | `.select("*")` | No limit (513 has count:exact head) |
| `src/utils/leaderboardManagerService.ts` | 109 | `.select('*')` | No limit |
| `src/services/admin/studentCrmService.ts` | 206, 403–406, 752, 909, 1015, 1311 | Multiple `.select('*')` | Some with limits, some without |
| `src/services/payment/premiumConfigService.ts` | 472 | `.select("*")` | No limit |
| `src/services/admin/appConfigCenterService.ts` | 315, 572 | `.select('*')` | No limit |
| `src/services/payment/planManagementService.ts` | 597, 1089, 1157, 1558 | `.select("*")` | No limit |
| `src/services/payment/monetizationIntelligenceService.ts` | 1057–1061 | Bulk `select('*')` with 2000/1000/500 limits | Heavy but admin-only |
| `src/services/payment/featureAccessService.ts` | 157 | `.select("*")` | No limit |
| `src/services/crashReportingService.ts` | 233 | `.select('*')` | No limit |
| `src/services/notifications/smartNotificationService.ts` | 516, 904, 990, 1195, 1274 | `.select('*')` | No limit |
| `src/services/payment/adOptimizationService.ts` | 145, 310, 788–793 | `.select('*')` + count queries | Analytics-heavy |
| `src/services/currentAffairsService.ts` | 106, 146, 187, 230 | `.select("*")` | No limit |

> **Note:** Many of these are admin/services code paths, not student-facing. However, they still consume Supabase egress and PostgREST capacity.

### 3.2 Background Sync / Auto-Refresh Loops — **WARNING**
| File | Line | Mechanism | Frequency | Risk |
|------|------|-----------|-----------|------|
| `src/utils/syncCoordinator.ts` | 68–69 | `online` + `focus` events → `notifyListeners()` → `getSyncStatus()` | Event-driven | Low (no network call in `getSyncStatus`) |
| `src/utils/syncCoordinator.ts` | 143–255 | `startSyncSession()` — **24-hour hard gate** | Max once/24h | ✅ Controlled |
| `src/utils/questionsStorage.ts` | 286–329 | `syncRemoteVercelSnapshotIfUpdated()` | 12-hour cooldown (ETag) | ✅ Controlled |
| `src/utils/supabaseSyncService.ts` | 2732–2759 | `recordUserLastActive()` | 2-minute throttle | ✅ Controlled |
| `src/hooks/usePremium.ts` | 297–301 | Expiry watchdog interval | 60 seconds | ⚠️ Lightweight (local timestamp check only) |
| `src/utils/webPushService.ts` | 264 | `setInterval(checkAndTrigger, 30000)` | 30 seconds | ⚠️ Local check only |
| `src/utils/presenceService.ts` | 161–170 | Supabase Realtime presence channel | Persistent connection | ⚠️ Long-lived WS, but minimal payload |

### 3.3 Excessive Console Logs in Edge Functions — **PASS**
All edge functions (`supabase/functions/*/index.ts`) use `console.error`/`console.warn` for **error messages only** — no `console.log` of large objects, no full-row dumps. Logging is appropriate for debugging.

---

## 4. Per-File Checklist

| File | Check 1: Static Content from Supabase? | Check 2: Only Lightweight User Data? | Check 3: Heavy Queries / Logs? | Overall |
|------|----------------------------------------|--------------------------------------|--------------------------------|---------|
| `src/lib/supabase.ts` | No (client only) | ✅ Auth/session only | ✅ No heavy queries | ✅ PASS |
| `src/utils/supabaseSyncService.ts` | ❌ **YES** (full curriculum + questions) | ❌ **NO** (heavy curriculum sync) | ❌ `fetchAllServerQuestions`, `syncCurriculumAuthoritative`, `downloadContentChanges` | ❌ **FAIL** |
| `src/utils/questionsStorage.ts` | ❌ **YES** (fallback hydration from Supabase) | ❌ **NO** (triggers full sync if <5000 Qs) | ⚠️ `syncRemoteVercelSnapshotIfUpdated` (12h cooldown) | ❌ **FAIL** |
| `src/utils/r2CurriculumLoader.ts` | ✅ Designed for R2 | ✅ Lightweight | ✅ No heavy queries | ⚠️ **UNUSED** |
| `src/contexts/SubscriptionContext.tsx` | No | ✅ RPC + profile only | ✅ Selective columns | ✅ PASS |
| `src/components/TopicsTab.tsx` | ❌ Calls `fetchQuestionsByTopic/SubTopic` | ❌ Triggers Supabase reads | ✅ In-flight deduplication | ❌ **FAIL** |
| `src/components/ChapterDetailView.tsx` | ❌ Calls `fetchQuestionsByTopic/SubTopic` | ❌ Triggers Supabase reads | ✅ In-flight deduplication | ❌ **FAIL** |
| `src/components/ManageQuestionsModal.tsx` | ❌ Calls `fetchQuestionsByTopic` | ❌ Admin only | ✅ Limited scope | ⚠️ ADMIN |
| `src/components/AddQuestionsModal.tsx` | ❌ Calls `fetchSubjects/Chapters/Topics` | ❌ Admin only | ✅ Limited scope | ⚠️ ADMIN |
| `src/components/AIImportModal.tsx` | ❌ Calls `fetchSubjects/Chapters/Topics` | ❌ Admin only | ✅ Limited scope | ⚠️ ADMIN |
| `src/components/QATestRunnerModal.tsx` | ❌ Force-refreshes full curriculum | ❌ QA only | ❌ Triggers full sync | ⚠️ QA TOOL |
| `src/utils/syncCoordinator.ts` | ❌ `downloadContentChanges()` fetches full curriculum | ❌ Syncs curriculum | ✅ 24h gate | ❌ **FAIL** |
| `src/utils/presenceService.ts` | No | ✅ Presence only | ✅ Realtime, minimal payload | ✅ PASS |
| `supabase/functions/entitlement-guard/index.ts` | No | ✅ Feature access, quotas, bookmarks | ✅ RPC + single-row ops | ✅ PASS |
| `supabase/functions/ai-gateway/index.ts` | No | ✅ AI proxy (no student data reads) | ✅ No heavy queries | ✅ PASS |
| `supabase/functions/*-cashfree*.ts` | No | ✅ Payment processing | ✅ Transactional | ✅ PASS |
| `supabase/functions/smart-notification-dispatcher/index.ts` | No | ✅ Notification delivery | ✅ Batched, targeted | ✅ PASS |
| `supabase/functions/admin-crm-config/index.ts` | No | ✅ Admin user management | ✅ Admin-only, low volume | ✅ PASS |

---

## 5. Root Cause: Why Cloudflare R2 Migration Is Incomplete

1. **`r2CurriculumLoader.ts` is dead code** — exported functions never imported anywhere.
2. **`questionsStorage.ts` hydration logic** (lines 505–584) explicitly falls back to `fetchFullAuthoritativeCurriculum()` from `supabaseSyncService.ts` when local cache is insufficient.
3. **`supabaseSyncService.ts` is the canonical curriculum source** — `syncCurriculumAuthoritative()` is called by:
   - App startup (via `hydrateUserQuestionsStoreFromIndexedDB`)
   - Force-refresh from UI components
   - Admin panels (QA test runner, Add/AI Import modals)
   - `syncCoordinator.downloadContentChanges()`
4. **No migration path wired** — no feature flag, no gradual rollout, no fallback chain that prefers R2 over Supabase.

---

## 6. Recommendations (No Code Changes — Per Instructions)

1. **Wire `r2CurriculumLoader` into `questionsStorage.ts` hydration** — check R2 manifest first, then Supabase only if R2 unavailable.
2. **Add feature flag `VITE_USE_R2_CURRICULUM=true`** — gate the new path for gradual rollout.
3. **Deprecate `syncCurriculumAuthoritative()` for student flows** — keep only for admin "push to cloud" operations.
4. **Add `.limit()` to all `select("*")` calls** in services/admin code — or replace with selective column projections.
5. **Audit `syncCoordinator.downloadContentChanges()`** — should pull from R2/CDN, not Supabase.
6. **Remove direct `fetchQuestionsByTopic/SubTopic` calls from student-facing components** — they should read from local IndexedDB/cache only.

---

## 7. Conclusion

**The system has NOT fully shifted to Cloudflare + Lightweight Supabase.**  
Static content (MCQs, subjects, chapters, topics, PYQs) is still **primarily sourced from Supabase PostgreSQL** via `supabaseSyncService.ts`. The Cloudflare R2 loader exists but is **completely unwired**. Supabase continues to serve heavy curriculum/question sync operations on app startup, cache misses, and admin actions — creating significant egress and PostgREST load that should be offloaded to CDN/R2.

**Verdict: FAIL** — Migration incomplete. Supabase is still the primary data plane for static content.