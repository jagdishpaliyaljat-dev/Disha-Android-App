// @vitest-environment jsdom
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let deepLinkCallback: ((session: any) => void) | null = null;
let deepLinkErrorCallback: ((message: string) => void) | null = null;
let supabaseConfigured = true;
let nativePlatformFlag = true;
let mockSupabaseUrl: string | undefined = undefined;
let mockSupabaseAnonKey: string | undefined = undefined;

const {
  mockSignInWithPassword,
  mockSetSession,
  mockSignUp,
  mockResetPasswordForEmail,
  mockUpdateUser,
  mockSaveNativeOrWebPassword,
  mockGetNativeSavedPassword,
} = vi.hoisted(() => ({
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
  mockSetSession: vi.fn(async () => ({
    data: { user: null, session: null },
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
  mockSaveNativeOrWebPassword: vi.fn(async () => true),
  mockGetNativeSavedPassword: vi.fn(async () => null as { email: string; password: string } | null),
}));

vi.mock('../src/lib/supabase', () => ({
  get SUPABASE_URL() {
    return mockSupabaseUrl;
  },
  get SUPABASE_ANON_KEY() {
    return mockSupabaseAnonKey;
  },
  isSupabaseConfigured: () => supabaseConfigured,
  supabase: {
    auth: {
      signInWithPassword: mockSignInWithPassword,
      setSession: mockSetSession,
      signUp: mockSignUp,
      resetPasswordForEmail: mockResetPasswordForEmail,
      updateUser: mockUpdateUser,
    },
  },
}));

vi.mock('../src/utils/mobileAuthService', () => ({
  isNativePlatform: () => nativePlatformFlag,
  getOAuthRedirectUrl: () => 'com.rajexam.prep://auth-callback',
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
    mockSupabaseUrl = undefined;
    mockSupabaseAnonKey = undefined;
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

  test('displays error notice when mobile deep link callback reports an auth error', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    expect(deepLinkErrorCallback).toBeTruthy();

    await act(async () => {
      deepLinkErrorCallback?.('access_denied');
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).toContain('Sign-In failed: access_denied');
  });

  test('renders DISHA PYQ mockup UI with Welcome Back, Login, Create Account, Forgot Password?, and Continue as Guest', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    expect(container.textContent).toContain('Welcome Back');
    expect(container.textContent).toContain('Login to continue');
    expect(container.textContent).toContain('Login');
    expect(container.textContent).toContain('Forgot Password?');
    expect(container.textContent).toContain('Create Account');
    expect(container.textContent).toContain('Continue as Guest');
    expect(container.textContent).toContain('Prepare');
    expect(container.textContent).toContain('Practice');
    expect(container.textContent).toContain('Excel');
    expect(container.querySelector('img[src="/brand-logo-transparent.png"]')).toBeTruthy();
    expect(container.textContent).not.toContain('Continue with Google');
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
    const mobileInput = container.querySelector('#login-mobile') as HTMLInputElement;
    const passwordInput = container.querySelector('#login-password') as HTMLInputElement;
    const confirmInput = container.querySelector('#login-confirm-password') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    expect(nameInput).toBeTruthy();
    expect(mobileInput).toBeTruthy();
    expect(confirmInput).toBeTruthy();

    await act(async () => {
      setInputValue(nameInput, 'Priya Verma');
      setInputValue(emailInput, 'newstudent@disha.test');
      setInputValue(mobileInput, '9876543211');
      setInputValue(passwordInput, 'SecurePass99');
      setInputValue(confirmInput, 'SecurePass99');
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
          data: { full_name: 'Priya Verma', phone: '9876543211' },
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
          user_metadata: { full_name: 'Rohan Meena', phone: '9876543212' },
          created_at: '2026-12-07T00:00:00.000Z',
        },
        session: {
          user: {
            id: 'signup-user-2',
            email: 'instant@disha.test',
            user_metadata: { full_name: 'Rohan Meena', phone: '9876543212' },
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
    const mobileInput = container.querySelector('#login-mobile') as HTMLInputElement;
    const passwordInput = container.querySelector('#login-password') as HTMLInputElement;
    const confirmInput = container.querySelector('#login-confirm-password') as HTMLInputElement;
    const form = container.querySelector('form') as HTMLFormElement;

    await act(async () => {
      setInputValue(emailInput, 'instant@disha.test');
      setInputValue(mobileInput, '9876543212');
      setInputValue(passwordInput, 'SecurePass99');
      setInputValue(confirmInput, 'SecurePass99');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'signup-user-2',
        email: 'instant@disha.test',
        phone: '9876543212',
        name: 'Rohan Meena',
      })
    );
  });

  test('sends password reset link via Forgot Password flow', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const forgotBtn = findButton(container, 'Forgot Password?');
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

    // Back chevron returns from Create Account to Login
    await act(async () => {
      (container.querySelector('button[aria-label="Back to Login"]') as HTMLButtonElement).dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    const showBtn = container.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    expect(showBtn).toBeTruthy();
    await act(async () => {
      showBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect((container.querySelector('#login-password') as HTMLInputElement).type).toBe('text');

    await act(async () => {
      findButton(container, 'Forgot Password?')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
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
      (container.querySelector('button[aria-label="Back to Login"]') as HTMLButtonElement).dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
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

    // Controls including mode switch, Forgot Password?, and Guest must be disabled in flight
    expect(findButton(container, 'Create Account')!.disabled).toBe(true);
    expect((container.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    expect(findButton(container, 'Forgot Password?')!.disabled).toBe(true);
    expect(findButton(container, 'Continue as Guest')!.disabled).toBe(true);

    // Attempting to click Create Account while email is in flight does nothing
    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('#login-fullname')).toBeNull();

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
    const mobileInput = container.querySelector('#login-mobile') as HTMLInputElement;
    const passwordInput = container.querySelector('#login-password') as HTMLInputElement;
    const confirmInput = container.querySelector('#login-confirm-password') as HTMLInputElement;

    await act(async () => {
      setInputValue(emailInput, 'ghost@disha.test');
      setInputValue(mobileInput, '9876543213');
      setInputValue(passwordInput, 'SecurePass99');
      setInputValue(confirmInput, 'SecurePass99');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(onLoginSuccessMock).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Unable to create account. Please try again.');

    // Sign in non-credential error response surfaces directly
    await act(async () => {
      findButton(container, 'Login')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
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

  test('blocks Create Account and Reset Password when Supabase is unconfigured', async () => {
    supabaseConfigured = false;
    const onCloseMock = vi.fn();

    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} onClose={onCloseMock} isMandatory={false} />);
    });

    // Create Account unconfigured
    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      setInputValue(container.querySelector('input[type="email"]') as HTMLInputElement, 'a@b.co');
      setInputValue(container.querySelector('#login-mobile') as HTMLInputElement, '9876543214');
      setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'Password123');
      setInputValue(container.querySelector('#login-confirm-password') as HTMLInputElement, 'Password123');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Supabase credentials not configured in environment.');

    // Reset unconfigured
    await act(async () => {
      findButton(container, 'Login')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      findButton(container, 'Forgot Password?')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Supabase credentials not configured in environment.');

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

    expect(container.textContent).toContain('Set New Password');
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
        container.querySelector('a[href="/terms-of-service"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        container.querySelector('a[href="/privacy-policy"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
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

  test('enforces 44px+ touch targets on secondary controls and solid dark classes', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} onClose={vi.fn()} isMandatory={false} />);
    });

    expect((container.querySelector('button[type="submit"]') as HTMLButtonElement).className).toMatch(/min-h-\[(44|48|52|54)px\]/);
    expect(findButton(container, 'Create Account')!.className).toContain('min-h-[44px]');
    expect(findButton(container, 'Forgot Password?')!.className).toMatch(/min-h-\[(44|48)px\]/);
    const eyeBtn = container.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    expect(eyeBtn.className).toMatch(/\bw-1[12]\b/);
    expect(eyeBtn.className).toMatch(/\bh-1[12]\b/);
    expect(container.innerHTML).not.toContain('dark:bg-[#130E26]/70');
    expect(container.innerHTML).not.toContain('dark:bg-[#1B1536]/70');
    expect(container.innerHTML).not.toContain('dark:border-[#31275E]/70');
  });

  test('stays on Sign In with a clear notice on invalid credentials (no auto-switch), then manual Create Account switch preserves Email & Password and completes signup with Full Name', async () => {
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

    // Audit P2: no auto-switch on invalid credentials (wrong-password and
    // unknown-account are indistinguishable in Supabase's error). The user
    // stays on Sign In with a clear notice and switches manually.
    expect(container.querySelector('#login-fullname')).toBeNull();
    expect(container.textContent).toContain('Incorrect email/mobile or password');
    expect((container.querySelector('#login-email') as HTMLInputElement).value).toBe('freshuser@disha.test');
    expect((container.querySelector('#login-password') as HTMLInputElement).value).toBe('MyPass123');

    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const fullNameInput = container.querySelector('#login-fullname') as HTMLInputElement;
    const mobileInput = container.querySelector('#login-mobile') as HTMLInputElement;
    expect(fullNameInput).toBeTruthy();
    expect(mobileInput).toBeTruthy();
    expect((container.querySelector('#login-email') as HTMLInputElement).value).toBe('freshuser@disha.test');
    expect((container.querySelector('#login-password') as HTMLInputElement).value).toBe('MyPass123');

    await act(async () => {
      setInputValue(fullNameInput, 'Kiran Rathore');
      setInputValue(mobileInput, '9876543215');
      setInputValue(container.querySelector('#login-confirm-password') as HTMLInputElement, 'MyPass123');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'freshuser@disha.test',
        password: 'MyPass123',
        options: expect.objectContaining({ data: { full_name: 'Kiran Rathore', phone: '9876543215' } }),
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

  test('switches back to Sign In with clear error when manual signup detects an already registered email', async () => {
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

    // No auto-switch: still on Sign In until the user taps Create Account.
    expect(container.querySelector('#login-fullname')).toBeNull();
    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('#login-fullname')).toBeTruthy();

    await act(async () => {
      setInputValue(container.querySelector('#login-fullname') as HTMLInputElement, 'Test User');
      setInputValue(container.querySelector('#login-mobile') as HTMLInputElement, '9876543216');
      setInputValue(container.querySelector('#login-confirm-password') as HTMLInputElement, 'WrongPass123');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(container.querySelector('#login-fullname')).toBeNull();
    expect(container.textContent).toContain('This email is already registered.');
  });

  test('does NOT persist the login identifier in plaintext localStorage, exposes autofill attributes, and invokes saveNativeOrWebPassword on login', async () => {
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

    // Audit P2: identifier must NOT be stored in plaintext localStorage.
    expect(window.localStorage.getItem('disha_last_login_email')).toBeNull();
    expect(mockSaveNativeOrWebPassword).toHaveBeenCalledWith('saved@disha.test', 'SavedPass123');

    // Re-mount LoginPage: identifier is NOT pre-filled from plaintext storage
    await act(async () => {
      root.unmount();
      root = ReactDOM.createRoot(container);
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    expect((container.querySelector('#login-email') as HTMLInputElement).value).toBe('');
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

  test('supports 10-digit mobile number sign-in, moves mobile on Create Account switch, and requires email for signup', async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    } as any);
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: {
          id: 'mobile-user-1',
          email: 'rahul@disha.test',
          user_metadata: { full_name: 'Rahul Meena', phone: '9876543210' },
          created_at: '2026-12-09T00:00:00.000Z',
        },
        session: {
          user: {
            id: 'mobile-user-1',
            email: 'rahul@disha.test',
            user_metadata: { full_name: 'Rahul Meena', phone: '9876543210' },
            created_at: '2026-12-09T00:00:00.000Z',
          },
          access_token: 'mobile_access',
          refresh_token: 'mobile_refresh',
        },
      },
      error: null,
    } as any);

    const onLoginSuccessMock = vi.fn();
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
    });

    const identifierInput = container.querySelector('#login-email') as HTMLInputElement;
    const passwordInput = container.querySelector('#login-password') as HTMLInputElement;

    await act(async () => {
      setInputValue(identifierInput, '+91 98765 43210');
      setInputValue(passwordInput, 'MobilePass123');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: '9876543210@phone.disha.app',
      password: 'MobilePass123',
    });

    // No auto-switch on invalid credentials — manual Create Account tap.
    expect(container.querySelector('#login-fullname')).toBeNull();
    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const fullNameInput = container.querySelector('#login-fullname') as HTMLInputElement;
    const mobileInput = container.querySelector('#login-mobile') as HTMLInputElement;
    const emailInput = container.querySelector('#login-email') as HTMLInputElement;
    expect(fullNameInput).toBeTruthy();
    expect(mobileInput.value).toBe('9876543210');
    expect(emailInput.value).toBe('');

    await act(async () => {
      setInputValue(fullNameInput, 'Rahul Meena');
    });

    // Mobile-only signup MUST be blocked until valid email is entered.
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(mockSignUp).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Please enter a valid email address.');

    await act(async () => {
      setInputValue(emailInput, 'rahul@disha.test');
      setInputValue(container.querySelector('#login-confirm-password') as HTMLInputElement, 'MobilePass123');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'rahul@disha.test',
        password: 'MobilePass123',
        options: expect.objectContaining({
          data: { full_name: 'Rahul Meena', phone: '9876543210' },
        }),
      })
    );
    expect(window.localStorage.getItem('disha_last_login_email')).toBeNull();
    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'mobile-user-1',
        email: 'rahul@disha.test',
        phone: '9876543210',
        name: 'Rahul Meena',
      })
    );
  });

  test('blocks password reset link for mobile-only identifiers with clear notice', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    await act(async () => {
      findButton(container, 'Forgot Password?')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await act(async () => {
      setInputValue(container.querySelector('#login-email') as HTMLInputElement, '9876543210');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Password reset link requires a valid email address');
  });

  test('links both email and mobile number during signup into a single unified account', async () => {
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: {
          id: 'unified-user-1',
          email: 'anita@disha.test',
          user_metadata: { full_name: 'Anita Sharma', phone: '9829012345' },
          created_at: '2026-12-09T00:00:00.000Z',
        },
        session: {
          user: {
            id: 'unified-user-1',
            email: 'anita@disha.test',
            user_metadata: { full_name: 'Anita Sharma', phone: '9829012345' },
            created_at: '2026-12-09T00:00:00.000Z',
          },
          access_token: 'u_access',
          refresh_token: 'u_refresh',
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

    const mobileInput = container.querySelector('#login-mobile') as HTMLInputElement;
    expect(mobileInput).toBeTruthy();

    await act(async () => {
      setInputValue(container.querySelector('#login-fullname') as HTMLInputElement, 'Anita Sharma');
      setInputValue(container.querySelector('#login-email') as HTMLInputElement, 'anita@disha.test');
      setInputValue(mobileInput, '9829012345');
      setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'Unified123');
      setInputValue(container.querySelector('#login-confirm-password') as HTMLInputElement, 'Unified123');
    });

    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'anita@disha.test',
        password: 'Unified123',
        options: expect.objectContaining({
          data: { full_name: 'Anita Sharma', phone: '9829012345' },
        }),
      })
    );
    expect(onLoginSuccessMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'unified-user-1',
        email: 'anita@disha.test',
        phone: '9829012345',
      })
    );
  });

  test('logs into a linked email+phone account using mobile number via phone-email-login Edge Function', async () => {
    mockSupabaseUrl = 'https://mock.supabase.co';
    mockSupabaseAnonKey = 'mock-anon-key-123456';

    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        session: {
          access_token: 'edge_access_123',
          refresh_token: 'edge_refresh_456',
          user: {
            id: 'unified-user-1',
            email: 'anita@disha.test',
            user_metadata: { full_name: 'Anita Sharma', phone: '9829012345' },
          },
        },
      }),
    }));
    (globalThis as any).fetch = fetchSpy;

    mockSetSession.mockResolvedValueOnce({
      data: {
        user: {
          id: 'unified-user-1',
          email: 'anita@disha.test',
          user_metadata: { full_name: 'Anita Sharma', phone: '9829012345' },
          created_at: '2026-12-09T00:00:00.000Z',
        },
        session: {
          user: {
            id: 'unified-user-1',
            email: 'anita@disha.test',
            user_metadata: { full_name: 'Anita Sharma', phone: '9829012345' },
            created_at: '2026-12-09T00:00:00.000Z',
          },
          access_token: 'edge_access_123',
          refresh_token: 'edge_refresh_456',
        },
      },
      error: null,
    } as any);

    try {
      const onLoginSuccessMock = vi.fn();
      await act(async () => {
        root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
      });

      await act(async () => {
        setInputValue(container.querySelector('#login-email') as HTMLInputElement, '9829012345');
        setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'Unified123');
      });

      await act(async () => {
        container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 50));
      });

      expect(fetchSpy).toHaveBeenCalledWith(
        'https://mock.supabase.co/functions/v1/phone-email-login',
        expect.objectContaining({
          method: 'POST',
        })
      );
      expect(mockSetSession).toHaveBeenCalledWith({
        access_token: 'edge_access_123',
        refresh_token: 'edge_refresh_456',
      });
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
      expect(onLoginSuccessMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'unified-user-1',
          email: 'anita@disha.test',
          phone: '9829012345',
        })
      );
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
  });

  test('enforces Create Account mockup field order, Confirm Password match validation, independent eye toggle, and light-locked canvas', async () => {
    await act(async () => {
      root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
    });

    const lightRoot = container.firstElementChild as HTMLElement;
    expect(lightRoot.style.colorScheme).toBe('light');

    await act(async () => {
      findButton(container, 'Create Account')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain('Create Account');
    expect(container.textContent).toContain('Start your preparation journey');
    expect(container.textContent).toContain('Register');
    expect(container.textContent).toContain('Already have an account?');

    const inputs = Array.from(container.querySelectorAll('form input')) as HTMLInputElement[];
    expect(inputs.map((el) => el.placeholder)).toEqual([
      'Full Name',
      'Mobile Number',
      'Email Address',
      'Create Password',
      'Confirm Password',
    ]);

    const toggleConfirm = container.querySelector('button[aria-label="Show confirm password"]') as HTMLButtonElement;
    expect(toggleConfirm).toBeTruthy();
    await act(async () => {
      toggleConfirm.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect((container.querySelector('#login-confirm-password') as HTMLInputElement).type).toBe('text');
    expect((container.querySelector('#login-password') as HTMLInputElement).type).toBe('password');

    await act(async () => {
      setInputValue(container.querySelector('#login-fullname') as HTMLInputElement, 'Devika Joshi');
      setInputValue(container.querySelector('#login-mobile') as HTMLInputElement, '9829099887');
      setInputValue(container.querySelector('#login-email') as HTMLInputElement, 'devika@disha.test');
      setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'StrongPass1');
      setInputValue(container.querySelector('#login-confirm-password') as HTMLInputElement, 'WrongMatch2');
    });
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mockSignUp).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Passwords do not match.');
  });

  test('directly opens Create Account UI when email account is not found, preserving email & password and completing registration', async () => {
    mockSupabaseUrl = 'https://mock.supabase.co';
    mockSupabaseAnonKey = 'mock-anon-key-123456';

    const originalFetch = globalThis.fetch;
    const fetchSpy = vi.fn(async () => ({
      ok: false,
      status: 404,
      json: async () => ({
        error: 'Account not found. Please create an account.',
        code: 'ACCOUNT_NOT_FOUND',
      }),
    }));
    (globalThis as any).fetch = fetchSpy;

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    } as any);
    mockSignUp.mockResolvedValueOnce({
      data: {
        user: {
          id: 'auto-email-1',
          email: 'newbie@disha.test',
          user_metadata: { full_name: 'Vikram Singh', phone: '9876501234' },
          created_at: '2026-12-30T00:00:00.000Z',
        },
        session: {
          user: {
            id: 'auto-email-1',
            email: 'newbie@disha.test',
            user_metadata: { full_name: 'Vikram Singh', phone: '9876501234' },
            created_at: '2026-12-30T00:00:00.000Z',
          },
          access_token: 'new_access',
          refresh_token: 'new_refresh',
        },
      },
      error: null,
    } as any);

    try {
      const onLoginSuccessMock = vi.fn();
      await act(async () => {
        root.render(<LoginPage onLoginSuccess={onLoginSuccessMock} isMandatory={true} />);
      });

      await act(async () => {
        setInputValue(container.querySelector('#login-email') as HTMLInputElement, 'newbie@disha.test');
        setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'FreshPass123');
      });

      await act(async () => {
        container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 50));
      });

      expect(fetchSpy).toHaveBeenCalledWith(
        'https://mock.supabase.co/functions/v1/phone-email-login',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ email: 'newbie@disha.test', password: 'FreshPass123' }),
        })
      );

      // Should have auto-switched directly to Create Account UI
      expect(container.textContent).toContain('Create Account');
      expect(container.textContent).toContain('No account found for this email');
      expect(container.querySelector('#login-fullname')).toBeTruthy();
      expect((container.querySelector('#login-email') as HTMLInputElement).value).toBe('newbie@disha.test');
      expect((container.querySelector('#login-password') as HTMLInputElement).value).toBe('FreshPass123');

      await act(async () => {
        setInputValue(container.querySelector('#login-fullname') as HTMLInputElement, 'Vikram Singh');
        setInputValue(container.querySelector('#login-mobile') as HTMLInputElement, '9876501234');
        setInputValue(container.querySelector('#login-confirm-password') as HTMLInputElement, 'FreshPass123');
      });

      await act(async () => {
        container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 50));
      });

      expect(mockSignUp).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'newbie@disha.test',
          password: 'FreshPass123',
          options: expect.objectContaining({
            data: { full_name: 'Vikram Singh', phone: '9876501234' },
          }),
        })
      );
      expect(onLoginSuccessMock).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'auto-email-1', email: 'newbie@disha.test' })
      );
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
  });

  test('directly opens Create Account UI when mobile account is not found, moving phone to mobile field and preserving password', async () => {
    mockSupabaseUrl = 'https://mock.supabase.co';
    mockSupabaseAnonKey = 'mock-anon-key-123456';

    const originalFetch = globalThis.fetch;
    (globalThis as any).fetch = vi.fn(async () => ({
      ok: false,
      status: 404,
      json: async () => ({
        error: 'Account not found. Please create an account.',
        code: 'ACCOUNT_NOT_FOUND',
      }),
    }));

    try {
      await act(async () => {
        root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
      });

      await act(async () => {
        setInputValue(container.querySelector('#login-email') as HTMLInputElement, '+91 98765 43210');
        setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'NewMobile123');
      });

      await act(async () => {
        container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 50));
      });

      expect(mockSignInWithPassword).not.toHaveBeenCalled();
      expect(container.querySelector('#login-fullname')).toBeTruthy();
      expect((container.querySelector('#login-mobile') as HTMLInputElement).value).toBe('9876543210');
      expect((container.querySelector('#login-email') as HTMLInputElement).value).toBe('');
      expect((container.querySelector('#login-password') as HTMLInputElement).value).toBe('NewMobile123');
      expect(container.textContent).toContain('No account found for');
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
  });

  test('stays on Sign In with wrong-password message when existing account password is incorrect (email & mobile)', async () => {
    mockSupabaseUrl = 'https://mock.supabase.co';
    mockSupabaseAnonKey = 'mock-anon-key-123456';

    const originalFetch = globalThis.fetch;
    (globalThis as any).fetch = vi.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({
        error: 'Incorrect password. Please try again.',
        code: 'INVALID_PASSWORD',
      }),
    }));

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    } as any);

    try {
      await act(async () => {
        root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
      });

      // Email wrong password
      await act(async () => {
        setInputValue(container.querySelector('#login-email') as HTMLInputElement, 'existing@disha.test');
        setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'WrongPass123');
      });
      await act(async () => {
        container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(container.querySelector('#login-fullname')).toBeNull();
      expect(container.textContent).toContain('Incorrect password. Please try again or tap Forgot Password?');

      // Mobile wrong password
      await act(async () => {
        setInputValue(container.querySelector('#login-email') as HTMLInputElement, '9829012345');
        setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'WrongPass123');
      });
      await act(async () => {
        container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 50));
      });
      expect(container.querySelector('#login-fullname')).toBeNull();
      expect(container.textContent).toContain('Incorrect password. Please try again or tap Forgot Password?');
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
  });

  test('does not auto-switch on platform 404 without ACCOUNT_NOT_FOUND code and falls back to direct login', async () => {
    mockSupabaseUrl = 'https://mock.supabase.co';
    mockSupabaseAnonKey = 'mock-anon-key-123456';

    const originalFetch = globalThis.fetch;
    (globalThis as any).fetch = vi.fn(async () => ({
      ok: false,
      status: 404,
      json: async () => ({
        code: 'NOT_FOUND',
        message: 'Requested function was not found',
      }),
    }));

    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    } as any);

    try {
      await act(async () => {
        root.render(<LoginPage onLoginSuccess={vi.fn()} isMandatory={true} />);
      });

      await act(async () => {
        setInputValue(container.querySelector('#login-email') as HTMLInputElement, '9876543210');
        setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'SomePass123');
      });
      await act(async () => {
        container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 50));
      });

      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: '9876543210@phone.disha.app',
        password: 'SomePass123',
      });
      expect(container.querySelector('#login-fullname')).toBeNull();
      expect(container.textContent).toContain('Incorrect email/mobile or password');
    } finally {
      (globalThis as any).fetch = originalFetch;
    }
  });
});
