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

  it("supports dynamic revealWindowSec and exact reveal-window boundary detection", () => {
    const customRevealBattle = {
      ...sampleBattle,
      revealWindowSec: 6,
    };
    // Slot = 10s question + 6s reveal = 16s
    const inReveal = computeScheduledBattlePosition(customRevealBattle, baseTime + 11_000);
    expect(inReveal.phase).toBe("live");
    expect(inReveal.currentQuestionIndex).toBe(0);
    expect(inReveal.isInRevealWindow).toBe(true);
    expect(inReveal.timeRemainingSec).toBe(0);

    const nextQuestion = computeScheduledBattlePosition(customRevealBattle, baseTime + 16_000);
    expect(nextQuestion.phase).toBe("live");
    expect(nextQuestion.currentQuestionIndex).toBe(1);
    expect(nextQuestion.isInRevealWindow).toBe(false);
    expect(nextQuestion.timeRemainingSec).toBe(10);
  });

  it("compensates for client clock skew using serverClockOffset", async () => {
    const { updateServerClockOffset, getSyncedNowMs, resetServerClockOffset } = await import(
      "../src/utils/scheduledBattleService"
    );
    const fakeServerMs = Date.now() + 180_000; // server 3 minutes ahead
    updateServerClockOffset(fakeServerMs);
    expect(Math.abs(getSyncedNowMs() - fakeServerMs)).toBeLessThan(150);
    resetServerClockOffset();
  });

  it("picks LIVE battle before upcoming pinned battle and ignores ended/cancelled battles", async () => {
    const { pickFeaturedScheduledBattle } = await import("../src/utils/scheduledBattleService");
    const now = baseTime;
    const list: any[] = [
      { id: "ended", status: "completed", scheduledAt: new Date(now - 60_000).toISOString(), questionCount: 5, timePerQuestionSec: 10, questions: [], isPinned: true },
      { id: "far", status: "scheduled", scheduledAt: new Date(now + 48 * 3600_000).toISOString(), questionCount: 5, timePerQuestionSec: 10, questions: [], isPinned: true },
      { id: "upcoming", status: "scheduled", scheduledAt: new Date(now + 600_000).toISOString(), questionCount: 5, timePerQuestionSec: 10, questions: [], isPinned: true },
      { id: "live", status: "live", startedAt: new Date(now - 5_000).toISOString(), scheduledAt: new Date(now - 5_000).toISOString(), questionCount: 10, timePerQuestionSec: 10, questions: [], isPinned: false },
    ];
    expect(pickFeaturedScheduledBattle(list, now)?.id).toBe("live");
    expect(pickFeaturedScheduledBattle(list.filter((b) => b.id !== "live"), now)?.id).toBe("upcoming");
  });

  it("routes battles/scheduled_battles admin aliases to tests pillar battles tab", async () => {
    const { resolvePillarAndSubTab } = await import("../src/components/admin/adminTabRouting");
    expect(resolvePillarAndSubTab("battles")).toEqual({ pillar: "tests", subTab: "battles" });
    expect(resolvePillarAndSubTab("scheduled_battles")).toEqual({ pillar: "tests", subTab: "battles" });
    expect(resolvePillarAndSubTab("live_battles")).toEqual({ pillar: "tests", subTab: "battles" });
  });

  it("verifies 20261233 migration hardens PII, anti-cheat masking, guest secret hash, and idempotent coin rewards", () => {
    const sqlPath = path.resolve(
      __dirname,
      "../supabase/migrations/20261233_scheduled_battle_scale_and_participants.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.scheduled_battle_participants");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.scheduled_battle_answers");
    expect(sql).toContain("guest_secret_hash");
    expect(sql).toContain("_mask_battle_questions");
    expect(sql).toContain("CASE WHEN v_is_admin THEN sb.created_by_email ELSE NULL::text END");
    expect(sql).toContain("join_scheduled_battle");
    expect(sql).toContain("submit_scheduled_battle_answer");
    expect(sql).toContain("reveal_scheduled_battle_question");
    expect(sql).toContain("get_scheduled_battle_leaderboard");
    expect(sql).toContain("get_scheduled_battle_admin_report");
    expect(sql).toContain("distribute_scheduled_battle_rewards");
    expect(sql).toContain("'battle_reward'");
    expect(sql).not.toContain("pg_catalog.extract(");
    expect(sql).toContain("EXTRACT(epoch FROM");
  });

  it("generates valid persistent guest identity tokens", async () => {
    const { getOrCreateBattleGuestIdentity } = await import("../src/utils/scheduledBattleService");
    const g1 = getOrCreateBattleGuestIdentity();
    const g2 = getOrCreateBattleGuestIdentity();
    expect(g1.guestId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(g1.guestSecret.length).toBeGreaterThanOrEqual(8);
    expect(g1.guestId).toBe(g2.guestId);
    expect(g1.guestSecret).toBe(g2.guestSecret);
  });
});
