# Login Screen Redesign — Institutional Minimal UI

**Date:** 2026-12-07
**Status:** Draft (awaiting user approval)
**Scope:** Small change (`src/components/LoginPage.tsx` + auth test updates)

---

## 1. Intent & Why
Redesign `LoginPage.tsx` from scratch into a calm, authoritative, minimal **educational institution** login experience that works seamlessly on both mobile (Capacitor Android app & mobile web) and desktop websites (`dishapyq.online`). The user wants **Email & Password**, **Continue with Google**, and **Guest Mode** clearly available with zero visual clutter.

## 2. Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Deliver a unique, minimal, distraction-free card layout suited for an academic/exam-prep institution (replacing the 4-box feature grid).
  - Support **Email & Password** (`Sign In`, `Create Account` with optional Full Name, and inline `Forgot password?` reset) via Supabase Auth (`signInWithPassword`, `signUp`, `resetPasswordForEmail`).
  - Preserve **Continue with Google** across both Capacitor Android (`performNativeGoogleLogin` bottom-sheet + Chrome Custom Tab OAuth + deep-link listener) and web (`signInWithOAuth`).
  - Preserve **Guest Mode** (`Continue as Guest` via `createGuestUserProfile`) as a clean, low-friction secondary action.
  - Strictly enforce English-only UI copy across every label, button, notice, and placeholder (per project rule).
  - Support Light, Dark (`#130E26`), and AMOLED (`#000000`) CSS/Tailwind theme tokens, Android safe-area insets, and 44px+ touch targets.
- **Non-Goals:**
  - No changes to `App.tsx` routing/session orchestration (already handles `onAuthStateChange` and `onLoginSuccess`), payment flows, or `GuestLoginPromptModal.tsx`.
  - No phone OTP / SMS login (only Email + Password, Google, and Guest).
- **Anti-Goals:**
  - No promotional clutter, feature card grids, or banner ads on the login screen.
  - No bilingual/Hindi UI labels inside `LoginPage.tsx`.
  - No silent auto-login or broken native OAuth fallback.

## 3. Constraints
- **Platform:** React 19 + Tailwind CSS v4 (`@theme` tokens in `src/index.css`) + Lucide icons + Capacitor 8 Android (`hideBannerAd`, `initNativeSocialLogin`, `registerMobileDeepLinkListener`).
- **Supabase Fallback:** `src/lib/supabase.ts` unconfigured proxy currently stubs `signInWithOAuth` and `signOut`; `LoginPage` must guard with `isSupabaseConfigured()` and also handle missing methods gracefully.
- **Test Compatibility:** `tests/native-stability.test.tsx:163` currently asserts the legacy Hindi string `'बिना लॉगिन जारी रखें'` in `LoginPage.tsx`; this test must be updated to match the English-only `'Continue as Guest'` CTA. `tests/login-native-fallback.test.tsx` tests `'Continue with Google'` and native/deep-link flows and must continue passing unchanged.

## 4. Approaches Considered
1. **Option 1 — Institutional Minimal Card with Email + Password Primary (Chosen):**
   A centered `max-w-[400px]` single-surface card with a segmented `Sign In` / `Create Account` toggle, Email + Password inputs (plus show/hide toggle and inline `Forgot password?`), primary CTA, `or` hairline divider, `Continue with Google`, and a clean `Continue as Guest` action underneath.
   - *Pros:* Authoritative educational-portal feel; all three login paths are immediately visible with zero hidden toggles; fits comfortably on a single mobile viewport and centers cleanly on desktop web.
   - *Trade-off:* Slightly taller than a collapsed-email card, mitigated by removing the 4-card feature grid.
2. **Option 2 — Google-First + Collapsible Email Form (Rejected):**
   1-tap Google button at top with an expandable `"Use Email & Password"` drawer underneath.
   - *Pros:* Shorter initial height.
   - *Trade-off:* Hides Email/Password behind an extra tap, less intuitive for students expecting standard institutional email login.

## 5. Design Details
- **Visual Identity ("Quiet Academic Paper"):**
  - Soft canvas (`#F8FAFC` light / `#130E26` dark) with an ultra-subtle radial purple tint (`#7045D8/8`) and delicate grid/dot texture (`pointer-events-none`) so the screen feels distinctive without noise.
  - Compact top bar (`max-w-[420px]`) with a subtle `Skip` button when `!isMandatory && onClose`.
  - Compact brand header: `AppLogo` (`size="lg"`, `variant="icon"`) paired with a crisp wordmark (`DISHA PYQ`), concise institutional title (`Sign in to DISHA PYQ` / `Create your account` / `Reset your password`), and 1-line subtitle (`Official PYQ Practice & Mock Test Portal`).
- **Main Card (`rounded-2xl`, hairline border, clean shadow):**
  - **Segmented Mode Switch** (hidden during Forgot Password view): `Sign In` | `Create Account`.
  - **Form Fields:**
    - `Full Name` (only in `Create Account`, optional/recommended, `autoComplete="name"`).
    - `Email address` (`type="email"`, `autoComplete="email"`, `inputMode="email"`).
    - `Password` (hidden in Forgot Password mode; `type="password"` / `"text"` eye toggle, `minLength={6}`, `autoComplete="current-password"` or `"new-password"`).
    - Inline `Forgot password?` button aligned right of the Password label in `Sign In` mode; `Back to Sign In` in Forgot Password mode.
  - **Primary Action Button (`min-h-[46px]`, `#7045D8`):**
    - `Sign In`: calls `supabase.auth.signInWithPassword({ email, password })`, then `syncProfileFromSession(data.session, "email")`.
    - `Create Account`: calls `supabase.auth.signUp({ email, password, options: { data: { full_name } } })`; if `data.session` is returned, calls `syncProfileFromSession(data.session, "email")`, otherwise shows a clear emerald confirmation notice to verify email.
    - `Send Reset Link`: calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: getOAuthRedirectUrl() })` (or web origin on web) and displays confirmation notice.
  - **Divider:** Hairline `or` separator.
  - **Google Sign-In Button (`min-h-[46px]`):** Preserves exact `handleGoogleLogin` flow (`performNativeGoogleLogin` -> `startBrowserOAuth` fallback) with `Continue with Google` label and crisp multi-color Google SVG.
  - **Inline Notices:** Clean semantic alert banners (`amber` for errors/notes, `emerald` for success/verification).
- **Bottom Section (Outside Card):**
  - Clean `Continue as Guest` button (`min-h-[44px]`, ghost/subtle pill with `ArrowRight` / `UserCheck` icon) calling `handleContinueAsGuest`.
  - Minimal legal line: `By continuing, you agree to our Terms of Service and Privacy Policy`.

## 6. Files & Verification Plan
- **Modify:** `src/components/LoginPage.tsx`
- **Modify:** `tests/native-stability.test.tsx` (update `'बिना लॉगिन जारी रखें'` assertion to `'Continue as Guest'`)
- **Modify / Expand:** `tests/login-native-fallback.test.tsx` (add tests for Email Sign-In, Create Account, Password Reset, and Guest Mode alongside existing Google native/deep-link tests)
- **Verify:** `npx tsc --noEmit`, `npx vitest run tests/login-native-fallback.test.tsx tests/native-stability.test.tsx`, `pnpm build`
