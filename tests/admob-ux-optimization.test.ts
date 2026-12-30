import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADMOB_UX_PRESETS,
  applyAdMobUxPreset,
  canShowAdOnScreen,
  DEFAULT_ADMOB_CONFIG,
  getRewardDailyCount,
  isInNewUserGracePeriod,
  loadAdMobConfig,
  recordAppLaunch,
  resetAdMobStateForTesting,
  resolveBannerScreenId,
  saveAdMobConfig,
  showAppOpenAd,
  triggerInterstitialAd,
  triggerRewardedAd,
} from '../src/utils/admobService';

const ROOT = path.resolve(__dirname, '..');

describe('Complete App-Wide Ads UX Optimization & Admin Control', () => {
  beforeEach(() => {
    resetAdMobStateForTesting();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('defaults to Student-First (Gentle) UX preset', () => {
    const cfg = loadAdMobConfig();
    expect(cfg.frequencyControl.activePreset).toBe('gentle');
    expect(cfg.frequencyControl.quizzesPerInterstitial).toBe(3);
    expect(cfg.frequencyControl.minInterstitialIntervalSeconds).toBe(300);
    expect(cfg.frequencyControl.maxInterstitialsPerSession).toBe(2);
    expect(cfg.frequencyControl.maxInterstitialsPerDay).toBe(4);
    expect(cfg.frequencyControl.newUserGraceSessions).toBe(2);
    expect(cfg.frequencyControl.resultInterstitialDelayMs).toBe(1500);
    expect(cfg.frequencyControl.activityBasedThrottling).toBe(true);
    expect(cfg.formats.appOpen.showOnColdStart).toBe(true);
    expect(cfg.formats.appOpen.showOnResume).toBe(false);
    expect(cfg.formats.native.feedInterval).toBe(8);
  });

  it('maps tabs cleanly via resolveBannerScreenId and hard-blocks all zero-ad focus zones', () => {
    expect(resolveBannerScreenId('home')).toBe('home');
    expect(resolveBannerScreenId('topics')).toBe('topics');
    expect(resolveBannerScreenId('pyq_vault')).toBe('chapters');
    expect(resolveBannerScreenId('wrong')).toBe('mistake_bank');
    expect(resolveBannerScreenId('ai_notes')).toBe('ai_video_notes');
    expect(resolveBannerScreenId('current_affairs')).toBe('current_affairs');

    // Permanently zero-ad tabs
    for (const tab of [
      'admin',
      'admin_news',
      'pricing',
      'checkout',
      'payment_return',
      'profile',
      'notifications',
      'analytics',
      'live_tests',
      'test_series',
      'about',
      'privacy-policy',
      'terms-of-service',
      'contact',
      'disclaimer',
    ]) {
      expect(resolveBannerScreenId(tab), `tab=${tab}`).toBeNull();
    }

    // Any blocking overlay suppresses banner even on Home
    expect(resolveBannerScreenId('home', { hasActiveSession: true })).toBeNull();
    expect(resolveBannerScreenId('home', { isFullExamOpen: true })).toBeNull();
    expect(resolveBannerScreenId('home', { isLiveBattleOpen: true })).toBeNull();
    expect(resolveBannerScreenId('home', { isCustomTestOpen: true })).toBeNull();
    expect(resolveBannerScreenId('home', { isLoginOpen: true })).toBeNull();
    expect(resolveBannerScreenId('home', { isPremiumModalOpen: true })).toBeNull();
    expect(resolveBannerScreenId('home', { isPDFOpen: true })).toBeNull();
  });

  it('permanently blocks active exam screens in canShowAdOnScreen even if stale config enables them', () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      screenPlacements: {
        ...DEFAULT_ADMOB_CONFIG.screenPlacements,
        pyq_practice: { enabled: true, banner: true, native: true, interstitial: true },
        mcq_practice: { enabled: true, banner: true, native: true, interstitial: true },
      },
    });
    expect(canShowAdOnScreen('pyq_practice', 'banner', false)).toBe(false);
    expect(canShowAdOnScreen('mcq_practice', 'interstitial', false)).toBe(false);
  });

  it('protects new users with grace sessions and enforces cold-start vs resume App Open flags', async () => {
    // Session 1 & 2 are inside grace (newUserGraceSessions = 2)
    expect(isInNewUserGracePeriod()).toBe(true);
    expect(await showAppOpenAd(false, { trigger: 'cold_start' })).toBe(false);

    recordAppLaunch(); // 1
    expect(isInNewUserGracePeriod()).toBe(true);
    recordAppLaunch(); // 2
    expect(isInNewUserGracePeriod()).toBe(true);
    recordAppLaunch(); // 3 -> grace ended
    expect(isInNewUserGracePeriod()).toBe(false);

    // Blocked context always stops App Open (mid-exam/battle/checkout)
    expect(await showAppOpenAd(false, { trigger: 'cold_start', isBlockedContext: true })).toBe(false);

    // Resume is OFF by default in Student-First preset
    expect(await showAppOpenAd(false, { trigger: 'resume' })).toBe(false);

    // Cold start works after grace period
    expect(await showAppOpenAd(false, { trigger: 'cold_start' })).toBe(true);
  });

  it('enforces per-reward daily limits for ai_doubts and pdf_download', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      frequencyControl: {
        ...DEFAULT_ADMOB_CONFIG.frequencyControl,
        cooldownBetweenAdsSeconds: 0,
        maxRewardedAdsPerDay: 20,
      },
      rewardedConfig: {
        ...DEFAULT_ADMOB_CONFIG.rewardedConfig,
        rewards: {
          ...DEFAULT_ADMOB_CONFIG.rewardedConfig.rewards,
          ai_doubts: { labelHi: 'AI', amount: 5, dailyLimit: 2 },
          pdf_download: { labelHi: 'PDF', amount: 1, dailyLimit: 1 },
        },
      },
    });

    expect(await triggerRewardedAd('ai_doubts', () => {}, false)).toBe(true);
    expect(await triggerRewardedAd('ai_doubts', () => {}, false)).toBe(true);
    expect(getRewardDailyCount('ai_doubts')).toBe(2);
    expect(await triggerRewardedAd('ai_doubts', () => {}, false)).toBe(false);

    expect(await triggerRewardedAd('pdf_download', () => {}, false)).toBe(true);
    expect(getRewardDailyCount('pdf_download')).toBe(1);
    expect(await triggerRewardedAd('pdf_download', () => {}, false)).toBe(false);
  });

  it('applies activity-based throttling to double interstitial cooldown mid-session', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      frequencyControl: {
        ...DEFAULT_ADMOB_CONFIG.frequencyControl,
        newUserGraceSessions: 0,
        minInterstitialIntervalSeconds: 100,
        maxInterstitialsPerSession: 2,
        cooldownBetweenAdsSeconds: 0,
        activityBasedThrottling: true,
      },
    });

    // First interstitial succeeds and bumps sessionInterstitialsCount to 1 (>= ceil(2/2))
    expect(await triggerInterstitialAd('test_result', false, 'quiz_completed')).toBe(true);
    // Immediately after, must be blocked by doubled cooldown (200s)
    expect(canShowAdOnScreen('test_result', 'interstitial', false)).toBe(false);
  });

  it('applies ADMOB_UX_PRESETS cleanly while preserving custom Unit IDs', () => {
    expect(ADMOB_UX_PRESETS.map((p) => p.id)).toEqual(['gentle', 'balanced', 'exam_zero']);
    const customBase = {
      ...DEFAULT_ADMOB_CONFIG,
      adUnits: {
        ...DEFAULT_ADMOB_CONFIG.adUnits,
        android: {
          ...DEFAULT_ADMOB_CONFIG.adUnits.android,
          banner: 'ca-app-pub-123/456',
        },
      },
    };

    const balanced = applyAdMobUxPreset(customBase, 'balanced');
    expect(balanced.enabled).toBe(true);
    expect(balanced.frequencyControl.quizzesPerInterstitial).toBe(2);
    expect(balanced.formats.appOpen.showOnResume).toBe(true);
    expect(balanced.adUnits.android.banner).toBe('ca-app-pub-123/456');

    const zero = applyAdMobUxPreset(balanced, 'exam_zero');
    expect(zero.enabled).toBe(false);
    expect(zero.emergencyKillSwitch).toBe(true);
    expect(zero.adUnits.android.banner).toBe('ca-app-pub-123/456');

    const gentle = applyAdMobUxPreset(zero, 'gentle');
    expect(gentle.enabled).toBe(true);
    expect(gentle.emergencyKillSwitch).toBe(false);
    expect(gentle.frequencyControl.newUserGraceSessions).toBe(2);
    expect(gentle.formats.appOpen.showOnResume).toBe(false);
  });

  it('wires Hinglish NativeInFeedAdCard, dynamic feedInterval, and complete Admin UX Cockpit', () => {
    const nativeSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/ads/NativeInFeedAdCard.tsx'),
      'utf8'
    );
    expect(nativeSrc).toContain('Go Ad-Free with Disha VIP');
    expect(nativeSrc).not.toContain('विशेष ऑफर');

    const topicsSrc = fs.readFileSync(path.join(ROOT, 'src/components/TopicsTab.tsx'), 'utf8');
    expect(topicsSrc).toContain('loadAdMobConfig().formats?.native?.feedInterval');
    expect(topicsSrc).toContain('<NativeInFeedAdCard screenId="chapters" slotKey=');

    const adminSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/admin/AdminAdMobControlSection.tsx'),
      'utf8'
    );
    expect(adminSrc).toContain('Quick UX Presets');
    expect(adminSrc).toContain('Cold Start');
    expect(adminSrc).toContain('On Resume');
    expect(adminSrc).toContain('Always Zero-Ad Focus Zones:');
    expect(adminSrc).toContain('Rewarded Perks &amp; Daily Limits');
    expect(adminSrc).toContain('Activity-Based Throttling');
    expect(adminSrc).toContain('New-User Grace Sessions');
    expect(adminSrc).toContain('Result Interstitial Delay (ms)');
  });
});
