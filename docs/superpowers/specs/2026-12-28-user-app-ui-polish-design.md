# DishaPYQ User App — Complete UI, Typography & Design System Polish

**Date:** 2026-12-28  
**Scope:** User-facing (Student) app only — including **Splash screen, Login screen, Onboarding screen**, all student tabs, modals, and PDF/invoice exports  
**Status:** Ready for user approval (post-builder-check revision)

## Intent & Why

The user wants a complete UI, layout, font, and polish pass across every user-facing screen of `DishaPYQ` (`Disha-Android-App`), strictly scoped to the **student/user app** (not Admin Panel). Key priorities confirmed by the user:

1. **Every student surface polished end-to-end**, explicitly including the **Splash screen**, **Login screen**, **Onboarding screen**, all student tabs, quiz/exam flows, AI tutor, video notes, and exported PDFs/invoices.
2. **English & Hinglish UI language** throughout user-facing app chrome (no overly formal pure-Hindi UI labels; actual exam question text/explanations from the database remain untouched).
3. **One unified Royal Purple + IBM Plex palette from boot to screen** — eliminating the split between legacy `#130E26`/`#7045D8`/`#0B1F5B`/`#155EEF` surfaces and the current `@theme` (`#0F0B1F`/`#6D28D9`/`#F4F2FA`).

Static analysis with `impeccable detect` found **196 user-facing findings** (outside the Admin Panel and owner-internal management modals), including ad-hoc font sizes (`13px`, `13.5px`, `14.5px`, `15px`, `17px`, `19px`, fractional `rem`), legacy off-palette colors (`LoginPage.tsx` on Navy/Blue/Gold, `index.css` and `index.html` mixing old hex values), non-standard border radii, and a Google Fonts leak in `src/utils/pdfGenerator.ts` (`Plus Jakarta Sans` + `Noto Sans Devanagari`).

## Goals

1. **Zero drift across user-facing surfaces** for typography, colors, and radii against `DESIGN.md` (`impeccable detect` clean or explicitly justified via `.impeccable/config.json`).
2. **Cohesive type ramp** across all student screens:
   - Strictly keep the **12px floor**, **no 800-weight (`font-black`/`font-extrabold`)**, and **no `font-mono`** in user-facing UI (enforced by `tests/ui-design-tokens.test.ts`).
   - Keep **question text** at `17px+` (`leading-relaxed` / `1.625`) so Devanagari matras and conjuncts never clip.
   - Normalize ad-hoc `text-[13px]`, `text-[13.5px]`, `text-[14.5px]`, `text-[15px]`, `text-[19px]`, and fractional `rem` sizes onto a documented, intentional type scale in `DESIGN.md`.
3. **Single self-hosted font superfamily everywhere in the user app**, including exported PDFs and invoices:
   - Remove Google Fonts `<link>` tags from `src/utils/pdfGenerator.ts` and switch both `pdfGenerator.ts` and `src/services/payment/invoiceService.ts` to `'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif`.
   - **Cap all `font-weight: 800`/`900` rules to `700`** in `src/utils/pdfGenerator.ts` (29 CSS rules + SVG line 854) and `src/services/payment/invoiceService.ts` (lines 67 & 80) so standalone HTML/print/`html2canvas` exports never synthesize faux-bold weights (especially harmful for Devanagari).
   - Keep `Kalam` strictly scoped to AI handwritten notes (`NotesView.tsx`) and `Fraunces` + `Noto Serif Devanagari` reserved for article headings as documented in `DESIGN.md`.
4. **English & Hinglish UI language consistency**:
   - Audit student UI chrome (Splash, Login, Onboarding, tabs, buttons, empty states, modals, toasts, navigation) so copy is clean, natural **English / Hinglish** (consistent casing, concise labels, no jarring formal pure-Hindi UI text mixed randomly into English chrome).
   - Keep stored exam/question content and legal page body text intact unless clearly broken UI labels.
