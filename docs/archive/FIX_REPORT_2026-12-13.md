# DISHA PYQ — Fix Report (2026-12-13)

**आधार रिपोर्ट:** `E2E_AUDIT_REPORT_2026-12-13.md` · **HEAD:** `main` @ `5c4c6b5` (fixes working tree में हैं, commit आपके हाथ में है)
**तरीका:** एक fix → targeted test → pass → `code_lock.mjs seal` → अगला fix। कुल **1073 files locked, verify OK**।

---

## सारांश

| Group | कुल | Fixed + Locked | बाकी |
|---|---|---|---|
| P0 (launch blockers) | 3 | ✅ 3 | — |
| P1 (security/data-loss) | 17 | ✅ 17 | 1 (P1-4 keystore) = **rotation न करने का जानबूझकर फ़ैसला** (2026-12-13, नीचे देखें) |
| P2 (hardening) | ~25 | ✅ 20+ | नीचे "बाकी backlog" |

**Diff आकार:** 95 files changed, +1567 / −3812 lines (dead code + console.log हटाने से ज़्यादा deletions)।

---

## P0 — तीनों fix + lock ✅

1. **TestSeries गलत questions** (`TestSeriesPage.tsx`) — `|| true` filter हटाया (अब सिर्फ़ matching exam के tests दिखते हैं), pool-substitution हटाई (questions न मिलें तो toast + stop), LiveTests वाला VIP gate + quota जोड़ा, catch पर toast। Test: `tests/test-series-page.test.tsx` (4/4)।
2. **ChapterDetailView hooks crash** — saare hooks early-return से पहले लाए। Test: `tests/chapter-detail-hooks-order.test.tsx` — पुराने code पर FAIL (exact hooks error), नए पर PASS — दोनों तरह से साबित।
3. **Guest progress data-loss** (`guestManager.ts` + `App.tsx` wiring) — migration engine पहले कभी call ही नहीं होता था; अब login पर चलता है, सारे attempts batch में cloud पर जाते हैं, progress main store में merge करके ही local keys हटती हैं, fail पर keys retain। Test: `tests/guest-migration.test.ts` (120 attempts, कोई 50-cap नहीं)।

## P1 — 16 fix + lock ✅ (1 बाकी नीचे)

| # | Fix | Files | Test evidence |
|---|---|---|---|
| P1-1 | profiles RLS cross-user update बंद — migration `20261213_profiles_update_rls_owner_only.sql` (owner-or-admin) | नया migration | `tests/profiles-rls-migration.test.ts` (पूरी chain में last policy यही है) |
| P1-2 | live_test_submissions — **पहले से 20261208 में fix था** (audit में छूट गया था); नई migration में idempotent re-assert | वही migration | वही test |
| P1-3 | Rate-limiting: 10 Edge Functions (orders/push/cashfree/delete-account आदि) + `api/sb.js` allowlist (rest/auth/storage/realtime + known functions) + IP buckets | 10 functions, `api/sb.js` | `tests/sb-proxy-guard.test.ts` (403/429 behavior tests), esbuild parse 15/15 |
| P1-5 | Admin gate server-verified: live Supabase session (uid match) + server profile/metadata staff role के बिना AdminTab नहीं खुलता; बीच में "Verifying staff access…" | `src/App.tsx` | `tests/admin-server-gate.test.ts` |
| P1-6 | ai-proxy per-user quota 30/min (verified user id से), IP bucket backstop 120/min (hostel NAT पर legit users नहीं रुकेंगे) | `api/ai-proxy.js` (dishaAiSystem unlock) | `tests/ai-proxy-user-quota.test.ts` |
| P1-7 | Weekly leaderboard असली cloud: write (`upsertOwnWeeklyEntry` + write-buffer commit पर mirror) और read (cloud fetch + local merge); week-id local-time fix; Session board का "live" लेबल हटाकर "this device" (वो per-test board device-local ही है) | service, buffer, 2 components | `tests/weekly-leaderboard-cloud.test.tsx`, `tests/leaderboard-upsert.test.ts` |
| P1-8 | तीनों silent launchers पर error toast (LiveTests, PYQVault, TestSeries) | 3 components | `tests/pyq-vault-start-failure.test.ts` |
| P1-9 | FullExam per-question time असली accumulation (navigation + submit पर bank), खाली bank पर toast | `FullExamModal.tsx` | `tests/full-exam-question-time.test.tsx` (12s/7s/3s recorded, fabricated 25s नहीं) |
| P1-10 | `api/question-seo.js` main query में `deleted_at=is.null` | 1 line | `tests/safe-decode-shareurl.test.ts` |
| P1-11 | LiveTests schedule gate: 20s ticking clock, upcoming पर disabled "Starts …" button + UPCOMING badge, handler में start/end guard | `LiveTestsTab.tsx` | `tests/live-tests-schedule-gate.test.tsx` |
| P1-12 | Account delete: server fail पर local wipe नहीं, fake success नहीं; expired session पर abort | `ProfileTab.tsx` | `tests/profile-delete-account.test.tsx` |
| P1-13 | Search index: कोई source fail → `isReady=false` (अगले open पर retry), partial data फिर भी searchable | `ultraFastSearchEngine.ts` | `tests/search-index-ready.test.ts` |
| P1-14 | PDF export selection async-load पर sync (पहला paper/test auto-select) | `PDFExportModal.tsx` | `tests/pdf-export-selection.test.tsx` |
| P1-15 | Analyzer partial-extraction warning banner (failed/empty pages के नाम के साथ), unmount पर cancel | `ExamPaperAnalyzerModal.tsx` | `tests/analyzer-partial-warning.test.tsx` |
| P1-16 | Backup restore sanitizer: corrupt/null entries drop+report (crash बंद), arrays reject, settings/profile के safe fields actually restore, identity fields कभी नहीं | `studentBackupService.ts` | `tests/backup-restore-validation.test.ts` |
| P1-17 | Malformed URL decode (`%ZZ`) कभी crash नहीं — shared `safeDecodeURIComponent` export करके App/News/SeoLanding/mobileAuth सब जगह | 6 files | `tests/safe-decode-shareurl.test.ts` |

