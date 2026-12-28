# DishaPYQ User App UI, Typography & Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish every user-facing surface of DishaPYQ — Splash screen, Login screen, Onboarding screen, all student tabs, modals, AI/video notes chrome, and PDF/invoice exports — onto one unified Royal Purple + self-hosted `IBM Plex Sans` / `IBM Plex Sans Devanagari` design system with English/Hinglish UI copy and a verified live rendered-page audit.

**Architecture:** Start from the token authority (`DESIGN.md` and `src/index.css`) and boot/splash generator (`scripts/generate_splash_assets.py` + Android native resources), then migrate the two legacy Navy/Blue/Gold screens (`LoginPage.tsx` and `OnboardingDialog.tsx`), fix offline-unsafe Google Fonts and faux-bold weights in exported HTML (`pdfGenerator.ts` and `invoiceService.ts`), sweep the remaining student UI files for off-ramp font sizes/radii and pure-Hindi UI copy, and finish with a read-only Playwright + `impeccable detect` audit on a local dev server across Mobile (`390×844`) and Desktop (`1280×800`) in Light, Charcoal Dark, and AMOLED Black modes.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4 (`@theme`), Vite 8, Capacitor 8 Android, Python 3 + Pillow `13.0.0` (splash PNG generator), Vitest 5, Playwright, `impeccable` engine `v0.1.56` (`/home/antigravity/impeccable/skill/scripts/bin/linux-x64/impeccable`).

**Spec:** [docs/superpowers/specs/2026-12-28-user-app-ui-polish-design.md](../specs/2026-12-28-user-app-ui-polish-design.md)

## Global Constraints

- **User app only:** Do **not** modify `src/components/admin/*`, `src/styles/admin-alabaster.css`, `src/components/AdminTab.tsx`, `AddQuestionsModal.tsx`, `AIImportModal.tsx`, `ApiSettingsModal.tsx`, or `Manage*` modals.
- **Typography floor & weights:** Keep user-facing text `>= 12px` (no `text-[8px]`–`text-[11px]`), no `font-black`/`font-extrabold` (cap weights at `700`, including exported PDF/invoice HTML), and no `font-mono` in student UI.
- **Question readability:** Keep exam question stems at `17px+` with `leading-relaxed` (`1.625`) so Devanagari matras and conjuncts never clip.
- **Self-hosted fonts only:** No `fonts.googleapis.com` or `fonts.gstatic.com` anywhere in `index.html`, `src/utils/pdfGenerator.ts`, or `src/services/payment/invoiceService.ts`. `Kalam` stays scoped to `NotesView.tsx`; `Fraunces` + `Noto Serif Devanagari` remain reserved for article headings.
- **Language:** All student UI chrome, labels, empty states, toasts, and onboarding copy must be clean **English / Hinglish** (do **not** alter database/stored exam questions, answers, explanations, or legal document body prose).
- **Touch targets & motion:** Minimum `44px` (`min-h-[44px]` / `44×44px`) on interactive controls; use `.transition-ui` / explicit properties — never `transition-all`.
- **Three theme modes:** Every updated screen must pass contrast (`>= 4.5:1`) in Light (`:root`), Charcoal Dark (`:root.dark`), and AMOLED Black (`:root.dark.amoled-black`).
- **Unified `@theme` palette:** Primary `#6D28D9`, Deep `#4C1D95`, Light `#B497FF`, Dark Canvas `#0F0B1F`, Dark Surface `#191233`, Dark Subtle `#241B47`, Dark Border `#3A2E6E`, Light Canvas `#F4F2FA`, Light Border `#DDD6EE`, Muted Dark Text `#A39BC7`.
- **No secrets anywhere:** Never write the user's test email or password into any source file, `.env`, script, log, test, spec, or git commit. Pass credentials strictly via ephemeral shell env vars during Task 6 runtime only.
- **Do not touch `code-lock.manifest.json`.**

## Review Focus

