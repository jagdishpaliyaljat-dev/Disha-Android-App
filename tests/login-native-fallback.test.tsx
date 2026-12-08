// @vitest-environment jsdom
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let deepLinkCallback: ((session: any) => void) | null = null;
let deepLinkErrorCallback: ((message: string) => void) | null = null;
let supabaseConfigured = true;
let nativePlatformFlag = true;

const {
  mockSignInWithOAuth,
  mockSignInWithPassword,
  mockSignUp,
  mockResetPasswordForEmail,
  mockUpdateUser,
  mockOpenOAuthBrowser,
  mockPerformNativeGoogleLogin,
  mockSaveNativeOrWebPassword,
  mockGetNativeSavedPassword,
} = vi.hoisted(() => ({
  mockSignInWithOAuth: vi.fn(async () => ({
    data: { url: 'https://eaidivceejkdqsshlraj.supabase.co/auth/v1/authorize?provider=google&redirect_to=com.rajexam.prep%3A%2F%2Fauth-callback' },
    error: null,
  })),
  mockSignInWithPassword: vi.fn(async () => ({
    data: {
      user: {
        id: 'email-user-1',
        email: 'student@disha.test',
        user_metadata: { full_name: 'Aarav Sharma' },
        created_at: '2026-12-07T00:00:00.000Z',
      },
      session: {
        user: {
          id: 'email-user-1',
          email: 'student@disha.test',
          user_metadata: { full_name: 'Aarav Sharma' },
          created_at: '2026-12-07T00:00:00.000Z',
        },
        access_token: 'email_access',
        refresh_token: 'email_refresh',
      },
    },
    error: null,
  })),
  mockSignUp: vi.fn(async () => ({
    data: {
      user: {
        id: 'signup-user-1',
        email: 'newstudent@disha.test',
        user_metadata: { full_name: 'Priya Verma' },
        created_at: '2026-12-07T00:00:00.000Z',
      },
      session: null,
    },
    error: null,
  })),
  mockResetPasswordForEmail: vi.fn(async () => ({
    data: {},
    error: null,
  })),
  mockUpdateUser: vi.fn(async () => ({
    data: { user: { id: 'email-user-1', email: 'student@disha.test' } },
    error: null,
  })),
  mockOpenOAuthBrowser: vi.fn(async () => {}),
  mockPerformNativeGoogleLogin: vi.fn(async () => ({
    success: false,
    error: 'Fallback to browser OAuth',
    isNative: true,
  })),
  mockSaveNativeOrWebPassword: vi.fn(async () => true),
  mockGetNativeSavedPassword: vi.fn(async () => null as { email: string; password: string } | null),
}));

vi.mock('../src/lib/supabase', () => ({
  isSupabaseConfigured: () => supabaseConfigured,
  supabase: {
    auth: {
      signInWithOAuth: mockSignInWithOAuth,
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      resetPasswordForEmail: mockResetPasswordForEmail,
      updateUser: mockUpdateUser,
    },
  },
}));

vi.mock('../src/utils/mobileAuthService', () => ({
  isNativePlatform: () => nativePlatformFlag,
  initNativeSocialLogin: vi.fn(async () => true),
  getOAuthRedirectUrl: () => 'com.rajexam.prep://auth-callback',
  openOAuthBrowser: mockOpenOAuthBrowser,
  performNativeGoogleLogin: mockPerformNativeGoogleLogin,
  saveNativeOrWebPassword: mockSaveNativeOrWebPassword,
  getNativeSavedPassword: mockGetNativeSavedPassword,
  registerMobileDeepLinkListener: (cb: (session: any) => void, onError?: (message: string) => void) => {
    deepLinkCallback = cb;
    deepLinkErrorCallback = onError || null;
    return () => {
      deepLinkCallback = null;
      deepLinkErrorCallback = null;
    };
  },
}));

import { LoginPage } from '../src/components/LoginPage';

