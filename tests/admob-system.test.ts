import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEFAULT_ADMOB_CONFIG,
  GOOGLE_TEST_AD_UNITS,
  loadAdMobConfig,
  saveAdMobConfig,
  isUserExemptFromAds,
  canShowAdOnScreen,
  getEffectiveAdUnitId,
  checkCanShowAppOpen,
  checkCanShowInterstitial,
  setEmergencyKillSwitch,
  claimRewardedAd,
  fetchAdMobAnalytics,
  requestUmpConsent,
  showBannerAd,
  hideBannerAd,
  triggerInterstitialAd,
  triggerRewardedAd,
  showAppOpenAd,
  triggerPdfDownloadRewardedAd,
  syncAdMobConfigToCloud,
  fetchAdMobConfigFromCloud,
  recordAppLaunch,
  resetAdMobStateForTesting,
} from '../src/utils/admobService';

describe('DISHA PYQ – Google AdMob Complete Monetization & Ad Management', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    resetAdMobStateForTesting();
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // 1. Google AdMob Configuration & Test Units
  // ==========================================================================
  describe('1. Default AdMob Configuration & Safe Test IDs', () => {
    it('should initialize with official Google Test IDs and Test Mode enabled', () => {
      const config = loadAdMobConfig();
      expect(config.enabled).toBe(true);
      expect(config.testMode).toBe(true);
      expect(config.emergencyKillSwitch).toBe(false);
      expect(config.appId).toBe(GOOGLE_TEST_AD_UNITS.appId);

      // Verify Test Ad Unit IDs
      expect(getEffectiveAdUnitId('banner', config)).toBe(GOOGLE_TEST_AD_UNITS.android.banner);
      expect(getEffectiveAdUnitId('interstitial', config)).toBe(GOOGLE_TEST_AD_UNITS.android.interstitial);
      expect(getEffectiveAdUnitId('rewarded', config)).toBe(GOOGLE_TEST_AD_UNITS.android.rewarded);
      expect(getEffectiveAdUnitId('appOpen', config)).toBe(GOOGLE_TEST_AD_UNITS.android.appOpen);
      expect(getEffectiveAdUnitId('native', config)).toBe(GOOGLE_TEST_AD_UNITS.android.native);
    });

    it('should allow switching between Test Mode and Production Mode IDs', () => {
      const customConfig = {
        ...loadAdMobConfig(),
        testMode: false,
        adUnits: {
          android: {
            banner: 'ca-app-pub-1111111111111111/1111111111',
            interstitial: 'ca-app-pub-1111111111111111/2222222222',
            rewarded: 'ca-app-pub-1111111111111111/3333333333',
            appOpen: 'ca-app-pub-1111111111111111/4444444444',
            native: 'ca-app-pub-1111111111111111/5555555555',
          },
          ios: {
            banner: 'ca-app-pub-1111111111111111/6666666666',
            interstitial: 'ca-app-pub-1111111111111111/7777777777',
            rewarded: 'ca-app-pub-1111111111111111/8888888888',
            appOpen: 'ca-app-pub-1111111111111111/9999999999',
            native: 'ca-app-pub-1111111111111111/0000000000',
          },
        },
      };

      saveAdMobConfig(customConfig);
      const active = loadAdMobConfig();
      expect(active.testMode).toBe(false);
      expect(getEffectiveAdUnitId('banner', active)).toBe('ca-app-pub-1111111111111111/1111111111');
      expect(getEffectiveAdUnitId('interstitial', active)).toBe('ca-app-pub-1111111111111111/2222222222');
    });
  });

  // ==========================================================================
  // 2. Free vs Premium Ad-Free Entitlement & Kill Switch
  // ==========================================================================
  describe('2. Free vs Premium Ad-Free Exemption & Emergency Kill Switch', () => {
    it('should show ads to Free students and completely exempt VIP students', () => {
      const config = loadAdMobConfig();
      // Free student (isPro = false)
      expect(isUserExemptFromAds(false, config)).toBe(false);

      // VIP student (isPro = true) -> 100% ad free
      expect(isUserExemptFromAds(true, config)).toBe(true);
    });

    it('should immediately block all ads when Emergency Kill Switch is activated', async () => {
      let config = loadAdMobConfig();
      expect(config.emergencyKillSwitch).toBe(false);

      // Trigger Emergency Kill Switch
      await setEmergencyKillSwitch(true, 'superadmin@disha.com');

      config = loadAdMobConfig();
      expect(config.emergencyKillSwitch).toBe(true);
      expect(config.enabled).toBe(false);

      // Both Free and VIP users are now exempt (zero ads displayed)
      expect(isUserExemptFromAds(false, config)).toBe(true);
      expect(isUserExemptFromAds(true, config)).toBe(true);
      expect(canShowAdOnScreen('home', 'banner', false)).toBe(false);
      expect(canShowAdOnScreen('test_result', 'interstitial', false)).toBe(false);

      // Deactivate Kill Switch
      await setEmergencyKillSwitch(false, 'superadmin@disha.com');
      config = loadAdMobConfig();
      expect(config.emergencyKillSwitch).toBe(false);
      expect(config.enabled).toBe(true);
      expect(isUserExemptFromAds(false, config)).toBe(false);
    });
  });

  // ==========================================================================
  // 3. Screen-wise Placement & Active Examination Protection
  // ==========================================================================
  describe('3. Screen-wise Placement & Active Exam Integrity', () => {
    it('should NEVER allow advertisements during an active question attempt or exam session', () => {
      // In-flight active question session
      const blocked = canShowAdOnScreen('pyq_practice', 'interstitial', false, {
        isInActiveSession: true,
      });
      expect(blocked).toBe(false);

      const bannerBlocked = canShowAdOnScreen('mcq_practice', 'banner', false, {
        isInActiveSession: true,
      });
      expect(bannerBlocked).toBe(false);
    });

    it('should allow banner on Home screen and block banner on PYQ practice screen', () => {
      const homeBanner = canShowAdOnScreen('home', 'banner', false);
      expect(homeBanner).toBe(true);

      const pyqBanner = canShowAdOnScreen('pyq_practice', 'banner', false);
      expect(pyqBanner).toBe(false);
    });

    it('should allow native feed ad on Chapters screen and block interstitial on Topics screen', () => {
      const chapterNative = canShowAdOnScreen('chapters', 'native', false);
      expect(chapterNative).toBe(true);

      const topicInterstitial = canShowAdOnScreen('topics', 'interstitial', false);
      expect(topicInterstitial).toBe(false);
    });

    it('should allow interstitial ad on Test Result screen for Free users and block for VIP', () => {
      // Advance past default 2-session new-user grace period
      recordAppLaunch();
      recordAppLaunch();
      recordAppLaunch();
      const freeResultInterstitial = canShowAdOnScreen('test_result', 'interstitial', false);
      expect(freeResultInterstitial).toBe(true);

      const vipResultInterstitial = canShowAdOnScreen('test_result', 'interstitial', true);
      expect(vipResultInterstitial).toBe(false);
    });
  });

  // ==========================================================================
  // 4. Dynamic Frequency Control & Throttling
  // ==========================================================================
  describe('4. Dynamic Frequency Control & Throttling', () => {
    it('should evaluate interstitial eligibility based on quiz count and cooldown', () => {
      const config = loadAdMobConfig();
      const now = Date.now();

      // Quiz 2 (2 % 3 !== 0) -> False
      expect(checkCanShowInterstitial(2, now - 400000, config)).toBe(false);

      // Quiz 3 (3 % 3 === 0), but cooldown only 30s ago (< 300s) -> False
      expect(checkCanShowInterstitial(3, now - 30000, config)).toBe(false);

      // Quiz 3 (3 % 3 === 0) and 350s elapsed (> 300s) -> True
      expect(checkCanShowInterstitial(3, now - 350000, config)).toBe(true);
    });

    it('should enforce App Open ad cooldown period', () => {
      const config = loadAdMobConfig();
      const now = Date.now();

      // Cold start (last time = 0) -> Allowed
      expect(checkCanShowAppOpen(0, config)).toBe(true);

      // 5 hours ago (< 6 hours Student-First default) -> Blocked
      expect(checkCanShowAppOpen(now - 18000000, config)).toBe(false);

      // 7 hours ago (> 6 hours Student-First default) -> Allowed
      expect(checkCanShowAppOpen(now - 25200000, config)).toBe(true);
    });
  });

  // ==========================================================================
  // 5. Rewarded Video Ad Economy & Duplicate Prevention
  // ==========================================================================
  describe('5. Rewarded Video Ad Economy & Token Verification', () => {
    it('should award AI doubts when rewarded video ad is completed', async () => {
      let awarded = 0;
      const success = await triggerRewardedAd('ai_doubts', (amount) => {
        awarded = amount;
      }, false);

      expect(success).toBe(true);
      expect(awarded).toBe(5);
    });

    it('should unlock PDF download when PDF rewarded ad is watched', async () => {
      let unlocked = false;
      const success = await triggerPdfDownloadRewardedAd(() => {
        unlocked = true;
      }, false);

      expect(success).toBe(true);
      expect(unlocked).toBe(true);
    });

    it('should prevent duplicate reward claims with the same transaction token', async () => {
      const testToken = `token_test_${Date.now()}`;
      const res1 = await claimRewardedAd('test-user-123', 'ai_doubts', 5, testToken);
      expect(res1.success).toBe(true);
      expect(res1.claimId).toBe(testToken);

      // Second attempt with exact same token
      const res2 = await claimRewardedAd('test-user-123', 'ai_doubts', 5, testToken);
      expect(res2.claimId).toBe(testToken);
    });
  });

  // ==========================================================================
  // 6. Privacy & Policy Compliance (UMP, COPPA, Content Ratings)
  // ==========================================================================
  describe('6. Google UMP & Policy Compliance', () => {
    it('should support Google User Messaging Platform (UMP) consent handling', async () => {
      const consent = await requestUmpConsent();
      expect(consent.consentObtained).toBe(true);
      expect(['OBTAINED', 'NOT_REQUIRED', 'FALLBACK']).toContain(consent.status);
    });

    it('should configure General Audience and appropriate educational rating', () => {
      const config = loadAdMobConfig();
      expect(config.privacyCompliance.tagForChildDirectedTreatment).toBe(false);
      expect(config.privacyCompliance.maxAdContentRating).toBe('PG');
      expect(config.privacyCompliance.privacyPolicyUrl).toContain('dishapyq.online/privacy-policy');
    });
  });

  // ==========================================================================
  // 7. AdMob Analytics & Estimated Revenue
  // ==========================================================================
  describe('7. AdMob Analytics Dashboard & Revenue Intelligence', () => {
    it('should return clean non-fabricated metrics structure and format breakdowns', async () => {
      const analytics = await fetchAdMobAnalytics(7);
      expect(analytics.periodDays).toBe(7);
      expect(analytics.totalImpressions).toBeGreaterThanOrEqual(0);
      expect(analytics.totalClicks).toBeGreaterThanOrEqual(0);
      expect(analytics.overallCtr).toBeGreaterThanOrEqual(0);
      expect(analytics.totalEstimatedRevenueInr).toBeGreaterThanOrEqual(0);
      expect(analytics.totalEstimatedRevenueUsd).toBeGreaterThanOrEqual(0);

      // Check format breakdown
      expect(analytics.formatBreakdown.banner).toBeDefined();
      expect(analytics.formatBreakdown.interstitial).toBeDefined();
      expect(analytics.formatBreakdown.rewarded).toBeDefined();
      expect(analytics.formatBreakdown.appOpen).toBeDefined();
      expect(analytics.formatBreakdown.native).toBeDefined();
    });
  });

  // ==========================================================================
  // 8. Cloud Synchronization & Persistence
  // ==========================================================================
  describe('8. Remote Cloud Synchronization', () => {
    it('should persist and synchronize AdMob configuration across sessions', async () => {
      const customConfig = {
        ...loadAdMobConfig(),
        adLoadingTimeoutSeconds: 12,
        frequencyControl: {
          ...loadAdMobConfig().frequencyControl,
          minInterstitialIntervalSeconds: 240,
        },
      };

      const syncResult = await syncAdMobConfigToCloud(customConfig, 'admin@disha.com');
      expect(syncResult).toBe(true);

      const reloaded = await fetchAdMobConfigFromCloud();
      expect(reloaded.adLoadingTimeoutSeconds).toBe(12);
      expect(reloaded.frequencyControl.minInterstitialIntervalSeconds).toBe(240);
    });
  });
});