1. **Legacy Navy/Blue/Gold hex leaks missed by `impeccable detect`:** Tailwind arbitrary classes (`bg-[#0B1F5B]`, `text-[#155EEF]`, `bg-[#FFB800]`) in `LoginPage.tsx` (41 matches) and `OnboardingDialog.tsx` (80 matches) are not caught by `impeccable detect`; Task 1 adds a regression guard to `tests/ui-design-tokens.test.ts` that fails if any remain in user-facing `src/`.
2. **Standalone PDF & invoice HTML faux-bold rendering:** Without `src/index.css`'s weight remapping, `font-weight: 800`/`900` inside `pdfGenerator.ts` (30 declarations) and `invoiceService.ts` (2 declarations) triggers synthesized faux-bold Devanagari; Task 1 adds a guard and Task 4 caps all of them to `700`.
3. **Splash generator drift:** Hand-editing `SPLASH_CSS` in `index.html` or `REACT_SPLASH_CSS` in `src/index.css` drifts from `scripts/generate_splash_assets.py` and iOS PNG assets; Task 2 edits the generator and regenerates all outputs cleanly.
4. **Heavy formal Hindi UI copy slipping into Onboarding, Auth, or Student chrome:** Task 3 rewrites `OnboardingDialog.tsx`'s 4 pure-Hindi descriptions to crisp English/Hinglish and adds a test assertion, and Task 5 checks top Devanagari-heavy student UI files (`AIVideoNotesTab.tsx`, `PremiumUpgradeModal.tsx`, `DishaAITutorModal.tsx`, `GuestLoginPromptModal.tsx`, `DirectNotificationAlertModal.tsx`, `HomeTab.tsx`, etc.) for pure-Hindi UI labels vs. intentional bilingual content.
5. **Runtime contrast, horizontal overflow, and Devanagari clipping at `390×844` in Dark/AMOLED:** Static scans cannot measure rendered contrast or viewport overflow; Task 6 runs a real headless Playwright + `impeccable detect` pass on the live Vite dev server across Mobile & Desktop in all three theme modes and fixes real defects.

---

## File Structure Map

- **Design Tokens & Guards:** `DESIGN.md`, `src/index.css`, `tests/ui-design-tokens.test.ts`, `.impeccable/config.json`
- **Splash, Boot & Native Chrome:** `scripts/generate_splash_assets.py`, `index.html`, `public/apple-touch-startup-*.png`, `public/auth-callback.html`, `src/components/ui/LoadingScreen.tsx`, `src/utils/statusBarSync.ts`, `src/components/battle/BattlePodiumView.tsx`, `android/app/src/main/java/com/rajexam/prep/MainActivity.java`, `android/app/src/main/java/com/rajexam/prep/SystemBarsPlugin.java`, `android/app/src/main/res/values/colors.xml`, `android/app/src/main/res/values/styles.xml`, `tests/startup-performance-guards.test.ts`, `tests/webapp-improvements.test.tsx`, `tests/battle-ui-redesign.test.tsx`
- **Auth & Onboarding:** `src/components/LoginPage.tsx`, `src/components/OnboardingDialog.tsx`
- **Exports:** `src/utils/pdfGenerator.ts`, `src/services/payment/invoiceService.ts`
- **Student UI Components & Modals:** `src/App.tsx`, `src/components/HomeTab.tsx`, `TopicsTab.tsx`, `PYQVaultTab.tsx`, `LiveTestsTab.tsx`, `WrongTab.tsx`, `AnalyticsTab.tsx`, `ProfileTab.tsx`, `TestSeriesPage.tsx`, `StudentNavigationDrawer.tsx`, `BottomNav.tsx`, `AppLogo.tsx`, `BannerSlides.tsx`, `CoachingHierarchySection.tsx`, `MCQSessionModal.tsx`, `MCQQuestionBlocks.tsx`, `ParsedQuestion.tsx`, `FullExamModal.tsx`, `TestResultView.tsx`, `DishaAITutorModal.tsx`, `AIMessageRenderer.tsx`, `GfmMarkdown.tsx`, `GuestLoginPromptModal.tsx`, `AppUpdateModal.tsx`, `notifications/DirectNotificationAlertModal.tsx`, `ToastNotification.tsx`, `MotionConfettiCelebration.tsx`, `payment/PremiumUpgradeModal.tsx`, `src/features/aiVideoNotes/components/AIVideoNotesTab.tsx`, `PracticeView.tsx`, `NotesView.tsx` (outer chrome only)

---

### Task 1: Design System Foundation & Extended Token Guards

**Files:**
- Modify: `tests/ui-design-tokens.test.ts`
- Modify: `DESIGN.md`
- Modify: `src/index.css` (lines 442–560; keep `REACT_SPLASH_CSS` regeneration for Task 2 and preserve `@media print` `.ai-notes-print-sheet`)

