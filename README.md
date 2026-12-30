<div align="center">

<img src="Disha-PYQ-Icon-512x512.png" alt="DishaPYQ Logo" width="110" height="110" />

# DISHA PYQ — Web App & Android (`app.dishapyq.online`)

**Complete Bilingual (Hindi & English) PYQ Vault, 5th-Option (E) OMR Mock Tests, Disha AI Tutor & Android App (`com.rajexam.prep`)**

[![Version](https://img.shields.io/badge/version-1.0.182-6d28d9?style=for-the-badge)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/releases)
[![APK Build](https://img.shields.io/github/actions/workflow/status/jagdishpaliyaljat-dev/Disha-Android-App/build-apk.yml?branch=main&style=for-the-badge&label=APK%20Build)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/actions)
[![Web App](https://img.shields.io/badge/Web%20App-app.dishapyq.online-059669?style=for-the-badge)](https://app.dishapyq.online)
[![Main Website](https://img.shields.io/badge/Website-dishapyq.online-4f46e5?style=for-the-badge)](https://dishapyq.online)

[🌐 Open Web App](https://app.dishapyq.online) · [📱 Google Play App](https://play.google.com/store/apps/details?id=com.rajexam.prep) · [🏠 Main SEO Website](https://dishapyq.online) · [🧩 Website Repo (`dishapyq-website`)](https://github.com/jagdishpaliyaljat-dev/dishapyq-website) · [📖 Docs](./docs/)

</div>

---

## Platform Architecture (2-Repo Split)

DISHA PYQ is split cleanly into **two separate repositories** so SEO website changes never disturb the Web App or Play Store builds:

```mermaid
flowchart TD
    U["User / Googlebot"] -->|"dishapyq.online / www"| W["dishapyq-website repo<br/>(Cloudflare Pages: dishapyq-website)"]
    U -->|"app.dishapyq.online"| A["THIS REPO: Disha-Android-App<br/>(Cloudflare Pages: dishapyq)"]
    W -->|"301 app routes"| A
    A --> SB["Supabase (Auth + PostgreSQL + Edge Functions)"]
    A --> CF["Cashfree (VIP Pass Payments)"]
    A --> R2["cdn.dishapyq.online (Cloudflare R2 CDN)"]
    A --> GP["Google Play (com.rajexam.prep)"]
```

| Domain / Surface | GitHub Repo | Hosting | Role |
|---|---|---|---|
| **`app.dishapyq.online`** | **`Disha-Android-App`** *(this repo)* | Cloudflare Pages: `dishapyq` (`dishapyq.pages.dev`) | Full interactive Web App / PWA (`X-Robots-Tag: noindex, nofollow`) |
| **Android App (`com.rajexam.prep`)** | **`Disha-Android-App`** *(this repo)* | Google Play Store | Native Capacitor 8 APK / AAB |
| **`dishapyq.online`** / `www` | [`dishapyq-website`](https://github.com/jagdishpaliyaljat-dev/dishapyq-website) | Cloudflare Pages: `dishapyq-website` | Lightweight SEO site, 36 `/news/*` Exam Guides, comparisons, legal pages |
| **`cdn.dishapyq.online`** | — | Cloudflare R2 | Shared curriculum JSON, topic MCQs & media assets |

> **हिंदी में सरल अर्थ:** यह मुख्य **ऐप repo** है — इससे **`app.dishapyq.online`** (पूरा Web App/PWA) और **Google Play Android ऐप (`com.rajexam.prep`)** दोनों बनते हैं। हल्की SEO वेबसाइट और `/news/*` आर्टिकल्स अलग repo [**`dishapyq-website`**](https://github.com/jagdishpaliyaljat-dev/dishapyq-website) में रखे गए हैं।

See [docs/PLATFORM_ARCHITECTURE.md](./docs/PLATFORM_ARCHITECTURE.md) for full DNS, Cloudflare Transform Rule, Supabase Redirect URL, and Cashfree checklist details.

---

## Core Features

- **Exams Covered:** RPSC RAS (Pre & Mains), RSSB / RSMSSB CET (12th & Graduation Level), REET (Level 1 & 2 / Mains), Patwari, LDC, Police Constable & SI, SSC & UPSC.
- **Official PYQ Vault:** Bilingual (Hindi + English) previous year questions with official answer keys, explanations, and topic-wise filtering.
- **5th-Option (E) OMR Simulation:** Real exam interface with 1/3rd negative marking, state-wide merit rank, and mistake revision (`WrongTab`).
- **Disha AI Tutor:** Step-by-step bilingual explanations for difficult questions.
- **PWA + Android:** Installable offline-ready Progressive Web App + Capacitor 8 Android app with push notifications and AdMob.
- **Monetization & Admin Suite:** Cashfree PG VIP Pass subscriptions, Google AdMob integration, Dynamic Feature Matrix, Student CRM, and Smart Notifications.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript 5.9, Vite 8 (`target: chrome74`), Tailwind CSS v4 |
| **Android** | Capacitor 8 (`@capacitor/android`, AdMob, Push, Cashfree PG, Firebase Analytics) |
| **Backend & Auth** | Supabase (PostgreSQL, 86+ migrations, RLS, Realtime, 15 Edge Functions) |
| **Curriculum CDN** | Cloudflare R2 (`scripts/sync_r2_curriculum.mjs`, `r2CurriculumLoader.ts`) |
| **Hosting & Edge APIs** | Cloudflare Pages (`wrangler.toml`, `functions/`, `public/_headers`, `public/_redirects`) |
| **Payments** | Cashfree Payment Gateway (`capacitor-plugin-cashfree-pg` + Edge Functions) |
| **Observability** | Sentry (`@sentry/react`), PostHog (`posthog-js`) |
| **Package Manager** | `pnpm` (Node 22 via `.nvmrc`) |

> **API Architecture Note (`api/` vs `functions/`):** `api/*.js` is the **single source of truth** for all serverless SEO, AI proxy, and payment endpoints. During Cloudflare Pages builds (`.github/workflows/cloudflare-pages-test.yml`), CI copies `api/` into gitignored `functions/_handlers/`, and the thin wrappers under `functions/api/*.js` adapt them via `functions/_shared/vercel-adapter.js`.

> **AdMob Note:** `android/app/src/main/AndroidManifest.xml` uses the live production AdMob App ID. `src/utils/admobService.ts` retains `GOOGLE_TEST_AD_UNITS` (`testMode: true`) strictly as a development-safe default; production builds rely on live Ad Unit IDs and `testMode: false` from Supabase `app_settings`.

---

## Project Structure (किस फ़ोल्डर में क्या है)

```text
Disha-Android-App/
├── src/                    # Main React 19 Web App source code
│   ├── App.tsx             # Root router & shell
│   ├── components/         # UI modules (news/, admin/, payment/, battle/, analyzer/, exam modals)
│   ├── services/           # Supabase, Cashfree, AdMob & intelligence services
│   ├── hooks/ & context/   # Shared React state & lifecycle hooks
│   ├── utils/              # Storage, R2 curriculum loader, feature access, SEO & sync helpers
│   ├── styles/             # Fonts & theme tokens ("The Focused Study Desk")
│   └── types/              # TypeScript interfaces
├── api/                    # Single-source serverless handlers (og-crawler, sitemap, indexnow, ai-proxy, payment-fn, sb)
├── functions/              # Cloudflare Pages middleware & thin wrappers over gitignored _handlers/
├── android/                # Capacitor 8 Android native project (package: com.rajexam.prep)
├── supabase/
│   ├── functions/          # 15 Supabase Edge Functions (Cashfree, CRM, Notifications, AdMob, AI)
│   └── migrations/         # PostgreSQL migrations, RLS policies & seeds
├── public/                 # Static assets, PWA icons, manifest, robots.txt, llms.txt, _headers, _redirects, .well-known/
├── scripts/                # R2 sync, DB seeding, code-lock & type-debt audit scripts
├── seo/                    # Legacy/source SEO article payloads (public website now lives in dishapyq-website)
├── docs/                   # Architecture, Cashfree, migration, Termux & operational guides
├── tests/ & e2e/           # Vitest unit/integration tests + Playwright/Maestro E2E tests
├── .github/workflows/      # CI/CD (APK, AAB, Cloudflare Pages, Supabase, R2 sync, Playwright, Lighthouse)
├── wrangler.toml           # Cloudflare Pages project config (`name = "dishapyq"`, `nodejs_compat`)
├── vite.config.ts          # Vite 8 + PWA + Tailwind v4 + Chrome 74 CSS compat config
└── code-lock.manifest.json # SHA-256 integrity manifest guarding frozen subsystems
```

---

## Quick Start (लोकल सेटअप)

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment variables
cp .env.example .env.local
# For web app production return URLs, set:
#   VITE_APP_URL=https://app.dishapyq.online

# 3. Start development server
pnpm dev

# 4. Run full typecheck & lint gates (legacy tsc + JS/TS ESLint + strict ratchet)
pnpm run lint:all

# 5. Production web build (outputs to dist/)
pnpm run build

# 6. Optional: preview Cloudflare R2 curriculum export (read-only)
pnpm run sync:r2:dry
```

---

## Key CI/CD Workflows (`.github/workflows/`)

| Workflow | What It Does |
|---|---|
| `build-apk.yml` | Builds debug APK artifact on pushes to `main` |
| `build-aab.yml` | Builds signed Play Store AAB & Release APK on `v*` tags or manual `workflow_dispatch` only |
| `cloudflare-pages-test.yml` | Copies `api/` → `functions/_handlers/`, builds `dist/`, deploys to Cloudflare Pages |
| `supabase-deploy.yml` / `supabase-sql-apply.yml` | Deploys Edge Functions & applies SQL migrations |
| `sync-r2.yml` | Syncs curriculum JSON & MCQs to `cdn.dishapyq.online` (R2) |
| `cashfree-reconcile.yml` | Reconciles pending Cashfree transactions |
| `e2e-playwright.yml` / `e2e-maestro.yml` | Automated web & Android E2E suites |

To sync local web changes into the Android native project:

```bash
pnpm run app:build
```

---

## Quality Gates & Code-Lock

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

## Documentation Index

- [docs/PLATFORM_ARCHITECTURE.md](./docs/PLATFORM_ARCHITECTURE.md) — **Start here:** 2-repo split (`dishapyq.online` vs `app.dishapyq.online`), DNS & checklist
- [docs/README.md](./docs/README.md) — Index of all operational & audit docs
- [docs/CLOUDFLARE_MIGRATION_PLAN.md](./docs/CLOUDFLARE_MIGRATION_PLAN.md) — Cloudflare Pages migration history
- [docs/CASHFREE_DOMAIN_SETUP.md](./docs/CASHFREE_DOMAIN_SETUP.md) — Cashfree domain whitelist & checkout bridge
- [docs/REFACTOR_ROADMAP.md](./docs/REFACTOR_ROADMAP.md) — Ongoing refactor roadmap
- [docs/TERMUX_SETUP.md](./docs/TERMUX_SETUP.md) — Android/Termux development notes

---

## License

Proprietary — © DISHA PYQ (`dishapyq.online` / `app.dishapyq.online`). All rights reserved.
