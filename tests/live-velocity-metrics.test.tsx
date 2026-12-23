// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { supabase } from "../src/lib/supabase";
import {
  fetchDailyUserVelocityMetrics,
  setLocalUsersDirectory,
} from "../src/utils/userManagementStorage";
import { AdminLiveUserPulseStrip } from "../src/components/admin/AdminLiveUserPulseStrip";

describe("Admin Overview live velocity & Today Question metrics", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setLocalUsersDirectory([]);
  });

  it("uses get_admin_live_velocity_metrics RPC when available and computes growth", async () => {
    const rpcSpy = vi.spyOn(supabase as any, "rpc").mockResolvedValue({
      data: {
        todayRegistered: 3,
        yesterdayRegistered: 2,
        totalRegistered: 17,
        todayActive: 9,
        yesterdayActive: 12,
        todayQuestionsAttempted: 206,
        yesterdayQuestionsAttempted: 240,
        todayQuestionBreakdown: { practice: 140, test: 20, pyq: 46 },
        dauHistory: [
          { date: "2026-12-03", activeStudents: 0, questionsAttempted: 0 },
          { date: "2026-12-04", activeStudents: 1, questionsAttempted: 12 },
          { date: "2026-12-05", activeStudents: 4, questionsAttempted: 38 },
          { date: "2026-12-06", activeStudents: 14, questionsAttempted: 195 },
          { date: "2026-12-07", activeStudents: 11, questionsAttempted: 120 },
          { date: "2026-12-08", activeStudents: 12, questionsAttempted: 240 },
          { date: "2026-12-09", activeStudents: 9, questionsAttempted: 206 },
        ],
      },
      error: null,
    });

    const metrics = await fetchDailyUserVelocityMetrics();

    expect(rpcSpy).toHaveBeenCalledWith(
      "get_admin_live_velocity_metrics",
      expect.objectContaining({ p_days: 7 })
    );
    expect(metrics.todayRegistered).toBe(3);
    expect(metrics.yesterdayRegistered).toBe(2);
    expect(metrics.totalRegistered).toBe(17);
    expect(metrics.registrationGrowthPct).toBe(50);
    expect(metrics.todayActive).toBe(9);
    expect(metrics.yesterdayActive).toBe(12);
    expect(metrics.activeGrowthPct).toBe(-25);
    expect(metrics.todayQuestionsAttempted).toBe(206);
    expect(metrics.yesterdayQuestionsAttempted).toBe(240);
    expect(metrics.todayQuestionBreakdown).toEqual({ practice: 140, test: 20, pyq: 46 });
    expect(metrics.dauHistory).toHaveLength(7);
    expect(metrics.dauHistory[6].questionsAttempted).toBe(206);
  });

  it("does not override legitimate Supabase zero counts with stale local directory", async () => {
    vi.spyOn(supabase as any, "rpc").mockResolvedValue({
      data: null,
      error: new Error("rpc unavailable"),
    });

    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0).toISOString();
    setLocalUsersDirectory([
      {
        id: "stale-1",
        email: "stale@example.com",
        name: "Stale",
        role: "student",
        createdAt: todayIso,
        lastLoginAt: todayIso,
      } as any,
    ]);

    vi.spyOn(supabase, "from").mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: (cols: string) => {
            if (cols.includes("last_active_at")) {
              return { or: async () => ({ data: [], error: null }) };
            }
            return {
              gte: () => ({
                lt: async () => ({ count: 0, error: null }),
                then: (resolve: any) => resolve({ count: 0, error: null }),
              }),
              then: (resolve: any) => resolve({ count: 17, error: null }),
            };
          },
        } as any;
      }
      if (table === "user_activity_logs") {
        return {
          select: () => ({
            gte: () => ({
              lt: () => ({
                order: () => ({
                  order: () => ({
                    range: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          }),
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
    expect(metrics.todayRegistered).toBe(0);
    expect(metrics.yesterdayRegistered).toBe(0);
    expect(metrics.totalRegistered).toBe(17);
  });

  it("excludes staffRole admins in offline local directory fallback", async () => {
    vi.spyOn(supabase as any, "rpc").mockRejectedValue(new Error("offline"));
    vi.spyOn(supabase, "from").mockImplementation(() => {
      throw new Error("offline");
    });

    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0).toISOString();
    setLocalUsersDirectory([
      { id: "s1", email: "s1@example.com", name: "S1", role: "student", createdAt: todayIso, lastLoginAt: todayIso } as any,
      { id: "a1", email: "staff@example.com", name: "Staff", role: "student", staffRole: "super_admin", createdAt: todayIso, lastLoginAt: todayIso } as any,
    ]);

    const metrics = await fetchDailyUserVelocityMetrics();
    expect(metrics.todayRegistered).toBe(1);
    expect(metrics.totalRegistered).toBe(1);
    expect(metrics.todayActive).toBe(1);
  });

  it("renders Questions Today card with All Modes and Practice • Test • PYQ copy", () => {
    const html = renderToString(<AdminLiveUserPulseStrip />);
    expect(html).toContain("Questions Today");
    expect(html).toContain("All Modes");
    expect(html).toContain("Practice / Test / PYQ");
    expect(html).toContain("Online Active Students");
    expect(html).toContain("New Registrations Today");
    expect(html).toContain("Daily Active Students (DAU)");
  });
});
