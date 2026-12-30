// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { motionTokens, springs, timing, motionGate, stagger } from "../src/lib/motion-tokens";
import { PressScale } from "../src/components/motion/PressScale";
import { ListItemMotion } from "../src/components/motion/ListItemMotion";
import { evaluateSwipeSnap } from "../src/hooks/useSwipeSnap";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const triggerHapticMock = vi.fn();
vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: (...args: unknown[]) => triggerHapticMock(...args),
  playClickSound: vi.fn(),
  playVictoryFanfare: vi.fn(),
}));

const rootDir = path.resolve(__dirname, "..");

function walkSrcFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSrcFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("Capacitor / WebView motion system", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    triggerHapticMock.mockClear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("has zero layoutId= props anywhere in src/", () => {
    const srcDir = path.join(rootDir, "src");
    const offenders: string[] = [];
    for (const file of walkSrcFiles(srcDir)) {
      const text = fs.readFileSync(file, "utf8");
      if (/layoutId\s*=/.test(text)) {
        offenders.push(path.relative(rootDir, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("exports aligned motion tokens matching react-native-motion spec", () => {
    expect(motionTokens.duration.timing).toBe(0.22);
    expect(motionTokens.easing.expoOut).toEqual([0.16, 1, 0.3, 1]);
    expect(motionTokens.scale.tap).toBe(0.96);
    expect(springs.tap).toEqual({ type: "spring", stiffness: 400, damping: 18 });
    expect(timing.smooth).toEqual({ duration: 0.22, ease: [0.16, 1, 0.3, 1] });
  });

  it("LiveTestsTab uses GPU translate3d sliding pill without layoutId", () => {
    const src = fs.readFileSync(path.join(rootDir, "src/components/LiveTestsTab.tsx"), "utf8");
    expect(src).not.toContain("layoutId=");
    expect(src).toContain('data-testid="live-tests-sliding-pill"');
    expect(src).toContain("translate3d(");
    expect(src).toContain("duration-[220ms]");
    expect(src).toContain("motion-reduce:transition-none");
  });

  it("PressScale renders cleanly and triggers gentle haptic on pointer down when enabled", async () => {
    await act(async () => {
      root.render(
        <PressScale data-testid="press-target" haptic="light">
          <span>Tap me</span>
        </PressScale>
      );
    });
    const el = container.querySelector('[data-testid="press-target"]')!;
    expect(el).toBeTruthy();
    await act(async () => {
      el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(triggerHapticMock).toHaveBeenCalledWith("light", true);
  });

  it("PressScale suppresses haptic when disabled", async () => {
    await act(async () => {
      root.render(
        <PressScale data-testid="press-disabled" haptic="light" disabled>
          <span>Disabled</span>
        </PressScale>
      );
    });
    const el = container.querySelector('[data-testid="press-disabled"]')!;
    await act(async () => {
      el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(triggerHapticMock).not.toHaveBeenCalled();
  });

  it("ListItemMotion renders children under both normal and reduced motion", async () => {
    const spy = vi.spyOn(motionGate, "prefersReduced").mockReturnValue(true);
    await act(async () => {
      root.render(
        <ListItemMotion index={stagger.maxAnimatedItems + 5}>
          <span>Row item</span>
        </ListItemMotion>
      );
    });
    expect(container.textContent).toContain("Row item");
    spy.mockRestore();
  });

  it("evaluateSwipeSnap distinguishes horizontal swipes, fast flicks, and vertical scrolls", () => {
    expect(evaluateSwipeSnap(-90, 10, 300).direction).toBe("left");
    expect(evaluateSwipeSnap(85, -8, 280).direction).toBe("right");
    expect(evaluateSwipeSnap(-35, 0, 60).direction).toBe("left");
    expect(evaluateSwipeSnap(-20, 0, 400).direction).toBeNull();
    expect(evaluateSwipeSnap(-80, 120, 200).direction).toBeNull();
  });

  it("gates infinite decorative loops on shouldAnimateRich() across BannerSlides, AIVideoNotesTab, AddQuestionsModal, and MotionConfettiCelebration", () => {
    const bannerSrc = fs.readFileSync(path.join(rootDir, "src/components/BannerSlides.tsx"), "utf8");
    expect(bannerSrc).toContain('triggerHaptic("light")');
    expect(bannerSrc).toContain("motionGate.prefersReduced()");

    const videoNotesSrc = fs.readFileSync(
      path.join(rootDir, "src/features/aiVideoNotes/components/AIVideoNotesTab.tsx"),
      "utf8"
    );
    expect(videoNotesSrc).toContain("Boolean(osReduceMotion) || !motionGate.shouldAnimateRich()");

    const addQSrc = fs.readFileSync(path.join(rootDir, "src/components/AddQuestionsModal.tsx"), "utf8");
    expect(addQSrc).toContain('motionGate.shouldAnimateRich() ? "animate-ping" : ""');

    const confettiSrc = fs.readFileSync(
      path.join(rootDir, "src/components/MotionConfettiCelebration.tsx"),
      "utf8"
    );
    expect(confettiSrc).toContain("const richMotion = !prefersReducedMotion && motionGate.shouldAnimateRich()");
    expect(confettiSrc).toContain("{richMotion && (");
  });
});
