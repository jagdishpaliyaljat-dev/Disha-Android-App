<div align="center">

<img src="Disha-PYQ-Icon-512x512.png" alt="DishaPYQ Logo" width="110" height="110" />

# DishaPYQ — Previous Year Questions & Exam Prep Platform

**Bilingual (Hindi & English) PYQs, 5th-Option OMR Mock Tests & AI Tutor for RPSC, RSSB, CET, REET, SSC & UPSC**

[![Version](https://img.shields.io/badge/version-1.0.172-7045D8?style=for-the-badge)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/releases/tag/v1.0.172)
[![APK Build](https://img.shields.io/github/actions/workflow/status/jagdishpaliyaljat-dev/Disha-Android-App/build-apk.yml?branch=main&style=for-the-badge&label=APK%20Build)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/actions)
[![Live Website](https://img.shields.io/badge/Website-dishapyq.online-10b981?style=for-the-badge)](https://dishapyq.online)

[📱 Download Release APK (v1.0.172)](https://github.com/jagdishpaliyaljat-dev/Disha-Android-App/releases/download/v1.0.172/app-release.apk) · [🌐 Live Website](https://dishapyq.online) · [📰 Exam Guides](https://dishapyq.online/news) · [📖 Docs](./docs/)

</div>

---

## Overview

**DishaPYQ** is a full-stack Progressive Web App (Vercel) and Android application (Capacitor 8) built for Rajasthan and national competitive exam aspirants:

- **Exams Covered:** RPSC RAS (Pre & Mains), RSSB / RSMSSB CET (12th & Graduation Level), REET (Level 1 & 2 / Mains), Patwari, LDC, Police Constable & SI, SSC & UPSC.
- **Official PYQ Vault:** Bilingual (Hindi + English) previous year questions with official answer keys, explanations, and topic-wise filtering.
- **5th-Option (E) OMR Simulation:** Real exam interface with 1/3rd negative marking, state-wide merit rank, and mistake revision (`WrongTab`).
- **Disha AI Tutor:** Step-by-step bilingual explanations for difficult questions.
- **SEO & Editorial CMS:** Server-side crawler metadata (`api/og-crawler.js`), dynamic sitemap (`api/sitemap.js`), IndexNow (`api/indexnow.js`), and mobile-first article reader (`NewsPage.tsx`).
- **Monetization & Admin Suite:** Cashfree PG subscriptions, Google AdMob integration, Dynamic Feature Matrix, Student CRM, and Smart Notifications.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 |
| **Android** | Capacitor 8 (`@capacitor/android`, AdMob, Social Login, Cashfree PG) |
| **Backend & Auth** | Supabase (PostgreSQL, RLS, Realtime, Edge Functions) |
| **Payments** | Cashfree Payment Gateway (`capacitor-plugin-cashfree-pg` + Edge Functions) |
| **Hosting & SEO** | Vercel (`dishapyq.online`), Serverless OG/Sitemap/IndexNow APIs |
| **Package Manager** | `pnpm` |

---

## Project Structure

```text
├── api/                    # Vercel serverless SEO & payment endpoints (og-crawler, sitemap, indexnow)
├── android/                # Capacitor 8 Android native project
├── docs/                   # Architecture & operational documentation
├── public/                 # Static assets, PWA manifest, robots.txt, llms.txt
├── scripts/                # Seed & utility scripts
├── src/
│   ├── components/         # UI components (news/, admin/, payment/, exam modals)
│   ├── services/           # Supabase, Cashfree, AdMob & intelligence services
│   ├── utils/              # Storage, feature access, SEO & sync helpers
│   └── types/              # TypeScript interfaces
├── supabase/
│   ├── functions/          # Supabase Edge Functions (Cashfree, CRM, Notifications, AdMob)
│   └── migrations/         # PostgreSQL schema, RLS policies & SEO article seeds
└── tests/                  # Vitest automated test suites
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

# 4. Typecheck & production build
./node_modules/.bin/tsc --noEmit
pnpm build
```

---

## Android Build & Release

CI workflows in `.github/workflows/` automatically compile and publish Android builds:

- **`build-apk.yml`**: Builds a debug APK artifact on every push to `main`.
- **`build-aab.yml`**: Builds the signed Play Store AAB and Release APK (`app-release.apk`) on `main` pushes and `v*` tags, and publishes the GitHub Release. (Tag the release to match `versionName` in `android/app/build.gradle`.)

To sync local web changes into the Android project:

```bash
pnpm build
pnpm exec cap sync android
```

---

## Testing

```bash
pnpm test
```

---

## License

Proprietary — © DishaPYQ (`dishapyq.online`). All rights reserved.
