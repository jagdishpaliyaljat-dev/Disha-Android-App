import { describe, it, expect, beforeEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  canAccess,
  consumeFeatureQuota,
  applyTestHistoryRetentionFilter,
  getEffectiveBookmarkCap,
  isAdFreeEntitled,
  resetUsageCountersForTesting,
  saveFeatureRuleToCloud,
  DEFAULT_FEATURE_RULES,
} from '../src/services/payment/featureAccessService';
import {
  DEFAULT_FREE_PLAN_CONFIG,
  saveFreePlanConfig,
  fetchFreePlanVersions,
  rollbackFreePlanVersion,
  getLocalFreePlanConfig,
  getLocalFeatureMatrix,
} from '../src/services/payment/planManagementService';
import { ALL_DISHA_FEATURE_OPTIONS } from '../src/components/admin/planManagement/FreePlanEditorTab';
import type { UserProfile } from '../src/types';

const FREE_STUDENT: UserProfile = {
  id: 'free_stu_1',
  name: 'Free Aspirant',
  email: 'free@student.in',
  role: 'student',
  isPremium: false,
  createdAt: '2026-01-01T00:00:00Z',
};

const VALID_PREMIUM_STUDENT: UserProfile = {
  id: 'vip_stu_1',
  name: 'VIP Aspirant',
  email: 'vip@student.in',
  role: 'student',
  isPremium: true,
  premiumPlan: 'yearly',
  premiumUntil: new Date(Date.now() + 30 * 86400_000).toISOString(),
  createdAt: '2026-01-01T00:00:00Z',
};

const EXPIRED_PREMIUM_STUDENT: UserProfile = {
  id: 'exp_stu_1',
  name: 'Expired VIP',
  email: 'expired@student.in',
  role: 'student',
  isPremium: true,
  premiumPlan: 'monthly',
  premiumUntil: new Date(Date.now() - 3600_000).toISOString(),
  createdAt: '2026-01-01T00:00:00Z',
};

