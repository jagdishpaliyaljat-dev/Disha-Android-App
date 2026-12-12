# DISHA — Cloudflare R2 Migration Report (Student-Side Curriculum/MCQ Source)

**Date:** 2026-12-12
**Goal:** Make Cloudflare R2 the primary student-side source for curriculum + MCQ data; stop unnecessary Supabase reads; keep lightweight user data (auth, progress, bookmarks, submissions, entitlements, admin CRUD) on Supabase.

---

## Verdict: ✅ DONE (code-side) — bucket population pending (ops step)

Student app now loads subjects/chapters/topics/subtopics and MCQ questions from:
1. Local cache (IndexedDB / in-memory store) — first
2. Cloudflare R2 CDN (`r2CurriculumLoader.ts`) — second
3. Supabase — only as admin-gated last resort (never for normal student navigation/startup)

> ⚠️ **Ops reminder:** the R2 bucket must actually contain `manifest.json`, `curriculum.json`, `topics/<topicId>.json` (see `scripts/sync_r2_curriculum.mjs`). Until populated, R2 fetches return `null` and the app gracefully falls back to local cache / bundled snapshot / Vercel CDN snapshot — no breakage either way. Set `VITE_CURRICULUM_CDN_URL` if using a custom domain (default: `https://pub-951edd48de0a4ac8ae0aea0bd698cf77.r2.dev`).

---

## Files changed (6)

| File | Change |
|---|---|
| `src/utils/r2CurriculumLoader.ts` | Added `fetchR2QuestionsBySubTopic()` (resolves subtopic→topic via `curriculum.json`, then fetches topic chunk + filters by `subtopic_id`), 5-min curriculum-mapping cache TTL, `clearR2CurriculumCache()`. Removed dead stub. |
| `src/utils/questionsStorage.ts` | R2 hydration block before admin Supabase block; R2 steps added to `fetchTopicQuestionsOnDemand` (step 4, before Supabase step 5), `fetchSubTopicQuestionsOnDemand` (step 3, before Supabase step 4), `fetchChapterQuestionsOnDemand` reordered (local/R2 topic aggregation first, Supabase chapter query last resort); new exported `normalizeR2QuestionRow()`. |
| `src/utils/supabaseSyncService.ts` | Added `isAdminUser()` gate: `fetchSubjects`/`fetchChapters`/`fetchTopics` only call `syncCurriculumAuthoritative()` (force-refresh, background, and empty-cache paths) for admins. `syncCurriculumAuthoritative()` / `fetchAllServerQuestions()` themselves untouched — still available for admin actions and existing tests. |
| `src/components/TopicsTab.tsx` | 2 direct Supabase blocks (`fetchQuestionsBySubTopic`, `fetchQuestionsByTopic`) → `fetchR2QuestionsBySubTopic` / `fetchR2TopicQuestions` + `normalizeR2QuestionRow`. No `supabaseSyncService` references remain. |
| `src/components/ChapterDetailView.tsx` | Same 2 blocks → R2 loaders. No `supabaseSyncService` references remain. |
| `tests/phase6-cache-sync.test.ts` | P6-4A now seeds an admin profile (`saveUserProfile`) — forceRefresh reconciliation is admin-only by design; test coverage of the sync path preserved. |

`git diff --stat`: 6 files, +323 / −47.

---

## Where `r2CurriculumLoader` is now wired

