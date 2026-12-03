# Design Spec: Offloading Disha Public & Bulk Reads from Supabase to Vercel Edge CDN

**Date:** 2026-12-04  
**Status:** Draft (Pending Builder Check & User Approval)  
**Project:** Disha PYQ (React 19 + Vite + Capacitor 8 Android + Vercel + Supabase)

---

## 1. Intent & Why

Disha currently runs on the **Supabase Free Plan**, whose monthly egress (bandwidth) and concurrent Realtime connection limits are easily exhausted as user traffic grows, while **Vercel Free (Hobby) provides 100 GB/month of Edge Data Transfer**.

Today, the student app wastes massive Supabase egress on every session:
1. **`src/App.tsx` startup full-bank pull:** On every app mount, `syncFromSupabase(true)` calls `fetchFullAuthoritativeCurriculum({ force: true })`, which invokes `fetchAllServerQuestions()` in `src/utils/supabaseSyncService.ts` and pulls **all subjects, chapters, topics, and all 5,800+ MCQs (~6.5 MB JSON)** directly from Supabase PostgreSQL.
2. **Global curriculum Realtime listener:** `src/App.tsx` opens `public:curriculum_realtime_stream` on `subjects`, `chapters`, `topics`, and `questions`, consuming Realtime connections across every active student and triggering full-bank re-downloads whenever any question changes.
3. **Uncached public content reads:** Public reads for `news_articles` (`src/utils/articleStorage.ts`), `live_tests` (`src/utils/liveTestStorage.ts`), `current_affairs_*` (`src/services/currentAffairsService.ts`), `banners` (`src/utils/bannerStorage.ts`), and `pyq_papers` (`src/utils/pyqStorage.ts`) query Supabase directly on every student load—even though the data is identical for all students. Notably, `live_tests` currently downloads full `questions` (including `correctIndex`) to students and strips answers only on the client.

By moving bulk and shared public reads behind **Vercel Edge-Cached API endpoints (`s-maxage` + `stale-while-revalidate`)** paired with the existing bundled **static snapshot (`public/api/snapshots/v1/content.json`) + local IndexedDB**, 80–90% of Supabase egress shifts onto Vercel's 100 GB CDN without requiring Play Store updates for new content.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Eliminate redundant startup Supabase downloads** in `src/App.tsx` for students (both Web and Play Store Capacitor Android builds) by hydrating from IndexedDB + bundled `content.json`, then syncing incrementally via Vercel Edge-cached endpoints.
2. **Offload shared public reads** (`curriculum` meta/pages/delta, `news_articles`, `live_tests` list, `current_affairs_*`, `banners`, `pyq_papers`) onto Vercel Edge CDN (`Cache-Control: public, s-maxage=..., stale-while-revalidate=...`).
3. **Strip live-test answer keys server-side** inside the public Vercel endpoint for `live_tests` listings so `correctIndex`/`explanation` never travel over public responses.
4. **Ensure Play Store (Capacitor Android) compatibility** with proper CORS headers (`https://localhost`, `capacitor://localhost`, `https://dishapyq.online`, `https://www.dishapyq.online`) and automatic production API origin resolution (`https://dishapyq.online`).
5. **Preserve graceful fallback:** If the Vercel Edge endpoint is unreachable (e.g., offline or local dev without Vercel API server), fall back safely to local cache and (when needed) direct Supabase without breaking the app.

### Non-Goals (Stay Direct on Supabase — Do NOT Cache on Vercel)
1. **Auth, Profiles, Subscriptions, & Cashfree Payments:** Login, `profiles`, `user_subscriptions`, `orders`, `create-cashfree-order`, `verify-cashfree-order`, `cashfree-webhook`, coupons, `feature_access`, and `app_settings` stay 100% direct on Supabase / existing payment proxy.
2. **Real-Time Notifications & Live Battles:** `broadcast_notifications`, `user_direct_notifications`, `realtimeBattleService`, and `scheduled_battles` stay direct on Supabase Realtime.
3. **Student & Admin Analytics:** `attempts`, `quiz_attempts`, `live_test_submissions`, `bookmarks`, and `user_sessions` stay direct on Supabase.
4. **Live Test Grading (`submitAndGradeLiveTest`):** Continues fetching the single `live_tests` row by `testId` on submit.
5. **Admin Panel Reads & Writes:** All Admin views (`isUserAdmin(loadUserProfile()) === true`, `fetchAllArticlesAdmin`, `hydrateLiveTestForAdmin`, `includeUnpublished = true`, admin curriculum CRUD) continue reading/writing directly on Supabase so admins always see live, uncached data.

