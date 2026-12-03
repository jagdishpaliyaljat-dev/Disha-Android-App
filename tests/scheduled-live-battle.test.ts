import { describe, it, expect } from "vitest";
import {
  computeScheduledBattlePosition,
  REVEAL_WINDOW_SEC,
} from "../src/utils/scheduledBattleService";

describe("Scheduled Live Battle — Auto-Start & Mid-Battle Late Join", () => {
  const baseTime = Date.UTC(2026, 11, 3, 10, 0, 0); // 10:00:00 UTC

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
});
