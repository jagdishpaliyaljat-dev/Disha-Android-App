---
name: DishaPYQ
description: Calm, structured PYQ and mock-test workspace for Rajasthan and national competitive exams.
colors:
  royal-purple: "#6d28d9"
  royal-purple-hover: "#5b21b6"
  royal-purple-deep: "#4c1d95"
  royal-purple-bright: "#7c3aed"
  lavender-tint: "#b497ff"
  canvas-light: "#ece8f6"
  surface-light: "#ffffff"
  subtle-light: "#e6e0f5"
  border-light: "#cfc6e6"
  text-primary-light: "#110d24"
  text-secondary-light: "#3d365c"
  text-muted-light: "#5b547a"
  ink-canvas: "#0f0b1f"
  ink-surface: "#191233"
  ink-elevated: "#241b47"
  ink-border: "#3a2e6e"
  text-muted-dark: "#a39bc7"
  indigo-accent: "#4f46e5"
  indigo-deep: "#3730a3"
  emerald-reward: "#059669"
  emerald-deep: "#047857"
  teal-accent: "#0d9488"
  amber-vip: "#f59e0b"
  amber-deep: "#b45309"
  crimson-alert: "#e11d48"
  crimson-deep: "#be123c"
  sky-info: "#0284c7"
typography:
  display-lg:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.2
  display:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.375
  title:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.25
  question:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.625
  body-lg:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
  numeric:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Devanagari, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
rounded:
  md: "12px"
  lg: "16px"
  card: "20px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  button-primary:
    backgroundColor: "{colors.royal-purple}"
    textColor: "{colors.surface-light}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.royal-purple-deep}"
  button-secondary:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.text-primary-light}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "44px"
  card-surface:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.text-primary-light}"
    rounded: "{rounded.card}"
    padding: "14px"
  card-inset:
    backgroundColor: "{colors.subtle-light}"
    textColor: "{colors.text-secondary-light}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  badge-vip:
    backgroundColor: "{colors.amber-vip}"
    textColor: "{colors.text-primary-light}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  badge-free:
    backgroundColor: "{colors.emerald-reward}"
    textColor: "{colors.text-primary-light}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  nav-item-active:
    backgroundColor: "{colors.royal-purple}"
    textColor: "{colors.royal-purple-deep}"
    rounded: "{rounded.md}"
---

# Design System: DishaPYQ

## Overview
**Creative North Star: "The Focused Study Desk"**

DishaPYQ is a high-trust, mobile-first preparation workspace built for aspirants taking Rajasthan and national competitive exams. Every screen should feel like a well-organized study desk: quiet, legible under long reading sessions, and free of decorative noise. Surfaces stay flat with crisp hairline borders and gentle tonal layering so question text, official PYQ entry points, and accuracy metrics always command attention first.

The system adapts cleanly across two calibrated lighting modes—Crisp Light and Charcoal Ink Dark—while keeping interactive rhythm fast and predictable on budget Android devices. Decorative glows, unrequested gradients, and nested bordered boxes are explicitly rejected in favor of clear hierarchy, tabular numerals, and generous thumb targets.

**Key Characteristics:**
- **60/30/10 Visual Budget:** 60% calm neutral canvas and card surfaces, 30% Royal Purple institutional brand actions, and 10% Emerald/Amber semantic rewards and status.
- **Flat Hairline Layering:** Depth comes from crisp 1px borders and subtle tonal inset panels rather than heavy drop shadows.
- **Mobile-First Ergonomics:** Every interactive button and link enforces a minimum 44px touch target with compositor-only transitions (`150ms` cubic-bezier).
- **Bilingual Clarity:** One superfamily — `IBM Plex Sans` (Latin) + `IBM Plex Sans Devanagari` (Hindi) — so mixed Hinglish headings share weights and x-height; scores and timers use the same Plex with `tabular-nums`.

## Colors
The palette pairs calm, low-fatigue reading canvases with a disciplined Royal Purple brand anchor and high-contrast semantic accents.

### Primary
- **Royal Purple** (`#6d28d9`): Primary CTAs, active navigation highlights, and featured hero banner surfaces (6.9:1 contrast with white text).
- **Royal Purple Deep** (`#4c1d95`): Hover states for primary buttons, high-contrast badge fills (`PYQ`), and active text on light tints (10.6:1 contrast with white text).
- **Lavender Tint** (`#b497ff`): Dark-mode active icons, links, and secondary highlights on Charcoal Ink surfaces.

