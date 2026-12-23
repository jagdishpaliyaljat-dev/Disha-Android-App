# DISHA — UI Design Plan: Icons, Theme, Colour, Typography (2026-12-13)

Audit basis: 4 parallel read-only audits (theme/typography, icons, page inventory,
shared primitives) over 233 `.tsx` files / 419 `src` files. This pass fixes the
**system centrally** (tokens + shared primitives + chrome), which cascades to every
page; the remaining per-file migration is Phase 2 (Section 6).

## 1. Direction

- **Product:** DishaPYQ — bilingual (Hindi + English) PYQ practice workspace for
  Rajasthan competitive-exam aspirants (RAS, REET, CET, Patwar, Police/SI). A daily-use
  study tool, not a marketing page.
- **Character:** calm, exact, a little warm. Quiet chrome; richness lives in the
  content (questions, streaks, ranks, charts) — never in glows/gradients on chrome.
- **World:** paper and ink with the existing institutional royal purple.
  Brand stays: primary `#7045D8`, deep `#5B32BF`, light `#A78BFA`,
  canvas dark `#130E26`. Existing brand colour is real, so it becomes the single
  accent and leaves the surfaces (unslop rule).
- **Signature:** the arch divider (`disha-arch-divider`) — one purple hairline with
  faded ends, used between major sections only.
- **Moments:** the practice session's question card and the results/analytics
  charts carry the colour; headers, nav and buttons stay quiet.

## 2. Page inventory (all user-facing surfaces)

No react-router: hand-rolled `ActiveTab` state machine (`src/types.ts`,
`src/utils/routeNavigation.ts`, rendered in `src/App.tsx`).

| Page | Tab key | Component | Notes |
|---|---|---|---|
| Home | `home` | `HomeTab.tsx` | Landing pattern-source; mobile sticky header hand-rolled |
| Topics / Subjects | `topics` | `TopicsTab.tsx` | 5 bespoke headers, 204 raw hex — Phase 2 |
| PYQ Vault | `pyq_vault` | `PYQVaultTab.tsx` | |
| Live Tests | `live_tests` | `LiveTestsTab.tsx` | 6 gradients — Phase 2 |
| Test Series | `test_series` | `TestSeriesPage.tsx` | |
| Wrong / Revision | `wrong` | `WrongTab.tsx` | |
| Profile | `profile` | `ProfileTab.tsx` | |
| Analytics | `analytics` | `AnalyticsTab.tsx` | Leanest page already |
| News + article | `news` | `news/NewsPage.tsx` | Worst bespoke debt (362 hex, 13 gradients) — Phase 2 |
| Current Affairs | `current_affairs` | `currentAffairs/CurrentAffairsTab.tsx` | Cleanest tab |
| Notifications | `notifications` | `NotificationsPage.tsx` | |
| Analyzer (OMR scan) | modal | `analyzer/ExamPaperAnalyzerModal.tsx` | |
| Battle | modal | `battle/LiveBattleModal.tsx` + Lobby/Arena/Podium | Medals fixed this pass |
| Login | gate/modal | `LoginPage.tsx` | **Frozen `loginSystem` group — untouched** |
| About / Contact / Privacy / Terms / Disclaimer | legal tabs | `*Page.tsx` ×5 | Near-duplicate shells — shared shell is Phase 2 |
| Checkout / Payment return | tabs | `payment/CheckoutBridgeView.tsx`, `PaymentReturnView.tsx` | Already clean |
| Premium upsell | modal | `payment/PremiumUpgradeModal.tsx` | Phase 2 (backdrop-blur ×6) |
| Question landing (SEO) | modal | `QuestionLandingModal.tsx` | |
| Not Found | `not_found` | `NotFoundView.tsx` | |
| Admin shell | `admin` | `AdminTab.tsx` + `admin/**` (~90) | Own `admin-*` token system, already sound; `DishaAIIcon`/AI group frozen |
| Practice session | modal | `MCQSessionModal.tsx` (5670 ln) | Largest debt — Phase 2 codemod |

Chrome: `BottomNav` (mobile), `StudentNavigationDrawer`, desktop header in `App.tsx`.

## 3. Audit findings (evidence)

- **Tokens bypassed:** `@theme --color-disha-*` utilities used **0 times**; 10,720 raw
  hex literals / 251 distinct values across 228 files. Three competing dark surfaces
  (`#1B1536` 1,087×, `#130E26` 585×, `#241D48` 405× in `dark:bg-[…]` alone).
- **Font synthesis bug:** `font-black` (900) used 1,891× but Plus Jakarta Sans caps at
  800 and Hind at 700 — every 900 was browser-synthesized. JetBrains Mono 600/800 also
  missing though used. `Mukta` named in the Hindi stack but loaded nowhere.
- **Icons:** 2,631 Lucide usages, 19+ sizes, three spellings (`size=`, `w-4`, arbitrary),
  ~40 deliberate stroke deviations where legibility matters. 166 emoji pictographs in UI
  files; data/parser/share-text emoji must be kept (they are content, not chrome).
