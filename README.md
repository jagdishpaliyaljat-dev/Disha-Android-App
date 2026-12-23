<div align="center">

<img src="Disha-PYQ-Icon-512x512.png" alt="DishaPYQ Logo" width="110" height="110" />

# DishaPYQ — Previous Year Questions & Exam Prep Platform

**Bilingual (Hindi & English) PYQs, 5th-Option OMR Mock Tests & AI Tutor for RPSC, RSSB, CET, REET, SSC & UPSC**

[![Version](https://img.shields.io/badge/version-1.0.178-7045D8?style=for-the-badge)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/releases/tag/v1.0.178)
[![APK Build](https://img.shields.io/github/actions/workflow/status/jagdishpaliyaljat-dev/Disha-Android-App/build-apk.yml?branch=main&style=for-the-badge&label=APK%20Build)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/actions)
[![Live Website](https://img.shields.io/badge/Website-dishapyq.online-10b981?style=for-the-badge)](https://dishapyq.online)

[📱 Download Release APK (v1.0.178)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/releases/download/v1.0.178/app-release.apk) · [🌐 Live Website](https://dishapyq.online) · [📰 Exam Guides](https://dishapyq.online/news) · [📖 Docs](./docs/) · [🛠️ Refactor Roadmap](./docs/REFACTOR_ROADMAP.md)

</div>

---

## Overview

**DishaPYQ** (`com.rajexam.prep`) is a full-stack Progressive Web App (**Cloudflare Pages + Cloudflare R2**) and Android application (**Capacitor 8**) built for Rajasthan and national competitive exam aspirants:

- **Exams Covered:** RPSC RAS (Pre & Mains), RSSB / RSMSSB CET (12th & Graduation Level), REET (Level 1 & 2 / Mains), Patwari, LDC, Police Constable & SI, SSC & UPSC.
- **Official PYQ Vault:** Bilingual (Hindi + English) previous year questions with official answer keys, explanations, and topic-wise filtering.
- **5th-Option (E) OMR Simulation:** Real exam interface with 1/3rd negative marking, state-wide merit rank, and mistake revision (`WrongTab`).
- **Disha AI Tutor:** Step-by-step bilingual explanations for difficult questions.
- **SEO & Editorial CMS:** Edge crawler metadata (`api/og-crawler.js`), dynamic sitemap (`api/sitemap.js`), IndexNow (`api/indexnow.js`), and mobile-first article reader (`NewsPage.tsx`).
- **Monetization & Admin Suite:** Cashfree PG subscriptions, Google AdMob integration, Dynamic Feature Matrix, Student CRM, and Smart Notifications.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript 5.9, Vite 8 (`target: chrome74`), Tailwind CSS v4 |
| **Android** | Capacitor 8 (`@capacitor/android`, AdMob, Push, Cashfree PG, Firebase Analytics) |
| **Backend & Auth** | Supabase (PostgreSQL, 86 migrations, RLS, Realtime, 15 Edge Functions) |
| **Curriculum CDN** | Cloudflare R2 (`scripts/sync_r2_curriculum.mjs`, `r2CurriculumLoader.ts`) |
| **Hosting & Edge APIs** | Cloudflare Pages (`wrangler.toml`, `functions/`, `public/_headers`, `public/_redirects`) |
| **Payments** | Cashfree Payment Gateway (`capacitor-plugin-cashfree-pg` + Edge Functions) |
| **Observability** | Sentry (`@sentry/react`), PostHog (`posthog-js`) |
| **Package Manager** | `pnpm` |

> **API Architecture Note (`api/` vs `functions/`):** `api/*.js` is the **single source of truth** for all serverless SEO, AI proxy, and payment endpoints. During Cloudflare Pages builds (`.github/workflows/cloudflare-pages-test.yml`), CI copies `api/` into gitignored `functions/_handlers/`, and the thin 4-line wrappers under `functions/api/*.js` adapt them via `functions/_shared/vercel-adapter.js`.

> **AdMob Note:** `android/app/src/main/AndroidManifest.xml` uses the live production AdMob App ID. `src/utils/admobService.ts` retains `GOOGLE_TEST_AD_UNITS` (`testMode: true`) strictly as a development-safe default; production builds rely on live Ad Unit IDs and `testMode: false` from Supabase `app_settings`.

---

## Project Structure

```text
├── api/                    # Single-source serverless handlers (og-crawler, sitemap, indexnow, ai-proxy, payment-fn, sb)
├── functions/              # Cloudflare Pages middleware & thin wrappers over gitignored _handlers/
├── android/                # Capacitor 8 Android native project (versionName 1.0.178, versionCode 162)
├── docs/                   # Architecture, operational guides, REFACTOR_ROADMAP.md & archive/
├── public/                 # Static assets, PWA manifest, robots.txt, llms.txt, _headers, _redirects
├── scripts/                # R2 sync, seed, code-lock & type-debt audit scripts
├── seo/                    # SEO article sources & generated publish payloads
├── src/
│   ├── components/         # UI components (news/, admin/, payment/, battle/, analyzer/, exam modals)
│   ├── services/           # Supabase, Cashfree, AdMob & intelligence services
│   ├── utils/              # Storage, R2 loader, feature access, SEO & sync helpers
│   └── types/              # TypeScript interfaces
├── supabase/
│   ├── functions/          # 15 Supabase Edge Functions (Cashfree, CRM, Notifications, AdMob, AI)
│   └── migrations/         # 86 PostgreSQL migrations, RLS policies & SEO article seeds
└── tests/                  # Vitest automated test suites (+ e2e/)
```

---

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment variables
cp .env.example .env.local

# 3. Start development server
pnpm dev

# 4. Run full typecheck & lint gates (legacy tsc + JS/TS ESLint + strict ratchet)
pnpm run lint:all

# 5. Production build
pnpm run build

# 6. Optional: preview Cloudflare R2 curriculum export (read-only)
pnpm run sync:r2:dry
```

---

## Android Build & Release

CI workflows in `.github/workflows/` automatically compile and publish Android builds:

- **`build-apk.yml`**: Builds a debug APK artifact on every push to `main`.
- **`build-aab.yml`**: Builds the signed Play Store AAB and Release APK (`app-release.apk`) on `main` pushes and `v*` tags, and publishes the GitHub Release. (Tag the release to match `versionName` in `android/app/build.gradle`.)
- **`cloudflare-pages-test.yml`**: Copies `api/` → `functions/_handlers/` and deploys/verifies Cloudflare Pages.

To sync local web changes into the Android project:

```bash
pnpm run app:build
```

---

## Quality Gates & Testing

```bash
# Unit & integration tests
pnpm test

# Typecheck (full + strict ratchet) and ESLint (JS + TS/TSX)
pnpm run lint:all

# Inspect explicit `any` & --strictNullChecks debt across src/
pnpm run type:debt

# Verify 18-group feature-module code-lock integrity
node scripts/code_lock.mjs verify
```

---

## License

Proprietary — © DishaPYQ (`dishapyq.online`). All rights reserved.
