import { vi } from "vitest";

export type MockSupabaseResult = {
  data: any;
  error: any;
  count?: number | null;
};

/**
 * Chainable, zero-network Supabase query builder mock for unit tests.
 * Defaults to empty arrays / null single rows / count 0 so tests never
 * hit the live production database or consume egress quota.
 */
export function createMockQueryBuilder(
  defaultResult: MockSupabaseResult = { data: [], error: null, count: 0 }
) {
  const result = { ...defaultResult };
  const singleResult = { data: null, error: null };

  const builder: any = {
    select: vi.fn(() => builder),
    insert: vi.fn(() => builder),
    upsert: vi.fn(() => builder),
    update: vi.fn(() => builder),
    delete: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    neq: vi.fn(() => builder),
    gt: vi.fn(() => builder),
    gte: vi.fn(() => builder),
    lt: vi.fn(() => builder),
    lte: vi.fn(() => builder),
    in: vi.fn(() => builder),
    is: vi.fn(() => builder),
    not: vi.fn(() => builder),
    ilike: vi.fn(() => builder),
    like: vi.fn(() => builder),
    or: vi.fn(() => builder),
    filter: vi.fn(() => builder),
    order: vi.fn(() => builder),
    range: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    maybeSingle: vi.fn(async () => singleResult),
    single: vi.fn(async () => singleResult),
    then: (onFulfilled: any, onRejected: any) =>
      Promise.resolve(result).then(onFulfilled, onRejected),
    catch: (onRejected: any) => Promise.resolve(result).catch(onRejected),
    finally: (onFinally: any) => Promise.resolve(result).finally(onFinally),
  };

  return builder;
}

export function createMockSupabaseClient(
  defaultResult: MockSupabaseResult = { data: [], error: null, count: 0 }
) {
  const channelMock: any = {
    on: vi.fn(() => channelMock),
    subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })),
    unsubscribe: vi.fn(async () => "ok"),
  };

  return {
    from: vi.fn(() => createMockQueryBuilder(defaultResult)),
    rpc: vi.fn(async () => ({ data: null, error: null })),
    channel: vi.fn(() => channelMock),
    removeChannel: vi.fn(async () => "ok"),
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(async () => ({ data: null, error: null })),
        getPublicUrl: vi.fn(() => ({ data: { publicUrl: "" } })),
      })),
    },
  };
}