### Secondary & Category Accents
- **Indigo** (`#4f46e5`): Custom Test, test series highlights, and paired hero gradient end-stop.
- **Emerald Reward** (`#059669`): Correct answer counts, `FREE` badges, Mistake Bank/Revision, and positive mastery states (paired with `#047857` / `#34d399` text for WCAG AA).
- **Amber VIP** (`#f59e0b` / `#d97706`): `VIP` access pills, `From ₹1` indicators, Paper Scanner, and Daily Current Affairs accents.
- **Rose / Crimson** (`#e11d48`): Urgent broadcast banners, `LIVE` status dots, AI Diagnosis Radar, Video Notes AI, and wrong-answer feedback.
- **Sky Info** (`#0284c7`): Secondary subject/topic accents and informational indicators.

### Neutral (Tinted for Crisp Separation)
- **Canvas & Surface (Light):** Crisp Pearl-Lavender Canvas (`#ece8f6`), Pure Surface (`#ffffff`), Subtle Tinted Inset (`#e6e0f5`), Crisp Hairline Border (`#cfc6e6`), Primary Ink (`#110d24`), Secondary Ink (`#3d365c`), Muted Ink (`#5b547a`).
- **Canvas & Surface (Charcoal Dark):** Deep Ink Canvas (`#0f0b1f`), Ink Surface (`#191233`), Elevated Ink (`#241b47`), Crisp Ink Border (`#3a2e6e`).

**The 60/30/10 Authority Rule.** Keep 60% of every screen on crisp tinted neutral canvas/surface tokens, 30% on rich Royal Purple brand anchors and tasteful hero/CTA gradients, and reserve Indigo, Emerald, Amber, Rose, and Sky for category icon containers, status pills, mastery feedback, and VIP gating.

**The Contrast-Safe Badge Rule.** White text on small pill badges (`PYQ`, `Live Arena`) must use Royal Purple Deep (`#4c1d95`) or darkened ink scrims (`rgba(15, 11, 31, 0.50)`) rather than light lavender gradients, ensuring >= 4.5:1 contrast.

## Typography
**Display / Body / Numeric Fonts:** `IBM Plex Sans` handles UI structure and Latin copy while `IBM Plex Sans Devanagari` renders Hindi headings and exam questions — one matched superfamily (same weights, harmonised proportions), self-hosted as subset woff2 in `public/fonts/` with `@font-face` in `src/styles/fonts.css`. Browsers download only the subsets/weights actually rendered (unicode-range), so the Kalam handwriting faces load only when AI handwritten notes open. Scores, counts, and timers use Plex `tabular-nums` — no separate mono family in user UI (admin keeps a `ui-monospace` fallback stack).

### Hierarchy
- **Headline (`h1`)** (`700`, `1rem` mobile / `1.5rem` desktop, `1.375` line-height, balanced wrap): Primary page title above the hero band.
- **Section Title (`h2`)** (`600`, `1rem–1.125rem`, `1.25` line-height): Card headers and section headings (`Preparation Overview`, `Smart Practice & Exam Tools`).
- **Card Title (`h3`)** (`600`, `1rem`, `1.25` line-height): Action card titles inside `HomeActionCard`.
- **Body & Description (`p`)** (`400–500`, `0.75rem–0.875rem`, `1.375–1.6` line-height, `pretty` wrap): Card descriptions, guest guidance, and legal/help copy; body copy never drops below `12px`.
- **Label & Badge** (`600`, `0.75rem`, `1.25` line-height): Micro-tags (`Live`, `2013–2025`, `VIP`, `FREE`) and navigation labels.
- **Numeric Metric** (`600`, `1rem–1.125rem`, IBM Plex with `tabular-nums`): Attempted counts, accuracy percentages, and pricing figures.

