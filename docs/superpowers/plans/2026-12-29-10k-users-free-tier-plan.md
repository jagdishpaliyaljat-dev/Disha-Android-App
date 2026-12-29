# Disha PYQ — 10,000 MAU on \$0/Month (Supabase Free Plan) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scale Disha PYQ (Web + Android Capacitor app) to **10,000 Monthly Active Users** strictly inside the **Supabase Free Plan (\$0/month)** without removing user-facing features, by offloading public reads/config/analytics to **Cloudflare R2 + PostHog**, eliminating student Realtime WebSockets, batching writes, and enforcing rolling DB retention.

**Architecture:** Use a **hybrid Cloudflare-first + Supabase-thin** architecture:
- **Cloudflare R2 (`cdn.dishapyq.online`, \$0 egress):** Serves ALL curriculum questions, PYQ papers, banners, broadcasts, `subscription_plans`, `feature_access`, `app_settings` (`feature_flags`, `admob_config`, `monetization_config`, `free_plan_config`, `paywall_rules`, `payment_gateway_public_config`, `app_global_configuration_live`, `users_app_control_v2`), and `live_tests` metadata as a single edge-cached `config.json` (`max-age=300, s-maxage=300`).
- **Supabase Free Plan (Auth + Authoritative Writes + Checkout):** Only handles Auth sessions, Cashfree checkout/verification, batched quiz-attempt sync, consolidated `get_student_boot_state` RPC, and live 1v1 battle rooms.
- **PostHog + On-Device IndexedDB:** Handles screen-view analytics (replacing per-screen `user_activity_logs` DB writes) and full guest/history storage.

**Tech Stack:** React/Vite/Capacitor Android, TypeScript, Supabase Free (PostgreSQL 17, Auth, PostgREST, Edge Functions, `pg_cron`), Cloudflare Pages/Functions + R2 (`cdn.dishapyq.online`), Vitest, GitHub Actions.

**Spec:** Built directly from live production telemetry (`eaidivceejkdqsshlraj`, `edge_logs`, `pg_stat_statements` Dec 16–29, 2026) and PR `#126` (`perf/supabase-egress-log-fixes`).

## Global Constraints

- **Budget:** Strictly **\$0/month** — no Supabase Pro, no paid Log Drains, no paid compute add-ons.
- **Supabase Free hard ceilings:** `50,000` MAU · `500 MB` DB · `5 GB/mo` egress · `1 GB` Storage · `200` concurrent Realtime connections · `1 GB/mo` Log Ingestion (~500k requests/mo once early-2027 soft-launch grace ends).
- **10K MAU per-user target budget:** **<= 35–45 Supabase HTTP requests/user/month** (~350k–450k total/mo → `< 0.9 GB` Log Ingestion, `< 2 GB` Egress, `< 280 MB` DB, `< 20` concurrent Realtime sockets).
- **Feature parity:** All student features (PYQ Vault, Mock Tests, Live Tests, Disha AI, Payments/Cashfree, FCM notifications, 1v1 Battles, Admin Panel) remain 100% functional.
- **Security:** Never expose `service_role`, Cashfree secrets, or private user data in R2 `config.json`. Only public-safe configuration rows may be exported to R2.
- **Existing tests must stay offline:** Every Vitest suite uses `tests/helpers/mockSupabase.ts` and never hits live production Supabase.

## Review Focus

1. **Private/secret leakage into R2 `config.json`:** Ensure `payment_gateway_config` (Cashfree secret), `admin_emails`, and any user PII are **explicitly excluded** from `config.json`; only `payment_gateway_public_config` and public catalog tables are exported.
2. **Stale admin toggles (AdMob kill switch / maintenance mode):** Ensure saving critical config in Admin triggers `POST /api/publish-r2` immediately (and `config.json` uses `s-maxage=300` so updates reach 100% of students within <= 5 minutes without hitting Supabase).
3. **Old Android APKs ignoring R2 / PR #126 fixes:** Enforce `min_android_version` soft/hard update prompt via `config.json` once the new Play Store AAB ships, otherwise old APKs keep burning Supabase quota.
4. **Data loss during `attempts` retention pruning:** Before deleting raw `attempts` rows > 30 days old, aggregate per-user `(subject_id, topic_id)` stats into a compact rollup table (or keep full history on-device in IndexedDB) so student analytics and leaderboard never drop.
5. **Realtime connection spikes during live exams / battles:** Non-admin, non-battle students must hold **0 persistent Supabase Realtime WebSockets**; otherwise > 200 concurrent students disconnect and trigger reconnect storms.

