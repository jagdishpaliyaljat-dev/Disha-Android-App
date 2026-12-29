/**
 * Coin wallet & duration-based pricing for AI Video Notes.
 * - New user starts with 10 coins.
 * - 1 full Rewarded Video Ad = +5 coins.
 * - 10 minutes of video = 1 coin (minimum 1 coin per newly generated video).
 */

import { getVideoNotesDailyRewardedCount, loadAdMobConfig } from '../../../utils/admobService'

export const INITIAL_NEW_USER_COINS = 10
export const COINS_PER_REWARDED_AD = 5
export const SECONDS_PER_COIN = 600 // 10 minutes

export interface VideoNotesCoinRules {
  newUserCoins: number
  coinsPerRewardedAd: number
  minutesPerCoin: number
  requireCoins: boolean
  adsMasterEnabled: boolean
  rewardedEnabled: boolean
  interstitialOnGenerate: boolean
  dailyRewardedLimit: number
  dailyRewardedUsed: number
  bannerEnabled: boolean
  nativeEnabled: boolean
}

export function getVideoNotesCoinRules(): VideoNotesCoinRules {
  try {
    const admob = loadAdMobConfig()
    const cfg = admob?.videoNotesCoins
    const screenCfg = admob?.screenPlacements?.ai_video_notes
    const globalAdsOn = Boolean(admob?.enabled && !admob?.emergencyKillSwitch)
    const screenEnabled = screenCfg?.enabled !== false
    const adsMasterEnabled = globalAdsOn && screenEnabled
    const globalRewardedOn =
      (admob?.formats?.rewarded?.enabled ?? true) &&
      (admob?.rewarded?.enabled ?? true)
    const vnRewardedOn = cfg?.rewardedEnabled !== false
    const dailyLimitRaw =
      cfg?.dailyRewardedLimit ??
      admob?.rewardedConfig?.rewards?.video_notes_coins?.dailyLimit ??
      8
    const dailyRewardedLimit = Math.max(0, Number(dailyLimitRaw))
    return {
      newUserCoins: Math.max(0, Number(cfg?.newUserCoins ?? INITIAL_NEW_USER_COINS)),
      coinsPerRewardedAd: Math.max(1, Number(cfg?.coinsPerRewardedAd ?? COINS_PER_REWARDED_AD)),
      minutesPerCoin: Math.max(1, Number(cfg?.minutesPerCoin ?? 10)),
      requireCoins: cfg?.requireCoins !== false,
      adsMasterEnabled,
      rewardedEnabled:
        adsMasterEnabled && globalRewardedOn && vnRewardedOn && dailyRewardedLimit > 0,
      interstitialOnGenerate:
        adsMasterEnabled &&
        Boolean(admob?.formats?.interstitial?.enabled) &&
        Boolean(screenCfg?.interstitial) &&
        Boolean(cfg?.interstitialOnGenerate),
      dailyRewardedLimit,
      dailyRewardedUsed: getVideoNotesDailyRewardedCount(),
      bannerEnabled:
        adsMasterEnabled &&
        Boolean(admob?.formats?.banner?.enabled) &&
        Boolean(screenCfg?.banner),
      nativeEnabled:
        adsMasterEnabled &&
        Boolean(admob?.formats?.native?.enabled) &&
        Boolean(screenCfg?.native),
    }
  } catch {
    return {
      newUserCoins: INITIAL_NEW_USER_COINS,
      coinsPerRewardedAd: COINS_PER_REWARDED_AD,
      minutesPerCoin: 10,
      requireCoins: true,
      adsMasterEnabled: true,
      rewardedEnabled: true,
      interstitialOnGenerate: false,
      dailyRewardedLimit: 8,
      dailyRewardedUsed: 0,
      bannerEnabled: false,
      nativeEnabled: false,
    }
  }
}

const STORAGE_KEY_PREFIX = 'disha_video_notes_coins_'
const inMemoryWallet: Record<string, number> = {}

function walletKey(userId?: string): string {
  const clean = (userId || '').trim()
  return `${STORAGE_KEY_PREFIX}${clean || 'guest'}`
}

/**
 * Calculates coin cost from video duration in seconds.
 * 0–10 min = 1 coin, 11–20 min = 2 coins, etc.
 */
export function calculateVideoCoinCost(durationSec?: number, minutesPerCoin?: number): number {
  if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) {
    return 1
  }
  const mins = minutesPerCoin ?? getVideoNotesCoinRules().minutesPerCoin
  const secPerCoin = Math.max(60, Math.round(mins * 60))
  return Math.max(1, Math.ceil(durationSec / secPerCoin))
}

/**
 * Returns the user's current Video Notes coin balance.
 * Automatically credits newUserCoins (default 10) for new users.
 */
export function getVideoNotesCoins(userId?: string, initialCoins?: number): number {
  const starterCoins = initialCoins ?? getVideoNotesCoinRules().newUserCoins
  const key = walletKey(userId)
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null && raw !== undefined) {
        const parsed = Number(raw)
        if (Number.isFinite(parsed) && parsed >= 0) {
          inMemoryWallet[key] = parsed
          return parsed
        }
      }
      localStorage.setItem(key, String(starterCoins))
      inMemoryWallet[key] = starterCoins
      return starterCoins
    } catch {
      // Fallback to in-memory wallet
    }
  }
  if (inMemoryWallet[key] === undefined) {
    inMemoryWallet[key] = starterCoins
  }
  return inMemoryWallet[key]
}

function setVideoNotesCoins(nextBalance: number, userId?: string): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(nextBalance) ? nextBalance : 0))
  const key = walletKey(userId)
  inMemoryWallet[key] = safe
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(key, String(safe))
    } catch {
      // Ignore storage quota errors
    }
  }
  return safe
}

/**
 * Credits coins (e.g., +5 after watching a full Rewarded Video Ad).
 */
export function addVideoNotesCoins(amount: number = COINS_PER_REWARDED_AD, userId?: string): number {
  const current = getVideoNotesCoins(userId)
  const add = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0))
  return setVideoNotesCoins(current + add, userId)
}

/**
 * Deducts coins after generating notes for a video.
 */
export function spendVideoNotesCoins(cost: number, userId?: string): { spent: number; remaining: number } {
  const current = getVideoNotesCoins(userId)
  const needed = Math.max(1, Math.floor(Number.isFinite(cost) ? cost : 1))
  const spent = Math.min(current, needed)
  const remaining = setVideoNotesCoins(current - spent, userId)
  return { spent, remaining }
}

export function resetVideoNotesWalletForTesting(): void {
  for (const k of Object.keys(inMemoryWallet)) {
    delete inMemoryWallet[k]
  }
}
