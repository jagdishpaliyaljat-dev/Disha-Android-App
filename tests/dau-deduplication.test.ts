import { describe, it, expect, beforeEach, vi } from "vitest";
import { supabase } from "../src/lib/supabase";
import {
  fetchDailyUserVelocityMetrics,
  setLocalUsersDirectory,
} from "../src/utils/userManagementStorage";

describe("DAU deduplication in fetchDailyUserVelocityMetrics", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setLocalUsersDirectory([]);
  });

  it("deduplicates same email, excludes admins, and ignores updated_at when last_active_at is null", async () => {
    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0).toISOString();
    const yesterdayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 10, 0, 0).toISOString();
    const oldCreatedIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 5, 10, 0, 0).toISOString();

    const mockRows = [
      // Duplicate profile rows for the same student (differing case/spaces) -> should count as 1
      { id: "u1", email: "Student1@Example.com", role: "student", last_active_at: todayIso, created_at: oldCreatedIso },
      { id: "u2", email: " student1@example.com ", role: "student", last_active_at: todayIso, created_at: oldCreatedIso },
      // Second unique student active today
      { id: "u3", email: "student2@example.com", role: "student", last_active_at: todayIso, created_at: oldCreatedIso },
      // Admin active today -> excluded from student DAU
      { id: "a1", email: "admin@example.com", role: "admin", last_active_at: todayIso, created_at: oldCreatedIso },
      // Inactive student whose updated_at was touched today but last_active_at is null -> NOT returned by query (or ignored)
      { id: "u4", email: "inactive@example.com", role: "student", last_active_at: null, created_at: oldCreatedIso },
      // Yesterday active student (with duplicate) -> should count as 1
      { id: "u5", email: "yest@example.com", role: "student", last_active_at: yesterdayIso, created_at: oldCreatedIso },
      { id: "u6", email: "YEST@example.com", role: "student", last_active_at: yesterdayIso, created_at: oldCreatedIso },
    ];

    vi.spyOn(supabase, "from").mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: (cols: string) => {
            if (cols.includes("last_active_at")) {
              return {
                or: async () => ({ data: mockRows, error: null }),
              };
            }
            return {
              gte: () => ({
                lt: async () => ({ count: 0, error: null }),
                then: (resolve: any) => resolve({ count: 0, error: null }),
              }),
              then: (resolve: any) => resolve({ count: mockRows.length, error: null }),
            };
          },
        } as any;
      }
      return {
        select: () => ({
          gte: () => ({
            lt: async () => ({ count: 0, error: null }),
            then: (resolve: any) => resolve({ count: 0, error: null }),
          }),
        }),
      } as any;
    });

    const metrics = await fetchDailyUserVelocityMetrics();
    expect(metrics.todayActive).toBe(2);
    expect(metrics.yesterdayActive).toBe(1);
    expect(metrics.activeGrowthPct).toBe(100);
  });

  it("deduplicates and excludes admins in localUsers fallback", async () => {
    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0).toISOString();
    const oldCreatedIso = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3, 9, 0, 0).toISOString();

    vi.spyOn(supabase, "from").mockImplementation(() => {
      throw new Error("offline");
    });

    setLocalUsersDirectory([
      { id: "l1", email: "dup@example.com", name: "Dup", role: "student", lastLoginAt: todayIso, createdAt: oldCreatedIso } as any,
      { id: "l2", email: "DUP@example.com", name: "Dup 2", role: "student", lastLoginAt: todayIso, createdAt: oldCreatedIso } as any,
      { id: "l3", email: "adm@example.com", name: "Adm", role: "admin", lastLoginAt: todayIso, createdAt: oldCreatedIso } as any,
      { id: "l4", email: "stale@example.com", name: "Stale", role: "student", updatedAt: todayIso, createdAt: oldCreatedIso } as any,
    ]);

    const metrics = await fetchDailyUserVelocityMetrics();
    expect(metrics.todayActive).toBe(1);
    expect(metrics.yesterdayActive).toBe(0);
  });
});