**Interfaces:**
- Consumes: `@theme` tokens defined in `src/index.css:6-65`
- Produces: Canonical `DESIGN.md` type ramp (explicitly documenting `12px`/`13px`/`14px`/`15px`/`16px`/`17px`/`18px`/`20px`/`24px` or Tailwind standard steps), CSS variable-backed `.disha-btn-secondary` & `.disha-btn-primary`, and regression tests enforcing zero legacy Navy/Blue/Gold hexes, zero Google Fonts in exports, and zero `800`/`900` weights in exports.

- [ ] **Step 1: Add failing regression tests in `tests/ui-design-tokens.test.ts`**

Add 3 focused tests inside `describe("UI design tokens (Phase 2)", ...)`:
- `"keeps legacy Navy/Blue/Gold palette out of user-facing UI"` — asserts no user-facing file matches `/#(?:0B1F5B|155EEF|EEF3FF|E5ECFA|F4F7FC|1E2E5C|152246|FFB800)\b/i`.
- `"keeps Google Fonts out of PDF and invoice exports"` — asserts `src/utils/pdfGenerator.ts` and `src/services/payment/invoiceService.ts` do not contain `fonts.googleapis.com` or `fonts.gstatic.com`, and both reference `IBM Plex Sans`.
- `"caps font weights at 700 in PDF and invoice exports"` — asserts neither file matches `/font-weight["']?\s*[:=]\s*["']?(?:800|900)\b/i`.

- [ ] **Step 2: Run the new tests to verify they fail**

Run: `pnpm exec vitest run tests/ui-design-tokens.test.ts`
Expected: FAIL on the 3 new tests (`LoginPage.tsx` & `OnboardingDialog.tsx`, `pdfGenerator.ts`, `invoiceService.ts`).

- [ ] **Step 3: Update `DESIGN.md` and `src/index.css`**

- In `DESIGN.md`:
  - Update `colors` and `typography` frontmatter + prose lines (174, 190, 192) to replace stale `#7045d8`/`#5b32bf`/`#130e26`/`#31275e`/`#e2e8f0`/`#171720` references with `#6d28d9`/`#4c1d95`/`#0f0b1f`/`#191233`/`#3a2e6e`/`#ddd6ee`/`#0b0912`, and document the canonical user-facing type ramp (`12px` / `0.75rem`, `14px` / `0.875rem`, `16px` / `1rem`, `17px` / `1.0625rem` question stems, `18px` / `1.125rem`, `20px` / `1.25rem`, `24px` / `1.5rem`) plus gradient depth stops (`#5b21b6`, `#7c3aed`, `#3730a3`, `#0d9488`) if retained in CSS gradients.
- In `src/index.css`:
  - Replace hardcoded `#0F172A` / `#E2E8F0` on `.disha-btn-secondary` with `var(--disha-text-primary)` / `var(--disha-border-subtle)` and `background-color: var(--disha-bg-surface)`.
  - Align `.disha-btn-primary` / `.disha-btn-secondary` `border-radius` from `0.875rem` to `0.75rem` (`12px`, matching `DESIGN.md` `rounded.md`).
  - Keep `.ai-notes-print-sheet` `@media print` rules intact.

- [ ] **Step 4: Run `tests/ui-design-tokens.test.ts` to check baseline**

Run: `pnpm exec vitest run tests/ui-design-tokens.test.ts`
Expected: Original 7 tests PASS; the 3 new tests still FAIL (they will turn green after Tasks 3 and 4).

- [ ] **Step 5: Commit foundation changes**

```bash
git add DESIGN.md src/index.css tests/ui-design-tokens.test.ts
git commit -m "chore(ui): align DESIGN.md and base button tokens, add legacy palette/export guards"
```

---

### Task 2: Unified Splash Screen, Boot Theme & Native Android Chrome

**Files:**
- Modify: `scripts/generate_splash_assets.py`
- Regenerate via script: `index.html`, `src/index.css` (`REACT_SPLASH_CSS`), `public/apple-touch-startup-*.png`
- Modify: `index.html` (lines 14–15 `theme-color`, line 24 comment, line 263 `html.dark`, line 359 noscript `#7045d8` → `#6D28D9`)
- Modify: `src/components/ui/LoadingScreen.tsx`
- Modify: `src/utils/statusBarSync.ts`
- Modify: `public/auth-callback.html`
- Modify: `src/components/battle/BattlePodiumView.tsx`
- Modify: `android/app/src/main/java/com/rajexam/prep/MainActivity.java`
- Modify: `android/app/src/main/java/com/rajexam/prep/SystemBarsPlugin.java`
- Modify: `android/app/src/main/res/values/colors.xml`
- Modify: `android/app/src/main/res/values/styles.xml`
- Modify: `tests/startup-performance-guards.test.ts`
- Modify: `tests/webapp-improvements.test.tsx`
- Modify: `tests/battle-ui-redesign.test.tsx`