---

### Target Resource Budget at 10,000 MAU

| Metric | Free Limit | Unoptimized 10K Projection | After This Plan (10K MAU) | Safety Margin |
| :--- | :--- | :--- | :--- | :--- |
| **MAU** | 50,000 | 10,000 | 10,000 | **80% headroom** |
| **Egress** | 5 GB / mo | ~600+ GB / mo | **~1.2–2.2 GB / mo** | **> 55% headroom** |
| **Database Size** | 500 MB | ~1.5+ GB | **~220–280 MB** | **> 44% headroom** |
| **Realtime Sockets** | 200 | 500–1,500 | **< 20** (admins + active battles + checkout) | **> 90% headroom** |
| **Log Ingestion** | 1 GB / mo (~500k req) | ~65M req/mo | **~300k–450k req/mo** | **Within free tier** |
| **Backups** | None on Free | Data loss risk | **Weekly encrypted `pg_dump` → private R2** | **Protected (\$0)** |

---

## File Structure

- **Modify:** `scripts/sync_r2_curriculum.mjs` — bundle all public `app_settings`, `subscription_plans`, `feature_access`, `broadcast_notifications`, and `live_tests` metadata into `config.json` (allow-list only, zero secrets).
- **Create:** `src/utils/r2PublicConfig.ts` — single cached accessor reading all public config sections from `cdn.dishapyq.online/config.json` with 10m TTL + `localStorage` fallback.
- **Modify:** `src/services/payment/featureAccessService.ts`, `src/services/payment/planManagementService.ts`, `src/services/payment/premiumConfigService.ts`, `src/utils/admobService.ts`, `src/utils/featureControlService.ts`, `src/utils/broadcastNotificationService.ts` — read from `r2PublicConfig` first for non-admin learners; fall back to Supabase only if R2 fails or caller is admin editing live.
- **Modify:** `src/utils/presenceService.ts`, `src/App.tsx`, `src/contexts/SubscriptionContext.tsx`, `src/utils/directNotificationService.ts` — **Zero-Realtime for normal students** (keep sockets strictly for admins, active checkout modal, and live 1v1 battle rooms).
- **Create:** `supabase/migrations/20261230_student_boot_state_rpc.sql` — single `get_student_boot_state()` RPC returning `{ profile_flags, subscription, entitlement_snapshot, unread_direct_count }` in 1 HTTP call instead of 5.
- **Modify:** `src/utils/userActivityTracker.ts` — stop writing per-screen `INSERT`+`PATCH` to `user_activity_logs` on Supabase; send screen events to PostHog only (already configured).
- **Modify:** `src/utils/supabaseSyncService.ts` + `src/utils/studentWriteBuffer.ts` — keep guest attempts local-only (no `user_id IS NULL` rows sent to Supabase), batch completed quiz attempts into 1 bulk `POST`, and send at most 1 heartbeat per session.
- **Create:** `supabase/migrations/20261231_free_tier_retention_and_rollups.sql` — aggregate old `attempts` into `user_topic_stats_rollup` before pruning raw `attempts` (> 30d), prune `user_sessions` (> 14d), `user_activity_logs` (> 7d), `quota_consumption_idempotency` (> 7d), and remove `answers` JSON payload from `attempts` older than 14d.
- **Create:** `.github/workflows/weekly-supabase-backup.yml` — free weekly `pg_dump` compressed and uploaded to a private R2 bucket (`SUPABASE_DB_URL` secret).
- **Create:** `tests/r2-public-config-zero-secrets.test.ts` — pins strict allow-list, R2-first read behavior, and zero secret leakage.
- **Create:** `tests/zero-realtime-students.test.ts` — verifies normal students open 0 Realtime channels on mount.

