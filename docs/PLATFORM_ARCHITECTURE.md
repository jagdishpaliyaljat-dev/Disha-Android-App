# DISHA PYQ — Two-Repository Platform Architecture

Updated: **2026-12-27**

This document explains how the two DISHA PYQ repositories, Cloudflare Pages projects, DNS records, and external services work together.

---

## 1. Repository Ownership

| Surface | Repository | Cloudflare Pages Project | Live URL |
|---|---|---|---|
| **Main SEO Website & Exam Guides** | [`jagdishpaliyaljat-dev/dishapyq-website`](https://github.com/jagdishpaliyaljat-dev/dishapyq-website) | `dishapyq-website` | `https://dishapyq.online` (`www` → 301 apex) |
| **Complete Web App / PWA** | **`jagdishpaliyaljat-dev/Disha-Android-App`** *(this repo)* | `dishapyq` (`dishapyq.pages.dev`) | `https://app.dishapyq.online` |
| **Android Native App** | **`jagdishpaliyaljat-dev/Disha-Android-App`** *(this repo)* | Google Play Store | `com.rajexam.prep` |
| **Curriculum & Media CDN** | Synced via `scripts/sync_r2_curriculum.mjs` | Cloudflare R2 | `https://cdn.dishapyq.online` |

---

## 2. Cloudflare DNS & SEO Rules (`dishapyq.online` zone)

| Record | Type | Target | Proxy | Notes |
|---|---|---|---|---|
| `@` (`dishapyq.online`) | `CNAME` | `dishapyq-website.pages.dev` | Proxied | Public SEO website |
| `www.dishapyq.online` | `CNAME` | `dishapyq-website.pages.dev` | Proxied | `301` redirect to `https://dishapyq.online/` |
| `app.dishapyq.online` | `CNAME` | `dishapyq.pages.dev` | Proxied | Full Web App / PWA |
| `cdn.dishapyq.online` | `CNAME` | `public.r2.dev` | Proxied | R2 object storage CDN |

- **SSL/TLS Mode:** `Full`
- **Always Use HTTPS:** `ON`
- **Response Header Transform Rule (`http_response_headers_transform`):**
  - Expression: `(http.host eq "app.dishapyq.online")`
  - Header: `X-Robots-Tag: noindex, nofollow`
  - Purpose: Ensures Google indexes only `dishapyq.online` (`dishapyq-website`) and avoids duplicate content with the Web App.

---

## 3. Where to Make Changes (किसे कहाँ बदलें)

- **New Exam Guide article (`/news/*`), homepage copy, comparison page, or legal page:**  
  Edit **`dishapyq-website`** repo and push to `main` (auto-deploys via `.github/workflows/deploy.yml`).
- **PYQ Vault, Mock Tests, OMR engine, Disha AI Tutor, Auth, Cashfree checkout, Admin CRM, or Android APK/AAB:**  
  Edit **`Disha-Android-App`** repo.

---

## 4. Integration Checklist for `app.dishapyq.online`

- [ ] **Environment Variable:** Set `VITE_APP_URL=https://app.dishapyq.online` when building/deploying the web app for `app.dishapyq.online`.
- [ ] **Supabase Auth → URL Configuration:** Ensure `https://app.dishapyq.online/**` is included in **Redirect URLs**.
- [ ] **Cashfree Dashboard:** Whitelist `https://app.dishapyq.online` in Allowed Domains / Return URLs.
- [ ] **Android App Links:** Verify `/.well-known/assetlinks.json` is served with `com.rajexam.prep` SHA-256 fingerprint on `app.dishapyq.online`.
- [ ] **Avoid editing `dishapyq.online` routes for app features:** `dishapyq-website/_redirects` already forwards `/pyq-vault`, `/live-tests`, `/test-series`, `/topics`, `/exam/*`, `/ai-notes`, `/admin`, `/profile`, `/login`, and `/checkout` via `301` to `https://app.dishapyq.online/...`.

---

## 5. Supabase Free-Tier Egress & Log Optimization Log (2026-12-27)

To keep usage comfortably inside the **Supabase Free Plan (`5 GB` egress / month)**, the following optimizations are active:

1. **Static SEO Split:** `dishapyq.online` and all 36 `/news/*` Exam Guides moved to `dishapyq-website` (0 bytes Supabase egress for crawlers & visitors).
2. **R2-First Curriculum Reads (`8dfa499`):** `fetchQuestionsByTopic`, `fetchQuestionsBySubTopic`, `fetchQuestionsCacheFirst`, and `fetchFullAuthoritativeCurriculum` read from `cdn.dishapyq.online` (Cloudflare R2, `$0` egress) first for non-admin learners and never trigger a 25+ MB full-table `questions` fallback.
3. **Cloudflare Edge Caching:** `cdn.dishapyq.online` Cache Rule updated from `bypass_by_default` to `respect_origin` (verified `cf-cache-status: HIT`). `sync_r2_curriculum.mjs` sets `manifest.json` to `5m` and hash-versioned chunks to `7d browser / 30d edge`.
4. **Reduced Polling & Slim Selects (`e3b8093`):** Cloud config, feature control, and broadcast polls relaxed from `10m` → `30m`. Current Affairs service switched from `select("*")` to explicit columns with a `5m` in-memory TTL cache + mutation invalidation.
5. **Edge Proxy & Realtime Pruning (`2214114`):** `api/sb.js` anonymous catalog cache raised from `60s` → `600s` (`stale-while-revalidate=3600`). Static Realtime WebSocket channels removed (`subjects/chapters/topics`, `feature_access/app_settings/subscription_plans`, `pyq_folders`). Scheduled notification dispatch cron relaxed from `*/30 * * * *` → `0 */2 * * *`.
6. **Extended Rolling Retention (`supabase/migrations/20261227_extend_telemetry_retention.sql`):** Daily `pg_cron` cleanup (`03:30 UTC`) additionally prunes `battle_telemetry` (`14d`), `admob_request_telemetry` (`30d`), and `admob_daily_metrics` (`90d`).