**Interfaces:**
- Consumes: `@theme` hex constants (`#0F0B1F`, `#191233`, `#241B47`, `#3A2E6E`, `#6D28D9`, `#4C1D95`, `#B497FF`, `#A39BC7`, `#F4F2FA`, `#000000`)
- Produces: Zero `#130E26` / `#7045D8` / `#5B32BF` / `#A78BFA` / `#241D48` / `#31275E` boot/native colors across web, PWA, splash PNGs, and Android chrome.

- [ ] **Step 1: Update the 3 pinned palette assertions in tests**

- `tests/startup-performance-guards.test.ts:15`: `'Color.parseColor("#130E26")'` → `'Color.parseColor("#0F0B1F")'`
- `tests/webapp-improvements.test.tsx:214-216`: `"#130E26"` → `"#0F0B1F"` and `"#F8FAFC"` → `"#F4F2FA"` (check exact lines first before editing!)
- `tests/battle-ui-redesign.test.tsx:330`: `"#7045D8"` → `"#6D28D9"`

- [ ] **Step 2: Run those 3 tests to verify they fail**

Run: `pnpm exec vitest run tests/startup-performance-guards.test.ts tests/webapp-improvements.test.tsx tests/battle-ui-redesign.test.tsx`
Expected: FAIL on the updated hex assertions.

- [ ] **Step 3: Update `scripts/generate_splash_assets.py` and run it**

Replace splash constants in `scripts/generate_splash_assets.py`:
- `SPLASH_BG = (15, 11, 31)` (`#0F0B1F`)
- track `#241D48` → `#191233`
- bar/accent `#A78BFA` → `#B497FF`
- subtitle `#A39DBE` → `#A39BC7` (crisp English/Hinglish splash subtitle if any non-English text is present)

Run: `python3 scripts/generate_splash_assets.py`
Expected: Updates `SPLASH_CSS` in `index.html`, `REACT_SPLASH_CSS` in `src/index.css`, and regenerates `public/apple-touch-startup-*.png` cleanly (verify with `git status`).

- [ ] **Step 4: Update remaining boot, native Android, auth callback, LoadingScreen, statusBarSync, and BattlePodiumView colors**

Map cleanly across all listed files:
- `#130E26` → `#0F0B1F`
- `#241D48` → `#191233` (or `#241B47` for elevated surfaces in `auth-callback.html`)
- `#31275E` → `#3A2E6E`
- `#7045D8` / `#7045d8` → `#6D28D9`
- `#5B32BF` → `#4C1D95`
- `#A78BFA` → `#B497FF`
- `#F8FAFC` (in `statusBarSync.ts` light mode) → `#F4F2FA`
- Update `index.html:14` light `theme-color` to `#6D28D9` (or `#F4F2FA` if appropriate — keep `#6D28D9` matching previous light brand theme-color), `index.html:15` dark to `#0F0B1F`, `index.html:263` `html.dark` to `#0F0B1F`, `index.html:359` noscript `h1` to `#6D28D9`.

- [ ] **Step 5: Run verification tests**

Run: `pnpm exec vitest run tests/startup-performance-guards.test.ts tests/webapp-improvements.test.tsx tests/battle-ui-redesign.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add scripts/generate_splash_assets.py index.html src/index.css public/ src/components/ui/LoadingScreen.tsx src/utils/statusBarSync.ts src/components/battle/BattlePodiumView.tsx android/app/src/main/ tests/startup-performance-guards.test.ts tests/webapp-improvements.test.tsx tests/battle-ui-redesign.test.tsx
git commit -m "feat(ui): unify splash screen, boot theme, and native Android bars onto @theme palette"
```

---

### Task 3: Login Screen & Onboarding Screen Complete Polish (Royal Purple + English/Hinglish)