- **Primitives orphaned:** `AppButton/AppCard/AppBadge/AppHeader/AppEmptyState` have
  **0 external adopters**; every page re-types the same button/card recipe. CSS token
  classes `.disha-btn-primary` etc. also 0 adopters and contained `transition: all`
  plus sub-44px heights and no disabled/focus states.
- **Primitive contract bugs:** `AppButton sm` = 38px (< 44px target) and no default
  `type="button"`; `AppBadge saffron/gold` fail AA contrast; `AppCard.interactive` is a
  mouse-only `<div>`; `heritage` header text unreadable on its gradient; `AppModal` has
  no initial focus / focus restore / scroll lock; splash + loader buttons < 44px with no
  focus ring; `UserAvatar` sends user names to DiceBear and breaks Hindi graphemes;
  `BottomNav` dark bar `#17122C` leaks navy in AMOLED mode.
- **Legacy palette:** burgundy `#800020` → saffron `#F47B20` → gold strip survives in
  `AIImportModal`/`AddQuestionsModal`, and Android `colorPrimary #800020`,
  `colorAccent #F47B20`, white launcher background.
- **Good baseline:** no gradient text anywhere; `transition-all` extinct outside the
  frozen login files; `theme-color`/`background_color`/Capacitor splash already brand-true.

## 4. Design system (target state)

### 4.1 Colour
- One accent: brand purple `#7045D8` (deep `#5B32BF` hover, light `#A78BFA` on dark).
  Semantic only where meaning carries: emerald = correct/success, amber = warning/VIP,
  rose = error/danger. Icons inherit their text role's colour — no per-icon rainbow.
- Surfaces from one ramp: light `#F8FAFC` canvas / white surface / `#F1F5F9` subtle /
  `#E2E8F0` border; dark `#130E26` / `#1B1536` / `#241D48` / `#31275E`; AMOLED pure black
  ramp (`--disha-*` tokens + completed override list).
- Named scales bent onto brand in `@theme`: `slate-800/900/950`, `purple-*`, `violet-*`
  now render brand values, so existing utility classes become on-palette with zero file
  edits. No hue gradients on chrome, no coloured glows/shadows; borders are hairlines.
- Three text roles only: primary / secondary / muted (existing tokens, all AA).

### 4.2 Typography
- Plus Jakarta Sans (UI + Latin), Hind (Devanagari), JetBrains Mono (figures/meta).
  Loaded weights must cover used weights: Jakarta 400–800, Hind 400–700, Mono 500–800.
- `font-black` maps to real 800 (`--font-weight-black: 800`) — no synthesized 900s.
- Weights 400/500/600/700, 800 rare emphasis. Hierarchy from size + colour, not weight.
- Labels sentence-case where the primitive owns the style; numbers `tabular-nums`.
- Headings `text-wrap: balance`; body/copy `text-wrap: pretty`. No italic emphasis.

### 4.3 Icons
- One set (Lucide), one spelling going forward: `w-4 h-4` inline, `w-3.5` compact,
  `w-5` prominent, `w-6+` display; stroke 2 default, 2.5 only for tiny bold checks.
- New shared `src/components/ui/Icon.tsx` wrapper: token size (`xs|sm|md|lg|xl`),
  tone (`inherit|brand|success|warning|danger|muted`), stroke variants. Adopted by the
  primitives this pass; full codemod of 2,631 usages is Phase 2.
- No emoji as UI chrome icons (medals → Lucide `Medal`/`Crown`). Keep emoji that is
  user content: battle reactions, bookmark tags, share text, AI prompts, import parsers.
- `svg.lucide { flex: none }` safety rule; sizes/strokes stay utility-driven.

### 4.4 Spacing, radius, motion, controls
- 4px spacing grid; equal things equal sizes; icons in one column, labels aligned.
- Nested radius: inner = outer − padding (floor ~8px chips). Controls 12px, cards 16–20px.
- Motion: `.transition-ui` only (specific properties, 150ms); press = `scale(.98)`;
  hover lift −1/−2px on fine pointers only; no looping decoration, no `transition: all`.
- Every control ≥ 44px hit area, visible `focus-visible` double ring (brand on light,
  lavender on dark, with offset), real `:disabled` treatment. Modal: focus-in, trap,
  restore, scroll-lock, `aria-labelledby`.

## 5. Passes implemented

### 5.1 System pass (2026-12-13)

Central fixes in `src/index.css` + `index.html` (font weights, `font-black`→800,
slate/purple/violet brand bend, AMOLED completion, `.disha-btn-*`/input contract fixes,
`svg.lucide` rule), shared primitives (`AppButton`, `AppCard`, `AppBadge`, `AppModal`,
`LoadingScreen`, `UserAvatar`), new `Icon` wrapper, `BottomNav` AMOLED leak, `AppLogo`
dead prop, medal emoji → Lucide (`WeeklyLeaderboard`, `SessionLeaderboard`,
`BattlePodiumView`), `RichText` diagram chip, legacy burgundy/saffron → brand purple
(`AIImportModal`, `AddQuestionsModal`), Android colours + launcher background,
stale Mukta test corrected to Hind. All edited files re-sealed in
`code-lock.manifest.json`. Frozen groups (`loginSystem`, `dishaAiSystem`) untouched.