**Phase 0 discipline (2026-12-17, enforced by `tests/ui-design-tokens.test.ts`):** User-facing surfaces keep a **12px floor** — `text-[8px]`–`text-[11px]` are banned outside owner-internal admin tools. Use standard Tailwind scale utilities (`text-xs`, `text-sm`, `text-base`, `text-lg`) and semantic `text-question` (`1.0625rem` / `1.625` in `@theme`) instead of raw `text-[12px]`–`text-[18px]` pixel literals. The **800 faces are banned in user UI** (`font-black`/`font-extrabold` → `font-semibold`, or `font-bold` for display sizes ≥18px). Avoid AI-slop `uppercase tracking-widest` eyebrows on form labels, buttons, and Devanagari text; avoid `tracking-tighter` and `leading-none` on multi-line/bilingual labels so Devanagari matras never clip. Question text (the most-read text in the app) renders at **17px+ with `leading-relaxed` (1.625)** — `ParsedQuestion` defaults to `font-semibold`, and every question surface (practice, full exam, PYQ vault, results) passes a relaxed-leading size class. Admin tools (`src/components/admin/**`, import/manage modals) are exempt until a later pass.

**Phase 1 family swap (2026-12-17):** The global families are now the self-hosted IBM Plex superfamily above — no Google Fonts requests anywhere in the shell (works offline in the APK; only `plex-sans-devanagari-devanagari-600` and `plex-sans-latin-600` are preloaded). Loaded weights cap at 700, and `--font-weight-extrabold`/`--font-weight-black` map onto the real 700 face so browsers never synthesise a fake heavier weight; the `AppLogo` wordmark is `font-bold` like any other display text. `font-mono` is banned in user UI (Plex `tabular-nums` covers scores/timers); Kalam remains only for AI handwritten notes, downloaded on first use.

### Article Display Typography (Reserved)
- **Stack:** `'Fraunces', 'Noto Serif Devanagari', Georgia, serif` — Latin runs render in Fraunces, Devanagari runs fall through to Noto Serif Devanagari, so mixed Hinglish headings stay visually unified.
- **Usage:** Article-open headings only (`H1` clamp `27–38px` / `1.3`, body `H2` `20–22px` / `1.35`). Body text, tables, and all app UI stay IBM Plex Sans + IBM Plex Sans Devanagari.
- **Loading:** Route-scoped async stylesheet injected when an article opens (`display=swap`); app pages never download these families. Do not add them to the global font preload.
- **Rejected:** Rozha One (single 400 display weight — hairlines fail at H2 sizes on budget screens) and Tiro Devanagari Hindi (400 only).

## Layout
- **Container & Gutters:** Content sits inside a centered `1152px` (`max-w-6xl`) container with `12px` horizontal padding on mobile, `24px` at `sm` (`640px`), and `32px` at `lg` (`1024px`).
- **Mobile-First Vertical Rhythm:** Mobile uses `10px` (`space-y-2.5`) vertical gaps and compact `12px` card padding so the header (`64px`), H1, Hero Banner (`188px`), Preparation Overview, and Row 1 of the Core 4-Card Grid fit cleanly into the initial mobile viewport.
- **Responsive Grids:**
  - Top Summary + Core Practice Matrix: `1` column on mobile, `12`-column split on `lg` (`5` cols Summary + `7` cols `2×2` Action Grid).
  - Smart Practice & Exam Tools: `1` column list rows on mobile (`min-h-[56px]`), auto-fit grid (`minmax(200px, 1fr)`) on `sm+`.
- **Single `<main>` Landmark:** `App.tsx` owns the single `<main>` landmark and bottom navigation clearance (`pb-28 md:pb-10`); tab views render inside `<div>` containers without stacking extra bottom padding.

## Elevation & Depth
Surfaces are **flat with hairline borders and subtle tonal layering** rather than shadow-driven. Cards sit directly on the canvas with `1px` borders (`#cfc6e6` light, `#3a2e6e` dark) and use soft tonal inset fills (`#e6e0f5` light, `#241b47` dark) without inner borders to avoid nested-card clutter.

- **Shadow Vocabulary:**
  - `card`: `0 1px 2px rgb(76 29 149 / 0.05), 0 8px 24px -12px rgb(76 29 149 / 0.14)` (light); `0 1px 2px rgb(0 0 0 / 0.4), 0 10px 28px -12px rgb(0 0 0 / 0.6)` (dark).
  - `xs`: `0 1px 2px rgb(15 23 42 / 0.05), 0 4px 14px -6px rgb(15 23 42 / 0.08)` (headers, buttons, hero).
  - `pop`: `0 4px 14px -2px rgb(76 29 149 / 0.10), 0 18px 40px -12px rgb(76 29 149 / 0.22)` (menus, modals).

