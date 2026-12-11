// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { updateDailyAppStreak } from "../src/utils/userProfileStorage";

describe("updateDailyAppStreak", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts at 1 on first open and preserves 1 on same-day re-open", () => {
    const s1 = updateDailyAppStreak({ userId: "u1", todayStr: "2026-12-10" });
    expect(s1).toBe(1);

    const s1Again = updateDailyAppStreak({ userId: "u1", todayStr: "2026-12-10" });
    expect(s1Again).toBe(1);
  });

  it("increments streak on consecutive daily app opens", () => {
    expect(updateDailyAppStreak({ userId: "u2", todayStr: "2026-12-09" })).toBe(1);
    expect(updateDailyAppStreak({ userId: "u2", todayStr: "2026-12-10" })).toBe(2);
    expect(updateDailyAppStreak({ userId: "u2", todayStr: "2026-12-10" })).toBe(2);
    expect(updateDailyAppStreak({ userId: "u2", todayStr: "2026-12-11" })).toBe(3);
  });

  it("resets streak to 1 after a gap of 2+ days when no study history exists", () => {
    expect(updateDailyAppStreak({ userId: "u3", todayStr: "2026-12-05" })).toBe(1);
    expect(updateDailyAppStreak({ userId: "u3", todayStr: "2026-12-06" })).toBe(2);
    expect(updateDailyAppStreak({ userId: "u3", todayStr: "2026-12-09" })).toBe(1);
  });

  it("respects existing studyHistory consecutive days on first migration", () => {
    const history = {
      "2026-12-09": { correct: 3, wrong: 1 },
      "2026-12-10": { correct: 5, wrong: 0 },
      "2026-12-11": { correct: 2, wrong: 2 },
    };
    const s = updateDailyAppStreak({
      userId: "u4",
      todayStr: "2026-12-11",
      studyHistory: history,
    });
    expect(s).toBe(3);
  });
});
