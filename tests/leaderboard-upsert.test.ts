// Regression (E2E audit P1-7): LeaderboardManagerService must be able to
// WRITE the signed-in user's weekly row to leaderboard_entries (previously
// no writer existed anywhere), reject guest/seed ids locally, and compute
// the week id in local time (UTC formatting broke Mondays before 05:30 IST).
import { describe, it, expect, vi, beforeEach } from "vitest";

const upsertCalls: any[] = [];
let upsertError: any = null;

vi.mock("../src/lib/supabase", () => ({
  supabase: {
    from: () => ({
      upsert: async (row: any, opts: any) => {
        upsertCalls.push({ row, opts });
        return { error: upsertError };
      },
    }),
  },
  isSupabaseConfigured: () => true,
}));

import { LeaderboardManagerService } from "../src/utils/leaderboardManagerService";

const entry = {
  userId: "auth-uid-123",
  userName: "Tester",
  userPhoto: "https://example.com/p.png",
  email: "t@example.com",
  weekId: "2026-12-07",
  totalAttempted: 25,
  totalCorrect: 20,
  averageAccuracy: 80,
  totalPoints: 200,
  streakDays: 4,
  updatedAt: "2026-12-13T00:00:00.000Z",
};

beforeEach(() => {
  upsertCalls.length = 0;
  upsertError = null;
});

describe("LeaderboardManagerService.upsertOwnWeeklyEntry (P1-7)", () => {
  it("upserts mapped snake_case row with user_id,week_id conflict target", async () => {
    const ok = await LeaderboardManagerService.upsertOwnWeeklyEntry(entry as any);
    expect(ok).toBe(true);
    expect(upsertCalls).toHaveLength(1);
    expect(upsertCalls[0].opts).toEqual({ onConflict: "user_id,week_id" });
    expect(upsertCalls[0].row).toMatchObject({
      user_id: "auth-uid-123",
      week_id: "2026-12-07",
      total_attempted: 25,
      total_correct: 20,
      total_points: 200,
      average_accuracy: 80,
    });
  });

  it("refuses guest and seed ids without touching the network", async () => {
    expect(await LeaderboardManagerService.upsertOwnWeeklyEntry({ ...entry, userId: "guest_abc" } as any)).toBe(false);
    expect(await LeaderboardManagerService.upsertOwnWeeklyEntry({ ...entry, userId: "seed-user-1" } as any)).toBe(false);
    expect(upsertCalls).toHaveLength(0);
  });

  it("returns false (does not throw) when the upsert errors", async () => {
    upsertError = { message: "RLS rejected" };
    expect(await LeaderboardManagerService.upsertOwnWeeklyEntry(entry as any)).toBe(false);
  });
});

describe("getStartOfWeekId local-time formatting", () => {
  it("Monday 00:30 local belongs to that Monday, not Sunday (UTC bug)", () => {
    // 2026-12-14 is a Monday. In IST, 00:30 local = 19:00 UTC on Sunday 13th,
    // so the old toISOString() implementation returned 2026-12-13 (wrong week).
    const mondayEarly = new Date(2026, 11, 14, 0, 30);
    expect(LeaderboardManagerService.getStartOfWeekId(mondayEarly)).toBe("2026-12-14");
    const sunday = new Date(2026, 11, 13, 12, 0);
    expect(LeaderboardManagerService.getStartOfWeekId(sunday)).toBe("2026-12-07");
  });
});