---

### Task 1: Bundle All Public Config into R2 `config.json` (Eliminate 6+ Supabase Reads/Open)

**Files:**
- Modify: `scripts/sync_r2_curriculum.mjs`
- Create: `src/utils/r2PublicConfig.ts`
- Test: `tests/r2-public-config-zero-secrets.test.ts`

**Interfaces:**
- Produces in `config.json`: `{ version, generated_at, settings: { feature_flags, admob_config, monetization_config, free_plan_config, paywall_rules, payment_gateway_public_config, app_global_configuration_live, users_app_control_v2, subscription_renewal_window_days }, subscription_plans, feature_access, broadcast_notifications, banners, live_tests_meta }`
- Produces in `src/utils/r2PublicConfig.ts`: `getR2PublicConfig(options?: { force?: boolean }): Promise<R2PublicConfig | null>` and `getR2PublicSetting<T>(key: AllowedPublicSettingKey): Promise<T | null>`

- [ ] **Step 1: Write failing test `tests/r2-public-config-zero-secrets.test.ts`**
  - Assert `PUBLIC_APP_SETTING_KEYS` contains only the 9 allow-listed public keys and **never** includes `payment_gateway_config` or `admin_emails`.
  - Assert `getR2PublicConfig()` deduplicates concurrent fetches, caches for `10 * 60_000` ms, and returns `null` gracefully on network failure.
- [ ] **Step 2: Run test to verify failure**
  - Run: `pnpm exec vitest run tests/r2-public-config-zero-secrets.test.ts`
  - Expected: FAIL (`Cannot find module '../src/utils/r2PublicConfig'`).
- [ ] **Step 3: Implement `scripts/sync_r2_curriculum.mjs` extension + `src/utils/r2PublicConfig.ts`**
  - Upload `config.json` with `Cache-Control: public, max-age=300, s-maxage=300`.
  - Explicitly filter `app_settings` by `PUBLIC_APP_SETTING_KEYS` allow-list.
- [ ] **Step 4: Re-run test & commit**
  - Run: `pnpm exec vitest run tests/r2-public-config-zero-secrets.test.ts` → PASS.
  - Commit: `feat(r2): bundle all public app configs into edge-cached config.json`

---

### Task 2: Switch Student Config Readers to R2-First (Zero Supabase Egress/Logs for Public Data)

**Files:**
- Modify: `src/services/payment/featureAccessService.ts`
- Modify: `src/services/payment/planManagementService.ts`
- Modify: `src/services/payment/premiumConfigService.ts`
- Modify: `src/utils/admobService.ts`
- Modify: `src/utils/featureControlService.ts`
- Modify: `src/utils/broadcastNotificationService.ts`
- Modify: `src/utils/liveTestStorage.ts`

**Interfaces:**
- Consumes: `getR2PublicConfig` / `getR2PublicSetting` from Task 1.
- Admin writes still hit Supabase directly and trigger `POST /api/publish-r2` (debounced 10s) so changes go live globally within <= 5 min.

- [ ] **Step 1: Add R2-first assertions to `tests/supabase-egress-log-fixes.test.ts`**
  - Assert non-admin calls to `fetchFeatureRulesFromCloud()`, `fetchSubscriptionPlans()`, and `fetchPremiumConfigFromCloud()` read from `getR2PublicConfig()` and make **0** calls to `supabase.from(...)` when R2 returns valid data.
  - Assert admin callers or `force: true` still query Supabase directly.
- [ ] **Step 2: Run test to verify failure**
  - Run: `pnpm exec vitest run tests/supabase-egress-log-fixes.test.ts` → FAIL (`fromMock` called > 0).
- [ ] **Step 3: Wire R2-first fallback chain into all 7 config readers**
  - Order: `in-memory/localStorage TTL` → `R2 config.json` (\$0) → `Supabase` (only if R2 unreachable or admin force-refresh).