5. **Unified `@theme` palette across Boot, Native Chrome, Auth & Student App** (no split palette):
   - Regenerate splash assets via `scripts/generate_splash_assets.py` (syncing `SPLASH_CSS` in `index.html`, `REACT_SPLASH_CSS` in `src/index.css`, and `public/apple-touch-startup-*.png`) onto `#0F0B1F` / `#191233` / `#6D28D9` / `#B497FF` / `#A39BC7`.
   - Update `index.html` (`theme-color` & noscript), `src/components/ui/LoadingScreen.tsx`, `src/utils/statusBarSync.ts`, `public/auth-callback.html`, Android native resources (`MainActivity.java`, `SystemBarsPlugin.java`, `android/app/src/main/res/values/colors.xml`, `styles.xml`), `DESIGN.md` prose lines (174, 190, 192), and the 3 pinned color assertions (`tests/startup-performance-guards.test.ts`, `tests/webapp-improvements.test.tsx`, `tests/battle-ui-redesign.test.tsx`).
   - Fully migrate `src/components/LoginPage.tsx` from Navy/Royal Blue/Gold (`#0B1F5B`, `#155EEF`, `#CBD5E1`, `#334155`, `#FFB800`) to Royal Purple + `ink-*` / `--disha-*` tokens across Light, Charcoal Dark, and AMOLED Black themes.
   - Polish `src/components/OnboardingDialog.tsx` layout, typography, spacing, focus states, and touch targets.
   - Align `src/index.css` buttons/gradients/tokens (`.disha-btn-primary`, `.disha-btn-secondary`, `.disha-vip-gradient`, `.disha-vip-active-gradient`) to CSS variables and documented tokens.
   - Align `src/services/payment/invoiceService.ts` purple/emerald colors (`#6D28D9`, `#059669`, `#047857`) and radii onto documented tokens.
6. **Standardized radius vocabulary** (`rounded-xl` `12px`, `rounded-2xl` `16px`, `rounded-[20px]` `20px`, `rounded-full`) across user-facing CSS and components.
7. **Full live rendered-page audit & fixes** across Splash, Login, Onboarding, the 5 legal pages, **and authenticated student routes** (`Home`, `Topics`, `PYQ Vault`, `Live Tests`, `Test Series`, `Wrong`, `Analytics`, `Profile`, `Pricing`, `Notifications`, plus reachable modals) at Mobile (`390×844`) and Desktop (`1280×800`) in **Light, Charcoal Dark, and AMOLED Black** modes:
   - Because Guest Mode is disabled in `src/App.tsx`, run the authenticated live audit using the **user-provided test account passed only via ephemeral runtime environment variables** (never saved to files, code, logs, specs, or git commits), strictly **read-only** (navigation, screenshots, `impeccable detect` — no destructive edits to account data).
   - Fix any real rendered findings: low contrast (< 4.5:1), tiny text (< 12px), clipped Devanagari matras, horizontal overflow, missing `44px` touch targets, awkward spacing/hierarchy.
8. **Green verification gates**: `pnpm run lint`, `pnpm run build`, `pnpm exec vitest run` (updated palette assertions + all design/UI/PDF tests passing).

## Non-Goals

- **Admin Panel is strictly out of scope:** Do **not** modify `src/components/admin/*`, `src/styles/admin-alabaster.css`, `AdminTab.tsx`, `AddQuestionsModal.tsx`, `AIImportModal.tsx`, `ApiSettingsModal.tsx`, or `Manage*` modals.
- **No brand overhaul:** Keep Royal Purple + self-hosted IBM Plex superfamily and core navigation architecture.
- **No backend/API/Supabase/Cloudflare/data-schema changes** and no destructive writes to the test account.
- **No redesign of `NotesView.tsx`'s intentional handwritten notebook aesthetic** (`Kalam` font + `#8B1E3F` accent callouts/paper styling): only clean up genuine off-ramp UI chrome sizes/tokens around it.
- **Do not store credentials anywhere:** Never write the test account email or password into any source file, `.env`, test file, script, log, or commit.
- **Do not modify `code-lock.manifest.json`** unless the user explicitly requests re-sealing afterward (pre-existing drift exists across most groups).

