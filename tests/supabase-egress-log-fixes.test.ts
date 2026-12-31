// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const {
  fromMock,
  selectMock,
  orderMock,
  updateMock,
  updateEqMock,
  upsertMock,
  getSessionMock,
  rpcMock,
  localMcqsMock,
  state,
} = vi.hoisted(() => {
  const s = {
    selectData: [] as any[],
    selectError: null as any,
    sessionUserId: "11111111-1111-4111-8111-111111111111",
  };
  const orderMock = vi.fn(async () => ({ data: s.selectData, error: s.selectError }));
  const isMock = vi.fn(() => ({ order: orderMock }));
  const eqMock = vi.fn(() => ({ is: isMock, order: orderMock, maybeSingle: async () => ({ data: null, error: null }) }));
  const selectMock = vi.fn(() => ({ order: orderMock, eq: eqMock }));
  const updateEqMock = vi.fn(async () => ({ error: null }));
  const updateMock = vi.fn(() => ({ eq: updateEqMock }));
  const upsertMock = vi.fn(async () => ({ error: null }));
  const fromMock = vi.fn(() => ({
    select: selectMock,
    update: updateMock,
    upsert: upsertMock,
  }));
  const getSessionMock = vi.fn(async () => ({
    data: { session: { user: { id: s.sessionUserId, email: "test@example.com" } } },
  }));
  const rpcMock = vi.fn(async () => ({ data: { authenticated: true, is_premium: false }, error: null }));
  const localMcqsMock = vi.fn(async () => [] as any[]);
  return {
    fromMock,
    selectMock,
    orderMock,
    updateMock,
    updateEqMock,
    upsertMock,
    getSessionMock,
    rpcMock,
    localMcqsMock,
    state: s,
  };
});

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  isRealUserId: (id: any) => typeof id === "string" && id.length > 10,
  supabase: {
    from: fromMock,
    rpc: rpcMock,
    auth: {
      getSession: getSessionMock,
    },
  },
}));

vi.mock("../src/lib/supabaseGuards", () => ({
  hasSupabaseSession: async () => true,
  sameTimestamp: (a: any, b: any) => a === b,
}));

vi.mock("../src/utils/localDatabaseEngine", () => ({
  STORES: { MCQS: "mcqs" },
  idbPut: vi.fn(async () => {}),
  idbPutBatch: vi.fn(async () => {}),
  idbDeleteBatch: vi.fn(async () => {}),
  idbGetAll: vi.fn(async () => []),
  openLocalDatabase: vi.fn(async () => {}),
  getLocalMCQsByTopic: localMcqsMock,
  getLocalMCQsBySubTopic: localMcqsMock,
}));

vi.mock("../src/utils/r2CurriculumLoader", () => ({
  isR2CurriculumEnabled: () => false,
  fetchR2TopicQuestions: vi.fn(async () => null),
  fetchR2QuestionsBySubTopic: vi.fn(async () => null),
}));

vi.mock("../src/utils/userProfileStorage", () => ({
  loadUserProfile: () => ({ id: state.sessionUserId, role: "student" }),
  saveUserProfile: vi.fn(),
  isUserAdmin: () => false,
  isSuperAdmin: () => false,
  ADMIN_UIDS: [],
  ADMIN_EMAILS: [],
  KNOWN_STAFF_ROLES: [],
}));

vi.mock("../src/services/payment/premiumConfigService", () => ({
  fetchPremiumConfigFromCloud: vi.fn(async () => ({ plans: [], paywallRules: {} })),
  fetchPaymentGatewayConfigFromCloud: vi.fn(async () => ({})),
  getLocalMonetizationConfig: vi.fn(() => ({ vip_enabled: false })),
  getLocalPremiumPlans: vi.fn(() => []),
  getLocalPaywallRules: vi.fn(() => ({})),
}));