- [ ] **Step 4: Run test & commit**
  - Run: `pnpm exec vitest run tests/supabase-egress-log-fixes.test.ts tests/supabase-quota-fixes.test.ts` → PASS.
  - Commit: `perf(config): serve student configs from R2 CDN first with Supabase fallback`

---

### Task 3: Zero-Realtime for Normal Students (Stay Under 200 Concurrent Sockets)

**Files:**
- Modify: `src/utils/presenceService.ts`
- Modify: `src/App.tsx` (lines ~3350–3385 `user-profile-sync` channel)
- Modify: `src/contexts/SubscriptionContext.tsx` (lines ~390–435 `sub_truth` channel)
- Modify: `src/utils/directNotificationService.ts` (line ~140 listener)
- Test: `tests/zero-realtime-students.test.ts`

**Rules:**
- Normal students open **0** persistent Realtime channels on launch.
- Exceptions (short-lived / low-count):
  1. **Active Cashfree checkout modal** (`PremiumUpgradeModal.tsx`) — opens socket only while payment dialog is open, removes on close.
  2. **Active 1v1 Battle room** (`realtimeBattleService.ts`) — opens socket only during match.
  3. **Admin panel** (`isUserAdmin === true` and on `admin` tab) — presence monitoring & `question_reports` live queue.
- Direct notifications arrive via **FCM push** (already wired) + 1 REST fetch when opening the Notifications tab (with `created_at > last_seen_at`).

- [ ] **Step 1: Write failing test `tests/zero-realtime-students.test.ts`**
  - Verify `initStudentPresence()` does not call `supabase.channel(...)` for non-admin students.
  - Verify `directNotificationService` does not open a WebSocket channel unless explicitly opted in.
- [ ] **Step 2: Implement Zero-Realtime guards**
- [ ] **Step 3: Run tests & `tsc --noEmit`, then commit**
  - Commit: `perf(realtime): enforce zero persistent WebSockets for normal students`

---

### Task 4: Consolidated `get_student_boot_state()` RPC (5 Requests → 1)

