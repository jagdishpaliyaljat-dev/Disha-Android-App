// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const rpcMock = vi.fn();
const selectSpy = vi.fn();
const eqSpy = vi.fn();
const orderSpy = vi.fn();
const limitSpy = vi.fn();
const fromMock = vi.fn();

vi.mock("../src/lib/supabase", () => ({
  supabase: {
    rpc: (...args: any[]) => rpcMock(...args),
    from: (...args: any[]) => fromMock(...args),
  },
  isSupabaseConfigured: () => true,
}));

import { LeaderboardManagerService } from "../src/utils/leaderboardManagerService";
import { getCurrentWeekId } from "../src/utils/studentWriteBuffer";

const ROOT = path.resolve(__dirname, "..");

describe("Weekly Rankings Complete Fix", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();

    limitSpy.mockResolvedValue({ data: [], error: null });
    orderSpy.mockReturnValue({ limit: limitSpy });
    eqSpy.mockReturnValue({ order: orderSpy });
    selectSpy.mockReturnValue({ eq: eqSpy });
    fromMock.mockImplementation((table: string) => {
      if (table === "leaderboard_bans") {
        return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
      }
      return { select: selectSpy };
    });
  });

  it("fetchWeeklyLeaderboardAsync prefers get_weekly_leaderboard RPC with tie-break sorting and no email PII", async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          user_id: "u_low_acc",
          user_name: "Low Acc",
          week_id: "2026-12-28",
          total_attempted: 20,
          total_correct: 10,
          average_accuracy: 50,
          total_points: 100,
          streak_days: 1,
          is_banned: false,
          updated_at: "2026-12-29T00:00:00Z",
        },
        {
          user_id: "u_high_acc",
          user_name: "High Acc",
          week_id: "2026-12-28",
          total_attempted: 10,
          total_correct: 10,
          average_accuracy: 100,
          total_points: 100,
          streak_days: 2,
          is_banned: false,
          updated_at: "2026-12-29T00:00:00Z",
        },
        {
          user_id: "seed-user-99",
          user_name: "Fake Seed",
          week_id: "2026-12-28",
          total_attempted: 999,
          total_correct: 999,
          average_accuracy: 100,
          total_points: 9990,
          streak_days: 10,
          is_banned: false,
          updated_at: "2026-12-29T00:00:00Z",
        },
      ],
      error: null,
    });

    const rows = await LeaderboardManagerService.fetchWeeklyLeaderboardAsync("2026-12-28");
    expect(rpcMock).toHaveBeenCalledWith("get_weekly_leaderboard", {
      p_week_id: "2026-12-28",
      p_limit: 200,
    });
    expect(fromMock).not.toHaveBeenCalled();
    expect(rows.map((r) => r.userId)).toEqual(["u_high_acc", "u_low_acc"]);
    expect(rows.every((r) => r.email === undefined)).toBe(true);
  });

  it("falls back to non-PII leaderboard_entries query when RPC is not yet deployed (PGRST202)", async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function public.get_weekly_leaderboard" },
    });
    limitSpy.mockResolvedValue({
      data: [
        {
          user_id: "u_1",
          user_name: "Student A",
          week_id: "2026-12-28",
          total_attempted: 12,
          total_correct: 9,
          average_accuracy: 75,
          total_points: 90,
          streak_days: 1,
          updated_at: "2026-12-29T00:00:00Z",
        },
      ],
      error: null,
    });

    const rows = await LeaderboardManagerService.fetchWeeklyLeaderboardAsync("2026-12-28");
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe("u_1");
    expect(selectSpy).toHaveBeenCalledTimes(1);
    const selectedCols = String(selectSpy.mock.calls[0][0]);
    expect(selectedCols).not.toContain("*");
    expect(selectedCols).not.toContain("email");
  });

  it("getCurrentWeekId matches LeaderboardManagerService.getStartOfWeekId in local time (Monday 00:30)", () => {
    const mondayEarly = new Date(2026, 11, 28, 0, 30);
    expect(getCurrentWeekId(mondayEarly)).toBe("2026-12-28");
    expect(getCurrentWeekId(mondayEarly)).toBe(LeaderboardManagerService.getStartOfWeekId(mondayEarly));

    const sundayNight = new Date(2026, 11, 27, 23, 55);
    expect(getCurrentWeekId(sundayNight)).toBe("2026-12-21");
    expect(getCurrentWeekId(sundayNight)).toBe(LeaderboardManagerService.getStartOfWeekId(sundayNight));
  });

  it("getOwnLocalWeeklyStats reads committed weekly stats safely", () => {
    localStorage.setItem(
      "disha2020_weekly_stats_user-1_2026-12-28",
      JSON.stringify({
        userId: "user-1",
        weekId: "2026-12-28",
        userName: "Jagdish",
        totalAttempted: 20,
        totalCorrect: 16,
        totalPoints: 160,
      })
    );

    const own = LeaderboardManagerService.getOwnLocalWeeklyStats("user-1", "2026-12-28");
    expect(own).toMatchObject({
      userId: "user-1",
      userName: "Jagdish",
      weekId: "2026-12-28",
      totalAttempted: 20,
      totalCorrect: 16,
      averageAccuracy: 80,
      totalPoints: 160,
    });
    expect(LeaderboardManagerService.getOwnLocalWeeklyStats("guest_123", "2026-12-28")).toBeNull();
  });

  it("migration 20261229 creates hardened non-PII get_weekly_leaderboard RPC", () => {
    const sql = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20261229_fix_weekly_leaderboard_rpc.sql"),
      "utf8"
    );
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard");
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("SET search_path = public");
    expect(sql).toContain("Asia/Kolkata");
    expect(sql).toContain("public.quiz_attempts");
    expect(sql).toContain("public.attempts");
    expect(sql).toContain("public.live_test_submissions");
    expect(sql).toContain("public.leaderboard_entries");
    expect(sql).toContain("public.leaderboard_bans");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.get_weekly_leaderboard");
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard");
    expect(sql).not.toMatch(/SELECT[\s\S]*p\.email/i);
  });

  it("WeeklyLeaderboard filters banned users before ranking and uses Hinglish locked copy", () => {
    const compSrc = fs.readFileSync(
      path.join(ROOT, "src/components/WeeklyLeaderboard.tsx"),
      "utf8"
    );
    expect(compSrc).toContain("if (ce.isBanned)");
    expect(compSrc).toContain("byUser.delete(ce.userId)");
    expect(compSrc).toContain("Weekly Rankings Locked");
    expect(compSrc).toContain("Unlock Disha VIP");
    expect(compSrc).toContain("Refresh Rankings");
  });

  it("studentWriteBuffer resets weeklyDelta on week/user change and mirrors to local leaderboard cache", () => {
    const bufSrc = fs.readFileSync(
      path.join(ROOT, "src/utils/studentWriteBuffer.ts"),
      "utf8"
    );
    expect(bufSrc).toContain("attemptedDelta: 1,");
    expect(bufSrc).toContain("const lbKey = `disha2020_weekly_lb_${updated.weekId}`;");
  });
});
