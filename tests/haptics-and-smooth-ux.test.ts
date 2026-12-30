// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("60% gentler haptics & smooth 60fps UX", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("triggerHaptic uses 60%-reduced Web Vibration API patterns for every preset", async () => {
    const vibrateMock = vi.fn();
    Object.defineProperty(navigator, "vibrate", {
      value: vibrateMock,
      configurable: true,
      writable: true,
    });

    const { triggerHaptic } = await import("../src/utils/audioFeedback");

    const cases: Array<[Parameters<typeof triggerHaptic>[0], number | number[]]> = [
      ["light", 5],
      ["medium", 8],
      ["success", [6, 25, 6]],
      ["warning", [10, 30, 8]],
      ["error", [10, 30, 10]],
    ];

    for (const [preset, expected] of cases) {
      vibrateMock.mockClear();
      vi.advanceTimersByTime(100);
      triggerHaptic(preset, true);
      vi.advanceTimersByTime(10);
      expect(vibrateMock, `preset ${preset}`).toHaveBeenCalledWith(expected);
    }
  });

  it("triggerHaptic respects enabled=false and rapid-tap cooldown", async () => {
    const vibrateMock = vi.fn();
    Object.defineProperty(navigator, "vibrate", {
      value: vibrateMock,
      configurable: true,
      writable: true,
    });

    const { triggerHaptic } = await import("../src/utils/audioFeedback");

    vi.advanceTimersByTime(100);
    triggerHaptic("warning", false);
    vi.advanceTimersByTime(10);
    expect(vibrateMock).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    triggerHaptic("light", true);
    triggerHaptic("warning", true); // blocked by 60ms cooldown
    vi.advanceTimersByTime(10);
    expect(vibrateMock).toHaveBeenCalledTimes(1);
    expect(vibrateMock).toHaveBeenCalledWith(5);
  });

  it("every triggerHaptic call in MCQSessionModal guards with settings.hapticFeedback", () => {
    const mcq = read("src/components/MCQSessionModal.tsx");
    const calls = [...mcq.matchAll(/triggerHaptic\([^)]*\)/g)].map((m) => m[0]);
    expect(calls.length).toBeGreaterThanOrEqual(9);
    for (const call of calls) {
      expect(call, `unguarded haptic call: ${call}`).toContain("settings.hapticFeedback !== false");
    }
  });

  it("removes conflicting CSS scale transforms from streakManager Test Mode selected options", () => {
    const src = read("src/utils/streakManager.ts");
    expect(src).not.toContain("scale-[1.02]");
    expect(src).not.toContain("scale-[1.01]");
  });

  it("wires smooth motion across AppTabContent, BottomNav, and MCQSessionModal", () => {
    const tabs = read("src/components/app/AppTabContent.tsx");
    expect(tabs).toContain("initial={activeTab === 'home' ? false : { opacity: 0, y: 8 }}");
    expect(tabs).toContain("duration: 0.22");

    const bottomNav = read("src/components/BottomNav.tsx");
    expect(bottomNav).toContain("bottom-nav-sliding-pill");
    expect(bottomNav).toContain("translate3d(");
    expect(bottomNav).not.toContain("layoutId=");

    const mcq = read("src/components/MCQSessionModal.tsx");
    expect(mcq).toContain("const slideDirection = currentIndex >= prevQuestionIndexRef.current ? 1 : -1;");
    expect(mcq).toContain("initial={{ opacity: 0, x: slideDirection * 18 }}");
    expect(mcq).toContain("initial={{ opacity: 0, y: 12 }}");
    expect(mcq).toContain('key="mcq-more-popover"');
    expect(mcq).toContain("x: [0, -5, 5, -2.5, 0]");
    expect(mcq).toContain("scale: [1, 1.022, 1]");
  });

  it("registers DishaHapticsPlugin in MainActivity and keeps DishaHaptics WARNING soft", () => {
    const mainJava = read("android/app/src/main/java/com/rajexam/prep/MainActivity.java");
    expect(mainJava).toContain("registerPlugin(DishaHapticsPlugin.class);");

    const hapticsJava = read("android/app/src/main/java/com/rajexam/prep/DishaHapticsPlugin.java");
    expect(hapticsJava).toContain('@CapacitorPlugin(name = "DishaHaptics")');
    expect(hapticsJava).toContain("DEFAULT_SCALE = 0.4f;");
  });
});