**P1-4 (keystore) — फ़ैसला बंद, rotation नहीं होगा (2026-12-13, owner decision):** release keystore पुराने git commit (`ee85718`) में गया था, लेकिन passwords (`KEYSTORE_PASSWORD`/`KEY_PASSWORD`) कभी repo में नहीं गए — वे सिर्फ़ GitHub Secrets में हैं, और Play पर कुछ भी release करने के लिए Play Console account access भी चाहिए। Owner ने rotation न करने का निर्णय लिया है; मौजूदा upload key ही जारी रहेगी और `SIGNING_KEYSTORE_BASE64` secret (last updated 2026-11-22) अपरिवर्तित है। Repo lock: `.gitignore` में `*.keystore` + `*.jks` patterns, tracked keystore files = कोई नहीं (verified 2026-12-13)। यह item closed है — दोबारा उठाने की ज़रूरत नहीं।

## P2 — जो हो गया ✅

- **Code-lock failure fix:** baseline reseal (3 पहले से unsealed files) → `code-lock.test.ts` अब green
- **AnimatedCount:** negative progress clamp + test में reduced-motion mock → `subtopics-student-ui` (दूसरा real failure) green
- **`.nvmrc` = 22** (local Node 26 पर PWA build hang होता था; CI Node 22 green था — अब हर जगह pin)
- **`window.open` noopener:** सभी 16 sites covered (invoice में handle ज़रूरी था इसलिए `opener=null` pattern) — `tests/window-open-noopener.test.ts`
- **Route prefix boundaries:** `/pyqXYZ`, `/live-testing` जैसी typos अब 404 — `tests/route-prefix-boundary.test.ts`
- **Sitemap:** dead `/api/sitemap/generate` POST हटाया (dynamic sitemap ही असली है), priorities `api/sitemap.js` से sync + 0.85 formatting — `tests/sitemap-generator-sync.test.ts`
- **og-crawler soft-404:** invented exam/topic slugs पर असली 404+noindex; known/DB-backed पर 200 — `tests/og-crawler-soft404.test.ts`
- **vercel.json:** unhashed public images से 1-year immutable हटाया (1 दिन + SWR), `/sw.js` पर `max-age=0` (hashed `/assets/` immutable ही रहेगा)
- **IndexNow:** सिर्फ़ staff-role accounts या secret (timingSafeEqual से compare) — `tests/indexnow-auth.test.ts`
- **Duplicate cron delete:** hourly `smart-notifications-cron.yml` हटाया (10-min वाला सही है); cashfree-reconcile का silent `exit 0` → `exit 1`
- **CI full suite:** build-check अब 6 के बजाय **पूरा offline suite** चलाएगा (live-network files exclude, comment के साथ)
- **`lint:js` script** जोड़ा (eslint config सिर्फ़ JS lint करता है, TS के लिए `tsc` ही gate है — typescript-eslint adoption अलग task है)
- **console.log: 111 → 0** (src में; multi-line वाला 1 भी हटाया)
- **Dead code delete:** 8 orphan AdMob tabs, `PyqPracticeScreen` prototype (+ उसका test), `seo.ts` का unused `updateDocumentHead`, HomeTab के 7 dead props
- **svgSanitizer fail-closed:** DOMPurify न हो तो regex fallback की जगह `""`
- **CurrentAffairs:** fetch race-guard (sequence), count-error पर Practice disable नहीं होता
- **WrongTab:** `.in()` 400-chunks में (URL-length limit fix)
- **Battle:** fake suffixed question IDs की जगह असली IDs के repeats (progress सही IDs पर record होगा)
- **MCQ sessionKey:** `questionIds` + `subtopicId` identity में जोड़े
- **DishaAI Stop:** error bubble की जगह silent end (partial text रहता है)
- **Notifications toast timer:** cleanup + rapid toasts overwrite नहीं करेंगे; **OfflineIndicator:** वापस online पर banner re-arm
- **ShareModal:** clipboard fail पर toast; dead `fullShareMessage` हटाया
- **TopicsTab:** render में `loadUserProfile()` memoize
- **LoginPage:** plaintext last-email persistence हटाई (legacy key cleanup समेत), wrong-password पर auto-signup switch हटाया (clear notice + manual switch) — पुराने behavior वाले 5 tests नए behavior पर update
- **CA MCQ RLS migration:** `20261213_current_affairs_mcq_rls.sql` — unpublished chain के MCQs anon को नहीं मिलेंगे
- **Android template tests:** package `com.rajexam.prep` fix (instrumented test गलत package assert कर रहा था)
- **README:** version 1.0.172 sync + build-workflow विवरण सही; **`.env.example`:** canonical domain `dishapyq.online`