**Files:**
- Create: `supabase/migrations/20261230_student_boot_state_rpc.sql`
- Modify: `src/services/payment/featureAccessService.ts`
- Modify: `src/contexts/SubscriptionContext.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces SQL RPC `public.get_student_boot_state()` (`SECURITY INVOKER`, uses `auth.uid()`, returns JSONB `{ authenticated, profile_flags: { role, staff_role, status, blocked, session_revoked_at, deletion_status, is_premium, premium_plan, premium_until }, subscription, usage_today, unread_direct_count }`).
- Cache TTL: **15 minutes** (explicitly invalidated on checkout/login/sign-out).

- [ ] **Step 1: Write & apply `20261230_student_boot_state_rpc.sql` (explicit `GRANT EXECUTE TO authenticated`, verify with `get_advisors`)**
- [ ] **Step 2: Add shared deduplicated wrapper `fetchStudentBootStateShared()` in `featureAccessService.ts` and route `SubscriptionContext` + `App.tsx` boot check through it**
- [ ] **Step 3: Add unit test verifying 1 RPC replaces 4–5 separate queries at boot**
- [ ] **Step 4: Commit**

---

### Task 5: Eliminate Write Bloat (`user_activity_logs`, Guest `attempts`, Batch Quiz Sync)

**Files:**
- Modify: `src/utils/userActivityTracker.ts`
- Modify: `src/utils/supabaseSyncService.ts` (`recordStudentAttempt`, `recordUserLastActive`)
- Modify: `src/utils/studentWriteBuffer.ts`

**Changes:**
1. **`userActivityTracker.ts`:** Route screen-open/duration events to `posthog.capture(...)` (if loaded) instead of inserting+patching `user_activity_logs` on Supabase. Saves **2 DB writes + 2 edge_logs per screen transition**.
2. **Guest `attempts`:** Do not `POST /rest/v1/attempts` when `validUserId === null`; store locally in IndexedDB and migrate once after login.
3. **Quiz batching:** Buffer individual answers in `studentWriteBuffer` and send **1 bulk `POST /rest/v1/attempts`** on quiz completion / app background.
4. **Heartbeat:** Raise `recordUserLastActive` cooldown from `15m` → **`6 hours` (once per active session/day)** — DAU/MAU metrics only need daily precision!

- [ ] **Step 1: Write failing tests for PostHog-only screen tracking, guest attempt skip, and 6h heartbeat**
- [ ] **Step 2: Implement changes**
- [ ] **Step 3: Run vitest + `tsc --noEmit`, then commit**

---

### Task 6: Keep Database Permanently Under 300 MB (Rollups + Retention Cron)

**Files:**
- Create: `supabase/migrations/20261231_free_tier_retention_and_rollups.sql`

**Schema & Daily `pg_cron` (`03:30 UTC`):**
1. Create `public.user_topic_stats_rollup(user_id uuid, subject_id text, topic_id text, total_attempts int, total_correct int, total_questions int, total_time_seconds int, last_attempt_at timestamptz, PRIMARY KEY (user_id, subject_id, topic_id))` with RLS (`auth.uid() = user_id`).
2. Before deleting raw `attempts` older than **30 days**, upsert their counts into `user_topic_stats_rollup`.
3. Null out heavy `answers` JSONB on `attempts` older than **14 days** (saves ~70% of row size immediately!).
4. Prune `user_sessions` older than **14 days**, `user_activity_logs` older than **7 days**, `quota_consumption_idempotency` older than **7 days**, and `notification_delivery_queue` (sent) older than **7 days**.
5. Run `VACUUM ANALYZE` on pruned tables (note: Supabase Free auto-vacuum reclaims space for reuse; monitor `pg_database_size`).

- [ ] **Step 1: Review SQL against Supabase Security Checklist (RLS enabled, `SECURITY DEFINER` kept in `private` schema if used for cron)**
- [ ] **Step 2: Test dry-run count queries via MCP `execute_sql` before scheduling**
- [ ] **Step 3: Apply migration & verify with `get_advisors` + `cron.job` query**
- [ ] **Step 4: Commit**

---

### Task 7: Free Weekly Backup to Private R2 + Android Force-Update Gate

**Files:**
- Create: `.github/workflows/weekly-supabase-backup.yml`
- Modify: `src/App.tsx` (optional soft/hard update banner driven by R2 `config.json.settings.app_global_configuration_live.min_android_version`)
- Modify: `scripts/audit_database_and_sync.mjs`, `scripts/full_data_integrity_audit.mjs` (use explicit columns / limit or `--confirm-full-scan` flag so accidental runs never pull 62 MB)

- [ ] **Step 1: Add `.github/workflows/weekly-supabase-backup.yml`** (runs every Sunday `02:00 UTC`, `pg_dump --format=custom` → gzip → upload to **private** R2 backup bucket, keep last 4 snapshots)
- [ ] **Step 2: Add `min_android_version` check driven by R2 `config.json`** so outdated APKs prompt Play Store update cleanly
- [ ] **Step 3: Guard `audit_*.mjs` scripts with `--confirm-full-scan`**
- [ ] **Step 4: Commit & verify workflows YAML syntax**

---

### Post-Rollout Verification Checklist (After Play Store Update + 48 Hours)

- [ ] `edge_logs`: Total requests **< 15,000/day** even as MAU grows toward 10,000 (`< 45 requests/user/month`).
- [ ] `edge_logs`: `GET /rest/v1/app_settings`, `subscription_plans`, `feature_access`, `broadcast_notifications`, and `questions` from `https://localhost/` drop by **> 95%**.
- [ ] `realtime_logs`: Concurrent peak sockets **< 20** outside active battles/admin sessions.
- [ ] `pg_database_size`: Steady **< 280 MB** after rollup + retention cron runs.
- [ ] `Log Query`: Do **not** leave Supabase Dashboard Logs Explorer / Reports tabs open or auto-polling.