## Anti-Goals

- Do **not** introduce `transition-all`, decorative glows, neon shadows, nested bordered cards, or buttons nested inside clickable containers.
- Do **not** re-introduce Google Fonts CDN requests anywhere in user-facing shells or exported PDF templates.
- Do **not** drop user-facing text below `12px`, add `font-black`/`font-extrabold`, or use `font-mono` in student UI.
- Do **not** leave stale `#130E26`/`#7045D8`/`#0B1F5B`/`#155EEF` split-palette colors on boot/splash/login surfaces.
- Do **not** blindly bulk-replace font sizes without preserving visual hierarchy and Devanagari legibility.

## Constraints

- **Framework & Styling:** React 19 + Tailwind CSS v4 (`@theme` in `src/index.css`) + Vite 8 + Capacitor 8 Android WebView.
- **Language:** English & Hinglish for UI chrome; Devanagari-safe metrics (`leading-relaxed` / `1.625`) wherever Hindi exam questions or Hinglish strings appear.
- **Three Theme Modes:** Daylight Lavender Light (`:root`), Charcoal Ink Dark (`:root.dark`), and AMOLED Black (`:root.dark.amoled-black`).
- **200% Font Scaling & Android 10 Compatibility:** No clipped labels or fixed heights that break at 200% font scale (`tests/android10-and-200pct-font.test.tsx`).
- **PDF Export Standalone Context:** `pdfGenerator.ts` and `invoiceService.ts` emit standalone HTML where relative `/fonts/...` URLs may not resolve outside the app origin; reference `'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif` without hitting `fonts.googleapis.com`, and cap all weights at `700`.
- **Splash Generator Authority:** `scripts/generate_splash_assets.py` owns `SPLASH_CSS` in `index.html`, `REACT_SPLASH_CSS` in `src/index.css`, and `public/apple-touch-startup-*.png`; edit the generator and run it rather than hand-patching generated blocks.
- **Baseline Data Constants:** `#8B1E3F` occurrences in `src/utils/questionsStorage.ts` and `src/utils/supabaseSyncService.ts` are likely persisted/default category colors; inspect before changing and do not break stored data contracts.
- **Stale Test Note:** `tests/login-native-fallback.test.tsx:628` references a removed "Continue as Guest" button — check it during verification and report clearly if it is a pre-existing failure (do not re-enable Guest Mode).

## Approaches Considered

1. **Option 1 (Selected) — Unify Existing Royal Purple + IBM Plex System (incl. Splash/Native/Login/Onboarding) + Live Authenticated Visual Audit**
   - Keep `DESIGN.md`'s Royal Purple + IBM Plex identity and three calibrated themes, while closing the split-palette gap across splash generator, Android chrome, `LoginPage`, `OnboardingDialog`, `pdfGenerator`, `invoiceService`, and all student screens.
   - Audit every reachable screen (including authenticated routes via ephemeral runtime-only test credentials) on Mobile & Desktop across Light, Dark, and AMOLED.
   - *Trade-off:* Coordinated edits across splash generator, Android resources, and 3 palette-pinned tests, in exchange for zero visual seams from boot through daily study.
2. **Option 2 — Brand-New Visual Redesign (New Palette & Typography)**
   - Replace colors, fonts, and layout across the app.
   - *Trade-off:* Much higher regression risk and unnecessary churn against existing tests and brand system.
3. **Option 3 — Static Code Cleanup Only (No Live Browser Audit)**
   - Only fix the 196 static `impeccable` findings.
   - *Trade-off:* Misses runtime contrast, overflow, spacing, and Devanagari rendering bugs.

**Why Option 1:** Matches the user's explicit request for a complete user-app polish (explicitly including Login, Splash, and Onboarding, English/Hinglish copy, and live verification with their test account) while keeping low risk and high consistency.

