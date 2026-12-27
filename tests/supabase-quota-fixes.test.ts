// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const {
  selectMock,
  orderMock,
  upsertMock,
  updateMock,
  eqMock,
  channelOnMock,
  channelSubscribeMock,
  removeChannelMock,
  fromMock,
  channelMock,
  mockState,
} = vi.hoisted(() => {
  const state = {
    selectRows: [] as any[],
    selectError: null as any,
    realtimeHandler: null as null | (() => void),
  };
  const orderMock = vi.fn(async () => ({ data: state.selectRows, error: state.selectError }));
  const selectMock = vi.fn(() => ({ order: orderMock }));
  const upsertMock = vi.fn(async () => ({ error: null }));
  const eqMock = vi.fn(async () => ({ error: null }));
  const updateMock = vi.fn(() => ({ eq: eqMock }));
  const channelOnMock = vi.fn((_type: string, _filter: any, cb: () => void) => {
    state.realtimeHandler = cb;
    return { on: channelOnMock, subscribe: channelSubscribeMock };
  });
  const channelSubscribeMock = vi.fn(() => ({ unsubscribe: vi.fn() }));
  const removeChannelMock = vi.fn();
  const fromMock = vi.fn(() => ({
    select: selectMock,
    upsert: upsertMock,
    update: updateMock,
  }));
  const channelMock = vi.fn(() => ({
    on: channelOnMock,
    subscribe: channelSubscribeMock,
  }));
  return {
    selectMock,
    orderMock,
    upsertMock,
    updateMock,
    eqMock,
    channelOnMock,
    channelSubscribeMock,
    removeChannelMock,
    fromMock,
    channelMock,
    mockState: state,
  };
});

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    from: fromMock,
    channel: channelMock,
    removeChannel: removeChannelMock,
  },
}));

vi.mock("../src/utils/userProfileStorage", () => ({
  isUserAdmin: () => true,
  loadUserProfile: () => ({ id: "admin-1", role: "admin" }),
}));

vi.mock("../src/services/payment/freePlanConfigService", () => ({
  fetchFreePlanConfig: vi.fn(async () => null),
  getLocalFreePlanConfig: vi.fn(() => ({})),
}));

vi.mock("../src/services/payment/featureAccessService", () => ({
  fetchFeatureRulesFromCloud: vi.fn(async () => ({})),
  getLocalFeatureRules: vi.fn(() => ({})),
  syncEntitlementSnapshotFromServer: vi.fn(async () => ({ synced: true, isPremium: true })),
}));

vi.mock("../src/services/payment/planManagementService", () => ({
  fetchSubscriptionPlans: vi.fn(async () => []),
  fetchFreePlanConfig: vi.fn(async () => null),
  getLocalFreePlanConfig: vi.fn(() => ({})),
}));

vi.mock("../src/services/payment/entitlementGuardClient", () => ({
  syncEntitlementSnapshotFromServer: vi.fn(async () => ({ synced: true, isPremium: true })),
}));

