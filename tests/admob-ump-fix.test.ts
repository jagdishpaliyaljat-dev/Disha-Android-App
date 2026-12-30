// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isNativePlatform: vi.fn(() => true),
  requestConsentInfo: vi.fn(),
  showConsentForm: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: mocks.isNativePlatform,
    getPlatform: () => 'android',
    registerPlugin: () => ({}),
  },
}));

vi.mock('@capacitor-community/admob', () => ({
  AdMob: {
    requestConsentInfo: mocks.requestConsentInfo,
    showConsentForm: mocks.showConsentForm,
    initialize: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
  },
  AdmobConsentDebugGeography: { EEA: 1 },
  BannerAdPosition: { BOTTOM_CENTER: 'BOTTOM_CENTER' },
  BannerAdSize: { ADAPTIVE_BANNER: 'ADAPTIVE_BANNER' },
  BannerAdPluginEvents: {},
  InterstitialAdPluginEvents: {},
  RewardAdPluginEvents: {},
  MaxAdContentRating: { General: 'G', ParentalGuidance: 'PG', Teen: 'T', MatureAudience: 'MA' },
}));

import {
  clearAdMobErrorLog,
  getAdMobErrorLog,
  getLastAdMobError,
  isUmpNoFormConfiguredError,
  recordAdMobError,
  requestUmpConsent,
} from '../src/utils/admobService';

describe('AdMob UMP no-form-configured error handling', () => {
  beforeEach(() => {
    localStorage.clear();
    clearAdMobErrorLog();
    mocks.isNativePlatform.mockReturnValue(true);
    mocks.requestConsentInfo.mockReset();
    mocks.showConsentForm.mockReset();
  });

  it('detects Google UMP publisher no-form errors accurately', () => {
    expect(
      isUmpNoFormConfiguredError(
        "Publisher misconfiguration: Failed to read publisher's account configuration; no form(s) configured for the input app ID."
      )
    ).toBe(true);
    expect(isUmpNoFormConfiguredError({ message: 'No forms configured for app' })).toBe(true);
    expect(isUmpNoFormConfiguredError('Network timeout')).toBe(false);
  });

  it('suppresses no-form error banner and backs off repeated UMP calls for 24h', async () => {
    mocks.requestConsentInfo.mockRejectedValueOnce(
      new Error(
        "Publisher misconfiguration: Failed to read publisher's account configuration; no form(s) configured for the input app ID. Received app ID: `ca-app-pub-8710848389757066~5967246078`"
      )
    );

    const first = await requestUmpConsent();
    expect(first).toEqual({ consentObtained: true, status: 'NOT_REQUIRED' });
    expect(getLastAdMobError()).toBeNull();
    expect(mocks.requestConsentInfo).toHaveBeenCalledTimes(1);

    // Subsequent call within 24h skips requestConsentInfo cleanly
    const second = await requestUmpConsent();
    expect(second).toEqual({ consentObtained: true, status: 'NOT_REQUIRED' });
    expect(mocks.requestConsentInfo).toHaveBeenCalledTimes(1);
  });

  it('still records genuine UMP runtime errors once', async () => {
    mocks.requestConsentInfo.mockRejectedValueOnce(new Error('Network unavailable'));

    const res = await requestUmpConsent();
    expect(res).toEqual({ consentObtained: true, status: 'FALLBACK' });
    expect(getAdMobErrorLog()).toHaveLength(1);
    expect(getLastAdMobError()?.format).toBe('ump');
    expect(getLastAdMobError()?.message).toContain('Network unavailable');
  });

  it('auto-purges stale cached UMP no-form warnings from localStorage', () => {
    localStorage.setItem(
      'disha_admob_error_log_v1',
      JSON.stringify([
        {
          format: 'ump',
          message:
            "Publisher misconfiguration: no form(s) configured for the input app ID. Received app ID: `ca-app-pub-871`",
          at: new Date().toISOString(),
        },
        {
          format: 'banner',
          code: 3,
          message: 'No fill',
          at: new Date().toISOString(),
        },
      ])
    );

    const cleaned = getAdMobErrorLog();
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].format).toBe('banner');
    expect(getLastAdMobError()?.format).toBe('banner');
  });
});