**Files:**
- Modify: `src/components/LoginPage.tsx` (41 legacy Navy/Blue/Gold refs + spacing/typography/Light-Dark-AMOLED polish)
- Modify: `src/components/OnboardingDialog.tsx` (80 legacy Navy/Blue/Gold refs + 4 pure-Hindi slide descriptions → crisp English/Hinglish + layout/focus/touch polish)
- Check: `tests/login-native-fallback.test.tsx` (note line 628 stale guest-mode assertion without re-enabling Guest Mode)

**Interfaces:**
- Consumes: `@theme` classes (`disha-purple`, `disha-purple-deep`, `disha-purple-light`, `disha-gold`, `ink-900`, `ink-800`, `ink-700`, `ink-600`, `--disha-*`)
- Produces: Zero legacy Navy/Blue/Gold hexes in `LoginPage.tsx` and `OnboardingDialog.tsx`; clean English/Hinglish onboarding slides.

- [ ] **Step 1: Read remaining sections of `LoginPage.tsx` and `OnboardingDialog.tsx` before editing**

Inspect all lines with `#0B1F5B`/`#155EEF`/`#EEF3FF`/`#E5ECFA`/`#F4F7FC`/`#1E2E5C`/`#152246`/`#FFB800`/`#CBD5E1`/`#334155`/`#60A5FA`/`#93C5FD` and Devanagari copy in both files.

- [ ] **Step 2: Migrate and polish `src/components/LoginPage.tsx`**

- Replace Navy/Royal Blue/Gold radial backdrop gradients & dot grid with subtle Royal Purple / Indigo / `ink` / `--disha-*` tokens (Light: soft lavender tint, Dark: subtle purple glow over `#0F0B1F`, AMOLED: pure black canvas with hairline surface).
- Replace all `#0B1F5B` → `text-[var(--disha-text-primary)]` / `bg-ink-900` / `bg-disha-purple-deep`, `#155EEF` → `disha-purple`, `#FFB800` → `disha-gold`, `#CBD5E1` → `border-[var(--disha-border-subtle)]`, `#334155` → `text-[var(--disha-text-secondary)]`.
- Ensure inputs, close button, Google CTA, email submit CTA, and mode switch links have `min-h-[44px]`, `rounded-xl`/`rounded-2xl`, `focus-visible:ring-2 focus-visible:ring-disha-purple`, `>= 12px` text, and crisp English/Hinglish copy.
- Keep all auth logic, state, and callbacks strictly untouched.

- [ ] **Step 3: Migrate and polish `src/components/OnboardingDialog.tsx`**

- Convert all 80 legacy Navy/Blue/Gold occurrences in the 4 illustrations and dialog shell to DishaPYQ Royal Purple + `ink-*` + `disha-gold`/`disha-emerald` tokens (clean across Light, Dark, and AMOLED).
- Rewrite the 4 pure-Hindi slide descriptions into crisp, friendly **English / Hinglish**:
  - `pyq`: `"RPSC & RSSB exams ke 2010 se Dec 2026 tak ke saare Previous Year Questions ek hi jagah."`
  - `practice`: `"Practice Mode mein apni speed se solve karo, aur Test Mode mein real exam jaisa experience lo."`
  - `mistakes`: `"Galat hue questions auto-save hote hain Mistake Bank mein — re-practice karke weak topics strong banao."`
  - `all-in-one`: `"Coaching Test Series, DISHA PYQ Book Questions, YouTube AI Notes, PDF Download aur Performance Analysis — sab ek app mein."`
- Ensure `Skip`, `Back`, `Next`, `Get Started`, and indicator controls meet `min-h-[44px]`, `focus-visible:ring-2 focus-visible:ring-disha-purple`, and clean vertical spacing on `390×844`.

- [ ] **Step 4: Run token guard & login tests**

Run: `pnpm exec vitest run tests/ui-design-tokens.test.ts`
Expected: `"keeps legacy Navy/Blue/Gold palette out of user-facing UI"` PASSES! (Only the 2 export guards remain until Task 4.) Also verify `rg -c "#0B1F5B|#155EEF|#EEF3FF|#E5ECFA|#F4F7FC|#1E2E5C|#152246|#FFB800" src/components/LoginPage.tsx src/components/OnboardingDialog.tsx` returns 0 matches.

- [ ] **Step 5: Commit**

```bash
git add src/components/LoginPage.tsx src/components/OnboardingDialog.tsx
git commit -m "feat(ui): polish Login and Onboarding screens on Royal Purple palette with Hinglish copy"
```

