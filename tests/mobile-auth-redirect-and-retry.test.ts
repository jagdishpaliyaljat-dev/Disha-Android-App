// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const {
  mockSetSession,
  mockExchangeCodeForSession,
  mockSignInWithIdToken,
  mockBrowserClose,
  mockSocialInitialize,
  mockSocialLogin,
} = vi.hoisted(() => ({
  mockSetSession: vi.fn(),
  mockExchangeCodeForSession: vi.fn(),
  mockSignInWithIdToken: vi.fn(),
  mockBrowserClose: vi.fn(async () => {}),
  mockSocialInitialize: vi.fn(async () => {}),
  mockSocialLogin: vi.fn(),
}));

vi.mock('../src/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    auth: {
      setSession: mockSetSession,
      exchangeCodeForSession: mockExchangeCodeForSession,
      signInWithIdToken: mockSignInWithIdToken,
    },
  },
}));

vi.mock('@capacitor/browser', () => ({
  Browser: {
    open: vi.fn(async () => {}),
    close: mockBrowserClose,
  },
}));

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async () => ({ remove: vi.fn() })),
    getLaunchUrl: vi.fn(async () => null),
  },
}));

vi.mock('@capgo/capacitor-social-login', () => ({
  SocialLogin: {
    initialize: mockSocialInitialize,
    login: mockSocialLogin,
  },
}));

import {
  getOAuthRedirectUrl,
  handleIncomingAuthUrl,
  performNativeGoogleLogin,
  WEB_AUTH_CALLBACK_URL,
} from '../src/utils/mobileAuthService';

describe('Mobile Auth Redirect, Retry & Handover Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (window as any).Capacitor = {
      isNativePlatform: () => true,
    };
  });

  test('getOAuthRedirectUrl uses HTTPS auth-callback URL on native Android for reliable handover', () => {
    expect(getOAuthRedirectUrl()).toBe(WEB_AUTH_CALLBACK_URL);
    expect(WEB_AUTH_CALLBACK_URL).toBe('https://dishapyq.online/auth-callback');
  });

  test('handleIncomingAuthUrl deduplicates primary and fallback deep-link schemes sharing the same auth code', async () => {
    let resolveExchange!: (v: any) => void;
    mockExchangeCodeForSession.mockImplementationOnce(
      () => new Promise((res) => { resolveExchange = res; })
    );

    const primaryCb = vi.fn();
    const fallbackCb = vi.fn();

    const p1 = handleIncomingAuthUrl('com.rajexam.prep://auth-callback?code=pkce_code_123', primaryCb);
    const p2 = handleIncomingAuthUrl('disha2020://auth-callback?code=pkce_code_123', fallbackCb);

    resolveExchange({
      data: { session: { user: { id: 'u1', email: 'student@gmail.com' } } },
      error: null,
    });

    const [ok1, ok2] = await Promise.all([p1, p2]);
    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(mockExchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(primaryCb).toHaveBeenCalledTimes(1);
    expect(fallbackCb).toHaveBeenCalledTimes(1);
  });

  test('performNativeGoogleLogin retries signInWithIdToken once on transient timeout without reopening Google picker', async () => {
    mockSocialLogin.mockResolvedValueOnce({
      result: {
        idToken: 'header.' + btoa(JSON.stringify({ email: 'student@gmail.com', name: 'Student' })) + '.sig',
        profile: { email: 'student@gmail.com', name: 'Student' },
      },
    });

    mockSignInWithIdToken
      .mockResolvedValueOnce({
        data: { session: null },
        error: { message: 'Supabase request timed out after 30s' },
      })
      .mockResolvedValueOnce({
        data: {
          session: {
            user: { id: 'u-retry-1', email: 'student@gmail.com' },
            access_token: 'acc',
            refresh_token: 'ref',
          },
        },
        error: null,
      });

    const res = await performNativeGoogleLogin();
    expect(res.success).toBe(true);
    expect(res.session?.user?.email).toBe('student@gmail.com');
    expect(mockSocialLogin).toHaveBeenCalledTimes(1);
    expect(mockSignInWithIdToken).toHaveBeenCalledTimes(2);
  });

  test('performNativeGoogleLogin returns decoded email on non-transient failure for login_hint fallback', async () => {
    mockSocialLogin.mockResolvedValueOnce({
      result: {
        idToken: 'header.' + btoa(JSON.stringify({ email: 'hint@gmail.com', name: 'Hint User' })) + '.sig',
        profile: { email: 'hint@gmail.com', name: 'Hint User' },
      },
    });

    mockSignInWithIdToken.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'Unacceptable audience in id_token' },
    });

    const res = await performNativeGoogleLogin();
    expect(res.success).toBe(false);
    expect(res.email).toBe('hint@gmail.com');
    expect(res.idToken).toBeTruthy();
    expect(mockSignInWithIdToken).toHaveBeenCalledTimes(1);
  });

  test('performNativeGoogleLogin falls back in-app to NativeGoogleSignIn Play Services when CredentialManager fails on Android 10-14', async () => {
    const mockPlayServicesSignIn = vi.fn(async () => ({
      success: true,
      idToken: 'header.' + btoa(JSON.stringify({ email: 'android10@gmail.com', name: 'Ravi Kumar' })) + '.sig',
      email: 'android10@gmail.com',
    }));

    (window as any).Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        NativeGoogleSignIn: {
          signIn: mockPlayServicesSignIn,
        },
      },
    };

    mockSocialLogin.mockRejectedValueOnce(
      new Error('getCredentialAsync no provider dependencies found - please ensure the desired provider dependencies are added')
    );

    mockSignInWithIdToken.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: 'u-android10', email: 'android10@gmail.com' },
          access_token: 'acc_ps',
          refresh_token: 'ref_ps',
        },
      },
      error: null,
    });

    const res = await performNativeGoogleLogin();
    expect(res.success).toBe(true);
    expect(res.session?.user?.email).toBe('android10@gmail.com');
    expect(mockPlayServicesSignIn).toHaveBeenCalledTimes(1);
    expect(mockSignInWithIdToken).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'google', token: expect.stringContaining('header.') })
    );
  });

  test('performNativeGoogleLogin propagates cancellation from NativeGoogleSignIn Play Services fallback', async () => {
    const mockPlayServicesSignIn = vi.fn(async () => ({
      success: false,
      cancelled: true,
    }));

    (window as any).Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        NativeGoogleSignIn: {
          signIn: mockPlayServicesSignIn,
        },
      },
    };

    mockSocialLogin.mockRejectedValueOnce(new Error('No credentials available'));

    const res = await performNativeGoogleLogin();
    expect(res.success).toBe(false);
    expect(res.cancelled).toBe(true);
    expect(mockPlayServicesSignIn).toHaveBeenCalledTimes(1);
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  test('public/auth-callback.html is English-only and bridges to com.rajexam.prep and intent:// schemes', () => {
    const htmlPath = path.resolve(import.meta.dirname, '../public/auth-callback.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    expect(html).toContain('Google Sign-In Successful');
    expect(html).toContain('Open Disha PYQ App');
    expect(html).toContain('com.rajexam.prep://auth-callback');
    expect(html).toContain('intent://auth-callback');
    expect(html).toContain('disha2020://auth-callback');
    expect(html).not.toContain('Google लॉगिन सफल');
  });
});
