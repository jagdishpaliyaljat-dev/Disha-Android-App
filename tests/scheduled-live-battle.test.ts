import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  computeScheduledBattlePosition,
  fetchScheduledBattles,
  fetchScheduledBattleByRoomCode,
  REVEAL_WINDOW_SEC,
} from "../src/utils/scheduledBattleService";
import { getBattleQuestions } from "../src/utils/realtimeBattleService";
import { supabase } from "../src/lib/supabase";

describe("Scheduled Live Battle — Auto-Start & Mid-Battle Late Join", () => {
  const baseTime = Date.UTC(2026, 11, 3, 10, 0, 0); // 10:00:00 UTC

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const sampleBattle = {
    scheduledAt: new Date(baseTime).toISOString(),
    status: "scheduled" as const,
    questionCount: 30,
    timePerQuestionSec: 10,
    questions: Array.from({ length: 30 }, (_, i) => ({
      id: `q_${i}`,
      text: `Question ${i + 1}`,
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
    })),
  };

  it("reports upcoming with accurate countdown before scheduledAt", () => {
    const pos = computeScheduledBattlePosition(sampleBattle, baseTime - 45_000);
    expect(pos.phase).toBe("upcoming");
    expect(pos.startsInSec).toBe(45);
    expect(pos.currentQuestionIndex).toBe(0);
  });

  it("auto-transitions to live at scheduledAt (0s elapsed)", () => {
    const pos = computeScheduledBattlePosition(sampleBattle, baseTime);
    expect(pos.phase).toBe("live");
    expect(pos.currentQuestionIndex).toBe(0);
    expect(pos.timeRemainingSec).toBe(10);
    expect(pos.isInRevealWindow).toBe(false);
  });

  it("supports late join 5 minutes (300s) into an active 30-question battle", () => {
    // Each slot is 10s + REVEAL_WINDOW_SEC (4s) = 14s
    // At 300s elapsed: floor(300 / 14) = 21 (Question 22), 300 % 14 = 6s into slot -> 4s remaining
    const slotSec = 10 + REVEAL_WINDOW_SEC;
    const pos = computeScheduledBattlePosition(sampleBattle, baseTime + 300_000);
    expect(pos.phase).toBe("live");
    expect(pos.currentQuestionIndex).toBe(Math.floor(300 / slotSec));
    expect(pos.timeRemainingSec).toBe(10 - (300 % slotSec));
    expect(pos.isInRevealWindow).toBe(false);
  });

  it("marks battle as ended after all question slots finish", () => {
    const totalSec = 30 * (10 + REVEAL_WINDOW_SEC);
    const pos = computeScheduledBattlePosition(sampleBattle, baseTime + (totalSec + 5) * 1000);
    expect(pos.phase).toBe("ended");
  });

  it("looks up active or upcoming scheduled battle by room code", async () => {
    const rpcSpy = vi.spyOn(supabase, "rpc").mockResolvedValue({
      data: [
        {
          id: "sb-uuid-1",
          room_code: "MEGA99",
          title: "RAS Mega Battle",
          category: "all",
          question_source: "curated",
          question_count: 10,
          time_per_question_sec: 10,
          questions: [],
          scheduled_at: new Date(Date.now() + 120_000).toISOString(),
          status: "scheduled",
          allow_late_join: true,
        },
      ],
      error: null,
    } as any);

    const found = await fetchScheduledBattleByRoomCode("mega99");
    expect(found?.id).toBe("sb-uuid-1");
    expect(found?.roomCode).toBe("MEGA99");
    expect(rpcSpy).toHaveBeenCalledWith("sync_and_get_scheduled_battles");

    const missing = await fetchScheduledBattleByRoomCode("NONE01");
    expect(missing).toBeNull();
  });

  it("projects non-PII explicit columns when falling back to direct scheduled_battles select", async () => {
    const selectArgs: string[] = [];
    vi.spyOn(supabase, "rpc").mockResolvedValueOnce({
      data: null,
      error: { message: "rpc unavailable" },
    } as any);
    vi.spyOn(supabase, "from").mockImplementation((() => ({
      select: (cols: string) => {
        selectArgs.push(cols);
        return {
          in: () => ({
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        };
      },
    })) as any);

    await fetchScheduledBattles();
    expect(selectArgs).toHaveLength(1);
    expect(selectArgs[0]).not.toBe("*");
    expect(selectArgs[0]).not.toContain("created_by_email");
    expect(selectArgs[0]).not.toContain("created_by");
  });

  it("filters fallback questions cleanly by requested battle category", () => {
    const historyQs = getBattleQuestions({ category: "history", count: 5, questionSource: "curated" });
    expect(historyQs.length).toBeGreaterThan(0);
    expect(historyQs.every((q) => String(q.category || "").toLowerCase().includes("history"))).toBe(true);
  });

  it("verifies SQL migration masks PII and locks SECURITY DEFINER search_path", () => {
    const sqlPath = path.resolve(__dirname, "../supabase/migrations/20261203_scheduled_live_battles.sql");
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("SET search_path = ''");
    expect(sql).toContain("CASE WHEN public.is_admin() THEN sb.created_by_email ELSE NULL::text END");
    expect(sql).toContain("trg_scheduled_battles_updated_at");
  });

  it("verifies LiveBattleModal uses REVEAL_WINDOW_SEC (4s) and guards against early-round drift in scheduled mode", () => {
    const modalPath = path.resolve(__dirname, "../src/components/battle/LiveBattleModal.tsx");
    const modal = fs.readFileSync(modalPath, "utf8");
    expect(modal).toContain("const revealDelayMs = isScheduledMode ? REVEAL_WINDOW_SEC * 1000 : 3500;");
    expect(modal).toContain('roomConfigRef.current.hostId === "admin_scheduled"');
    expect(modal).toContain("fetchScheduledBattleByRoomCode");
  });
});