describe("Supabase egress & log-ingestion fixes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T10:00:00Z"));
    localStorage.clear();
    fromMock.mockClear();
    selectMock.mockClear();
    orderMock.mockClear();
    updateMock.mockClear();
    updateEqMock.mockClear();
    upsertMock.mockClear();
    rpcMock.mockClear();
    localMcqsMock.mockClear();
    state.selectData = [];
    state.selectError = null;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("fetchFeatureRulesFromCloud deduplicates concurrent calls, caches for 2m, and respects force", async () => {
    const mod = await import("../src/services/payment/featureAccessService");
    mod.invalidateFeatureRulesCache();
    state.selectData = [
      {
        feature_key: "ai_tutor",
        category: "ai",
        title_hi: "एआई",
        title_en: "AI Tutor",
        access_level: "free",
        daily_limit: 5,
        monthly_limit: null,
        upgrade_required: false,
        custom_lock_message: null,
        is_enabled: true,
        sort_order: 1,
      },
    ];

    await Promise.all([mod.fetchFeatureRulesFromCloud(), mod.fetchFeatureRulesFromCloud()]);
    expect(fromMock).toHaveBeenCalledTimes(1);

    // Within 2m TTL -> cache hit, 0 extra requests
    await vi.advanceTimersByTimeAsync(60_000);
    await mod.fetchFeatureRulesFromCloud();
    expect(fromMock).toHaveBeenCalledTimes(1);

    // Force bypasses TTL
    await mod.fetchFeatureRulesFromCloud({ force: true });
    expect(fromMock).toHaveBeenCalledTimes(2);

    // After 2m TTL -> refetches
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    await mod.fetchFeatureRulesFromCloud();
    expect(fromMock).toHaveBeenCalledTimes(3);
  });

  it("fetchSubscriptionPlans deduplicates concurrent calls, caches for 2m, and respects force", async () => {
    const mod = await import("../src/services/payment/planManagementService");
    mod.invalidateSubscriptionPlansCache();
    state.selectData = [
      {
        id: "monthly",
        type: "monthly",
        name: "1 Month Pass",
        hindi_name: "1 माह पास",
        amount: 99,
        original_amount: 199,
        duration_days: 30,
        duration_type: "days",
        benefits: [],
        feature_permissions: {},
        is_popular: false,
        is_autopay: false,
        is_active: true,
        is_archived: false,
        display_order: 1,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
        updated_by: "admin",
      },
    ];

    await Promise.all([mod.fetchSubscriptionPlans(), mod.fetchSubscriptionPlans()]);
    expect(fromMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60_000);
    await mod.fetchSubscriptionPlans();
    expect(fromMock).toHaveBeenCalledTimes(1);

    await mod.fetchSubscriptionPlans({ force: true });
    expect(fromMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(3 * 60_000);
    await mod.fetchSubscriptionPlans();
    expect(fromMock).toHaveBeenCalledTimes(3);
  });

  it("registerUserToDirectory skips Supabase writes when skipCloudWrite is true", async () => {
    const { registerUserToDirectory, getLocalUsersDirectory } = await import(
      "../src/utils/userManagementStorage"
    );
    await registerUserToDirectory(
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Test Student",
        email: "student@example.com",
        role: "student",
      } as any,
      { skipCloudWrite: true }
    );
    expect(fromMock).not.toHaveBeenCalled();
    expect(getLocalUsersDirectory().some((u) => u.id === "22222222-2222-4222-8222-222222222222")).toBe(true);
  });

  it("fetchQuestionsByTopic negative-caches empty topic results for 60 seconds", async () => {
    const { fetchQuestionsByTopic, clearEmptyTopicCache } = await import(
      "../src/utils/supabaseSyncService"
    );
    clearEmptyTopicCache();
    state.selectData = [];

    const first = await fetchQuestionsByTopic("custom-topic-empty-test");
    expect(first).toEqual([]);
    expect(fromMock).toHaveBeenCalledTimes(1);

    // Within 60s -> returns [] without hitting Supabase again
    await vi.advanceTimersByTimeAsync(30_000);
    const second = await fetchQuestionsByTopic("custom-topic-empty-test");
    expect(second).toEqual([]);
    expect(fromMock).toHaveBeenCalledTimes(1);

    // After 60s -> checks Supabase again
    await vi.advanceTimersByTimeAsync(65_000);
    const third = await fetchQuestionsByTopic("custom-topic-empty-test");
    expect(third).toEqual([]);
    expect(fromMock).toHaveBeenCalledTimes(2);
  });

  it("recordUserLastActive persists its 6h cooldown in localStorage", async () => {
    const { recordUserLastActive } = await import("../src/utils/supabaseSyncService");
    const uid = "11111111-1111-4111-8111-111111111111";

    const ok1 = await recordUserLastActive(uid);
    expect(ok1).toBe(true);
    expect(updateMock).toHaveBeenCalledTimes(1);

    // 2 hours later -> still throttled
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
    const ok2 = await recordUserLastActive(uid);
    expect(ok2).toBe(false);
    expect(updateMock).toHaveBeenCalledTimes(1);

    // After 6+ hours -> updates again
    await vi.advanceTimersByTimeAsync(4.5 * 60 * 60_000);
    const ok3 = await recordUserLastActive(uid);
    expect(ok3).toBe(true);
    expect(updateMock).toHaveBeenCalledTimes(2);
  });
});
