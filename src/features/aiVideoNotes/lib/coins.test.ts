import { describe, expect, it, beforeEach } from 'vitest'
import {
  addVideoNotesCoins,
  calculateVideoCoinCost,
  COINS_PER_REWARDED_AD,
  getVideoNotesCoins,
  INITIAL_NEW_USER_COINS,
  resetVideoNotesWalletForTesting,
  spendVideoNotesCoins,
} from './coins'

describe('AI Video Notes Coin Wallet', () => {
  beforeEach(() => {
    resetVideoNotesWalletForTesting()
    if (typeof localStorage !== 'undefined') {
      localStorage.clear()
    }
  })

  it('gives new users 10 coins initially', () => {
    expect(INITIAL_NEW_USER_COINS).toBe(10)
    expect(getVideoNotesCoins('user_1')).toBe(10)
    expect(getVideoNotesCoins('guest')).toBe(10)
  })

  it('credits 5 coins per full rewarded video ad', () => {
    expect(COINS_PER_REWARDED_AD).toBe(5)
    expect(getVideoNotesCoins('user_1')).toBe(10)
    const afterAd = addVideoNotesCoins(COINS_PER_REWARDED_AD, 'user_1')
    expect(afterAd).toBe(15)
    expect(getVideoNotesCoins('user_1')).toBe(15)
  })

  it('calculates 1 coin per 10 minutes of video (minimum 1 coin)', () => {
    expect(calculateVideoCoinCost(0)).toBe(1)
    expect(calculateVideoCoinCost(undefined)).toBe(1)
    expect(calculateVideoCoinCost(300)).toBe(1)   // 5 min
    expect(calculateVideoCoinCost(600)).toBe(1)   // 10 min
    expect(calculateVideoCoinCost(601)).toBe(2)   // 10m 1s
    expect(calculateVideoCoinCost(1200)).toBe(2)  // 20 min
    expect(calculateVideoCoinCost(1850)).toBe(4)  // ~31 min
  })

  it('spends coins without dropping below zero', () => {
    expect(getVideoNotesCoins('user_2')).toBe(10)
    const res1 = spendVideoNotesCoins(3, 'user_2')
    expect(res1).toEqual({ spent: 3, remaining: 7 })
    const res2 = spendVideoNotesCoins(20, 'user_2')
    expect(res2).toEqual({ spent: 7, remaining: 0 })
  })
})
