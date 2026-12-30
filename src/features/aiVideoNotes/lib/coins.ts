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
      0
    const dailyRewardedLimit = Math.max(0, Number(dailyLimitRaw))
    return {
      newUserCoins: Math.max(0, Number(cfg?.newUserCoins ?? INITIAL_NEW_USER_COINS)),
      coinsPerRewardedAd: Math.max(1, Number(cfg?.coinsPerRewardedAd ?? COINS_PER_REWARDED_AD)),
      minutesPerCoin: Math.max(1, Number(cfg?.minutesPerCoin ?? 10)),
      requireCoins: cfg?.requireCoins !== false,
      adsMasterEnabled,
      rewardedEnabled: adsMasterEnabled && globalRewardedOn && vnRewardedOn,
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
      dailyRewardedLimit: 0,
      dailyRewardedUsed: 0,
      bannerEnabled: false,
      nativeEnabled: false,
    }
  }
}

import { supabase, isSupabaseConfigured } from '../../../lib/supabase'

const STORAGE_KEY_PREFIX = 'disha_video_notes_coins_'
const inMemoryWallet: Record<string, number> = {}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function walletKey(userId?: string): string {
  const clean = (userId || '').trim()
  return `${STORAGE_KEY_PREFIX}${clean || 'guest'}`
}

function isCloudWalletEligible(userId?: string): boolean {
  if (!userId || !UUID_RE.test(userId)) return false
  if (!isSupabaseConfigured()) return false
  if (typeof process !== 'undefined' && (process.env.VITEST || process.env.NODE_ENV === 'test')) {
    return false
  }
  return typeof supabase?.rpc === 'function'
}

function isMissingRpcError(err: any): boolean {
  const code = String(err?.code || '')
  const msg = String(err?.message || '')
  return code === '42883' || code === 'PGRST202' || /could not find the function|does not exist/i.test(msg)
}

function emitCoinsUpdated(userId: string | undefined, balance: number): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('disha_coins_updated', {
        detail: { userId: (userId || '').trim() || 'guest', balance },
      })
    )
  }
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
  emitCoinsUpdated(userId, safe)
  return safe
}

/**
 * Directly syncs the locally cached coin balance from an authoritative server response
 * (e.g. ai-gateway coinBalance) without issuing a second spend RPC.
 */
export function syncCoinBalanceLocally(balance: number, userId?: string): number {
  return setVideoNotesCoins(balance, userId)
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

/**
 * Syncs the authenticated user's coin wallet from Supabase (cross-device source of truth),
 * falling back seamlessly to localStorage when offline or before migration 20261229 is applied.
 */
export async function syncCoinWalletFromCloud(userId?: string): Promise<number> {
  const localBal = getVideoNotesCoins(userId)
  if (!isCloudWalletEligible(userId)) return localBal
  try {
    const rawStarter = getVideoNotesCoinRules().newUserCoins
    const starter = Number.isFinite(rawStarter) && rawStarter >= 0 ? rawStarter : INITIAL_NEW_USER_COINS
    const { data, error } = await supabase.rpc('get_or_init_coin_wallet', {
      p_starter_coins: starter,
    })
    if (error) {
      if (!isMissingRpcError(error)) {
        console.warn('[Coins] cloud wallet sync failed:', error.message)
      }
      return localBal
    }
    if (data?.success && Number.isFinite(Number(data.balance))) {
      const bal = setVideoNotesCoins(Number(data.balance), userId)
      if (data.starter_credited && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('disha_starter_coins_credited', {
            detail: { userId, amount: starter, balance: bal },
          })
        )
      }
      return bal
    }
  } catch (err) {
    console.warn('[Coins] cloud wallet sync fallback:', err)
  }
  return localBal
}

/**
 * Credits rewarded coins atomically in Supabase when available, keeping localStorage synced.
 * Never fakes a local coin credit if the server RPC errors or returns success: false.
 */
export async function addVideoNotesCoinsAsync(
  amount: number = COINS_PER_REWARDED_AD,
  userId?: string,
  token?: string
): Promise<number> {
  const rules = getVideoNotesCoinRules()
  if (!isCloudWalletEligible(userId)) {
    return addVideoNotesCoins(amount, userId)
  }
  const refToken = token || `vn_ad_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  const { data, error } = await supabase.rpc('credit_coin_wallet_reward', {
    p_amount: Math.max(1, Math.floor(Number(amount) || rules.coinsPerRewardedAd)),
    p_token: refToken,
    p_daily_limit: rules.dailyRewardedLimit > 0 ? rules.dailyRewardedLimit : 0,
  })
  if (error) {
    if (!isMissingRpcError(error)) {
      console.warn('[Coins] cloud credit failed:', error.message)
    }
    throw new Error(error.message || 'Coins credit nahi ho sake. Kripya dobara try karein.')
  }
  if (data?.success && Number.isFinite(Number(data.balance))) {
    return setVideoNotesCoins(Number(data.balance), userId)
  }
  if (Number.isFinite(Number(data?.balance))) {
    setVideoNotesCoins(Number(data.balance), userId)
  }
  throw new Error(data?.error || 'Reward coins server par verify nahi ho sake.')
}

/**
 * Deducts coins atomically in Supabase when available, keeping localStorage synced.
 * Returns explicit ok: false on server RPC failure instead of silently faking an offline deduction.
 */
export async function spendVideoNotesCoinsAsync(
  cost: number,
  userId?: string,
  videoId?: string
): Promise<{ spent: number; remaining: number; ok: boolean; error?: string }> {
  const needed = Math.max(1, Math.floor(Number.isFinite(cost) ? cost : 1))
  if (!isCloudWalletEligible(userId)) {
    return { ...spendVideoNotesCoins(needed, userId), ok: true }
  }
  try {
    const { data, error } = await supabase.rpc('spend_coin_wallet', {
      p_cost: needed,
      p_video_id: videoId || null,
    })
    if (error) {
      if (!isMissingRpcError(error)) {
        console.warn('[Coins] cloud spend failed:', error.message)
      }
      return {
        spent: 0,
        remaining: getVideoNotesCoins(userId),
        ok: false,
        error: error.message || 'Coin deduction server par fail ho gaya.',
      }
    }
    if (data?.success && Number.isFinite(Number(data.balance))) {
      const remaining = setVideoNotesCoins(Number(data.balance), userId)
      return { spent: Number(data.spent ?? needed), remaining, ok: true }
    }
    if (data?.insufficient && Number.isFinite(Number(data.balance))) {
      const remaining = setVideoNotesCoins(Number(data.balance), userId)
      return { spent: 0, remaining, ok: false, error: 'Aapke paas sufficient coins nahi hain.' }
    }
    if (Number.isFinite(Number(data?.balance))) {
      const remaining = setVideoNotesCoins(Number(data.balance), userId)
      return { spent: 0, remaining, ok: false, error: data?.error || 'Coin deduction failed.' }
    }
    return {
      spent: 0,
      remaining: getVideoNotesCoins(userId),
      ok: false,
      error: data?.error || 'Coin deduction failed.',
    }
  } catch (err: any) {
    console.warn('[Coins] cloud spend error:', err)
    return {
      spent: 0,
      remaining: getVideoNotesCoins(userId),
      ok: false,
      error: err?.message || 'Network error while deducting coins.',
    }
  }
}

export function resetVideoNotesWalletForTesting(): void {
  for (const k of Object.keys(inMemoryWallet)) {
    delete inMemoryWallet[k]
  }
}