| Consumer | R2 call | Replaces |
|---|---|---|
| `questionsStorage.ts` — `hydrateUserQuestionsStoreFromIndexedDB()` | `fetchR2Curriculum()` → subjects/chapters/topics/subtopics merged into store + IndexedDB (user-added/pending preserved, deleted ids respected) | Student fallback that pulled full curriculum from Supabase when cache < 5000 Qs |
| `questionsStorage.ts` — `fetchTopicQuestionsOnDemand()` | `fetchR2TopicQuestions(topicId)` | Supabase `fetchQuestionsByTopic` (now step 5, last resort) |
| `questionsStorage.ts` — `fetchSubTopicQuestionsOnDemand()` | `fetchR2QuestionsBySubTopic(subtopicId)` | Supabase `fetchQuestionsBySubTopic` |
| `questionsStorage.ts` — `fetchChapterQuestionsOnDemand()` | per-topic R2 via `fetchTopicQuestionsOnDemand` | Supabase `fetchQuestionsByChapter` was step 1; now last resort |
| `TopicsTab.tsx` (topic + subtopic start-practice) | `fetchR2TopicQuestions` / `fetchR2QuestionsBySubTopic` | direct `supabaseSyncService` imports (removed) |
| `ChapterDetailView.tsx` (topic + subtopic) | same | direct `supabaseSyncService` imports (removed) |

Student load order everywhere: **in-memory store → IndexedDB caches → Cloudflare R2 → (admins only: Supabase)**.

---

## Where Supabase MCQ/curriculum reads were removed or gated

- `TopicsTab.tsx` / `ChapterDetailView.tsx`: direct `fetchQuestionsByTopic` / `fetchQuestionsBySubTopic` calls — **removed**, replaced with R2.
- `questionsStorage.ts` hydration: `fetchFullAuthoritativeCurriculum({force:true})` fallback — **admin-only now** (`isUserAdmin(loadUserProfile())` required); students get R2 first, then existing snapshot/Vercel-CDN paths.
- `supabaseSyncService.ts`: `fetchSubjects` / `fetchChapters` / `fetchTopics` background + force-refresh `syncCurriculumAuthoritative()` calls — **admin-only**; students read IndexedDB (`idbGetAll`) only.
- `syncCurriculumAuthoritative()` and `fetchAllServerQuestions()` — **unchanged and still exported** for explicit admin actions (QA runner, admin panels, bulk sync) and existing test suites.

## What stays on Supabase (unchanged, lightweight)

- Auth/session (`src/lib/supabase.ts`), profiles, attempts, bookmarks, `recordUserLastActive` (2-min throttle)
- Entitlements/quotas (`entitlement-guard`), payments (Cashfree edge functions), notifications, presence
- All admin CRUD writes: `saveSubject/Chapter/Topic/SubTopicToSupabase`, `upsertQuestionsToSupabase`, deletes/restores, `executeSupabaseBulkSync`
- `syncCoordinator` 24h gate + student write-buffer flushing — untouched

---

## Verification results

| Check | Result |
|---|---|
| `tsc --noEmit` | ✅ PASS (clean) |
| Targeted Vitest (6 files: subtopics-storage-and-hierarchy, admin-topic-add-comprehensive, import-sync-data-loss-regression, phase6-cache-sync, phase7-pilot-validation, subtopics-cloud-sync) | ✅ **56/56 PASS** |
| `vite build` (local Termux) | ⚠️ Bundling ✅ **"✓ built in 17.04s"**, all assets emitted; process then hangs on esbuild `--service` exit (known Termux/arm64 env issue) and was terminated (exit 143 = SIGTERM from cleanup, not a code error). `dist/sw.js` (PWA step after hang point) not generated locally — use GitHub Actions build for releases per project preference. |

---

## Next ops steps (not code)