---

### Task 4: Offline-Safe PDF & Invoice Exports (IBM Plex + 700 Weight Cap)

**Files:**
- Modify: `src/utils/pdfGenerator.ts`
- Modify: `src/services/payment/invoiceService.ts`

**Interfaces:**
- Consumes: `DESIGN.md` font stack (`'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif`), weight cap `700`, palette (`#6D28D9`, `#059669`, `#047857`), standard radii.
- Produces: Zero Google Fonts `<link>` requests and zero `800`/`900` weights in exported HTML; passing `tests/ui-design-tokens.test.ts`, `src/utils/__tests__/pdfBookLayout.test.ts`, and `src/utils/__tests__/pdfExportFixes.test.ts`.

- [ ] **Step 1: Update `src/utils/pdfGenerator.ts`**

- Remove the `fonts.googleapis.com` and `fonts.gstatic.com` `<link>` tags at lines 1288–1290.
- Switch `body` `font-family` (line 1304) to `'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif`.
- Cap all 29 CSS `font-weight: 800`/`900` rules and SVG `font-weight="800"` (line 854) to `700`.
- Align `border-radius` steps (`6px`/`8px`/`10px`/`4px`/`3px`) to clean standard radii (`12px` for cards/boxes, `4px` for print micro-badges only where pagination requires, or document intentional print micro-radii in `.impeccable/config.json`) without shifting A4 pagination.

- [ ] **Step 2: Update `src/services/payment/invoiceService.ts`**

- Switch `font-family` (line 64) to `'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif`.
- Cap `font-weight: 800` (lines 67 & 80) to `700`.
- Replace `#7045D8` (lines 66–67) with `#6D28D9`, replace `#dcfce7`/`#15803d`/`#16a34a` (lines 81, 150) with accessible DishaPYQ emerald tokens (`rgba(5, 150, 105, 0.12)` / `#047857` / `#059669`), and change `border-radius: 6px` (line 75) to `12px`.

- [ ] **Step 3: Run token guards and PDF layout tests**

Run: `pnpm exec vitest run tests/ui-design-tokens.test.ts src/utils/__tests__/pdfBookLayout.test.ts src/utils/__tests__/pdfExportFixes.test.ts`
Expected: ALL tests in all 3 files PASS (including all 10 tests in `tests/ui-design-tokens.test.ts`!).

- [ ] **Step 4: Commit**

```bash
git add src/utils/pdfGenerator.ts src/services/payment/invoiceService.ts
git commit -m "fix(export): switch PDF and invoice exports to IBM Plex with 700 weight cap"
```

---

### Task 5: Student UI Typography, Radius, Color & English/Hinglish Copy Sweep

**Files:**
- Modify (as flagged by `impeccable detect` and copy audit):
  - `src/App.tsx`, `src/components/StudentNavigationDrawer.tsx`, `src/components/HomeTab.tsx`, `src/components/TopicsTab.tsx`, `src/components/LiveTestsTab.tsx`, `src/components/WrongTab.tsx`, `src/components/ProfileTab.tsx`, `src/components/TestSeriesPage.tsx`, `src/components/CoachingHierarchySection.tsx`
  - `src/components/MCQSessionModal.tsx`, `src/components/MCQQuestionBlocks.tsx`, `src/components/ParsedQuestion.tsx`, `src/components/FullExamModal.tsx`, `src/components/TestResultView.tsx`
  - `src/components/DishaAITutorModal.tsx`, `src/components/AIMessageRenderer.tsx`, `src/components/GfmMarkdown.tsx`
  - `src/features/aiVideoNotes/components/AIVideoNotesTab.tsx`, `PracticeView.tsx`, `NotesView.tsx` (outer chrome only — keep `Kalam` + `#8B1E3F` notebook feel intact)
  - `src/components/GuestLoginPromptModal.tsx`, `src/components/AppUpdateModal.tsx`, `src/components/notifications/DirectNotificationAlertModal.tsx`, `src/components/ToastNotification.tsx`, `src/components/payment/PremiumUpgradeModal.tsx`
  - `.impeccable/config.json` (only for genuinely intentional non-UI exceptions: confetti particle radii in `MotionConfettiCelebration.tsx`, print-only `.ai-notes-print-sheet` in `src/index.css`, and `#8B1E3F` persisted category fallback in `questionsStorage.ts`/`supabaseSyncService.ts`)