## Detailed Design

### Phase 1: Foundation, Splash & Native Boot Alignment
- **`DESIGN.md`:** Document the canonical user-facing type ramp (explicitly including `14px`/`0.875rem` body/control and `17px+` question text), and update legacy hex references in Elevation & Components prose (lines 174, 190, 192) to match `@theme` (`#6D28D9`, `#4C1D95`, `#0F0B1F`, `#191233`, `#3A2E6E`, `#DDD6EE`, `#0B0912`).
- **`scripts/generate_splash_assets.py`:** Update splash palette constants to `#0F0B1F` / `#191233` / `#6D28D9` / `#B497FF` / `#A39BC7` (and refresh splash copy to crisp English/Hinglish if needed), then run the generator to regenerate `SPLASH_CSS` in `index.html`, `REACT_SPLASH_CSS` in `src/index.css`, and `public/apple-touch-startup-*.png` (if Python Pillow is installed; install only if absent or note cleanly).
- **`src/components/ui/LoadingScreen.tsx`, `index.html`, `public/auth-callback.html`, `src/utils/statusBarSync.ts`:** Align theme-color, splash background, text, spinner/bar, and light-mode status bar colors (`#F4F2FA` / `#0F0B1F` / `#000000`).
- **Android Native Resources:** Update `MainActivity.java`, `SystemBarsPlugin.java`, `android/app/src/main/res/values/colors.xml`, and `styles.xml` to match `#0F0B1F` / `#6D28D9` / `#F4F2FA`.
- **Test Assertions:** Update the 3 pinned color assertions (`tests/startup-performance-guards.test.ts`, `tests/webapp-improvements.test.tsx`, `tests/battle-ui-redesign.test.tsx`) to the unified `@theme` hexes.
- **`src/index.css`:** Replace hardcoded `#0F172A` / `#E2E8F0` on `.disha-btn-secondary` with `var(--disha-text-primary)` / `var(--disha-border-subtle)`, align `.disha-btn-primary` / gradients / radii (`0.875rem` → `12px` or documented token) onto `@theme` tokens, and preserve print-only `.ai-notes-print-sheet` styling.

### Phase 2: Login, Onboarding & Export Surfaces
- **`src/components/LoginPage.tsx`:** Complete Royal Purple + `ink-*` / `--disha-*` polish across backdrop gradients, dot grid, close button, brand header, form inputs, primary/Google CTAs, dividers, error/success states, and Light/Dark/AMOLED parity. Ensure crisp English/Hinglish copy, `>= 44px` touch targets, `>= 12px` floor, and clean vertical rhythm. Keep all auth logic and handlers untouched.
- **`src/components/OnboardingDialog.tsx`:** Polish card hierarchy, typography, spacing, step indicators, English/Hinglish microcopy, `>= 44px` buttons, keyboard focus rings, and Light/Dark/AMOLED contrast.
- **`src/utils/pdfGenerator.ts`:** Remove `fonts.googleapis.com` / `fonts.gstatic.com` `<link>` tags, switch to `'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif`, cap all `font-weight: 800`/`900` (29 CSS rules + SVG line 854) to `700`, and align radii to standard steps without breaking pagination/layout tests (`pdfBookLayout.test.ts`, `pdfExportFixes.test.ts`).
- **`src/services/payment/invoiceService.ts`:** Switch font stack to `'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, sans-serif`, cap `font-weight: 800` (lines 67 & 80) to `700`, replace `#7045D8` and off-palette greens (`#dcfce7`/`#15803d`/`#16a34a`) with documented tokens (`#6D28D9`, `#059669`, `#047857`, accessible tint), and align `6px` radius.
- **Data color check:** Inspect `#8B1E3F` in `src/utils/questionsStorage.ts` and `src/utils/supabaseSyncService.ts`; preserve persisted data contracts.

