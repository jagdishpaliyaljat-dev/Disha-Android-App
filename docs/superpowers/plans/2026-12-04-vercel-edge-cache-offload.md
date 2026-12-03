# Vercel Edge-Cache & Delta Offload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offload Disha's public and bulk read traffic (curriculum, MCQs, news, live tests, current affairs, banners, PYQ papers) from Supabase Free Plan onto Vercel's 100 GB Edge CDN using Edge-cached serverless endpoints, bundled local snapshot hydration, and incremental delta sync—while keeping Auth, Payments, Notifications, Analytics, Live Battles, and Admin Panel directly on Supabase.

**Architecture:** Student clients (Web + Play Store Capacitor Android) hydrate curriculum locally first (`IndexedDB` + bundled `public/api/snapshots/v1/content.json`), then check a lightweight Edge-cached `/api/curriculum-sync?mode=meta` endpoint and fetch only incremental `updated_at` deltas or paginated 800-row chunks. Shared public content (`news_articles`, answer-stripped `live_tests`, `current_affairs_*`, `banners`, `pyq_papers`) flows through a paginated `/api/public-content` Edge-cached proxy with Capacitor-safe CORS, while admin users (`isUserAdmin(loadUserProfile())`) bypass Edge caching completely to read and write live Supabase data.

**Architecture Diagram:**

```mermaid
flowchart TD
    subgraph "Student Client (Web & Play Store Capacitor)"
        A["App Boot / Tab Load"] --> B["Local Stores: IndexedDB + content.json"]
        B --> C{"isUserAdmin?"}
        C -- "No (Student/Guest)" --> D["publicEdgeClient.ts (https://dishapyq.online)"]
        C -- "Yes (Admin Panel)" --> S["Direct Supabase PostgreSQL"]
        D --> E["/api/curriculum-sync (meta / delta / page)"]
        D --> F["/api/public-content (news / live_tests / CA / banners / pyq)"]
        E -- "304 / Edge Cache Hit" --> G["Vercel 100 GB Edge CDN (s-maxage + SWR)"]
        F -- "Edge Cache Hit" --> G
        G -- "Cache Miss (1x per TTL)" --> S
        D -- "Local Dev / Network Fallback" --> S
    end
```

**Tech Stack:** React 19, TypeScript, Vite, Capacitor 8 Android, Vercel Serverless Functions (Node ESM `.js`), Supabase JS / PostgREST, Vitest.