**Interfaces:**
- Consumes: Canonical `DESIGN.md` type ramp from Task 1 (`text-xs` `12px`, `text-sm` `14px`, `text-base` `16px`, `text-[17px]`+ `leading-relaxed` for question stems, `text-lg` `18px`, `text-xl` `20px`, `text-2xl` `24px`).
- Produces: Clean user-facing `impeccable detect` output (zero unintended warnings/advisories) and natural English/Hinglish student UI chrome.

- [ ] **Step 1: Inspect remaining user-facing `impeccable detect` findings**

Run: `/home/antigravity/impeccable/skill/scripts/bin/linux-x64/impeccable detect --json src/ index.html` (filtered to exclude admin paths) and list exact line numbers per file.

- [ ] **Step 2: Normalize off-ramp font sizes and radii in batches**

Map ad-hoc sizes carefully while preserving hierarchy and Devanagari legibility:
- `13px` / `12.8px` / `13.5px` / `0.87rem` / `0.92rem` → `text-sm` (`14px`) for body/prose/readable labels, or `text-xs` (`12px`) for compact chips/badges
- `13.9px` / `14px` / `14.5px` → `text-sm` (`14px`)
- `15px` / `0.965rem` → `text-base` (`16px`) for primary reading/titles, or `text-sm` (`14px`) for secondary controls
- `17px` / `1.07rem` → **keep** on question stems (`DESIGN.md` requires `17px+` `leading-relaxed`!)
- `19px` / `1.2rem` → `text-lg` (`18px`) or `text-xl` (`20px`)
- `21px` / `22px` / `1.37rem` → `text-xl` (`20px`) or `text-2xl` (`24px`)
- `26px` / `32px` / `34px` / `1.75rem` → standard display steps or documented `DESIGN.md` display sizes
- Non-standard radii (`6px`/`8px`/`10px`/`0.875rem`) → `rounded-xl` (`12px`), `rounded-2xl` (`16px`), or `rounded-full`

- [ ] **Step 3: Smooth pure-Hindi UI chrome to English / Hinglish**

Audit UI labels/buttons/banners/modals (NOT exam question data or stored AI notes content) in `AIVideoNotesTab.tsx`, `PremiumUpgradeModal.tsx`, `DishaAITutorModal.tsx`, `DirectNotificationAlertModal.tsx`, `GuestLoginPromptModal.tsx`, `HomeTab.tsx`, `MCQSessionModal.tsx`, `PlayStoreDownloadModal.tsx`, `PaymentReturnView.tsx`, `CheckoutBridgeView.tsx` — converting any stiff formal Hindi UI strings into clean, natural English / Hinglish without breaking test assertions on strings.

- [ ] **Step 4: Add justified `.impeccable/config.json` ignore entries only for true non-UI exceptions**

Document clear `reason` strings for:
- `MotionConfettiCelebration.tsx` tiny particle `borderRadius` (`2px`/`3px`)
- `src/index.css` `@media print` `.ai-notes-print-sheet` micro-rules (`3pt`, `#8C7355`, `#D6CCC2`)
- `src/utils/questionsStorage.ts` & `src/utils/supabaseSyncService.ts` persisted category fallback color `#8B1E3F`
- Any preserved notebook styling in `NotesView.tsx`

- [ ] **Step 5: Re-run `impeccable detect` (user-facing) and student UI Vitest tests**

Run:
```bash
pnpm exec vitest run tests/ui-design-tokens.test.ts tests/alerts-redesign.test.tsx tests/analysis-report-summary-ui.test.tsx tests/android10-and-200pct-font.test.tsx tests/article-open-redesign.test.ts tests/battle-arena-redesign.test.ts tests/disha-ai-android10-and-ui.test.tsx tests/editorial-redesign.test.tsx tests/exam-paper-analyzer-redesign.test.ts tests/profile-tab-ui.test.tsx tests/subtopics-student-ui.test.tsx tests/ui-ux-modal-skeleton-improvements.test.tsx
```
Expected: ALL pass (and user-facing `impeccable detect` findings drop dramatically from `196` toward `0`).

- [ ] **Step 6: Commit**

```bash
git add .impeccable/config.json src/
git commit -m "refactor(ui): normalize student app type ramp, radii, and English/Hinglish copy"
```

---

### Task 6: Live Rendered-Page Authenticated Audit & Visual Fixes

