# Plan: Move `attempts.answers` Device-Only & Sync Slim Rollups/Summary Only

**Date:** 2026-12-29  
**Goal:** Stop storing heavy per-question `attempts.answers` JSON in Supabase for logged-in users (keep full per-question review history strictly on-device in IndexedDB), while keeping **every** Admin dashboard metric, Weekly Leaderboard, Aspirant Public Profile, and Heatmap 100% accurate and reducing DB size + CPU further for 10,000+ MAU on Supabase Free Plan (\$0/month).

---

## Live Audit Baseline (Verified 2026-12-29)
- `public.attempts`: **45,772 rows**, **29 MB** total table size (total DB: **125 MB / 500 MB**).
- `public.attempts.answers`: **27,743 non-null rows**, **7.0 MB** (`7,066 kB`, avg `261 bytes/row`).
- Why we cannot simply drop `answers` immediately — **4 live DB RPCs still unpack `answers` via `jsonb_each`:**
  1. `public.get_admin_telemetry_summary()` — today's & total unique question counts + subject breakdown.
  2. `public.get_admin_live_velocity_metrics(p_tz, p_days)` — daily question counts + `practice` / `test` / `pyq` mode breakdown (`_student_meta->>'mode'`).
  3. `public.get_aspirant_public_profile(p_user_id, p_week_start)` — weekly/all-time stats, subject breakdown, 7-day chart (calls `get_weekly_leaderboard(date, text, int)` internally).
  4. `public.get_weekly_leaderboard(p_week_start date, p_period text, p_limit integer)` — deduplicates per question ID (`kv.key`) for tamper-resistant weekly ranking.
     *(Note: The client's `leaderboardManagerService.ts` calls the `(p_week_id text, p_limit int, p_include_banned bool)` overload, which does **not** use `answers`.)*
- **Client readers already safe when `answers` is `NULL`:**
  - `fetchUserAttemptsFromSupabase` (`src/utils/supabaseSyncService.ts:3144`) already omits `answers`.
  - `SubjectTopicAccuracyHeatmap.tsx` (`126–135`) already falls back cleanly to `score` / `total_questions`.
- **Bonus leak found during audit:**
  - `src/utils/syncCoordinator.ts:297` inserts into `attempts` even when `validUserId` is `null` (guest rows). Must early-return for guests just like `recordStudentAttempt`.

---

## Architecture: Hybrid Local-First

| Data | Storage | Reason |
| --- | --- | --- |
| Full per-question answers (`attempts.answers`), detailed quiz review, wrong-question bank | **On-device (IndexedDB)** | Admin doesn't need raw per-question JSON; avoids bloat & `jsonb_each` CPU spikes. |
| Slim row per attempt: `user_id`, `topic_id`, `subject_id`, `score`, `total_questions`, `time_spent_seconds`, `mode` (`practice`/`test`/`pyq`), `attempted_count`, `correct_count`, `created_at` | **Supabase (`public.attempts` + new `mode` column)** | ~60–80 bytes/row; zero JSONB unpacking; keeps leaderboards, profiles, and Admin velocity 100% accurate. |
| Lifetime per-topic summary (`user_topic_stats_rollup`) + `profiles` + `bookmarks` + `orders` + `user_subscriptions` | **Supabase** | Survives uninstall / phone change. |
| Optional JSON Backup/Restore | **User's own device / Google Drive** | Zero server cost (`Export / Restore My Progress` in Profile). |

### Important Trade-off (Be Honest)
Without `kv.key` (question IDs) on the server, server-side **per-question deduplication** inside `get_aspirant_public_profile` and the `(date, text, int)` `get_weekly_leaderboard` overload switches to **row-level sums** (`score`, `total_questions`) capped reasonably per attempt (or we store a tiny 8-byte hash/daily rollup).  
**Recommended approach:** Add `mode TEXT` + `correct_count INTEGER` (optional, default from `score`) + `attempted_count INTEGER` (default from `total_questions`) to `public.attempts` and switch all 4 RPCs to use indexed scalar columns **with automatic fallback to `answers` for historical rows** during transition.

---

## Implementation Steps

### Phase 1 — Schema & RPC Dual-Read (Zero Downtime, Backwards-Compatible)
1. **Migration `supabase/migrations/20261232_attempts_slim_columns_and_rpcs.sql`:**
   - `ALTER TABLE public.attempts ADD COLUMN IF NOT EXISTS mode TEXT CHECK (mode IN ('practice', 'test', 'pyq', 'live', 'full_exam'));`
   - Backfill `mode` on existing rows where `answers->'_student_meta'->>'mode'` is present.
   - Update `private.cleanup_old_telemetry_logs()`: stop needing `answers` for rollup, shorten `answers` nulling window from `14d → 3d` (transitional safety for old APKs).
   - Update all 4 RPCs to **prefer scalar columns** (`total_questions`, `score`, `mode`) whenever `answers IS NULL` or empty, falling back to `answers` JSON only if legacy rows exist:
     - `public.get_admin_telemetry_summary()`
     - `public.get_admin_live_velocity_metrics(p_tz, p_days)`
     - `public.get_aspirant_public_profile(p_user_id, p_week_start)`
     - `public.get_weekly_leaderboard(p_week_start, p_period, p_limit)`
   - **Performance bonus:** Removes expensive `CROSS JOIN LATERAL jsonb_each(...)` CPU scans on all new rows!

### Phase 2 — Client Slim Writes + Guest Leak Fix
2. **`src/utils/supabaseSyncService.ts`:**
   - `recordStudentAttempt` (`~3097`): send `mode` column and **omit `answers`** (`answers: null`) for logged-in users while continuing to save the full answer breakdown locally in IndexedDB.
   - Verified attempt insert (`~3980`): same — write `mode`, `score`, `total_questions`, omit `answers`.
3. **`src/utils/syncCoordinator.ts` (`~275–311`):**
   - Early-skip Supabase insert when `validUserId` is `null` (fix guest leak!).
   - Send `mode` column and `answers: null`.
4. **`src/utils/guestManager.ts` (`~134–148`):**
   - On guest→login migration, send slim columns (`score`, `total_questions`, `time_spent_seconds`, `mode`) with `answers: null`.
5. **`src/components/admin/SubjectTopicAccuracyHeatmap.tsx` (`~89`):**
   - Remove `answers` from `.select(...)` so Admin heatmap uses zero JSON egress and relies on its existing `score` / `total_questions` path.
6. **`src/services/admin/studentCrmService.ts` (`~639`):**
   - Replace `.select('*')` on `attempts` with explicit slim columns (no `answers`).

### Phase 3 — Optional Zero-Cost User Backup Button
7. **Profile Export/Import (IndexedDB JSON):**
   - Add `"Export My Progress"` / `"Restore My Progress"` in `ProfileTab` (exports wrong-question bank + detailed local attempt history as a `.json` file). Zero Supabase calls or storage.

### Phase 4 — Verification & Rollout
8. Add Vitest unit tests verifying:
   - Logged-in attempt sync writes `mode` and `answers: null` (never uploads raw per-question JSON).
   - `syncCoordinator` skips guest inserts to Supabase.
   - Admin heatmap & CRM 360 select explicit slim columns without `answers`.
9. Verify live RPC outputs before/after migration (compare `get_admin_telemetry_summary`, `get_admin_live_velocity_metrics`, `get_weekly_leaderboard`, `get_aspirant_public_profile`).
10. Run `lint`, `lint:strict`, CI core tests, `build`, re-seal `code-lock.manifest.json`, open PR & verify all 4 GitHub Actions workflows green.
11. *(After Play Store adoption)* Run `UPDATE public.attempts SET answers = NULL WHERE answers IS NOT NULL;` and `VACUUM` to reclaim the remaining `7 MB`.

---

## Risks & Mitigations
- **Old APK versions still in the wild:** Phase 1 keeps `answers` column nullable and RPCs dual-read, so old APKs keep working cleanly.
- **Anti-cheat / duplicate question inflation on `get_weekly_leaderboard(date, text, int)`:** Cap per-attempt `total_questions` in SQL (e.g., `LEAST(..., 200)`) and keep `idempotency_key` unique constraint enforced on `attempts`.
- **Cross-device wrong-question bank:** Only detailed review history stays device-only; `bookmarks`, `user_topic_stats_rollup`, `profiles`, `orders`, and `user_subscriptions` remain cloud-synced.