**Spec:** [2026-12-04-vercel-edge-cache-offload-design.md](file:///data/user/0/ai.antigem/files/home/projects/Disha-/docs/superpowers/specs/2026-12-04-vercel-edge-cache-offload-design.md)

## Global Constraints

- Never exceed Vercel's 4.5 MB Serverless Function response limit (`mode=page` capped at `<= 800` MCQs, `mode=delta` capped at `<= 500` MCQs, `live_tests` and `pyq_papers` capped at `<= 10` per page, `news` capped at `<= 40` per page).
- Capacitor Android runs at `https://localhost` (`androidScheme: 'https'`); all Edge API calls from the client MUST resolve to `https://dishapyq.online` on native Capacitor (`DEFAULT_PUBLIC_APP_URL`) and Vercel endpoints MUST emit CORS headers for `https://dishapyq.online`, `https://www.dishapyq.online`, `https://localhost`, `http://localhost`, `http://localhost:5173`, `capacitor://localhost`, and `*.vercel.app`.
- Stay anon-only on Vercel endpoints (`VITE_SUPABASE_ANON_KEY`, zero `SUPABASE_SERVICE_ROLE_KEY` in Vercel, zero new DB migrations).
- Never leak unpublished drafts, `deleted_at IS NOT NULL` rows, unverified questions (`verified === false`), or `live_tests` answer keys (`correctIndex`, `correctOption`, `answer`, `explanation`, `importantFact`) from public endpoints.
- Keep `syncCurriculumAuthoritative()` and `fetchFullAuthoritativeCurriculum()` intact so existing tests (`phase6-cache-sync`, `phase7-pilot-validation`, `phase8-rls-auth-verification`, `topic-name-loading-backnav-fix`) and admin forced syncs continue passing.
- Keep Auth, Cashfree Payments, Notifications (`broadcast_notifications`, `user_direct_notifications`), Analytics (`attempts`, `quiz_attempts`), Live Battles, `feature_access`, `app_settings`, and Admin Panel directly on Supabase.

## Review Focus

1. **Vercel 4.5 MB Payload Limit:** An oversized question bank, live test, or PYQ paper page causes `413 FUNCTION_PAYLOAD_TOO_LARGE` — enforce strict server-side page caps (`<= 800` MCQs, `<= 10` live_tests/pyq_papers, `<= 40` news) and `hasMore` pagination in Tasks 1, 2, and 6.
2. **Capacitor Play Store Origin (`https://localhost`) & CORS:** Relative `/api/...` fails on Android WebView and cross-origin requests fail without `If-None-Match` + origin allowlist — verified in Tasks 1, 2, and 3.
3. **Live Test Answer Key Leakage:** Public `live_tests` responses exposing `correctIndex` or `explanation` allow cheating — server-side stripping pinned by tests in Task 2, while Admin bypass reads raw Supabase in Task 6.
4. **Local Vite Dev Fallback (`vite` without Vercel functions):** Dev server returns `200 text/html` (`index.html`) for unknown `/api/*` paths instead of `404` — `fetchEdgeJson` MUST check `content-type` includes `application/json` and fall back cleanly to Supabase/local cache (pinned in Task 3).
5. **Soft-Deleted / Unverified Questions After Delta Sync:** Anon RLS hides `deleted_at IS NOT NULL` rows from `mode=delta` — `syncCurriculumViaEdgeCache()` MUST reconcile via `mode=page` whenever `localServerCount !== meta.totalQuestions` and prune deleted server IDs across all 3 local caches while preserving `isUserAdded` local drafts (pinned in Task 4).

---

### Task 1: Vercel Edge-Cached Curriculum Sync Endpoint (`api/curriculum-sync.js`)

**Files:**
- Create: `api/curriculum-sync.js`
- Test: `tests/vercel-curriculum-sync-api.test.ts`

**Interfaces:**
- Produces HTTP endpoint `GET /api/curriculum-sync`:
  - `?mode=meta` → `200 { subjects, chapters, topics, totalQuestions, latestUpdatedAt, versionHash }` (`Cache-Control: public, s-maxage=900, stale-while-revalidate=86400`, `ETag`)
  - `?mode=delta&since=<ISO>&page=<N>` → `200 { questions, page, pageSize, hasMore, serverTime }` (`Cache-Control: public, s-maxage=300, stale-while-revalidate=3600`, `pageSize = 500`)
  - `?mode=page&page=<N>` → `200 { questions, page, pageSize, hasMore, totalQuestions }` (`Cache-Control: public, s-maxage=1800, stale-while-revalidate=86400`, `pageSize = 800`)
- Consumes Supabase REST v1 via `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (with same fallback constants as [question-seo.js](file:///data/user/0/ai.antigem/files/home/projects/Disha-/api/question-seo.js#L25-L28)).

- [ ] **Step 1: Write the failing test**

Create `tests/vercel-curriculum-sync-api.test.ts` mocking global `fetch` and testing:
- `OPTIONS` preflight with `Origin: https://localhost` returns `200` with `Access-Control-Allow-Origin: https://localhost` and `Access-Control-Allow-Headers` containing `If-None-Match`.
- `POST` returns `405`.
- `mode=meta` returns `subjects`, `chapters`, `topics`, `totalQuestions`, `latestUpdatedAt`, `versionHash`, sets `Cache-Control: public, s-maxage=900, stale-while-revalidate=86400`, and returns `304` when `If-None-Match` matches `ETag`.
- `mode=delta` rejects invalid `since` with `400`, and for valid `since` queries `deleted_at=is.null` + `updated_at=gt.<since>` with `limit=500`, returning `hasMore: true` when 500 rows are returned.
- `mode=page` caps `limit=800`, filters `deleted_at=is.null`, and sets `Cache-Control: public, s-maxage=1800, stale-while-revalidate=86400`.

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run tests/vercel-curriculum-sync-api.test.ts`
Expected: FAIL with module not found `../api/curriculum-sync.js`.

- [ ] **Step 3: Implement `api/curriculum-sync.js`**

Implement `export default async function handler(req, res)` in `api/curriculum-sync.js`:
- Helper `applyCors(req, res)` allowing `https://dishapyq.online`, `https://www.dishapyq.online`, `https://localhost`, `http://localhost`, `http://localhost:5173`, `http://localhost:3000`, `capacitor://localhost`, and `https://*.vercel.app`.
- Helper `supabaseRest(pathWithQuery, extraHeaders)` using `AbortSignal.timeout(8000)` and anon `apikey` / `Authorization`.
- `mode=meta`: fetch `subjects`, `chapters`, `topics` (`order=order_index.asc`), active `questions` count (`Prefer: count=exact`, `limit=1`, `deleted_at=is.null&or=(verified.is.null,verified.eq.true)`), and latest `updated_at` (`order=updated_at.desc.nullslast&limit=1`). Compute weak/strong `ETag` from `versionHash`; honor `req.headers['if-none-match']` with `304`.
- `mode=delta`: validate `since` (`!Number.isNaN(Date.parse(since))`), parse `page >= 0`, `pageSize = 500`, `offset = page * 500`, query `questions` with `deleted_at=is.null&or=(verified.is.null,verified.eq.true)&updated_at=gt.${encodeURIComponent(isoSince)}&order=updated_at.asc,id.asc&offset=${offset}&limit=${pageSize}`.
- `mode=page`: parse `page >= 0`, `pageSize = 800`, `offset = page * 800`, query `questions` with `deleted_at=is.null&or=(verified.is.null,verified.eq.true)&order=id.asc&offset=${offset}&limit=${pageSize}`.
- Map rows cleanly to canonical Disha `Subject`/`Chapter`/`Topic`/`Question` shapes (or raw fields matching `supabaseSyncService` normalization).

- [ ] **Step 4: Run test & syntax check to verify pass**

Run: `node --check api/curriculum-sync.js && ./node_modules/.bin/vitest run tests/vercel-curriculum-sync-api.test.ts`
Expected: PASS (all tests green, exit 0).

- [ ] **Step 5: Commit**

```bash
git add api/curriculum-sync.js tests/vercel-curriculum-sync-api.test.ts
git commit -m "feat(api): add edge-cached curriculum sync endpoint for meta, delta, and paginated MCQs"
```

---

### Task 2: Vercel Edge-Cached Public Content Endpoint (`api/public-content.js`)

**Files:**
- Create: `api/public-content.js`
- Test: `tests/vercel-public-content-api.test.ts`

**Interfaces:**
- Produces HTTP endpoint `GET /api/public-content`:
  - `?type=news&page=<N>&limit=<1..40>` → `{ items, page, hasMore }` (`s-maxage=900, stale-while-revalidate=86400`)
  - `?type=news_slug&slug=<slug>` → `{ item }` (`404` if not found, `s-maxage=900, stale-while-revalidate=86400`)
  - `?type=live_tests&page=<N>&limit=<1..10>` → `{ items, page, hasMore }` with answer keys stripped from `questions` (`s-maxage=180, stale-while-revalidate=600`)
  - `?type=current_affairs&scope=<chapters|topics|subtopics|mcqs>&chapterId=...&topicId=...&subtopicId=...` → `{ items }` (`s-maxage=900, stale-while-revalidate=86400`)
  - `?type=banners` → `{ items }` (`s-maxage=900, stale-while-revalidate=86400`)
  - `?type=pyq_papers&page=<N>&limit=<1..10>` → `{ items, page, hasMore }` (`s-maxage=1800, stale-while-revalidate=86400`)

- [ ] **Step 1: Write the failing test**

Create `tests/vercel-public-content-api.test.ts` testing:
- CORS headers for `Origin: capacitor://localhost` and `405` for non-GET/OPTIONS.
- `?type=live_tests` strips `correctIndex`, `correctOption`, `answer`, `explanation`, and `importantFact` from every question in `questions`, enforces max `limit=10`, and sets `Cache-Control: public, s-maxage=180, stale-while-revalidate=600`.
- `?type=news` caps `limit <= 40` and sets `s-maxage=900`; `?type=news_slug` sanitizes slug and returns `404` when empty.
- `?type=current_affairs` validates `scope` and passes `is_published=eq.true` for chapters/topics/subtopics and `subtopic_id=eq.<id>` for `mcqs`.
- `?type=banners` filters `is_active=eq.true`; `?type=pyq_papers` filters `is_published=eq.true` and caps `limit <= 10`.
- Unknown `type` returns `400`.

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run tests/vercel-public-content-api.test.ts`
Expected: FAIL with module not found `../api/public-content.js`.

- [ ] **Step 3: Implement `api/public-content.js`**

Implement `export default async function handler(req, res)` in `api/public-content.js`:
- Reuse same CORS allowlist (`https://dishapyq.online`, `https://www.dishapyq.online`, `https://localhost`, `http://localhost`, `http://localhost:5173`, `http://localhost:3000`, `capacitor://localhost`, `https://*.vercel.app`) and `AbortSignal.timeout(8000)` REST helper.
- Implement `stripAnswerFieldsFromQuestion(q)` removing `correctIndex`, `correctOption`, `correct_answer`, `answer`, `explanation`, `importantFact`.
- Enforce hard page/limit bounds per type (`news <= 40`, `live_tests <= 10`, `pyq_papers <= 10`) and return `hasMore: rows.length === limit`.

- [ ] **Step 4: Run test & syntax check to verify pass**

Run: `node --check api/public-content.js && ./node_modules/.bin/vitest run tests/vercel-public-content-api.test.ts`
Expected: PASS (all tests green, exit 0).

- [ ] **Step 5: Commit**

```bash
git add api/public-content.js tests/vercel-public-content-api.test.ts
git commit -m "feat(api): add edge-cached public content endpoint with server-side live test sanitization"
```

---

### Task 3: Shared Client Edge Fetcher & Capacitor Origin Resolver (`src/utils/publicEdgeClient.ts`)

**Files:**
- Create: `src/utils/publicEdgeClient.ts`
- Test: `tests/public-edge-client.test.ts`

**Interfaces:**
- Consumes: `getAppOrigin`, `DEFAULT_PUBLIC_APP_URL` from `src/config/paymentConfig.ts`, `Capacitor` from `@capacitor/core`.
- Produces:
  - `getPublicApiOrigin(): string`
  - `fetchEdgeJson<T>(pathAndQuery: string, options?: { timeoutMs?: number; etag?: string }): Promise<{ ok: boolean; status: number; data: T | null; etag: string | null }>`
  - `fetchAllPaginatedEdgeItems<T>(basePathWithQuery: string, options?: { maxPages?: number; timeoutMs?: number }): Promise<T[] | null>`

- [ ] **Step 1: Write the failing test**

Create `tests/public-edge-client.test.ts` testing:
- On Capacitor native (`Capacitor.isNativePlatform() === true`) or `window.location.hostname === "localhost"` with Capacitor native, `getPublicApiOrigin()` returns `"https://dishapyq.online"` (never `https://localhost`).
- On `https://dishapyq.online` web, `getPublicApiOrigin()` returns `"https://dishapyq.online"`.
- `fetchEdgeJson` returns `{ ok: false, data: null }` when response `content-type` is `text/html` (local Vite dev SPA fallback guard) or on `500`/timeout.
- `fetchEdgeJson` sends `If-None-Match` when `etag` is passed and returns `{ ok: true, status: 304, data: null, etag }` on `304`.
- `fetchAllPaginatedEdgeItems` loops `page=0..N` while `hasMore === true` and returns `null` if page 0 fails (so caller falls back cleanly).

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run tests/public-edge-client.test.ts`
Expected: FAIL with module not found `../src/utils/publicEdgeClient`.

- [ ] **Step 3: Implement `src/utils/publicEdgeClient.ts`**

Implement `getPublicApiOrigin`, `fetchEdgeJson`, and `fetchAllPaginatedEdgeItems` cleanly with `AbortController` timeout (`5000ms` default), `content-type: application/json` validation, and `maxPages` safety cap (`50` default).

- [ ] **Step 4: Run test to verify it passes**

Run: `./node_modules/.bin/vitest run tests/public-edge-client.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/publicEdgeClient.ts tests/public-edge-client.test.ts
git commit -m "feat(sync): add Capacitor-safe publicEdgeClient with JSON guard and pagination"
```

---

### Task 4: Incremental & Edge-Cached Curriculum Sync in `src/utils/supabaseSyncService.ts`

**Files:**
- Modify: `src/utils/supabaseSyncService.ts` (around `fetchSubjects`, `fetchChapters`, `fetchTopics` lines 486–579, plus new `syncCurriculumViaEdgeCache` and `fetchLocalCachedCurriculum`)
- Test: `tests/edge-curriculum-sync.test.ts`

**Interfaces:**
- Consumes: `fetchEdgeJson` from `src/utils/publicEdgeClient.ts`, `saveCachedCurriculum` from `src/utils/indexedDbCache.ts`, `saveQuestionsToCache` & `removeQuestionsFromCache` from `src/utils/questionBankCache.ts`, `idbGetAll`, `idbPutBatch`, `idbDelete`, `STORES` from `src/utils/localDatabaseEngine.ts`, `isUserAdmin` & `loadUserProfile` from `src/utils/userProfileStorage.ts`.
- Produces:
  - `fetchLocalCachedCurriculum(): Promise<{ subjects: Subject[]; chapters: Chapter[]; topics: Topic[]; questions: Question[] }>`
  - `syncCurriculumViaEdgeCache(options?: { force?: boolean }): Promise<{ subjects: Subject[]; chapters: Chapter[]; topics: Topic[]; questions: Question[]; source: "cooldown" | "edge_meta_hit" | "edge_delta" | "edge_full" | "supabase_fallback" | "local_only" }>`

- [ ] **Step 1: Write the failing test**

Create `tests/edge-curriculum-sync.test.ts` verifying:
- When `localServerCount === meta.totalQuestions` and `localLatestSyncedAt === meta.latestUpdatedAt`, `syncCurriculumViaEdgeCache()` hits `mode=meta` ONLY and makes **zero** `mode=delta`, `mode=page`, or Supabase `questions` calls (`source: "edge_meta_hit"`).
- When `meta.latestUpdatedAt` is newer and `localServerCount >= 1000`, `syncCurriculumViaEdgeCache()` calls `mode=delta&since=<stored>` (never full Supabase dump), updates all 3 local caches (`localDatabaseEngine`, `indexedDbCache`, `questionBankCache`), and sets `source: "edge_delta"`.
- When `localServerCount !== meta.totalQuestions` after delta (e.g., admin deleted/unverified a question), `syncCurriculumViaEdgeCache()` fetches `mode=page` from Edge CDN, prunes absent server-originated questions (`!isUserAdded`), and **preserves `isUserAdded: true` custom drafts**.
- Non-admin `fetchSubjects()`, `fetchChapters()`, `fetchTopics()` do NOT trigger `syncCurriculumAuthoritative()` against Supabase when local cache exists or Edge sync succeeds; admin `isUserAdmin() === true` still uses direct Supabase.
- Existing `syncCurriculumAuthoritative({ force: true })` behavior remains untouched.

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run tests/edge-curriculum-sync.test.ts`
Expected: FAIL with `syncCurriculumViaEdgeCache is not a function`.

- [ ] **Step 3: Implement `fetchLocalCachedCurriculum` and `syncCurriculumViaEdgeCache` and update `fetchSubjects`/`fetchChapters`/`fetchTopics` in `src/utils/supabaseSyncService.ts`**

Add `syncCurriculumViaEdgeCache` (with 15-minute cooldown key `disha_edge_curriculum_checked_at_v1` and last-sync key `disha_edge_curriculum_updated_at_v1`, in-flight deduplication, multi-cache write to `localDatabaseEngine` + `indexedDbCache` + `questionBankCache`, and fallback to `fetchFullAuthoritativeCurriculum` only when `isUserAdmin()` or Edge fails AND local bank is empty). Update `fetchSubjects`, `fetchChapters`, `fetchTopics` to route non-admin background/missing syncs through `syncCurriculumViaEdgeCache()` instead of `syncCurriculumAuthoritative()`.

- [ ] **Step 4: Run new & existing curriculum sync tests**

Run: `./node_modules/.bin/vitest run tests/edge-curriculum-sync.test.ts tests/phase6-cache-sync.test.ts tests/phase7-pilot-validation.test.ts tests/topic-name-loading-backnav-fix.test.ts`
Expected: PASS across all 4 suites.

- [ ] **Step 5: Commit**

```bash
git add src/utils/supabaseSyncService.ts tests/edge-curriculum-sync.test.ts
git commit -m "feat(sync): add Edge-cached incremental curriculum sync and update local stores"
```

---

### Task 5: Cold-Start Hydration (`src/utils/questionsStorage.ts`) & Startup Sync Cleanup (`src/App.tsx`)

**Files:**
- Modify: `src/utils/questionsStorage.ts:212-376` (`hydrateUserQuestionsStoreFromIndexedDB`)
- Modify: `src/App.tsx:2219-2334` (startup curriculum sync & Realtime cleanup)
- Test: `tests/app-startup-edge-sync.test.ts`

**Interfaces:**
- Consumes: `syncCurriculumViaEdgeCache`, `fetchFullAuthoritativeCurriculum` from `src/utils/supabaseSyncService.ts`, `isUserAdmin`, `loadUserProfile` from `src/utils/userProfileStorage.ts`.

- [ ] **Step 1: Write the failing test**

Create `tests/app-startup-edge-sync.test.ts` verifying:
- `hydrateUserQuestionsStoreFromIndexedDB()` tries `/api/snapshots/v1/content.json` **before** falling back to network sync when local MCQs `< 5000`, and for non-admins calls `syncCurriculumViaEdgeCache()` (never `fetchFullAuthoritativeCurriculum({ force: true })`) if still incomplete.
- `src/App.tsx` startup effect does NOT subscribe to `public:curriculum_realtime_stream` for non-admin students and invokes `syncCurriculumViaEdgeCache` instead of `fetchFullAuthoritativeCurriculum({ force: true })` (while keeping `fetchFullAuthoritativeCurriculum` path for admins).
- In `src/App.tsx` store merge, when authoritative/edge sync returns a pruned authoritative question list (`source === "edge_full"` or admin authoritative sync), deleted server questions are no longer retained indefinitely in `prev.cloudCacheQuestions`.

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run tests/app-startup-edge-sync.test.ts`
Expected: FAIL.

- [ ] **Step 3: Update `src/utils/questionsStorage.ts` and `src/App.tsx`**

- In `src/utils/questionsStorage.ts:257-369`: move `/api/snapshots/v1/content.json` check ahead of cloud network hydration when `restoredCount < 5000`, and for non-admins call `syncCurriculumViaEdgeCache()` instead of `fetchFullAuthoritativeCurriculum({ force: true })` + `syncRemoteVercelSnapshotIfUpdated(false)`.
- In `src/App.tsx:2219-2334`: for non-admins, call `syncCurriculumViaEdgeCache({ force })` and skip opening `public:curriculum_realtime_stream` channel (admins keep direct `fetchFullAuthoritativeCurriculum`). Cleanly reconcile `cloudCacheQuestions` when `source === "edge_full"` or admin sync runs.

- [ ] **Step 4: Run tests to verify pass**

Run: `./node_modules/.bin/vitest run tests/app-startup-edge-sync.test.ts tests/navigation-performance-audit.test.ts tests/webapp-improvements.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/utils/questionsStorage.ts src/App.tsx tests/app-startup-edge-sync.test.ts
git commit -m "perf(sync): use bundled snapshot and Edge cache on app startup without full Supabase pull"
```

---

### Task 6: Public Content Storages Offload (`articleStorage`, `liveTestStorage`, `currentAffairsService`, `bannerStorage`, `pyqStorage`)

**Files:**
- Modify: `src/utils/articleStorage.ts` (`fetchPublishedArticles`, `fetchArticleBySlug`)
- Modify: `src/utils/liveTestStorage.ts` (`fetchLiveTests`, `subscribeToLiveTests`)
- Modify: `src/services/currentAffairsService.ts` (`fetchCAChapters`, `fetchCATopics`, `fetchCASubTopics`, `fetchCAMcqs`)
- Modify: `src/utils/bannerStorage.ts` (`fetchActiveBanners`, `subscribeToBanners`)
- Modify: `src/utils/pyqStorage.ts` (`fetchPYQPapers`, `subscribeToPublishedPYQPapers`, `fetchMCQsByPYQPaper`)
- Test: `tests/public-storages-edge-offload.test.ts`

**Interfaces:**
- Consumes: `fetchEdgeJson`, `fetchAllPaginatedEdgeItems` from `src/utils/publicEdgeClient.ts`, `isUserAdmin`, `loadUserProfile` from `src/utils/userProfileStorage.ts`.

- [ ] **Step 1: Write the failing test**

Create `tests/public-storages-edge-offload.test.ts` verifying:
- Non-admin `fetchPublishedArticles()`, `fetchArticleBySlug()`, `fetchLiveTests()`, `fetchCAChapters(false)`, `fetchCATopics(id, false)`, `fetchCASubTopics(id, false)`, `fetchCAMcqs(id)`, `fetchActiveBanners()`, and `fetchPYQPapers()` call `/api/public-content` first and do NOT call `supabase.from(...)` when Edge succeeds.
- When `isUserAdmin()` is `true` (or `includeUnpublished = true`), every storage bypasses Edge cache and queries Supabase directly.
- When `/api/public-content` fails or returns `null`, each storage falls back cleanly to Supabase / localStorage cache.
- Non-admin `subscribeToLiveTests()`, `subscribeToBanners()`, and `subscribeToPublishedPYQPapers()` do NOT open `supabase.channel(...)`, and `subscribeToLiveTests` revalidates on `visibilitychange` (respecting 3-minute cooldown).

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run tests/public-storages-edge-offload.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement Edge-first + Admin-bypass + Realtime cleanup across the 5 storage files**

Update `articleStorage.ts`, `liveTestStorage.ts`, `currentAffairsService.ts`, `bannerStorage.ts`, and `pyqStorage.ts` following the exact pattern:
1. Check `isUserAdmin(loadUserProfile())` (or `includeUnpublished`) — if true, use direct Supabase.
2. Otherwise try `fetchEdgeJson` / `fetchAllPaginatedEdgeItems` on `/api/public-content?...`, normalize rows using existing mappers (`mapRowToArticle`, `mapRowToBanner`, `mapRowToPYQPaper`, etc.), save to local cache, and return.
3. On Edge failure/null, fall through to existing Supabase query + localStorage fallback.
4. Remove idle student Realtime channels in `subscribeToLiveTests`, `subscribeToBanners`, `subscribeToPublishedPYQPapers`; add throttled `visibilitychange` refresh for `subscribeToLiveTests`.

- [ ] **Step 4: Run tests, TypeScript check, and Vite build**

Run:
```bash
./node_modules/.bin/vitest run tests/public-storages-edge-offload.test.ts tests/seo-audit-fixes.test.tsx tests/webapp-improvements.test.tsx
node ./node_modules/typescript/bin/tsc --noEmit --skipLibCheck
./node_modules/.bin/vite build
```
Expected: All tests PASS, `tsc` exits 0 with 0 errors, `vite build` succeeds cleanly.

- [ ] **Step 5: Commit & Update `STATE.md`**

```bash
git add src/utils/articleStorage.ts src/utils/liveTestStorage.ts src/services/currentAffairsService.ts src/utils/bannerStorage.ts src/utils/pyqStorage.ts tests/public-storages-edge-offload.test.ts STATE.md
git commit -m "perf(content): offload public content reads to Vercel Edge cache with admin Supabase bypass"
```
