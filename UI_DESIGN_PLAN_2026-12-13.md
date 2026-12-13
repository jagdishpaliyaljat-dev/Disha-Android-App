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

## 5. This pass (implemented 2026-12-13)

Central fixes in `src/index.css` + `index.html` (font weights, `font-black`→800,
slate/purple/violet brand bend, AMOLED completion, `.disha-btn-*`/input contract fixes,
`svg.lucide` rule), shared primitives (`AppButton`, `AppCard`, `AppBadge`, `AppModal`,
`LoadingScreen`, `UserAvatar`), new `Icon` wrapper, `BottomNav` AMOLED leak, `AppLogo`
dead prop, medal emoji → Lucide (`WeeklyLeaderboard`, `SessionLeaderboard`,
`BattlePodiumView`), `RichText` diagram chip, legacy burgundy/saffron → brand purple
(`AIImportModal`, `AddQuestionsModal`), Android colours + launcher background,
stale Mukta test corrected to Hind. All edited files re-sealed in
`code-lock.manifest.json`. Frozen groups (`loginSystem`, `dishaAiSystem`) untouched.

## 6. Phase 2 roadmap (per-file migration, codemod order by frequency)

1. Replace `dark:bg-[#1B1536]`/`[#130E26]`/`[#241D48]` repetitions with token utilities
   (`bg-disha-*` now real) — highest-frequency first: `MCQSessionModal`, `NewsPage`,
   `TopicsTab`, `LiveTestsTab`, `HomeTab`, `ProfileTab`.
2. Adopt `AppButton`/`AppCard`/`AppHeader` in Home/Topics/Profile headers; extract one
   shared legal-page shell for About/Contact/Privacy/Terms/Disclaimer (~3,800 ln dup).
3. Icon codemod: `size={n}` → token sizes, `stroke-[x]` → `strokeWidth`, arbitrary
   `w-[18px]` → tokens; emoji-chrome swaps in `DishaAITutorModal` chips, toasts,
   `FullExamModal` celebration (keep battle reactions/bookmarks/share text).
4. Gradient/glow pass: 268 `bg-gradient-to-*` + 146 arbitrary coloured shadows →
   flat brand surfaces; keep gradients only inside content moments (results, podium).
5. Type pass: `text-[10px|11px]` microtype floor → `text-xs` minimum for body copy;
   sentence-case tracked labels in page-owned styles.

## 7. Verification

`pnpm lint` (tsc), core CI test subset (`.github/workflows/build-check.yml`), targeted
suites (`typography-and-a11y`, `admin-premium-theme`, `code-lock`,
`motion-performance`, `webapp-improvements`), `pnpm run build` on GitHub Actions,
code-lock verify after reseal. Rendered visual QA at 390px + desktop is the launch gate
item together with Phase 2 page adoption.