### Anti-Goals (Failure Conditions)
- **Never exceed Vercel's 4.5 MB Serverless Function payload limit** by returning the entire question bank in a single serverless response.
- **Never break existing Vitest suites** that explicitly call `syncCurriculumAuthoritative({ force: true })` or `fetchFullAuthoritativeCurriculum()` expecting direct Supabase calls.
- **Never leak unpublished drafts or `deleted_at IS NOT NULL` soft-deleted questions** through public Vercel endpoints.

---

## 3. Constraints

1. **Vercel Serverless Response Limit (4.5 MB):** `public/api/snapshots/v1/content.json` is ~6.5 MB uncompressed (5,873 MCQs). Static assets in `public/` have no 4.5 MB serverless limit, whereas `/api/*.js` Node serverless functions MUST stay well under 4.5 MB per response (use `mode=meta`, `limit<=1000` pagination, or delta queries).
2. **Capacitor Android Origin:** Play Store builds run inside WebView at `https://localhost` (`androidScheme: 'https'` in `capacitor.config.ts`). Relative `/api/...` calls on Android would hit `https://localhost/api/...` (local bundle) instead of Vercel! Therefore, client calls to `/api/curriculum-sync` and `/api/public-content` MUST resolve to `getPublicApiOrigin()` (`https://dishapyq.online` when running on Capacitor/localhost native, or `window.location.origin` on `dishapyq.online` web/preview).
3. **Database Schema Compatibility:**
   - `questions`, `subjects`, `chapters`, `topics` have `updated_at` and `created_at`; `questions` also has `deleted_at` (soft delete) and `verified` (RLS requires `deleted_at IS NULL AND COALESCE(verified, true) = true` for public reads).
   - Vercel API routes use `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (same env pattern as `api/question-seo.js` and `api/og-crawler.js`), querying only publicly readable data under anon RLS.
4. **Local Development (`vite` dev server):** When `window.location.hostname === "localhost"` in a browser (non-Capacitor dev) where `/api/*` serverless functions aren't running, client helpers should either gracefully fall back to direct Supabase on 404/network error or respect an env toggle.

---

## 4. Approaches Considered

| Approach | How It Works | Trade-offs | Verdict |
|---|---|---|---|
| **Option 1: Static Snapshot Only (`content.json` in `public/`)** | All MCQs updated only by rebuilding and pushing `content.json` to GitHub/Vercel. | Zero Supabase egress, but admin edits/new questions never appear until a manual snapshot rebuild & deploy. | **Rejected** (Too manual) |
| **Option 2: Single Monolithic `/api/full-sync` Serverless Endpoint** | One Vercel function fetches all subjects/chapters/topics/MCQs and caches it. | Hits Vercel's **4.5 MB Serverless payload limit** immediately (currently 6.5 MB and growing). | **Rejected** (Breaks at >4.5 MB) |
| **Option 3: Hybrid Vercel Edge-Cache + Local Snapshot + Paginated/Delta Sync (Selected)** | App hydrates locally from IndexedDB / bundled `content.json` first; fetches tiny `/api/curriculum-sync?mode=meta` + incremental `?mode=delta` (or paginated `?mode=page&page=N`, max 1,000 rows/page) + `/api/public-content` via Vercel Edge CDN. | Never exceeds 4.5 MB, works offline on Play Store Day 1, updates appear automatically within cache TTL without Play Store updates, and cuts Supabase egress by ~85–90%. | **Selected** |

---

## 5. Detailed Design

### 5.1 Shared Public API Origin & CORS Pattern
* **Client origin helper** (`src/config/publicApiConfig.ts` or reusing `getAppOrigin()` in `src/config/paymentConfig.ts`):
  * On `https://dishapyq.online` (or `*.vercel.app` preview): use `window.location.origin`.
  * On Capacitor native (`Capacitor.isNativePlatform()` or `https://localhost` / `capacitor://localhost`): use `DEFAULT_PUBLIC_APP_URL` (`https://dishapyq.online`, or `VITE_APP_URL` if configured).
  * On local Vite web dev (`localhost` and `!Capacitor.isNativePlatform()`): attempt relative `/api/...`, and on non-OK / 404 / HTML response, seamlessly fall back to direct Supabase so `pnpm dev` works without Vercel CLI.
* **Serverless CORS headers** (in `api/curriculum-sync.js` and `api/public-content.js`):
  * Allow `GET, OPTIONS`.
  * Allowed origins: `https://dishapyq.online`, `https://www.dishapyq.online`, `https://localhost`, `http://localhost`, `http://localhost:5173`, `http://localhost:3000`, `capacitor://localhost`, plus `*.vercel.app` previews.
  * `Access-Control-Allow-Headers: Content-Type, Accept, If-None-Match`.
  * `Vary: Origin`.

### 5.2 Endpoint 1: `api/curriculum-sync.js`
Handles curriculum hierarchy and incremental/paginated questions under the 4.5 MB limit:
1. **`GET /api/curriculum-sync?mode=meta`**:
   * Queries `subjects` (ordered by `order_index`), `chapters`, `topics`, `questions` exact active count (`deleted_at IS NULL AND COALESCE(verified, true) = true`, `head: true`), and latest `updated_at` across curriculum/questions.
   * Computes deterministic `versionHash` (or weak `ETag`) from counts + `latestUpdatedAt`.
   * Returns `{ subjects, chapters, topics, totalQuestions, latestUpdatedAt, versionHash }`.
   * Cache header: `Cache-Control: public, s-maxage=900, stale-while-revalidate=86400` (15 min Edge cache, 24h SWR).
2. **`GET /api/curriculum-sync?mode=delta&since=<ISO>&page=<0..N>`**:
   * Validates `since` as valid ISO timestamp; caps `pageSize = 500` (range `page * 500` to `page * 500 + 499`) so every response stays < 1 MB.
   * Queries active updated/new questions (`deleted_at IS NULL AND COALESCE(verified, true) = true AND updated_at > since`, ordered by `updated_at ASC, id ASC`) AND deleted question IDs (`deleted_at > since`, `select("id")`).
   * Returns `{ questions, deletedIds, page, hasMore, serverTime }`.
   * Cache header: `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600` (5 min Edge cache).
   * Note: `since` should be bucketed/rounded client-side (e.g., to 5-minute floor or stored `latestUpdatedAt` from `meta`!) so thousands of clients pass the **exact same `since` query string** and hit the **same Vercel CDN cache entry** instead of cache-busting with per-millisecond timestamps! *(Crucial CDN optimization: pass `since` = client's last synced server `latestUpdatedAt`, or `meta.latestUpdatedAt` comparison skips delta altogether when `localSyncedAt === meta.latestUpdatedAt`!)*
3. **`GET /api/curriculum-sync?mode=page&page=<0..N>`**:
   * Paginated fallback (`pageSize = 800`, well under 4.5 MB) for cold clients that have neither IndexedDB nor snapshot data.
   * Queries `questions` where `deleted_at IS NULL AND COALESCE(verified, true) = true`, ordered by `id ASC`.
   * Cache header: `Cache-Control: public, s-maxage=1800, stale-while-revalidate=86400`.

### 5.3 Endpoint 2: `api/public-content.js`
Serves shared, non-user-specific public tables via Vercel Edge Cache:
* **`?type=news`**: Published `news_articles` (`status = 'published'` or scheduled `<= now`), ordered by `created_at DESC` (`limit 200`). `Cache-Control: public, s-maxage=900, stale-while-revalidate=86400`.
* **`?type=news_slug&slug=<slug>`**: Single published article by sanitized `slug` or `id`. `Cache-Control: public, s-maxage=900, stale-while-revalidate=86400`.
* **`?type=live_tests`**: All `live_tests` ordered by `created_at DESC`, with **`correctIndex`, `correctOption`, `answer`, `explanation`, `importantFact` stripped server-side** from `questions`! `Cache-Control: public, s-maxage=180, stale-while-revalidate=600` (3 min Edge cache).
* **`?type=current_affairs`** (supports optional `scope=chapters|topics|subtopics|mcqs|bundle` and parent IDs): Published `current_affairs_chapters`, `current_affairs_topics`, `current_affairs_subtopics`, `current_affairs_mcqs`. `Cache-Control: public, s-maxage=900, stale-while-revalidate=86400`.
* **`?type=banners`**: Active `banners` ordered by `display_order ASC`. `Cache-Control: public, s-maxage=900, stale-while-revalidate=86400`.
* **`?type=pyq_papers`**: Published `pyq_papers` (`is_published = true`) metadata + questions (or paginated if needed; `limit 100`). `Cache-Control: public, s-maxage=1800, stale-while-revalidate=86400`.

*(All responses guard against > 4 MB payloads with sensible column selection and pagination/limits.)*

### 5.4 Client-Side Sync Changes

1. **`src/App.tsx` (Startup Curriculum Sync):**
   * Remove `syncFromSupabase(true)` full-bank Supabase call on startup and remove `public:curriculum_realtime_stream` WebSocket subscription on the student shell.
   * Call a new `syncCurriculumViaEdgeCache({ force })` helper in `src/utils/supabaseSyncService.ts`:
     * Step 1: Hydrate immediately from local IndexedDB (`fetchLocalCachedCurriculum()`) or bundled `content.json` (zero Supabase calls).
     * Step 2: Enforce a smart cooldown (e.g., 15 minutes in `localStorage`, bypassed on `force` or empty local cache) and call `/api/curriculum-sync?mode=meta`.
     * Step 3: Always reconcile `subjects`, `chapters`, `topics` from `meta` (small payload, keeps hierarchy fresh).
     * Step 4: Compare `localLatestQuestionSync` & `localCount` with `meta.latestUpdatedAt` & `meta.totalQuestions`:
       * If unchanged and `localCount >= meta.totalQuestions` (and count matches within tolerance): **skip question download completely (0 question egress!)**.
       * If `localLatestQuestionSync` exists and `localCount >= 1000`: fetch `/api/curriculum-sync?mode=delta&since=<localLatestQuestionSync>` (paginated if `hasMore`), upsert changed questions and prune `deletedIds` in IndexedDB + `inMemoryQuestionsStore`.
       * If cold/incomplete (`localCount < 1000` and snapshot fallback didn't cover it): fetch `/api/curriculum-sync?mode=page&page=N` from Vercel Edge CDN.
     * Step 5: Store `localLatestQuestionSync = meta.latestUpdatedAt` upon completion.
     * Fallback: If Edge API fails (network/dev server without `/api`), fall back cleanly to `fetchFullAuthoritativeCurriculum` only when local cache is empty (`localCount === 0`), preserving offline/cached data otherwise!
   * **Keep `syncCurriculumAuthoritative()` and `fetchFullAuthoritativeCurriculum()` intact** for Admin Panel explicit syncs and existing test suites.

2. **Public Content Storages (`articleStorage.ts`, `liveTestStorage.ts`, `currentAffairsService.ts`, `bannerStorage.ts`, `pyqStorage.ts`):**
   * **Admin check:** When `isUserAdmin(loadUserProfile())` is true (or `includeUnpublished = true`), continue querying Supabase directly so Admin Panel sees live uncached drafts and mutations immediately.
   * **Student / Guest reads:** Try `fetchPublicContentFromEdge(type, params)` first (with short timeout, e.g., `5000ms`), and fall back to existing direct Supabase query + localStorage cache if Edge API is unavailable or returns non-JSON (e.g., local Vite dev).
   * **Realtime removals for passive public feeds:** Keep `liveTestStorage.ts` / `bannerStorage.ts` / `pyqStorage.ts` free of unnecessary idle Realtime listeners for regular students (or keep only where explicitly needed—actually checking `subscribeToLiveTests`, `subscribeToBanners`, `subscribeToPYQPapers`: let's verify if removing idle public Realtime channels in student views is safe! Removing idle channels for `banners` & `pyq_papers` & `curriculum` frees Supabase Realtime slots for Notifications and Live Battles, while Admin still gets live refreshes on save).

---

## 6. What's Left to the Builder

* Exact helper file placement for the shared Edge fetch/CORS logic (e.g., `src/utils/publicEdgeClient.ts`).
* Unit tests (Vitest) covering:
  * `api/curriculum-sync.js` (`meta`, `delta`, `page`, CORS preflight, soft-delete exclusion, Cache-Control headers).
  * `api/public-content.js` (`news`, `live_tests` answer-key stripping, `current_affairs`, `banners`, `pyq_papers`, CORS headers, Cache-Control headers).
  * Client Edge-first + IndexedDB/Supabase-fallback behavior and admin direct-Supabase bypass.
* Checking `vercel.json` CSP/rewrites to ensure `/api/curriculum-sync` and `/api/public-content` pass through cleanly (already covered by `{ "source": "/api/:path*", "destination": "/api/:path*" }` in `vercel.json:262`).
