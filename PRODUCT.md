# Product: DishaPYQ

## Purpose
DishaPYQ is a free, bilingual (Hindi & English) competitive exam preparation workspace built for aspirants targeting Rajasthan and national exams — RPSC RAS, REET (Level 1 & 2), RSSB Rajasthan CET, Patwar, VDO, Police Constable/SI, 1st & 2nd Grade Teacher, High Court LDC, SSC, and UPSC Prelims.

## Core Platform
- **Stack:** Hybrid Web + Capacitor Android app (`com.rajexam.prep`) built with React 19, Vite 8, TypeScript, Tailwind CSS v4, Supabase (`user_progress`, RLS, telemetry), and Cloudflare R2 (`cdn.dishapyq.online`).
- **Offline & Performance:** Self-hosted `IBM Plex Sans` + `IBM Plex Sans Devanagari` subsets, IndexedDB v5 caching, PWA service worker, and compositor-only transitions tuned for budget Android WebViews.

## Primary Student Flows
1. **Home Dashboard (`HomeTab`):** Quick entry to Official PYQ Vault, Subjects/Topics, Live Tests, Test Series, Mistake Bank, AI Doubt Tutor, AI Video Notes, and Paper/OMR Scanner.
2. **Official PYQ Vault & Mock Tests (`PYQVaultTab`, `LiveTestsTab`, `TestSeriesPage`, `FullExamModal`):** Board-verified previous year question papers with RPSC/RSSB 5th Option (E) OMR rules and `-1/3` negative marking.
3. **Topic Practice & Revision (`TopicsTab`, `MCQSessionModal`, `WrongTab`, `AnalyticsTab`):** Bilingual topic-wise MCQs, instant Devanagari explanations, Mistake Bank spaced repetition, and accuracy tracking.
4. **Community & Support (`WeeklyLeaderboard`, `LiveBattleModal`, `NotificationsPage`, `ProfileTab`, Legal/Help pages):** 1v1 live quiz battles, rankings, broadcast notices, and transparent policy/help documentation.

## Non-Goals & Guardrails
- Independent educational platform — never claim government affiliation or affiliation with Disha Publication.
- Keep `src/components/admin/**` and owner import/manage modals on their separate Alabaster Studio design system.
- Preserve all SEO metadata, canonicals, JSON-LD schemas, analytics, R2 caching, Supabase RLS, and routing URLs across UI changes.