function setInputValue(input: HTMLInputElement, value: string) {
  const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function findButton(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find((b) =>
    b.textContent?.trim().includes(text)
  );
}

describe('LoginPage Auth & Institutional Minimal UI Flows', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage?.removeItem('disha_last_login_email');
    supabaseConfigured = true;
    nativePlatformFlag = true;
    deepLinkCallback = null;
    deepLinkErrorCallback = null;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  test('clicking "Continue with Google" on native app never falls back to browser/website OAuth when native login fails', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const primaryBtn = findButton(container, 'Continue with Google');
    expect(primaryBtn).toBeTruthy();

    await act(async () => {
      primaryBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(mockPerformNativeGoogleLogin).toHaveBeenCalledTimes(1);
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
    expect(mockOpenOAuthBrowser).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Fallback to browser OAuth');
  });

  test('completes in-app login immediately when native Google bottom-sheet returns a valid session', async () => {
    mockPerformNativeGoogleLogin.mockResolvedValueOnce({
      success: true,
      isNative: true,
      session: {
        user: {
          id: 'native-google-123',
          email: 'jagdishpaliyaljat@gmail.com',
          user_metadata: { full_name: 'JAGDISH CHOUDHARY' },
          created_at: '2026-11-28T12:00:00.000Z',
        },
        access_token: 'native_access',
        refresh_token: 'native_refresh',
      },
    } as any);

    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    const primaryBtn = findButton(container, 'Continue with Google');
    await act(async () => {
      primaryBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 300));
    });

    expect(mockPerformNativeGoogleLogin).toHaveBeenCalledTimes(1);
    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'native-google-123',
        email: 'jagdishpaliyaljat@gmail.com',
      })
    );
  });

  test('completes login when mobile deep link callback receives authenticated session', async () => {
    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    expect(deepLinkCallback).toBeTruthy();

    await act(async () => {
      if (deepLinkCallback) {
        await deepLinkCallback({
          user: {
            id: 'google-user-999',
            email: 'jagdishpaliyaljat@gmail.com',
            user_metadata: {
              full_name: 'JAGDISH CHOUDHARY',
            },
            created_at: '2026-11-28T12:00:00.000Z',
          },
          access_token: 'valid_mock_access_token',
          refresh_token: 'valid_mock_refresh_token',
        });
      }
      await new Promise((r) => setTimeout(r, 200));
    });

    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'jagdishpaliyaljat@gmail.com',
        name: 'JAGDISH CHOUDHARY',
      })
    );
  });

  test('displays error notice when mobile deep link callback reports an OAuth error', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    expect(deepLinkErrorCallback).toBeTruthy();

    await act(async () => {
      deepLinkErrorCallback?.('access_denied');
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).toContain('Google Sign-In failed: access_denied');
  });

  test('renders institutional minimal UI with Sign In, Create Account, Continue with Google, and Continue as Guest (English-only)', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    expect(container.textContent).toContain('Sign In');
    expect(container.textContent).toContain('Create Account');
    expect(container.textContent).toContain('Continue with Google');
    expect(container.textContent).toContain('Continue as Guest');
    expect(container.textContent).not.toContain('Smart Analytics');
    expect(container.textContent).not.toContain('बिना लॉगिन जारी रखें');
  });

  test('signs in with email and password and calls onLoginSuccess with normalized user profile', async () => {
    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    expect(emailInput).toBeTruthy();
    expect(passwordInput).toBeTruthy();
    expect(form).toBeTruthy();

    await act(async () => {
      setInputValue(emailInput, '  student@disha.test  ');
      setInputValue(passwordInput, 'Password123');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: 'student@disha.test',
      password: 'Password123',
    });
    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'email-user-1',
        email: 'student@disha.test',
        name: 'Aarav Sharma',
        role: 'student',
      })
    );
  });

  test('validates empty/invalid email and short password without calling Supabase', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    await act(async () => {
      setInputValue(emailInput, 'not-an-email');
      setInputValue(passwordInput, '123456');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mockSignInWithPassword).not.toHaveBeenCalled();
    expect(container.textContent).toContain('valid email');

    await act(async () => {
      setInputValue(emailInput, 'valid@disha.test');
      setInputValue(passwordInput, '123');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mockSignInWithPassword).not.toHaveBeenCalled();
    expect(container.textContent).toContain('at least 6 characters');
  });

  test('creates account with Full Name and shows email verification notice when session is null', async () => {
    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    const createTab = findButton(container, 'Create Account');
    expect(createTab).toBeTruthy();

    await act(async () => {
      createTab!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const nameInput = container.querySelector('input[autocomplete="name"]') as HTMLInputElement;
    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    expect(nameInput).toBeTruthy();

    await act(async () => {
      setInputValue(nameInput, 'Priya Verma');
      setInputValue(emailInput, 'newstudent@disha.test');
      setInputValue(passwordInput, 'SecurePass99');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'newstudent@disha.test',
        password: 'SecurePass99',
        options: expect.objectContaining({
          data: { full_name: 'Priya Verma' },
        }),
      })
    );
    expect(onLoginSuccessMock).not.toHaveBeenCalled();
    expect(container.textContent?.toLowerCase()).toContain('check your email');
  });

  test('creates account and logs in immediately when signUp returns an active session', async () => {
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: {
          id: 'signup-user-2',
          email: 'instant@disha.test',
          user_metadata: { full_name: 'Rohan Meena' },
          created_at: '2026-12-07T00:00:00.000Z',
        },
        session: {
          user: {
            id: 'signup-user-2',
            email: 'instant@disha.test',
            user_metadata: { full_name: 'Rohan Meena' },
            created_at: '2026-12-07T00:00:00.000Z',
          },
          access_token: 'signup_access',
          refresh_token: 'signup_refresh',
        },
      },
      error: null,
    } as any);

    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    await act(async () => {
      setInputValue(emailInput, 'instant@disha.test');
      setInputValue(passwordInput, 'SecurePass99');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'signup-user-2',
        email: 'instant@disha.test',
        name: 'Rohan Meena',
      })
    );
  });

  test('sends password reset link via Forgot password flow', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const forgotBtn = findButton(container, 'Forgot password?');
    expect(forgotBtn).toBeTruthy();

    await act(async () => {
      forgotBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.querySelector('input[type="password"]')).toBeNull();
    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    await act(async () => {
      setInputValue(emailInput, 'reset@disha.test');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      'reset@disha.test',
      expect.objectContaining({ redirectTo: 'com.rajexam.prep://auth-callback' })
    );
    expect(container.textContent?.toLowerCase()).toContain('reset link');
  });

  test('blocks auth submission and shows config notice when Supabase is unconfigured', async () => {
    supabaseConfigured = false;

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    await act(async () => {
      setInputValue(emailInput, 'student@disha.test');
      setInputValue(passwordInput, 'Password123');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mockSignInWithPassword).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Supabase credentials not configured in environment.');
  });

  test('clears stale config/success notices and resets showPassword when switching modes', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const form = container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain('valid email');

    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).not.toContain('valid email');

    // Toggle showPassword on in Sign In, then enter Forgot password? -> showPassword resets when returning
    await act(async () => {
      findButton(container, 'Sign In')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const showBtn = container.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    expect(showBtn).toBeTruthy();
    await act(async () => {
      showBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect((container.querySelector('#login-password') as HTMLInputElement).type).toBe('text');

    await act(async () => {
      findButton(container, 'Forgot password?')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(emailInput, 'reset@disha.test');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(container.textContent?.toLowerCase()).toContain('reset link');

    await act(async () => {
      findButton(container, 'Back to Sign In')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent?.toLowerCase()).not.toContain('reset link');
    expect((container.querySelector('#login-password') as HTMLInputElement).type).toBe('password');
  });

  test('blocks mode switching, disables controls, and prevents duplicate or cross-provider submits while in flight', async () => {
    let resolveLogin!: (val: any) => void;
    mockSignInWithPassword.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} onClose={vi.fn()} isMandatory={false} />);
    });

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    await act(async () => {
      setInputValue(emailInput, 'student@disha.test');
      setInputValue(passwordInput, 'Password123');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mockSignInWithPassword).toHaveBeenCalledTimes(1);

    // Controls including mode tabs, Forgot password?, Google, Guest, and Skip must be disabled in flight
    expect(findButton(container, 'Create Account')!.disabled).toBe(true);
    expect(findButton(container, 'Sign In')!.disabled).toBe(true);
    expect(findButton(container, 'Forgot password?')!.disabled).toBe(true);
    expect(findButton(container, 'Continue with Google')!.disabled).toBe(true);
    expect(findButton(container, 'Continue as Guest')!.disabled).toBe(true);
    expect(findButton(container, 'Skip')!.disabled).toBe(true);

    // Attempting to click Create Account or Google while email is in flight does nothing
    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      findButton(container, 'Continue with Google')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('#login-fullname')).toBeNull();
    expect(mockPerformNativeGoogleLogin).not.toHaveBeenCalled();

    await act(async () => {
      resolveLogin({
        data: {
          user: { id: 'email-user-1', email: 'student@disha.test', created_at: '2026-12-07T00:00:00.000Z' },
          session: { user: { id: 'email-user-1', email: 'student@disha.test', created_at: '2026-12-07T00:00:00.000Z' } },
        },
        error: null,
      });
      await new Promise((r) => setTimeout(r, 50));
    });
  });

  test('shows error notice when signUp returns neither session nor user, and surfaces auth errors', async () => {
    mockSignUp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: null,
    } as any);

    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;

    await act(async () => {
      setInputValue(emailInput, 'ghost@disha.test');
      setInputValue(passwordInput, 'SecurePass99');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(onLoginSuccessMock).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Unable to create account. Please try again.');

    // Sign in non-credential error response surfaces directly
    await act(async () => {
      findButton(container, 'Sign In')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Email not confirmed' },
    } as any);
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(container.textContent).toContain('Email not confirmed');
  });

  test('blocks Create Account, Reset Password, and Google when Supabase is unconfigured and handles Skip button', async () => {
    supabaseConfigured = false;
    const onCloseMock = vi.fn();

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} onClose={onCloseMock} isMandatory={false} />);
    });

    // Google unconfigured
    await act(async () => {
      findButton(container, 'Continue with Google')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(mockPerformNativeGoogleLogin).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Supabase credentials not configured in environment.');

    // Create Account unconfigured
    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      setInputValue(container.querySelector('input[type="email"]') as HTMLInputElement, 'a@b.co');
      setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'Password123');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Supabase credentials not configured in environment.');

    // Reset unconfigured
    await act(async () => {
      findButton(container, 'Sign In')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      findButton(container, 'Forgot password?')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Supabase credentials not configured in environment.');

    // Skip calls onClose
    await act(async () => {
      findButton(container, 'Skip')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  test('continues as guest when clicking Continue as Guest', async () => {
    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    const guestBtn = findButton(container, 'Continue as Guest');
    expect(guestBtn).toBeTruthy();

    await act(async () => {
      guestBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'guest',
        role: 'student',
      })
    );
  });

  test('supports update-password recovery mode with confirmation validation and calls supabase.auth.updateUser', async () => {
    const onCloseMock = vi.fn();
    await act(async () => {
      root.render(
        <LoginPage
          onLoginSuccess={vi.fn()}
          onClose={onCloseMock}
          initialMode="update-password"
        />
      );
    });

    expect(container.textContent).toContain('Set a new password');
    const newPassInput = container.querySelector('#login-new-password') as HTMLInputElement;
    const confirmPassInput = container.querySelector('#login-confirm-password') as HTMLInputElement;
    expect(newPassInput).toBeTruthy();
    expect(confirmPassInput).toBeTruthy();

    // Mismatching passwords should be rejected without calling updateUser
    await act(async () => {
      setInputValue(newPassInput, 'NewPassword123');
      setInputValue(confirmPassInput, 'DifferentPass123');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Passwords do not match');

    // Matching valid passwords should call updateUser and close modal
    await act(async () => {
      setInputValue(confirmPassInput, 'NewPassword123');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'NewPassword123' });
    expect(container.textContent).toContain('Password updated successfully');
    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  test('does not invoke onClose (guest activation) when clicking Terms of Service or Privacy Policy', async () => {
    const onCloseMock = vi.fn();
    const originalLocation = window.location;
    const mockHrefSetter = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        get href() { return ''; },
        set href(val: string) { mockHrefSetter(val); },
      },
    });

    try {
      await act(async () => {
        root.render(<LoginPage onLoginSuccess={vi.fn()} onClose={onCloseMock} isMandatory={false} />);
      });

      await act(async () => {
        findButton(container, 'Terms of Service')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        findButton(container, 'Privacy Policy')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });

      expect(onCloseMock).not.toHaveBeenCalled();
      expect(mockHrefSetter).toHaveBeenCalledWith('/terms-of-service');
      expect(mockHrefSetter).toHaveBeenCalledWith('/privacy-policy');
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  test('enforces 44px+ touch targets on secondary controls and solid AMOLED-compatible dark classes', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} onClose={vi.fn()} isMandatory={false} />);
    });

    expect(findButton(container, 'Skip')!.className).toContain('min-h-[44px]');
    expect(findButton(container, 'Sign In')!.className).toContain('min-h-[44px]');
    expect(findButton(container, 'Create Account')!.className).toContain('min-h-[44px]');
    expect(findButton(container, 'Forgot password?')!.className).toContain('min-h-[44px]');
    const eyeBtn = container.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    expect(eyeBtn.className).toContain('w-11');
    expect(eyeBtn.className).toContain('h-11');
    expect(container.innerHTML).not.toContain('dark:bg-[#130E26]/70');
    expect(container.innerHTML).not.toContain('dark:bg-[#1B1536]/70');
    expect(container.innerHTML).not.toContain('dark:border-[#31275E]/70');
  });

  test('surfaces clean in-app notice on native Google error without opening browser/website OAuth', async () => {
    mockPerformNativeGoogleLogin.mockResolvedValueOnce({
      success: false,
      error: 'Google Sign-In is unavailable on this build. Please install the Play Store / official release APK or sign in with Email & Password.',
      isNative: true,
    });

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    await act(async () => {
      findButton(container, 'Continue with Google')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
    expect(mockOpenOAuthBrowser).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Google Sign-In is unavailable on this build.');
    expect(container.textContent).not.toContain('Opening browser Google Sign-In');
    expect(container.textContent).not.toContain('Instant 1-Click Login');
  });

  test('uses browser OAuth on web platform only (when not native Capacitor)', async () => {
    nativePlatformFlag = false;

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    await act(async () => {
      findButton(container, 'Continue with Google')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(mockPerformNativeGoogleLogin).not.toHaveBeenCalled();
    expect(mockSignInWithOAuth).toHaveBeenCalledTimes(1);
    expect(mockOpenOAuthBrowser).toHaveBeenCalledTimes(1);
  });

  test('surfaces error when web OAuth fails to launch on non-native browser', async () => {
    nativePlatformFlag = false;
    mockOpenOAuthBrowser.mockRejectedValueOnce(new Error('No browser available'));

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    await act(async () => {
      findButton(container, 'Continue with Google')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(container.textContent).toContain('Login error: No browser available');
  });

  test('auto-switches from Sign In to Create Account preserving Email & Password when account does not exist, then completes login with Full Name', async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    } as any);
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: {
          id: 'new-auto-user-1',
          email: 'freshuser@disha.test',
          user_metadata: { full_name: 'Kiran Rathore' },
          created_at: '2026-12-07T00:00:00.000Z',
        },
        session: {
          user: {
            id: 'new-auto-user-1',
            email: 'freshuser@disha.test',
            user_metadata: { full_name: 'Kiran Rathore' },
            created_at: '2026-12-07T00:00:00.000Z',
          },
          access_token: 'auto_access',
          refresh_token: 'auto_refresh',
        },
      },
      error: null,
    } as any);

    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    const emailInput = container.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;

    await act(async () => {
      setInputValue(emailInput, 'freshuser@disha.test');
      setInputValue(passwordInput, 'MyPass123');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });

    // Switched cleanly to Create Account with Email & Password preserved and Full Name visible
    const fullNameInput = container.querySelector('#login-fullname') as HTMLInputElement;
    expect(fullNameInput).toBeTruthy();
    expect((container.querySelector('#login-email') as HTMLInputElement).value).toBe('freshuser@disha.test');
    expect((container.querySelector('#login-password') as HTMLInputElement).value).toBe('MyPass123');
    expect(container.textContent).toContain('New account? Enter your full name below to continue.');

    await act(async () => {
      setInputValue(fullNameInput, 'Kiran Rathore');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'freshuser@disha.test',
        password: 'MyPass123',
        options: expect.objectContaining({ data: { full_name: 'Kiran Rathore' } }),
      })
    );
    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'new-auto-user-1',
        email: 'freshuser@disha.test',
        name: 'Kiran Rathore',
      })
    );
  });

  test('switches back to Sign In with clear error when auto-switched signup detects an already registered email', async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    } as any);
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: 'existing-id', email: 'taken@disha.test', identities: [] },
        session: null,
      },
      error: null,
    } as any);

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    await act(async () => {
      setInputValue(container.querySelector('input[type="email"]') as HTMLInputElement, 'taken@disha.test');
      setInputValue(container.querySelector('input[type="password"]') as HTMLInputElement, 'WrongPass123');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.querySelector('#login-fullname')).toBeTruthy();

    await act(async () => {
      setInputValue(container.querySelector('#login-fullname') as HTMLInputElement, 'Test User');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.querySelector('#login-fullname')).toBeNull();
    expect(container.textContent).toContain('This email is already registered.');
  });

  test('persists last login email, exposes autofill attributes, and invokes saveNativeOrWebPassword on login', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const form = container.querySelector('form') as HTMLFormElement;
    const emailInput = container.querySelector('#login-email') as HTMLInputElement;
    const passwordInput = container.querySelector('#login-password') as HTMLInputElement;

    expect(form.getAttribute('method')).toBe('post');
    expect(emailInput.getAttribute('name')).toBe('email');
    expect(emailInput.getAttribute('autocomplete')).toBe('username');
    expect(passwordInput.getAttribute('name')).toBe('password');
    expect(passwordInput.getAttribute('autocomplete')).toBe('current-password');

    await act(async () => {
      setInputValue(emailInput, 'saved@disha.test');
      setInputValue(passwordInput, 'SavedPass123');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(window.localStorage.getItem('disha_last_login_email')).toBe('saved@disha.test');
    expect(mockSaveNativeOrWebPassword).toHaveBeenCalledWith('saved@disha.test', 'SavedPass123');

    // Re-mount LoginPage: last email is pre-filled
    await act(async () => {
      root.unmount();
      root = ReactDOM.createRoot(container);
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    expect((container.querySelector('#login-email') as HTMLInputElement).value).toBe('saved@disha.test');
  });

  test('auto-signs in when Android PasswordVault returns saved credentials on mount', async () => {
    mockGetNativeSavedPassword.mockResolvedValueOnce({
      email: 'vault@disha.test',
      password: 'VaultPassword99',
    });

    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
      await new Promise((r) => setTimeout(r, 60));
    });

    expect(mockGetNativeSavedPassword).toHaveBeenCalledTimes(1);
    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: 'vault@disha.test',
      password: 'VaultPassword99',
    });
    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'email-user-1',
        email: 'student@disha.test',
      })
    );
  });

  test('keeps failed native token exchange in-app with error notice instead of opening website OAuth', async () => {
    mockPerformNativeGoogleLogin.mockResolvedValueOnce({
      success: false,
      idToken: 'mock.id.token',
      email: 'student@gmail.com',
      error: 'Audience mismatch',
      isNative: true,
    });

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    await act(async () => {
      findButton(container, 'Continue with Google')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(mockSignInWithOAuth).not.toHaveBeenCalled();
    expect(mockOpenOAuthBrowser).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Audience mismatch');
  });
});