### 5.2 Phase 2 migration (2026-12-14)

- **Token codemod, repo-wide:** 8,725 arbitrary raw-hex values across 210 component
  files now use tokens. Brand `#7045D8 / #5B32BF / #A78BFA` became
  `disha-purple / disha-purple-deep / disha-purple-light`; the dark ramp
  `#130E26 / #1B1536 / #241D48 / #31275E` became the new `ink-900 / ink-800 /
  ink-700 / ink-600` `@theme` colours. Values are identical, so no pixel moves; the
  AMOLED black mapping follows the token classes via attribute selectors. Every
  bracket brand/ink literal is gone from `src` (frozen groups included, see 5.3).
- **Warm `stone` scale retired:** 16 files moved from `stone-*` to the cool
  `slate-*` text/border ramp and `ink-*` dark chrome. Home, Topics, Live Tests and
  Profile headers now share the same cool-violet dark bar instead of warm black.
- **Legal pages:** new `legal/LegalPageHeader` replaces five hand-rolled sticky bars
  (About, Contact, Privacy, Terms, Disclaimer) with one 44px back target, one focus
  treatment, and one dark chrome colour.
- **Microtype floor:** every `text-[10px]` in the six heaviest student pages
  (MCQ session, News, Profile, Home, Topics, Live Tests) is now 11px, and the 19
  remaining student-facing files (analyzer, analytics, battle, payment, vault,
  update, drawer, leaderboard, chapter, shortcuts, PDF export, ad card) followed
  in the next pass — 83 more labels at 11px. Dense admin/editor tables keep 10px
  deliberately; raising those needs a layout pass of its own.
- **Gradient/glow pass:** MCQ + Profile primary actions are flat brand purple with
  neutral `shadow-sm` (12 coloured button glows removed), the results-page 450px
  blurred glow blob and top gradient strips are gone, and legacy maroon stops
  (`#520014`, `#2A000B`) in MCQ/News heroes were replaced with brand/ink. Gradients
  that remain are content moments: progress fills, result headers, article heroes.
- **Emoji chrome:** Profile disclaimer warning glyph → Lucide `AlertTriangle`, admin
  live-battle dot/crown → shape + `Crown`, VIP success toasts no longer prefix 🎉.
  User content (share text, bookmarks, battle reactions, parsers) keeps its emoji.
- **Off-ramp darks:** one-off `#110C22 / #16102B / #221A40 / #171130 / #1A2234`
  surfaces in News/MCQ/Profile collapsed onto `ink-*`, and legacy cream
  `#F2ECE1 / #F6F8FC` onto `slate-100/50`.

### 5.3 Frozen groups migrated (2026-12-14, explicit unlock)

`loginSystem` and `dishaAiSystem` were unlocked for one scoped pass and re-sealed
immediately after. All 254 bracket-hex literals in their 8 UI files
(`AIMessageRenderer`, `DishaAITutorModal`, `FloatingAIAssistant`,
`GuestLoginPromptModal`, `LoginPage`, `AIApiManagementSection`, `ApiSettingsModal`,
`DishaAIDashboard`) now use the shared tokens; `stone-*` in `DishaAITutorModal`
became `ink-*`. Two chrome gradients were flattened on the way: the floating AI
assistant button is solid brand with a neutral shadow and its rainbow halo is
removed, and the guest-prompt CTA no longer runs brand → crimson. The stale
`Promise.all` gateway assertion was updated to the current `withSoftTimeout` /
`Promise.race` pool path. `tests/ui-design-tokens.test.ts` now checks the whole
`src` tree instead of excluding frozen groups.

## 6. Remaining after Phase 2

1. Icon optical normalisation (`size={15/17/13}` → 4px token scale) is not codemodded;
   arbitrary `w-[18px]`-style sizes are rare and were left where they are load-bearing.
2. Article/editor HTML (`.rx` prose, RawHtmlArticleViewer) intentionally keeps its own
   content colours; those are document styling, not app chrome, and the icon SVG in
   `DishaAIIcon` keeps literal gradient stops as artwork.
3. Dense admin/editor 10px meta labels (106 files) are left at 10px on purpose;
   the 11px floor covers student-facing surfaces only.
4. About 940 arbitrary palette literals remain outside the brand/ink set
   (`[#F8FAFC]` slate equivalents, semantic red/green/amber, article-reader navy).
   They equal their Tailwind palette values, so a future exact-value codemod can
   remove them without moving pixels; deliberately deferred from this pass.
5. Rendered visual QA at 390px + desktop remains the launch gate. Run it after the
   next APK install: Home, Topics, Live Tests, MCQ session, News article, Profile,
   the five legal documents, and login/AI surfaces.

## 7. Verification

`pnpm lint` (tsc), core CI test subset (`.github/workflows/build-check.yml`), targeted
suites (`typography-and-a11y`, `admin-premium-theme`, `code-lock`,
`motion-performance`, `webapp-improvements`), `pnpm run build` on GitHub Actions,
code-lock verify after reseal.
