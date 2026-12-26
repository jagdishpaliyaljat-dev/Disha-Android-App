// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";

const mockDirectRows: any[] = [];
vi.mock("../src/lib/supabase", () => {
  return {
    isSupabaseConfigured: () => true,
    supabase: {
      auth: {
        getUser: async () => ({
          data: { user: { id: "user_test_123", email: "student@disha.app" } },
          error: null,
        }),
      },
      from: (table: string) => ({
        select: () => ({
          eq: (_col: string, val: string) => {
            let cutoffMs = -Infinity;
            const chain = {
              gte: (_gteCol: string, gteVal: string) => {
                const parsed = Date.parse(gteVal);
                if (Number.isFinite(parsed)) cutoffMs = parsed;
                return chain;
              },
              order: () => ({
                limit: async () => ({
                  data: mockDirectRows.filter((r) => {
                    if (r.user_id !== val) return false;
                    const ts = Date.parse(r.created_at || "");
                    return !Number.isFinite(ts) || ts >= cutoffMs;
                  }),
                  error: null,
                }),
              }),
            };
            return chain;
          },
        }),
        update: (updates: any) => {
          // Thenable chained builder mirroring PostgREST: .eq().eq() must work,
          // and the is_read=false guard must make mark-read idempotent.
          let idVal: string | null = null;
          let unreadOnly = false;
          const builder: any = {
            eq: (_col: string, val: any) => {
              if (_col === "id") idVal = val;
              if (_col === "is_read" && val === false) unreadOnly = true;
              return builder;
            },
            then: (resolve: any, reject: any) => {
              const idx = mockDirectRows.findIndex(
                (r) => r.id === idVal && (!unreadOnly || r.is_read === false)
              );
              if (idx !== -1) {
                mockDirectRows[idx] = { ...mockDirectRows[idx], ...updates };
              }
              return Promise.resolve({ error: null }).then(resolve, reject);
            },
          };
          return builder;
        },
      }),
      channel: () => ({
        on: () => ({
          subscribe: () => ({}),
        }),
      }),
      removeChannel: () => {},
    },
  };
});

import {
  mapDirectNotificationToAppNotification,
  mergeDirectNotificationsIntoUserNotifications,
  fetchUserDirectNotifications,
  markDirectNotificationAsRead,
  subscribeToUserDirectNotifications
} from "../src/utils/directNotificationService";
import { addDirectDeletedId } from "../src/utils/notificationsStorage";

