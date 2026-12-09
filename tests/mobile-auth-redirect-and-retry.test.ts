// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const {
  mockSetSession,
  mockExchangeCodeForSession,
  mockBrowserClose,
} = vi.hoisted(() => ({
  mockSetSession: vi.fn(),
  mockExchangeCodeForSession: vi.fn(),
  mockBrowserClose: vi.fn(async () => {}),
}));

vi.mock('../src/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    auth: {
      setSession: mockSetSession,
      exchangeCodeForSession: mockExchangeCodeForSession,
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

import {
  getOAuthRedirectUrl,
  handleIncomingAuthUrl,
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

  test('public/auth-callback.html is English-only and bridges to com.rajexam.prep and intent:// schemes', () => {
    const htmlPath = path.resolve(import.meta.dirname, '../public/auth-callback.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    expect(html).toContain('Sign-In Successful');
    expect(html).not.toContain('Google Sign-In Successful');
    expect(html).toContain('Open Disha PYQ App');
    expect(html).toContain('com.rajexam.prep://auth-callback');
    expect(html).toContain('intent://auth-callback');
    expect(html).toContain('disha2020://auth-callback');
    expect(html).not.toContain('Google लॉगिन सफल');
  });
});
