import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ADMOB_CONFIG,
  getVideoNotesDailyRewardedCount,
  loadAdMobConfig,
  maybeShowVideoNotesInterstitial,
  resetAdMobStateForTesting,
  saveAdMobConfig,
  showBannerAd,
  triggerRewardedAd,
} from '../src/utils/admobService';
import { getVideoNotesCoinRules } from '../src/features/aiVideoNotes/lib/coins';

const ROOT = path.resolve(__dirname, '..');

describe('AI Video Notes AdMob full admin controls', () => {
  beforeEach(() => {
    resetAdMobStateForTesting();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('includes ai_video_notes screen placement and safe default controls', () => {
    const cfg = loadAdMobConfig();
    expect(cfg.screenPlacements.ai_video_notes).toEqual({
      enabled: true,
      banner: false,
      native: false,
      interstitial: false,
    });
    expect(cfg.videoNotesCoins).toMatchObject({
      newUserCoins: 10,
      coinsPerRewardedAd: 5,
      minutesPerCoin: 10,
      requireCoins: true,
      rewardedEnabled: true,
      interstitialOnGenerate: false,
      dailyRewardedLimit: 0,
    });
  });

  it('blocks banner, rewarded, and interstitial when ai_video_notes master toggle is OFF', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      screenPlacements: {
        ...DEFAULT_ADMOB_CONFIG.screenPlacements,
        ai_video_notes: { enabled: false, banner: true, native: true, interstitial: true },
      },
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        rewardedEnabled: true,
        interstitialOnGenerate: true,
      },
    });

    expect(await showBannerAd('ai_video_notes', false)).toBe(false);
    expect(await triggerRewardedAd('video_notes_coins', () => {}, false)).toBe(false);
    expect(await maybeShowVideoNotesInterstitial(false)).toBe(false);

    const rules = getVideoNotesCoinRules();
    expect(rules.adsMasterEnabled).toBe(false);
    expect(rules.bannerEnabled).toBe(false);
    expect(rules.rewardedEnabled).toBe(false);
    expect(rules.interstitialOnGenerate).toBe(false);
    expect(rules.nativeEnabled).toBe(false);
  });

  it('controls Video Notes banner independently of home banner', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      screenPlacements: {
        ...DEFAULT_ADMOB_CONFIG.screenPlacements,
        ai_video_notes: { enabled: true, banner: true, native: false, interstitial: false },
      },
    });
    expect(await showBannerAd('ai_video_notes', false)).toBe(true);
    expect(await showBannerAd('ai_video_notes', true)).toBe(false);
  });

  it('blocks Video Notes rewarded ads when rewardedEnabled is OFF without blocking other rewards', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        rewardedEnabled: false,
      },
    });

    expect(await triggerRewardedAd('video_notes_coins', () => {}, false)).toBe(false);
    expect(await triggerRewardedAd('ai_doubts', () => {}, false)).toBe(true);
    expect(getVideoNotesCoinRules().rewardedEnabled).toBe(false);
  });

  it('enforces dailyRewardedLimit specifically for video_notes_coins', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      frequencyControl: {
        ...DEFAULT_ADMOB_CONFIG.frequencyControl,
        cooldownBetweenAdsSeconds: 0,
      },
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        dailyRewardedLimit: 2,
      },
    });

    expect(await triggerRewardedAd('video_notes_coins', () => {}, false)).toBe(true);
    expect(await triggerRewardedAd('video_notes_coins', () => {}, false)).toBe(true);
    expect(getVideoNotesDailyRewardedCount()).toBe(2);
    expect(await triggerRewardedAd('video_notes_coins', () => {}, false)).toBe(false);
    expect(getVideoNotesCoinRules().dailyRewardedUsed).toBe(2);
  });

  it('allows unlimited rewarded ads for video_notes_coins when dailyRewardedLimit is 0', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      frequencyControl: {
        ...DEFAULT_ADMOB_CONFIG.frequencyControl,
        cooldownBetweenAdsSeconds: 0,
        maxRewardedAdsPerDay: 2,
      },
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        dailyRewardedLimit: 0,
      },
    });

    for (let i = 0; i < 4; i++) {
      expect(await triggerRewardedAd('video_notes_coins', () => {}, false)).toBe(true);
    }
    expect(getVideoNotesDailyRewardedCount()).toBe(4);
    expect(getVideoNotesCoinRules().rewardedEnabled).toBe(true);
  });

  it('only shows interstitial after generation when admin enables both placement and toggle', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      frequencyControl: {
        ...DEFAULT_ADMOB_CONFIG.frequencyControl,
        cooldownBetweenAdsSeconds: 0,
        minInterstitialIntervalSeconds: 0,
        newUserGraceSessions: 0,
      },
      screenPlacements: {
        ...DEFAULT_ADMOB_CONFIG.screenPlacements,
        ai_video_notes: { enabled: true, banner: false, native: false, interstitial: true },
      },
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        interstitialOnGenerate: false,
      },
    });
    expect(await maybeShowVideoNotesInterstitial(false)).toBe(false);

    saveAdMobConfig({
      ...loadAdMobConfig(),
      videoNotesCoins: {
        ...loadAdMobConfig().videoNotesCoins!,
        interstitialOnGenerate: true,
      },
    });
    expect(await maybeShowVideoNotesInterstitial(true)).toBe(false);
    expect(await maybeShowVideoNotesInterstitial(false)).toBe(true);
  });

  it('exposes requireCoins free-mode toggle in getVideoNotesCoinRules', () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        requireCoins: false,
      },
    });
    expect(getVideoNotesCoinRules().requireCoins).toBe(false);
  });

  it('wires Video Notes tab in AdminAdMobControlSection and ai_notes banner in App.tsx', () => {
    const adminSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/admin/AdminAdMobControlSection.tsx'),
      'utf8'
    );
    expect(adminSrc).toContain("id: 'video_notes', label: 'Video Notes'");
    expect(adminSrc).toContain("ai_video_notes: 'AI Video Notes (YouTube)'");
    expect(adminSrc).toContain('YouTube Video Notes Ads');
    expect(adminSrc).toContain('Require Coins to Generate');
    expect(adminSrc).toContain('Interstitial After Generate');
    expect(adminSrc).toContain('Video Notes Rewarded Unit ID');

    const appSrc = [
      fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8'),
      fs.readFileSync(path.join(ROOT, 'src/components/app/AppTabContent.tsx'), 'utf8'),
    ].join('\n');
    expect(appSrc).toContain("activeTab === 'ai_notes'");
    expect(appSrc).toContain("'ai_video_notes'");
  });
});
