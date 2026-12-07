# Login Screen Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign `LoginPage.tsx` into a mobile-first, desktop-friendly institutional minimal UI supporting Email & Password (`Sign In`, `Create Account`, `Forgot password?`), `Continue with Google`, and `Continue as Guest`.

**Architecture:** `LoginPage.tsx` stays self-contained inside `src/components/LoginPage.tsx` and feeds authenticated `UserProfile` objects into `App.tsx` via `onLoginSuccess` (alongside `App.tsx`'s global `onAuthStateChange` listener). Email/Password authentication uses `supabase.auth.signInWithPassword`, `signUp`, and `resetPasswordForEmail` with shared session-mapping helper `syncProfileFromSession(session, method)`, while Google Sign-In preserves the existing native bottom-sheet (`performNativeGoogleLogin`) + Chrome Custom Tab / web OAuth fallback and deep-link listener.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "LoginPage (src/components/LoginPage.tsx)"
        Mode["Mode State: signin | signup | reset"] --> EmailForm["Email & Password Form"]
        EmailForm -->|signInWithPassword / signUp| SupaAuth["Supabase Auth"]
        EmailForm -->|resetPasswordForEmail| SupaReset["Password Reset Email"]
        GoogleBtn["Continue with Google"] -->|Native Android| NativeGoogle["performNativeGoogleLogin"]
        NativeGoogle -->|Fallback / Web| WebOAuth["signInWithOAuth + openOAuthBrowser"]
        NativeGoogle -->|Success| SyncSession["syncProfileFromSession(session, method)"]
        SupaAuth -->|Session returned| SyncSession
        GuestBtn["Continue as Guest"] --> GuestMgr["createGuestUserProfile()"]
    end
    SyncSession --> Callback["onLoginSuccess(profile)"]
    GuestMgr --> Callback
```

**Tech Stack:** React 19, TypeScript 5.9, Tailwind CSS v4 (`@theme` tokens in `src/index.css`), Lucide React, Supabase JS (`@supabase/supabase-js`), Capacitor 8 (`mobileAuthService`), Vitest + jsdom.

**Spec:** [2026-12-07-login-screen-redesign-design.md](file:///data/user/0/ai.antigem/files/home/projects/Disha-/docs/superpowers/specs/2026-12-07-login-screen-redesign-design.md)

## Global Constraints
- English-only UI copy across every label, button, placeholder, and notice in `src/components/LoginPage.tsx` (no Hindi/bilingual strings).
- Preserve `LoginPageProps` (`onLoginSuccess`, `onClose`, `isMandatory`), AdMob `hideBannerAd()` on mount, native `initNativeSocialLogin()`, and `registerMobileDeepLinkListener`.
- Support Light (`#F8FAFC` / `#FFFFFF`), Dark (`#130E26` / `#1B1536`), and AMOLED (`amoled-black`) themes with `#7045D8` brand accents, Android safe-area insets, and `44px+` touch targets.
- Keep `performNativeGoogleLogin` -> `startBrowserOAuth` fallback behavior intact so all existing Google/deep-link tests continue to pass.
- No changes to `src/App.tsx`, `src/components/GuestLoginPromptModal.tsx`, or payment flows.

## Review Focus
- **Invalid/empty Email or short Password (<6 chars):** Must surface an inline validation notice and skip calling `supabase.auth.*`.
- **In-flight double submit:** Submitting Email or clicking Google while `isLoading` is true must keep buttons disabled and ignore duplicate submissions.
- **Unconfigured Supabase (`isSupabaseConfigured() === false`):** Clicking Email Sign In, Create Account, Reset Password, or Google must display `"Supabase credentials not configured in environment."` without throwing.
- **`signUp` requiring email confirmation (`data.user` present, `data.session === null`):** Must NOT call `onLoginSuccess`; must display an emerald confirmation notice asking the user to check their email.
- **Mode switching (`signin` <-> `signup` <-> `reset`):** Switching mode must clear stale `configNotice` and `successNotice`, and reset `showPassword` when entering `reset`.

---

### Task 1: Supabase Unconfigured Auth Stubs & English-Only Guest Test Alignment

**Files:**
- Modify: [src/lib/supabase.ts](file:///data/user/0/ai.antigem/files/home/projects/Disha-/src/lib/supabase.ts#L93-L106)
- Modify: [tests/native-stability.test.tsx](file:///data/user/0/ai.antigem/files/home/projects/Disha-/tests/native-stability.test.tsx#L163-L167)

**Interfaces:**
- Consumes: `createSafeClient` proxy inside `src/lib/supabase.ts`.
- Produces: Safe no-op `signInWithPassword`, `signUp`, and `resetPasswordForEmail` stubs on `supabase.auth` when unconfigured; updated `tests/native-stability.test.tsx` assertion expecting `'Continue as Guest'`.

- [ ] **Step 1: Add failing test for unconfigured `supabase.auth` email methods or check stub behavior**

Add a quick unit assertion or verify in `tests/native-stability.test.tsx` that `LoginPage.tsx` uses English-only `'Continue as Guest'` instead of `'बिना लॉगिन जारी रखें'`:

```diff
-    it('renders "बिना लॉगिन जारी रखें" button in LoginPage source code', () => {
+    it('renders English-only "Continue as Guest" button in LoginPage source code', () => {
       const loginPath = path.resolve(import.meta.dirname, '../src/components/LoginPage.tsx');
       const content = fs.readFileSync(loginPath, 'utf8');
-      expect(content).toContain('बिना लॉगिन जारी रखें');
+      expect(content).toContain('Continue as Guest');
+      expect(content).not.toContain('बिना लॉगिन जारी रखें');
     });
```

- [ ] **Step 2: Run `tests/native-stability.test.tsx` to verify the new English-only assertion fails against the current `LoginPage.tsx`**

Run: `./node_modules/.bin/vitest run tests/native-stability.test.tsx`
Expected: FAIL on `renders English-only "Continue as Guest" button in LoginPage source code` because `LoginPage.tsx` still contains `बिना लॉगिन जारी रखें`.

- [ ] **Step 3: Add `signInWithPassword`, `signUp`, and `resetPasswordForEmail` stubs to `createSafeClient` in `src/lib/supabase.ts`**

```diff
           onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
           signInWithOAuth: emptyPromise,
+          signInWithPassword: emptyPromise,
+          signUp: emptyPromise,
+          resetPasswordForEmail: emptyPromise,
           signOut: emptyPromise,
```

- [ ] **Step 4: Commit Task 1 prep changes (or defer commit until Task 2 makes `native-stability.test.tsx` green — keep working tree clean or commit `supabase.ts` stub first)**

Wait: under TDD, keep `tests/native-stability.test.tsx` red until Task 2 updates `LoginPage.tsx`, or commit `src/lib/supabase.ts` separately:
```bash
git add src/lib/supabase.ts
git commit -m "chore(auth): add email/password fallback stubs to safe supabase client"
```

---

### Task 2: Redesign `LoginPage.tsx` (Institutional Minimal UI + Email/Password + Google + Guest)

**Files:**
- Modify: [src/components/LoginPage.tsx](file:///data/user/0/ai.antigem/files/home/projects/Disha-/src/components/LoginPage.tsx)
- Modify: [tests/login-native-fallback.test.tsx](file:///data/user/0/ai.antigem/files/home/projects/Disha-/tests/login-native-fallback.test.tsx)

**Interfaces:**
- Consumes: `LoginPageProps`, `supabase.auth.{signInWithPassword, signUp, resetPasswordForEmail, signInWithOAuth}`, `isSupabaseConfigured()`, `mobileAuthService` (`isNativePlatform`, `initNativeSocialLogin`, `getOAuthRedirectUrl`, `openOAuthBrowser`, `performNativeGoogleLogin`, `registerMobileDeepLinkListener`), `createGuestUserProfile()`, `trackLogin`, `trackSignup`.
- Produces: Redesigned `export function LoginPage` and `export default LoginPage` with auth modes `type AuthMode = "signin" | "signup" | "reset"`.

- [ ] **Step 1: Expand `tests/login-native-fallback.test.tsx` with failing tests for Email/Password, Create Account, Forgot Password, Guest Mode, and Review Focus edge cases**

Update mocks in `tests/login-native-fallback.test.tsx` to include `mockSignInWithPassword`, `mockSignUp`, `mockResetPasswordForEmail`, and `mockIsSupabaseConfigured` (default `true`), and add tests covering:
1. `renders institutional minimal UI with Sign In, Create Account, Continue with Google, and Continue as Guest (English-only)` — asserts `Sign In`, `Create Account`, `Continue with Google`, `Continue as Guest` exist, and legacy 4-card strings (`Smart Analytics`, `बिना लॉगिन जारी रखें`) are absent.
2. `signs in with email and password and calls onLoginSuccess with normalized user profile` — fills email + password, submits form, verifies `mockSignInWithPassword({ email: 'student@disha.test', password: 'Password123' })`, and verifies `onLoginSuccess` receives `{ id, email, role: 'student' }`.
3. `validates empty/invalid email and short password without calling Supabase` — submits empty/invalid email (`not-an-email`) and short password (`123`), asserts validation notice appears and `mockSignInWithPassword` is not called.
4. `creates account with Full Name and shows email verification notice when session is null` — switches to `Create Account`, enters name/email/password, mocks `signUp` returning `{ data: { user: { id: 'u1' }, session: null }, error: null }`, verifies `onLoginSuccess` is NOT called and emerald verification notice renders.
5. `creates account and logs in immediately when signUp returns an active session` — mocks `signUp` returning `{ data: { user, session }, error: null }`, verifies `onLoginSuccess` IS called.
6. `sends password reset link via Forgot password flow` — clicks `Forgot password?`, enters email, submits `Send Reset Link`, verifies `mockResetPasswordForEmail` is called with redirect options and success notice appears.
7. `blocks auth submission and shows config notice when Supabase is unconfigured` — sets `isSupabaseConfigured` to `false`, submits email login, verifies notice `"Supabase credentials not configured in environment."` and `mockSignInWithPassword` not called.
8. `clears stale error notices when switching between Sign In, Create Account, and Forgot password` — triggers an error notice, clicks `Create Account`, verifies old error notice is cleared.
9. `prevents duplicate submissions while an email sign-in request is in flight` — uses a deferred promise for `mockSignInWithPassword`, submits twice rapidly, verifies `mockSignInWithPassword` was called only once.
10. `continues as guest when clicking Continue as Guest` — clicks `Continue as Guest`, verifies `onLoginSuccess` is called with `id: 'guest'`.

- [ ] **Step 2: Run both test files to verify the new tests fail before implementing `LoginPage.tsx`**

Run: `./node_modules/.bin/vitest run tests/login-native-fallback.test.tsx tests/native-stability.test.tsx`
Expected: FAIL on the newly added Email/Password/UI tests and `Continue as Guest` assertion, while the 4 existing Google OAuth tests continue to pass or fail only if mocks changed.

- [ ] **Step 3: Implement redesigned `LoginPage` in `src/components/LoginPage.tsx`**

Build `LoginPage({ onLoginSuccess, onClose, isMandatory = false }: LoginPageProps)` with:
- State:
  - `authMode: "signin" | "signup" | "reset"` (default `"signin"`)
  - `fullName: string`, `email: string`, `password: string`, `showPassword: boolean`
  - `activeAction: null | "email" | "google"` (derives `const isLoading = activeAction !== null;`)
  - `configNotice: string | null`, `successNotice: string | null`
- Mode switch helper `switchMode(nextMode: AuthMode)`: updates `authMode`, clears `configNotice` & `successNotice`, and sets `showPassword(false)` when `nextMode === "reset"`.
- Shared session mapper `syncProfileFromSession(session: any, method: "google" | "email" = "google", isNewSignup = false)`:
  - Resolves `isSuperAdmin` / `app_metadata.role` -> `"admin"` or `"student"`.
  - Falls back cleanly for `name` (`full_name` -> `name` -> `fullName.trim()` -> email local part -> `"Student"`).
  - Calls `trackSignup(method, isAdmin)` when `isNewSignup`, else `trackLogin(method, isAdmin)`, then `onLoginSuccessRef.current(profile)`.
- Email submit handler `handleEmailSubmit(e: React.FormEvent)`:
  - Early return if `activeAction !== null`.
  - Trims `email`; validates non-empty & regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
  - For `signin` / `signup`, validates `password.length >= 6`.
  - Checks `isSupabaseConfigured()`; if false, sets `"Supabase credentials not configured in environment."`.
  - Executes `signInWithPassword`, `signUp` (passing `options: { data: { full_name: trimmedName }, emailRedirectTo: getOAuthRedirectUrl() }` when `trimmedName` present), or `resetPasswordForEmail(trimmedEmail, { redirectTo: getOAuthRedirectUrl() })` with clear error & verification notices.
- Google handler `handleGoogleLogin()` & `startBrowserOAuth()`: preserves exact native + Chrome Custom Tab + web OAuth flow, guarded by `activeAction !== null`.
- Guest handler `handleContinueAsGuest()`: calls `triggerHaptic("medium")`, `createGuestUserProfile()`, `onLoginSuccess(guest)`.
- Institutional Minimal Layout:
  - Outer full-screen scroll container (`bg-[#F8FAFC] dark:bg-[#130E26]` with subtle radial tint, safe-area top/bottom padding, centered flex layout that works seamlessly on mobile and desktop).
  - Top bar with optional `Skip` button (`!isMandatory && onClose`).
  - Compact institutional header: `AppLogo` (`size="lg"` `variant="icon"`), `DISHA PYQ` badge, dynamic `h1` (`Sign in to DISHA PYQ` / `Create your account` / `Reset password`), and concise 1-line subtitle (`Official PYQ Practice & Mock Test Portal`).
  - Single crisp card (`max-w-[400px]`, `rounded-2xl`, `bg-white dark:bg-[#1B1536]`, hairline border `border-slate-200/90 dark:border-[#31275E]`):
    - Segmented 2-tab pill (`Sign In` | `Create Account`) when `authMode !== "reset"`, or `Back to Sign In` header link when `authMode === "reset"`.
    - Clean labeled inputs with icons (`Mail`, `Lock`, `User`, `Eye`/`EyeOff` toggle) and `noValidate` on `<form>` so custom accessible notices handle validation uniformly.
    - Primary `#7045D8` submit button (`min-h-[46px]`).
    - Semantic inline notice banner (`role="status"` / `aria-live="polite"`).
    - Hairline `or` divider + `Continue with Google` button (`min-h-[46px]`).
  - Outside card footer: `Continue as Guest` button (`min-h-[44px]`), encrypted sync note, and `Terms of Service` / `Privacy Policy` links.

- [ ] **Step 4: Run tests, TypeScript check, and production Vite build**

Run:
1. `./node_modules/.bin/vitest run tests/login-native-fallback.test.tsx tests/native-stability.test.tsx`
   Expected: PASS (all tests across both files pass).
2. `./node_modules/.bin/tsc --noEmit`
   Expected: Exit 0, zero TypeScript errors.
3. `pnpm build`
   Expected: Production Vite bundle completes with exit 0.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/components/LoginPage.tsx tests/login-native-fallback.test.tsx tests/native-stability.test.tsx
git commit -m "feat(auth): redesign LoginPage with institutional minimal UI and email/password auth"
```

---

## Self-Review Check
- **Spec coverage:** Institutional minimal card, Email & Password (`Sign In`, `Create Account`, `Forgot password?`), Google Sign-In (native + OAuth fallback), Guest Mode (`Continue as Guest`), English-only UI, Light/Dark/AMOLED tokens, and test updates are all mapped to Task 1 and Task 2.
- **Type & name consistency:** `AuthMode`, `syncProfileFromSession`, `handleEmailSubmit`, `handleGoogleLogin`, `handleContinueAsGuest`, and `createSafeClient` names match across tasks.
- **Review Focus coverage:** All 5 failure modes (invalid input, double submit, unconfigured Supabase, `signUp` email confirmation with null session, and mode-switch notice reset) have explicit tests in Task 2 Step 1.