**The Flat Inset Rule.** Group secondary stats or guidance inside a card using a borderless tonal inset surface (`12px` radius) rather than drawing a second bordered card inside a card.

## Shapes
- **20px Card Shells (`rounded-[20px]`):** Primary containers (`Preparation Overview`, `HomeActionCard`, `Disha VIP Pass`, SEO summary card).
- **16px Chrome & Hero (`rounded-2xl`):** Mobile header icon buttons (`44×44px`), `BannerSlides` carousel, and `BottomNav` tap wrappers.
- **12px Controls & Insets (`rounded-xl`):** Primary/secondary buttons, `40×40px` icon containers, inset stat tiles, and active `BottomNav` pills.
- **Full Pill (`rounded-full`):** `VIP` / `FREE` status pills, carousel progress dots, and broadcast category badges.

## Components
- **Primary & Secondary Buttons:** `44px` minimum height, `12px` radius, `14px` semibold/bold label (`12px` compact chips), `active:scale-98`, and `2px` `#6d28d9` `focus-visible` ring. Primary uses `#6d28d9` (`#5b21b6` / `#4c1d95` hover) with white text; secondary uses surface fill with `1px` border.
- **HomeActionCard (`grid` & `list` variants):** Unified `20px` card shell with `40×40px` (`12px` radius) tinted icon box (`20×20px` Lucide icon), title, optional `VIP`/`FREE` pill or right tag, and 1–2 line description. Never wraps nested interactive elements.
- **BannerSlides (Hero Carousel):** Fixed `188px` (`200px` `sm+`) height for zero CLS, `pt-2.5 pb-7` inner clearance so 2-line titles/subtitles never clip above the `44×44px` indicator dot wrappers, dark scrim badge (`rgba(15,11,31,0.50)`), keyboard `role="link"` + `Enter`/`Space` activation, and automatic text fallback if `imageUrl` fails.
- **HomeBroadcastBanner:** Neutral wrapper containing a full-width action `<button>` and a sibling `44×44px` dismiss `<button>` with `>= 11px` badge and `12px` body text.
- **BottomNav (Mobile Navigation):** Fixed bottom bar (`md:hidden`) with `56px` minimum height per tab, `layoutId` spring active pill, `22×22px` icons, and `12px` truncated labels safe up to `200%` font scaling.
- **Header Brand Lockup (`AppLogo`):** Horizontal `DISHA` + `PYQ` badge (`from-disha-purple-deep to-disha-purple` for WCAG AA contrast) paired with `44×44px` menu, notification, theme, and Sign In / Avatar controls.

## Do's and Don'ts

### Do:
- **Do** enforce `min-h-[44px]` (or `44×44px`) on every button, link, and dismiss icon.
- **Do** use `.transition-ui` (compositor-friendly properties at `150ms`) instead of `transition-all`.
- **Do** keep body, description, and footer text at `12px` (`text-xs`) or larger.
- **Do** mark gated features (`Custom Test`, `Paper & OMR Scanner`, `1v1 Live Quiz Battle`) with a visible `VIP` pill so users never hit an unexpected paywall.
- **Do** preserve `shrink-0` on hero headings/subtitles inside fixed-height banners so flexbox never clips text on `384px–390px` viewports.

### Don't:
- **Don't** add decorative glow, neon drop-shadows, or unrequested multi-stop gradients to cards or buttons.
- **Don't** nest bordered cards inside cards or nest `<button>` elements inside clickable `<div>` containers.
- **Don't** nest `<main>` landmarks or duplicate bottom-nav clearance padding inside tab views.
- **Don't** use `<= 11px` body/footer text or light-purple gradient badges behind white text (`< 4.5:1` contrast).
- **Do** use real `128×128` transparent PNG icons via `<AppIcon name="..." />` for all feature, nav, header, AI, badge, and empty-state icons (reserving monochrome `lucide-react` strokes strictly for small structural/button glyphs like arrows, chevrons, close, copy, eye, and menu). **Don't** use `<Sparkles>`, `<Bot>`, `<Brain>`, `<Rocket>`, `<Wand2>`, neon icon glows, or Unicode check/star/lightning symbols as UI icons in student-facing screens.
