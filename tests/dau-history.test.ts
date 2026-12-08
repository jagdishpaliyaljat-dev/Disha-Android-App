import { describe, it, expect, beforeEach, vi } from "vitest";
import { supabase } from "../src/lib/supabase";
import {
  fetchDailyUserVelocityMetrics,
  setLocalUsersDirectory,
} from "../src/utils/userManagementStorage";

function mockCountTable(count = 0) {
  return {
    select: () => ({
      gte: () => ({
        lt: async () => ({ count, error: null }),
        then: (resolve: any) => resolve({ count, error: null }),
      }),
      then: (resolve: any) => resolve({ count, error: null }),
    }),
  } as any;
}

describe("Real daily DAU history from user_activity_logs", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setLocalUsersDirectory([]);
  });

  it("counts unique students per day and returns a 7-day history", async () => {
    const now = new Date();
    const dayAt = (offset: number) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 12, 0, 0);

    const activityRows = [
      { user_id: "u1", started_at: dayAt(0).toISOString() },
      { user_id: "u1", started_at: new Date(dayAt(0).getTime() + 3600000).toISOString() },
      { user_id: "u2", started_at: dayAt(0).toISOString() },
      { user_id: "u1", started_at: dayAt(1).toISOString() },
      { user_id: "u3", started_at: dayAt(1).toISOString() },
      { user_id: "u2", started_at: dayAt(2).toISOString() },
    ];

    vi.spyOn(supabase, "from").mockImplementation((table: string) => {
      if (table === "user_activity_logs") {
        return {
          select: () => ({
            gte: () => ({
              lt: () => ({
                order: () => ({
                  order: () => ({
                    range: async () => ({ data: activityRows, error: null }),
                  }),
                }),
              }),
            }),
          }),
        } as any;
      }

      if (table === "profiles") {
        return {
          select: (cols: string) => {
            if (cols.includes("last_active_at")) {
              return { or: async () => ({ data: [], error: null }) };
            }
            return mockCountTable(0).select();
          },
        } as any;
      }

      return mockCountTable(0);
    });

    const metrics = await fetchDailyUserVelocityMetrics();

    expect(metrics.todayActive).toBe(2);
    expect(metrics.yesterdayActive).toBe(2);
    expect(metrics.dauHistory).toHaveLength(7);

    const points = metrics.dauHistory;
    expect(points[6].activeStudents).toBe(2); // today
    expect(points[5].activeStudents).toBe(2); // yesterday
    expect(points[4].activeStudents).toBe(1); // 2 days ago
    expect(points[0].activeStudents).toBe(0);
    expect(metrics.activeGrowthPct).toBe(0);
  });

  it("falls back to profiles when the activity log query fails", async () => {
    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0).toISOString();
    const yesterdayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 10, 0, 0).toISOString();

    vi.spyOn(supabase, "from").mockImplementation((table: string) => {
      if (table === "user_activity_logs") {
        return {
          select: () => ({
            gte: () => ({
              lt: () => ({
                order: () => ({
                  order: () => ({
                    range: async () => ({ data: null, error: new Error("activity log unavailable") }),
                  }),
                }),
              }),
            }),
          }),
        } as any;
      }

      if (table === "profiles") {
        return {
          select: (cols: string) => {
            if (cols.includes("last_active_at")) {
              return {
                or: async () => ({
                  data: [
                    { id: "u1", email: "u1@example.com", role: "student", last_active_at: todayIso, created_at: null },
                    { id: "u2", email: "u2@example.com", role: "student", last_active_at: todayIso, created_at: null },
                    { id: "u3", email: "u3@example.com", role: "student", last_active_at: yesterdayIso, created_at: null },
                  ],
                  error: null,
                }),
              };
            }
            return mockCountTable(0).select();
          },
        } as any;
      }

      return mockCountTable(0);
    });

    const metrics = await fetchDailyUserVelocityMetrics();

    expect(metrics.todayActive).toBe(2);
    expect(metrics.yesterdayActive).toBe(1);
    expect(metrics.dauHistory).toHaveLength(0);
  });
});