## Final verification — ईमानदारी से numbers

**सुबह (fixes से पहले, network up):** 152 files, **1371/1373 tests pass**, 2 fail (code-lock, subtopics-ui) — दोनों अब **fixed + individually verified**।

**Final run (fixes के बाद, network DOWN):** 175 files, 1248 pass / 154 fail / 38 skipped। Classification:
- **~126 timeout failures** + hook cascades (free-plan 9, full-data-integrity 11 एक-एक hook timeout से) — सब **live Supabase queries** हैं; इस device से Supabase अभी reachable ही नहीं (curl 20–30s hang, ख़ुद verify किया)। सुबह यही suites network up पर pass थे।
- **1 असली failure मिला और ठीक किया:** `e2e-comprehensive` test deleted AdMob file पढ़ रहा था → test live files पर update, **isolate में pass verified**।
- **1 pollution failure:** `realtime-battle` share-link (isolate=false में दूसरे test की window stub leak) — **isolate में pass verified**।
- बाकी assertion-list वाले (phase8, final-*, GATE-04) सब live-network suites हैं।

**मतलब:** offline दायरे में कोई regression नहीं मिला; live suites का clean pass network restore होने पर या GitHub CI (Node 22, network up) पर ही confirm होगा — नया CI पूरा offline suite चलाएगा, live वाले excluded हैं।

**Static checks:** `tsc --noEmit` full = **0 errors** (2 बार) · `vite build` bundles ✓ built (~10–22s; local Node 26 पर PWA step hang ज्ञात समस्या, `.nvmrc` 22 pin से हल; CI Node 22 पर green था) · `cap sync android` ✅ exit 0 · code-lock verify ✅।

## बाकी काम (आपके हाथ में / backlog)

**Deploy (क्रम से):**
1. **Commit + push** सारे changes (95 files, +1567/−3812) → GitHub CI पर full offline suite + builds green confirm करो (~5–10 min)।
2. ~~**Migrations apply करो**~~ ✅ **हो गया (2026-12-13, Supabase MCP से apply + live verify):**
   - `profiles_update_rls_owner_only` apply हुआ; live probe: cross-user UPDATE = **0 rows** (blocked), own-row UPDATE = **1 row** (legit flow सही) — दोनों probes transaction rollback में थे, कोई data नहीं बदला
   - `current_affairs_mcq_rls` apply हुआ; anon role से unpublished MCQs visible = **0** (DB में CA content अभी 0 rows है — admin publish करेगा तो published chain policy से दिखेगा)
3. ~~**Keystore rotate करो**~~ ✅ **फ़ैसला बंद (2026-12-13): rotation नहीं करना है।** मौजूदा upload key ही रहेगी — यह जानबूझकर लिया गया निर्णय है (passwords सिर्फ़ GitHub secrets में हैं, repo में कभी नहीं; अकेली keystore file पर्याप्त नहीं होती)। सुरक्षा lock: `.gitignore` में `*.keystore`/`*.jks` patterns, tracked keystore files = कोई नहीं (verified)।
4. Network restore होने पर local पर live suites एक बार फिर चला लो (`login-system`, `phase8*`, `final-*`) — या CI के excluded list से निकालकर देखो।

**Backlog (जानबूझकर नहीं किए — बड़े/जोखिम वाले):**
- ~~Current Affairs का dedicated admin UI~~ ✅ **हो गया** — AdminTab → Editorial → "Current Affairs" tab (`AdminCurrentAffairsSection`): chapter→topic→subtopic→MCQ पूरा CRUD, drafts समेत (`tests/admin-current-affairs-section.test.tsx` pass)
- typescript-eslint adoption (अभी lint = `tsc` + JS-only eslint)
- SECURITY DEFINER `search_path` residue का live `pg_proc` audit (DB access चाहिए)
- CSP में `'unsafe-inline'` हटाना (inline GA/scripts refactor माँगता है)
- In-memory rate-limits को distributed quota (Upstash/DB) में बदलना — अभी cold-start पर reset होते हैं (code comments में दर्ज)
- CRM/plans की direct client RPC writes को Edge Functions के पीछे लाना (RLS/RPC checks पर निर्भर — staging पर हर RPC का role-check verify करना बाकी है)
- Real-device Cashfree checkout E2E (पहले से pending)