describe("Direct Notification Service", () => {
  beforeEach(() => {
    localStorage.clear();
    mockDirectRows.length = 0;
  });

  it("correctly maps a DirectNotificationRecord to AppNotification", () => {
    const raw = {
      id: "notif_101",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "Test Direct Title",
      message: "Test Direct Message",
      type: "reward" as const,
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    };

    const mapped = mapDirectNotificationToAppNotification(raw);
    expect(mapped.id).toBe("direct_notif_101");
    expect(mapped.title).toBe("Test Direct Title");
    expect(mapped.message).toBe("Test Direct Message");
    expect(mapped.priority).toBe("high");
    expect(mapped.read).toBe(false);
  });

  it("fetches direct notifications for a user and returns mapped array", async () => {
    mockDirectRows.push({
      id: "notif_202",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "Direct Alert",
      message: "Direct Message body",
      type: "info",
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });

    const notifs = await fetchUserDirectNotifications("user_test_123");
    expect(notifs.length).toBe(1);
    expect(notifs[0].id).toBe("direct_notif_202");
    expect(notifs[0].title).toBe("Direct Alert");
  });

  it("merges direct notifications without duplicating existing IDs", () => {
    const existing = [
      {
        id: "direct_notif_202",
        title: "Direct Alert",
        message: "Old",
        timestamp: new Date().toISOString(),
        read: false,
      } as any,
    ];

    const fresh = [
      {
        id: "direct_notif_202",
        title: "Direct Alert",
        message: "Old",
        timestamp: new Date().toISOString(),
        read: false,
      } as any,
      {
        id: "direct_notif_303",
        title: "New Alert",
        message: "New",
        timestamp: new Date().toISOString(),
        read: false,
      } as any,
    ];

    const res = mergeDirectNotificationsIntoUserNotifications(existing, fresh);
    expect(res.updatedNotifications.length).toBe(2);
    expect(res.newCount).toBe(1);
    expect(res.updatedNotifications[0].id).toBe("direct_notif_303");
  });

  it("marks direct notification as read in Supabase and updates local store", async () => {
    mockDirectRows.push({
      id: "notif_404",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "Pending Title",
      message: "Pending Msg",
      type: "info",
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });

    const ok = await markDirectNotificationAsRead("direct_notif_404");
    expect(ok).toBe(true);
    expect(mockDirectRows[0].is_read).toBe(true);
    expect(mockDirectRows[0].read_at).toBeTruthy();
  });

  it("subscribes and unsubscribes to realtime channel without errors", () => {
    const unsub = subscribeToUserDirectNotifications("user_test_123", () => {});
    expect(typeof unsub).toBe("function");
    unsub();
  });

  it("mark-read is idempotent: second call does not overwrite read_at", async () => {
    mockDirectRows.push({
      id: "notif_505",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "Pending Title",
      message: "Pending Msg",
      type: "info",
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });

    expect(await markDirectNotificationAsRead("direct_notif_505")).toBe(true);
    const firstReadAt = mockDirectRows[0].read_at;
    expect(firstReadAt).toBeTruthy();

    expect(await markDirectNotificationAsRead("direct_notif_505")).toBe(true);
    expect(mockDirectRows[0].is_read).toBe(true);
    expect(mockDirectRows[0].read_at).toBe(firstReadAt);
  });

  it("merge overlays fresh server read status onto existing local item", () => {
    const existing = [
      {
        id: "direct_notif_606",
        title: "Old Title",
        message: "Old body",
        timestamp: new Date().toISOString(),
        read: false,
      } as any,
    ];
    const fresh = [
      {
        id: "direct_notif_606",
        title: "New Title",
        message: "New body",
        timestamp: existing[0].timestamp,
        read: true,
      } as any,
    ];

    const res = mergeDirectNotificationsIntoUserNotifications(existing, fresh);
    expect(res.changed).toBe(true);
    expect(res.newCount).toBe(0);
    expect(res.updatedNotifications).toHaveLength(1);
    expect(res.updatedNotifications[0].read).toBe(true);
    expect(res.updatedNotifications[0].title).toBe("New Title");
    expect(res.updatedNotifications[0].message).toBe("New body");
  });

  it("tombstoned direct ids do not resurrect via merge or fetch", async () => {
    addDirectDeletedId("direct_notif_707");

    const res = mergeDirectNotificationsIntoUserNotifications([], [
      {
        id: "direct_notif_707",
        title: "Deleted Alert",
        message: "Should stay deleted",
        timestamp: new Date().toISOString(),
        read: false,
      } as any,
    ]);
    expect(res.updatedNotifications).toHaveLength(0);
    expect(res.newCount).toBe(0);

    mockDirectRows.push({
      id: "notif_707",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "Deleted Alert",
      message: "Should stay deleted",
      type: "info",
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });
    const fetched = await fetchUserDirectNotifications("user_test_123");
    expect(fetched).toHaveLength(0);
  });

  it("maps hyphenated and modal disha://tab/ deep links properly", () => {
    const privacy = mapDirectNotificationToAppNotification({
      id: "notif_privacy",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "Policy Updated",
      message: "Read our updated privacy policy.",
      type: "info",
      action_url: "disha://tab/privacy-policy",
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });
    expect(privacy.actionType).toBe("open_tab");
    expect(privacy.actionData).toEqual({ target: "privacy-policy", tab: "privacy-policy" });

    const battle = mapDirectNotificationToAppNotification({
      id: "notif_battle",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "1v1 Battle",
      message: "Join now!",
      type: "promo",
      action_url: "disha://tab/live_battle",
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });
    expect(battle.actionType).toBe("open_tab");
    expect(battle.actionData).toEqual({ target: "live_battle", modal: "live_battle" });

    const fullExam = mapDirectNotificationToAppNotification({
      id: "notif_exam",
      user_id: "user_test_123",
      sent_by: "admin_1",
      title: "Full Exam",
      message: "Start now!",
      type: "reminder",
      action_url: "disha://tab/full_exam",
      is_read: false,
      read_at: null,
      created_at: new Date().toISOString(),
    });
    expect(fullExam.actionType).toBe("open_tab");
    expect(fullExam.actionData).toEqual({ target: "full_exam", modal: "full_exam" });
  });
});