1. Populate R2: set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` in `.env`, run `node scripts/sync_r2_curriculum.mjs` (use `DRY_RUN=1` to preview exports locally first).
2. Re-run the sync script after admin bulk imports so `topics/*.json` + `curriculum.json` stay fresh.
3. Optional follow-up (from earlier audit): add `.limit()`/column projections to remaining admin-side `select("*")` calls in services — admin-only, lower priority.

---

## Update 2026-12-12 — End-to-end R2 workflow (verified)

Additional changes on top of the migration above:

| File | Change |
|---|---|
| `src/App.tsx` | Startup curriculum effect is now **admin-only**: students/guests no longer run `syncFromSupabase(true)` → `fetchFullAuthoritativeCurriculum()` → `fetchAllServerQuestions()` on mount, and no longer open the `public:curriculum_realtime_stream` Realtime channel. Student curriculum comes from local cache + R2 hydration (`questionsStorage`). Admin behavior unchanged. (Note: effect still runs once on mount like before; a mid-session admin promotion takes effect on next app start, same single-run semantics as before.) |
| `scripts/sync_r2_curriculum.mjs` | `.env.local` now read before `.env` (project convention; shell env still wins); curriculum tables (subjects/chapters/topics/subtopics) paginated with offset/limit like questions (PostgREST 1000-row cap safe); final log line states the `VITE_CURRICULUM_CDN_URL` requirement. SigV4 upload, dry-run output dir (`$TMPDIR/r2-export`), and credential gating unchanged — live run without R2 credentials still exits with a clear error; `DRY_RUN=1` needs no R2 keys. |
| `.env.example` | New Cloudflare R2 section: `VITE_CURRICULUM_CDN_URL` (browser-safe), `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, optional `R2_PREFIX` (sync-script only, never bundled). |
| `package.json` | New scripts: `pnpm sync:r2:dry` (preview export, no upload, no R2 keys needed) and `pnpm sync:r2` (live upload). Run either after adding/editing MCQs or topics in the admin panel. |

### Dry-run verification (real Supabase data, read-only)

`pnpm sync:r2:dry` → **5 subjects, 21 chapters, 58 topics, 2792 questions, 56 topic chunks** (2 topics have 0 questions → no chunk, loader returns `null` gracefully). Exported files schema-validated against loader/consumer expectations: **13/13 checks PASS** (manifest fields + `topicHashes` ↔ files, `curriculum.json` snake_case rows, topic chunk `{topicId,count,questions}`, question row fields, `encodeURIComponent(topicId).json` filenames).

### Verified non-regressions

- `syncCoordinator.initializeSync()` (called in `App.tsx`) only reads the local checkpoint — no network. `triggerSync`/`startSyncSession` (24h-gated manual sync) has no student UI caller; admin CRUD writes (`save*ToSupabase`, `upsertQuestionsToSupabase`, bulk sync), auth, attempts/bookmarks sync, entitlements, payments, notifications, presence — all untouched.
- `tsc --noEmit` ✅ PASS. Targeted Vitest (7 files incl. `app-hooks-render-safety`) ✅ **57/57 PASS**. Local `vite build` intentionally not re-run (Termux esbuild-service hang from previous session); use GitHub Actions for release builds.

### Still manual (ops)

1. ~~Add R2 credentials + `VITE_CURRICULUM_CDN_URL` to `.env.local`~~ ✅ **Done 2026-12-12** — bucket `disha-curriculum`, public URL `https://pub-951edd48de0a4ac8ae0aea0bd698cf77.r2.dev`, token `disha-r2-sync` (Object Read & Write, all buckets) created in Cloudflare dashboard; bucket **CORS policy added** (`*` origins, GET/HEAD — verified `Access-Control-Allow-Origin: *` on live responses). Secret values live only in gitignored `.env.local`.
2. ~~Run `pnpm sync:r2`~~ ✅ **Done 2026-12-12** — live sync uploaded 56 topic chunks + `curriculum.json` + `manifest.json`; public `manifest.json` verified HTTP 200 (`totalQuestions: 2792`, fresh `generatedAt`), topic chunk + curriculum also HTTP 200. Re-run after admin content changes.
3. GitHub Actions secret `VITE_CURRICULUM_CDN_URL` — ⏳ **Pending**: GitHub browser session was signed out. After signing in at github.com, add it under `jagdishpaliyaljat-dev/Disha-Android-App` → Settings → Secrets and variables → Actions (or: `gh secret set VITE_CURRICULUM_CDN_URL -R jagdishpaliyaljat-dev/Disha-Android-App`).
4. Build/release via GitHub Actions as usual.