describe('DISHA PYQ — Critical Free Plan Enforcement & Backend Security Suite', () => {
  beforeEach(async () => {
    resetUsageCountersForTesting();
    // Restore default clean rules before every test
    await saveFeatureRuleToCloud({ ...DEFAULT_FEATURE_RULES.mock_tests, is_enabled: true });
    await saveFeatureRuleToCloud({ ...DEFAULT_FEATURE_RULES.pyq_practice, is_enabled: true });
    await saveFreePlanConfig({ ...DEFAULT_FREE_PLAN_CONFIG }, 'admin@disha.app', { publish: true });
  });

  it('1. independently enforces EVERY ONE of the 20 Free Plan checklist features when checked vs unchecked', async () => {
    // Enable only pyq_practice initially, uncheck all other 19 features
    await saveFreePlanConfig(
      { ...DEFAULT_FREE_PLAN_CONFIG, accessibleFeatures: ['pyq_practice'], featureLimits: {} },
      'admin@disha.app',
      { publish: true }
    );

    expect(canAccess('pyq_practice', FREE_STUDENT).allowed).toBe(true);

    for (const feat of ALL_DISHA_FEATURE_OPTIONS) {
      if (feat.key === 'pyq_practice') continue;
      const freeCheck = canAccess(feat.key, FREE_STUDENT);
      expect(freeCheck.allowed, `Expected unchecked '${feat.key}' to be DENIED for Free student`).toBe(false);
      expect(['locked_free_plan_unchecked', 'locked_premium_only']).toContain(freeCheck.reason);

      // Valid Premium student still gets every globally-enabled feature
      const vipCheck = canAccess(feat.key, VALID_PREMIUM_STUDENT);
      expect(vipCheck.allowed, `Expected '${feat.key}' to be ALLOWED for Valid VIP`).toBe(true);
    }

    // Now check ALL 20 features for Free with unlimited flags -> ALL 20 allowed for Free!
    const allKeys = ALL_DISHA_FEATURE_OPTIONS.map((f) => f.key);
    const allUnlimited = Object.fromEntries(allKeys.map((k) => [k, { unlimited: true }]));
    await saveFreePlanConfig(
      { ...DEFAULT_FREE_PLAN_CONFIG, accessibleFeatures: allKeys, featureLimits: allUnlimited },
      'admin@disha.app',
      { publish: true }
    );

    for (const feat of ALL_DISHA_FEATURE_OPTIONS) {
      const freeCheck = canAccess(feat.key, FREE_STUDENT);
      expect(freeCheck.allowed, `Expected checked '${feat.key}' to be ALLOWED for Free student`).toBe(true);
      expect(freeCheck.isUnlimited).toBe(true);
    }
  });

  it('2. fails CLOSED on unknown features and missing configuration (never fails open)', () => {
    const unknownRes = canAccess('non_existent_secret_feature', FREE_STUDENT);
    expect(unknownRes.allowed).toBe(false);
    expect(unknownRes.reason).toBe('unknown_feature_denied');

    const missingCfgRes = canAccess('pyq_practice', FREE_STUDENT, {
      freePlanOverride: null,
      failClosedOnMissingConfig: true,
    });
    expect(missingCfgRes.allowed).toBe(false);
    expect(missingCfgRes.reason).toBe('config_unavailable_fail_closed');
  });

  it('3. enforces Daily & Monthly question caps atomically and respects Unlimited (null) without accidental 0 limit', async () => {
    await saveFreePlanConfig(
      {
        ...DEFAULT_FREE_PLAN_CONFIG,
        accessibleFeatures: ['pyq_practice', 'mcq_practice'],
        questionLimitDaily: 2,
        questionLimitMonthly: 3,
        featureLimits: {},
      },
      'admin@disha.app',
      { publish: true }
    );

    // Day/quota 1 -> allowed
    const q1 = await consumeFeatureQuota('pyq_practice', 1, FREE_STUDENT, 'attempt_1');
    expect(q1.allowed).toBe(true);
    // Replay same idempotencyKey -> does not double consume
    const q1Replay = await consumeFeatureQuota('pyq_practice', 1, FREE_STUDENT, 'attempt_1');
    expect(q1Replay.allowed).toBe(true);

    // Quota 2 -> allowed (reaches daily limit 2/2)
    const q2 = await consumeFeatureQuota('pyq_practice', 1, FREE_STUDENT, 'attempt_2');
    expect(q2.allowed).toBe(true);

    // Quota 3 -> blocked by Daily Limit (2/2)
    const q3 = await consumeFeatureQuota('pyq_practice', 1, FREE_STUDENT, 'attempt_3');
    expect(q3.allowed).toBe(false);
    expect(q3.reason).toBe('daily_limit_exceeded');
    expect(q3.usedToday).toBe(2);
    expect(q3.dailyLimit).toBe(2);
    expect(q3.remainingToday).toBe(0);
    expect(q3.resetDailyAt).toBeDefined();

    // Now set Unlimited Daily (null) with Monthly Limit = 2 -> Daily unlimited, Monthly blocks at 2!
    resetUsageCountersForTesting();
    await saveFreePlanConfig(
      {
        ...DEFAULT_FREE_PLAN_CONFIG,
        accessibleFeatures: ['mcq_practice'],
        questionLimitDaily: null,
        questionLimitMonthly: 2,
        featureLimits: {},
      },
      'admin@disha.app',
      { publish: true }
    );
    expect((await consumeFeatureQuota('mcq_practice', 2, FREE_STUDENT, 'm1')).allowed).toBe(true);
    const mBlocked = await consumeFeatureQuota('mcq_practice', 1, FREE_STUDENT, 'm2');
    expect(mBlocked.allowed).toBe(false);
    expect(mBlocked.reason).toBe('monthly_limit_exceeded');
  });

  it('4. enforces Mock Test limits and prevents concurrent requests from exceeding quota', async () => {
    await saveFreePlanConfig(
      {
        ...DEFAULT_FREE_PLAN_CONFIG,
        accessibleFeatures: ['mock_tests'],
        mockTestLimitDaily: 2,
        mockTestLimitMonthly: 5,
        featureLimits: {},
      },
      'admin@disha.app',
      { publish: true }
    );

    const results = await Promise.all([
      consumeFeatureQuota('mock_tests', 1, FREE_STUDENT, 'mt_1'),
      consumeFeatureQuota('mock_tests', 1, FREE_STUDENT, 'mt_2'),
      consumeFeatureQuota('mock_tests', 1, FREE_STUDENT, 'mt_3'),
      consumeFeatureQuota('mock_tests', 1, FREE_STUDENT, 'mt_4'),
    ]);

    const allowedCount = results.filter((r) => r.allowed).length;
    const deniedCount = results.filter((r) => !r.allowed).length;
    expect(allowedCount).toBe(2);
    expect(deniedCount).toBe(2);
  });

  it('5. enforces Bookmark Cap on creation while preserving existing bookmarks when limit is lowered', async () => {
    await saveFreePlanConfig(
      {
        ...DEFAULT_FREE_PLAN_CONFIG,
        accessibleFeatures: ['bookmarks'],
        bookmarksMax: 3,
        featureLimits: {},
      },
      'admin@disha.app',
      { publish: true }
    );

    expect(getEffectiveBookmarkCap(FREE_STUDENT)).toBe(3);
    expect(canAccess('bookmarks', FREE_STUDENT, { currentBookmarkCount: 2 }).allowed).toBe(true);

    // At cap (3/3) or when admin lowers cap from 5 to 3 while student already has 5 bookmarks:
    // New bookmark creation is blocked; existing bookmarks remain preserved & untouched.
    const blocked = canAccess('bookmarks', FREE_STUDENT, { currentBookmarkCount: 5 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('bookmark_limit_exceeded');

    // VIP / Unlimited has null cap
    expect(getEffectiveBookmarkCap(VALID_PREMIUM_STUDENT)).toBeNull();
  });

  it('6. enforces Test History retention window for Free without deleting historical records', async () => {
    await saveFreePlanConfig(
      {
        ...DEFAULT_FREE_PLAN_CONFIG,
        accessibleFeatures: ['test_history'],
        testHistoryRetentionDays: 14,
        featureLimits: {},
      },
      'admin@disha.app',
      { publish: true }
    );

    const historyRecords = [
      { id: 'recent', date: new Date(Date.now() - 2 * 86400_000).toISOString() },
      { id: 'old', date: new Date(Date.now() - 30 * 86400_000).toISOString() },
    ];

    const freeFiltered = applyTestHistoryRetentionFilter(historyRecords, FREE_STUDENT);
    expect(freeFiltered.allowed).toBe(true);
    expect(freeFiltered.items.map((x) => x.id)).toEqual(['recent']);
    expect(freeFiltered.hiddenCount).toBe(1);
    // Original array is preserved intact!
    expect(historyRecords.length).toBe(2);

    // Premium sees full lifetime history
    const vipHistory = applyTestHistoryRetentionFilter(historyRecords, VALID_PREMIUM_STUDENT);
    expect(vipHistory.items.length).toBe(2);
    expect(vipHistory.hiddenCount).toBe(0);

    // Unchecked test_history denies access cleanly
    await saveFreePlanConfig(
      { ...DEFAULT_FREE_PLAN_CONFIG, accessibleFeatures: [], featureLimits: {} },
      'admin@disha.app',
      { publish: true }
    );
    const deniedHistory = applyTestHistoryRetentionFilter(historyRecords, FREE_STUDENT);
    expect(deniedHistory.allowed).toBe(false);
    expect(deniedHistory.items.length).toBe(0);
  });

  it('7. falls back expired Premium users to Free Plan & enforces Global Disable + Ad-Free across all tiers', async () => {
    await saveFreePlanConfig(
      { ...DEFAULT_FREE_PLAN_CONFIG, accessibleFeatures: ['pyq_practice'], featureLimits: {} },
      'admin@disha.app',
      { publish: true }
    );

    // Expired VIP loses mock_tests & ad_free and gets treated as Free
    expect(canAccess('mock_tests', EXPIRED_PREMIUM_STUDENT).allowed).toBe(false);
    expect(isAdFreeEntitled(EXPIRED_PREMIUM_STUDENT)).toBe(false);
    expect(isAdFreeEntitled(VALID_PREMIUM_STUDENT)).toBe(true);

    // Global feature disable locks out BOTH Free AND Valid VIP!
    await saveFeatureRuleToCloud({ ...DEFAULT_FEATURE_RULES.pyq_practice, is_enabled: false });
    expect(canAccess('pyq_practice', FREE_STUDENT).allowed).toBe(false);
    expect(canAccess('pyq_practice', VALID_PREMIUM_STUDENT).allowed).toBe(false);
  });

  it('8. synchronizes Free Plan changes to Feature Matrix & supports versioning + rollback', async () => {
    const saveRes = await saveFreePlanConfig(
      { ...DEFAULT_FREE_PLAN_CONFIG, accessibleFeatures: ['pyq_practice'], mockTestLimitDaily: 0, featureLimits: {} },
      'admin@disha.app',
      { publish: true, releaseNotes: 'Strict Free Tier vNext' }
    );
    expect(saveRes.success).toBe(true);
    expect(getLocalFreePlanConfig().configVersion).toBeGreaterThan(1);

    const syncedMatrixMock = getLocalFeatureMatrix().find((r) => r.featureKey === 'mock_tests');
    expect(syncedMatrixMock?.accessLevel).toBe('premium');
    expect(syncedMatrixMock?.dailyLimit).toBe(0);

    const versions = await fetchFreePlanVersions();
    const prior = versions.find((v) => v.configPayload.accessibleFeatures.includes('mock_tests'));
    expect(prior).toBeDefined();

    const rb = await rollbackFreePlanVersion(prior!.id, 'Restore Free Mock Test', 'admin@disha.app');
    expect(rb.success).toBe(true);
    expect(canAccess('mock_tests', FREE_STUDENT).allowed).toBe(true);
  });

  it('9. verifies SQL migration & Edge Function security invariants (no client usage spoof, JWT user_id)', () => {
    const sqlPath = path.resolve(process.cwd(), 'supabase/migrations/20261201_free_plan_enforcement_repair.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('DROP POLICY IF EXISTS "Users can increment own feature usage" ON public.feature_usage');
    expect(sql).toContain('CREATE TRIGGER trg_enforce_bookmark_cap');
    expect(sql).toContain('unknown_feature_denied');
    expect(sql).toContain('FOR UPDATE');

    const efPath = path.resolve(process.cwd(), 'supabase/functions/entitlement-guard/index.ts');
    const ef = fs.readFileSync(efPath, 'utf8');
    expect(ef).toContain('callerClient.auth.getUser(token)');
    expect(ef).toContain('callerClient.rpc("consume_feature_quota"');
    const serveBody = ef.slice(ef.indexOf('Deno.serve('));
    expect(serveBody).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(ef).toContain('checkDistributedRateLimit');
  });
});