### Phase 3: Student UI Components, Modals & English/Hinglish Copy Sweep
Normalize ad-hoc font sizes, radii, residual off-palette hexes, and non-English/overly-formal pure-Hindi UI chrome across:
- **Core tabs & shell:** `App.tsx`, `HomeTab.tsx`, `TopicsTab.tsx`, `PYQVaultTab.tsx`, `LiveTestsTab.tsx`, `WrongTab.tsx`, `AnalyticsTab.tsx`, `ProfileTab.tsx`, `TestSeriesPage.tsx`, `StudentNavigationDrawer.tsx`, `BottomNav.tsx`, `AppLogo.tsx`, `BannerSlides.tsx`, `CoachingHierarchySection.tsx`.
- **Quiz & Exam surfaces:** `MCQSessionModal.tsx`, `MCQQuestionBlocks.tsx`, `ParsedQuestion.tsx`, `FullExamModal.tsx`, `TestResultView.tsx` (strictly keeping `17px+` / `leading-relaxed` on question stems).
- **AI & Video Notes:** `DishaAITutorModal.tsx`, `AIMessageRenderer.tsx`, `GfmMarkdown.tsx`, `AIVideoNotesTab.tsx`, `PracticeView.tsx`, and outer chrome of `NotesView.tsx` (preserving `Kalam` handwriting and intentional notebook callouts).
- **Modals & Feedback:** `GuestLoginPromptModal.tsx`, `AppUpdateModal.tsx`, `DirectNotificationAlertModal.tsx`, `ToastNotification.tsx`, `MotionConfettiCelebration.tsx` (keeping confetti particle shapes visually intact; ignore only if genuinely geometric particles).

### Phase 4: Live Rendered-Page Audit & Polish
- Start local Vite dev server (`pnpm run dev`).
- Run a local read-only Playwright + `impeccable detect` audit script (never committing scripts or screenshots with account data) using the user-provided test account passed strictly via ephemeral env vars at runtime.
- Audit **Splash, Login, Onboarding, 5 Legal pages**, and **authenticated student routes** (`Home`, `Topics`, `PYQ Vault`, `Live Tests`, `Test Series`, `Wrong`, `Analytics`, `Profile`, `Pricing`, `Notifications`, plus reachable modals/sheets) at **Mobile (`390×844`)** and **Desktop (`1280×800`)** in **Light, Charcoal Dark, and AMOLED Black**.
- Fix any real rendered findings: low contrast (< 4.5:1), tiny text (< 12px), clipped Devanagari matras, horizontal overflow, `< 44px` touch targets, broken alignment, cramped spacing, or weak hierarchy.
- Re-run `impeccable detect` (static user-facing + live rendered routes) and confirm before/after delta.

### Phase 5: Verification
- `pnpm exec vitest run` (all design token, splash, login, student UI, PDF, and updated palette-assertion tests; note any pre-existing unrelated failures like stale `login-native-fallback.test.tsx:628`).
- `pnpm run lint` (`tsc --noEmit`).
- `pnpm run build` (`vite build`).
- Summarize before/after `impeccable` finding counts, exact updated screens/files, copy cleanups, and note `code-lock.manifest.json` status without modifying it.

## What's Left to the Builder

- Exact per-line mapping of off-ramp sizes (`13px`/`13.5px`/`14.5px`/`15px`/`19px`) to the nearest canonical step in `DESIGN.md` while preserving hierarchy, Devanagari legibility, and existing test assertions.
- Exact `BattlePodiumView.tsx` `#7045D8` → `#6D28D9` (or `@theme` token) alignment alongside updating `tests/battle-ui-redesign.test.tsx:330`.
- Checking Python Pillow availability for regenerating `public/apple-touch-startup-*.png` via `scripts/generate_splash_assets.py`.
- Exact `.impeccable/config.json` ignore entries (with clear `reason` strings) for genuinely intentional non-UI exceptions (e.g., confetti particle radii, print-only `.ai-notes-print-sheet` rules, notebook callouts in `NotesView.tsx`).
- Deciding which exact student UI strings need English/Hinglish smoothing vs. keeping bilingual exam content intact.