describe("Supabase quota fixes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    selectMock.mockClear();
    orderMock.mockClear();
    upsertMock.mockClear();
    updateMock.mockClear();
    eqMock.mockClear();
    fromMock.mockClear();
    channelMock.mockClear();
    channelOnMock.mockClear();
    removeChannelMock.mockClear();
    mockState.selectError = null;
    mockState.realtimeHandler = null;
    mockState.selectRows = [
      {
        id: "lt-1",
        title: "RAS Mock 1",
        hindi_title: "आरएएस मॉक 1",
        exam_category: "RAS Pre",
        status: "live",
        duration_minutes: 120,
        total_marks: 200,
        marks_per_question: 2,
        negative_marking: 0.66,
        question_count: 50,
        instructions: "",
        participant_count: 10,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
      },
    ];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("fetchLiveTests selects slim metadata columns without questions blob and honors TTL + dedup", async () => {
    const { fetchLiveTests } = await import("../src/utils/liveTestStorage");

    const [a, b] = await Promise.all([fetchLiveTests({ force: true }), fetchLiveTests({ force: true })]);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(selectMock).toHaveBeenCalledTimes(1);
    const cols = String(selectMock.mock.calls[0][0]);
    expect(cols).not.toBe("*");
    expect(cols.split(",")).not.toContain("questions");
    expect(a[0].questionCount).toBe(50);
    expect(a[0].questions).toEqual([]);

    // Within 60s TTL, second call uses cache with zero extra Supabase reads
    await fetchLiveTests();
    expect(selectMock).toHaveBeenCalledTimes(1);
  });

  it("saveLiveTest performs metadata-only update instead of overwriting questions on slim records", async () => {
    const { fetchLiveTests, saveLiveTest } = await import("../src/utils/liveTestStorage");
    await fetchLiveTests({ force: true });

    await saveLiveTest({ id: "lt-1", title: "RAS Mock 1 Updated", status: "upcoming" });
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).not.toHaveBeenCalled();
    const payload = updateMock.mock.calls[0][0] as Record<string, any>;
    expect(payload).not.toHaveProperty("questions");
    expect(payload).not.toHaveProperty("question_count");
    expect(payload.title).toBe("RAS Mock 1 Updated");
    expect(payload.status).toBe("upcoming");
  });

  it("subscribeToLiveTests debounces bursty realtime changes into a single refresh", async () => {
    const { subscribeToLiveTests } = await import("../src/utils/liveTestStorage");
    const cb = vi.fn();
    const unsub = subscribeToLiveTests(cb);

    await vi.advanceTimersByTimeAsync(10);
    const callsAfterMount = selectMock.mock.calls.length;

    // Trigger 3 rapid realtime updates
    mockState.realtimeHandler?.();
    mockState.realtimeHandler?.();
    mockState.realtimeHandler?.();

    await vi.advanceTimersByTimeAsync(3000);
    expect(selectMock.mock.calls.length).toBe(callsAfterMount);

    await vi.advanceTimersByTimeAsync(1500);
    expect(selectMock.mock.calls.length).toBe(callsAfterMount + 1);

    unsub();
    expect(removeChannelMock).toHaveBeenCalledTimes(1);
  });

  it("refreshUserEntitlements tags disha_subscription_updated with source=entitlement_engine", async () => {
    const { refreshUserEntitlements } = await import("../src/services/payment/entitlementEngine");
    const received: any[] = [];
    const listener = (e: Event) => received.push((e as CustomEvent).detail);
    window.addEventListener("disha_subscription_updated", listener);

    await refreshUserEntitlements();
    window.removeEventListener("disha_subscription_updated", listener);

    expect(received).toHaveLength(1);
    expect(received[0].source).toBe("entitlement_engine");
    expect(received[0].synced).toBe(true);
  });

  it("api/sb.js caches anonymous public catalog GETs and sets no-store on authenticated GETs", async () => {
    const sbHandler = (await import("../api/sb.js")).default;
    const origFetch = global.fetch;
    global.fetch = vi.fn(async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } })) as any;

    try {
      const makeRes = () => {
        const headers: Record<string, string> = {};
        return {
          headers,
          statusCode: 0,
          setHeader: (k: string, v: string) => { headers[k.toLowerCase()] = v; },
          status(code: number) { this.statusCode = code; return this; },
          send: (body: any) => body,
          json: (body: any) => body,
          end: () => undefined,
        };
      };

      const anonRes = makeRes();
      await sbHandler(
        { method: "GET", headers: { origin: "https://dishapyq.online" }, query: { __sbpath: "rest/v1/subjects" } },
        anonRes
      );
      expect(anonRes.headers["cache-control"]).toBe("public, s-maxage=600, stale-while-revalidate=3600");

      const authRes = makeRes();
      await sbHandler(
        {
          method: "GET",
          headers: { origin: "https://dishapyq.online", authorization: "Bearer test-token" },
          query: { __sbpath: "rest/v1/subjects" },
        },
        authRes
      );
      expect(authRes.headers["cache-control"]).toBe("no-store");

      const userTableRes = makeRes();
      await sbHandler(
        { method: "GET", headers: { origin: "https://dishapyq.online" }, query: { __sbpath: "rest/v1/profiles" } },
        userTableRes
      );
      expect(userTableRes.headers["cache-control"]).toBe("no-store");
    } finally {
      global.fetch = origFetch;
    }
  });
});
