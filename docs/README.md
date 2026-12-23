# DishaPYQ (`dishapyq.online`) — Documentation Index

[![Version](https://img.shields.io/badge/version-1.0.178-7045D8)](../package.json)
[![Node.js](https://img.shields.io/badge/Node.js-22.x-brightgreen)](../.nvmrc)
[![React](https://img.shields.io/badge/React-19-61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6)](../tsconfig.json)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF)](../vite.config.ts)
[![Supabase](https://img.shields.io/badge/Backend-Supabase-3ECF8E)](../supabase/)
[![Cloudflare](https://img.shields.io/badge/Hosting-Cloudflare%20Pages%20%2B%20R2-F38020)](../wrangler.toml)

**DishaPYQ** (`com.rajexam.prep`) एक द्विभाषी (Hindi & English) **PWA + Android (Capacitor 8)** परीक्षा तैयारी प्लेटफॉर्म है — RPSC RAS, RSSB/CET, REET, Patwar, LDC, Police/SI, SSC और UPSC के लिए।

---

## Current Tech Stack

| Layer | Technology |
|---|---|
| **Frontend / PWA** | React 19, TypeScript `5.9.3`, Vite 8 (`target: chrome74`), Tailwind CSS v4, `vite-plugin-pwa` |
| **Android Native** | Capacitor 8 (`versionName 1.0.178`, `versionCode 162`), AdMob, Cashfree PG, Push, Firebase Analytics |
| **Backend & DB** | Supabase (PostgreSQL, `86+` migrations, RLS, Realtime, `15` Edge Functions) |
| **Curriculum CDN** | Cloudflare R2 (`scripts/sync_r2_curriculum.mjs`, `src/utils/r2CurriculumLoader.ts`) |
| **Hosting & Edge APIs** | Cloudflare Pages (`wrangler.toml`, `functions/`, `public/_headers`, `public/_redirects`); `api/*.js` is single source of truth (`cp -r api functions/_handlers` in CI) |
| **Security & Quality** | CSP `script-src` without `'unsafe-inline'`, `18`-group `code-lock`, ESLint TS/React Hooks, `tsconfig.strict.json` ratchet, atomic Postgres `check_rate_limit` RPC |
| **Observability** | Sentry (`@sentry/react`), PostHog (`posthog-js`) |

---

## Quick Start

```bash
git clone https://github.com/jagdishpaliyaljat-dev/Disha-Android-App.git
cd Disha-Android-App
pnpm install
cp .env.example .env.local   # Configure VITE_SUPABASE_* & VITE_CURRICULUM_CDN_URL
pnpm dev
```

### Key Quality & Sync Commands

```bash
pnpm run lint:all                     # Legacy tsc + JS/TS ESLint + strict TS ratchet
pnpm run type:debt                    # Report explicit `any` & --strictNullChecks counts
pnpm run build                        # Production Vite + PWA build
pnpm run sync:r2:dry                  # Preview R2 curriculum export (read-only)
node scripts/code_lock.mjs verify     # Verify 18-group code-lock integrity
```

---

## Active Guides

| Document | Purpose |
|---|---|
| [REFACTOR_ROADMAP.md](./REFACTOR_ROADMAP.md) | 1-file-per-PR roadmap for splitting the 6 largest monolithic files |
| [CASHFREE_DOMAIN_SETUP.md](./CASHFREE_DOMAIN_SETUP.md) | Cashfree domain/app whitelisting (`dishapyq.online`, `com.rajexam.prep`) |
| [CASHFREE_AUTOPAY_SETUP.md](./CASHFREE_AUTOPAY_SETUP.md) | Cashfree UPI AutoPay & Subscriptions webhook configuration |
| [CASHFREE_DEVICE_E2E_CHECKLIST.md](./CASHFREE_DEVICE_E2E_CHECKLIST.md) | Real-device Android Cashfree checkout QA checklist |
| [CASHFREE_BACKEND_REPAIR_PLAN.md](./CASHFREE_BACKEND_REPAIR_PLAN.md) | Cashfree backend repair design |
| [CASHFREE_BACKEND_REPAIR_REPORT.md](./CASHFREE_BACKEND_REPAIR_REPORT.md) | Cashfree backend repair verification report |
| [CLOUDFLARE_MIGRATION_PLAN.md](./CLOUDFLARE_MIGRATION_PLAN.md) | Cloudflare Pages migration architecture & status |
| [PAYMENT_GATEWAY_AUDIT_REPORT.md](./PAYMENT_GATEWAY_AUDIT_REPORT.md) | Payment gateway security & integrity audit |
| [PREMIUM_SUBSCRIPTION_AUDIT_HINDI_2026-12-12.md](./PREMIUM_SUBSCRIPTION_AUDIT_HINDI_2026-12-12.md) | Hindi premium/subscription audit |
| [USER_PANEL_GUIDE.md](./USER_PANEL_GUIDE.md) | Student app journeys & features guide |
| [TERMUX_SETUP.md](./TERMUX_SETUP.md) | Termux local environment setup notes |
| [security_spec.md](./security_spec.md) | Security baseline specification |

---

## Archives (Historical Reference Only)

- **[archive/README.md](./archive/README.md)** — Root audit reports, release readiness snapshots & R2 migration report (`2026-12`).
- **[archive/legacy-firebase/README.md](./archive/legacy-firebase/README.md)** — `17` deprecated Firebase / Firestore / Express / Vercel era docs kept strictly for historical context.
- **`superpowers/`** — Historical design specs & plans from earlier feature sprints.

---

## License

Proprietary — © DishaPYQ (`dishapyq.online`). All rights reserved.