**Files:**
- Temporary (delete after audit, NEVER commit): `/tmp/disha-live-audit.mjs` and `/tmp/disha-audit-screens/`
- Modify: Any user-facing components where live rendering uncovers contrast, overflow, clipping, spacing, or touch-target defects

**Interfaces:**
- Consumes: Running Vite dev server (`pnpm run dev`) + user-provided test account passed via ephemeral env vars (`AUDIT_EMAIL`, `AUDIT_PASSWORD`) at runtime only
- Produces: Before/after live `impeccable detect` report + visual fixes for every real runtime defect on Mobile (`390×844`) and Desktop (`1280×800`) across Light, Charcoal Dark, and AMOLED Black.

- [ ] **Step 1: Start Vite dev server as daemon**

Run `pnpm run dev -- --port 5173 --strictPort` with `IsDaemon: true`.

- [ ] **Step 2: Run unauthenticated live audit (`Login`, `Splash` check, 5 Legal pages) + authenticated student routes**

Check whether Playwright / Chromium is available (use `/home/antigravity/impeccable/node_modules/playwright` or system Chromium). Write an ephemeral read-only script in `/tmp/disha-live-audit.mjs` that:
1. Captures screenshots + computed metrics (horizontal overflow, text `< 12px`, touch targets `< 44px`, low-contrast warnings, Devanagari clipping) for `LoginPage` and legal pages (`about`, `privacy-policy`, `terms-of-service`, `contact`, `disclaimer`) in Light, Dark, and AMOLED at `390×844` and `1280×800`.
2. Signs in with `process.env.AUDIT_EMAIL` / `process.env.AUDIT_PASSWORD` (read-only navigation — zero destructive actions!) and inspects `Home`, `Topics`, `PYQ Vault`, `Live Tests`, `Test Series`, `Wrong`, `Analytics`, `Profile`, `Pricing`, `Notifications`, and drawer/modals.
3. Also runs `/home/antigravity/impeccable/skill/scripts/bin/linux-x64/impeccable detect http://localhost:5173` (and authenticated routes via saved ephemeral cookies/state inside `/tmp` only if supported).
4. Delete `/tmp/disha-live-audit.mjs` and any `/tmp` auth state immediately when done.

- [ ] **Step 3: Inspect screenshots with `view_file` and fix every real rendered defect**

Look carefully at visual balance, contrast in all 3 modes (Light, Dark, AMOLED), Devanagari line-height/clipping, bottom nav clearance, card spacing, header alignment, button sizing (`>= 44px`), and horizontal overflow at `390×844`. Fix issues cleanly in the relevant student component files.

- [ ] **Step 4: Re-run live audit to confirm fixes and clean up `/tmp` artifacts**

Confirm zero horizontal overflow, clean contrast, clean typography, and remove `/tmp` audit files/auth state. Stop dev server when done.

- [ ] **Step 5: Commit live-audit polish fixes (if any files changed)**

```bash
git add src/
git commit -m "fix(ui): resolve live rendered contrast, overflow, and spacing defects across themes"
```

---

### Task 7: Final Verification & Summary

**Files:**
- None (verification only; inspect `git status` and `git diff --stat`)

- [ ] **Step 1: Run TypeScript type check**

Run: `pnpm run lint`
Expected: Exit `0` (zero errors).

- [ ] **Step 2: Run production Vite build**

Run: `pnpm run build`
Expected: Exit `0`, clean production bundle.

- [ ] **Step 3: Run full Vitest suite**

Run: `pnpm exec vitest run --fileParallelism=false --testTimeout=15000`
Expected: All modified/design/UI/PDF/splash tests PASS; note any pre-existing unrelated failures (such as stale `tests/login-native-fallback.test.tsx:628` expecting the removed guest button).

- [ ] **Step 4: Re-run static `impeccable detect` on user-facing paths and verify boundaries**

- Confirm zero edits under `src/components/admin/`, `src/styles/admin-alabaster.css`, `AdminTab.tsx`, `AddQuestionsModal.tsx`, `AIImportModal.tsx`, `ApiSettingsModal.tsx`, `Manage*`, or `code-lock.manifest.json`.
- Confirm zero occurrences of the test email or password anywhere in `git diff` / repo (`rg`).
- Summarize before/after `impeccable` finding counts (static + live), screens polished, and any noted pre-existing issues (like `code-lock.manifest.json` drift and stale `login-native-fallback.test.tsx:628`).
