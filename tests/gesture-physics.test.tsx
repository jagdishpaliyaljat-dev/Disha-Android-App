// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  rubberBand,
  projectEnd,
  shouldDismissSwipe,
  nearestDetent,
  swipeCardRotation,
} from "../src/utils/gesturePhysics";
import { evaluateSwipeSnap } from "../src/hooks/useSwipeSnap";
import { springs } from "../src/lib/motion-tokens";
import { AppModal } from "../src/components/ui/AppModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
  playCorrectSound: vi.fn(),
}));

const rootDir = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

describe("Gesture Physics System", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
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

  it("rubberBand is symmetric, monotone, and asymptotically bounded by dimension", () => {
    expect(rubberBand(0, 300)).toBe(0);
    expect(rubberBand(50, 0)).toBe(0);
    expect(rubberBand(50, 300, 0)).toBe(0);

    const a = rubberBand(40, 300);
    const b = rubberBand(160, 300);
    const c = rubberBand(10_000, 300);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    expect(c).toBeLessThan(300);

    // Odd symmetry
    expect(rubberBand(-120, 240)).toBeCloseTo(-rubberBand(120, 240), 10);
  });

  it("projectEnd predicts rest coordinate from position and velocity", () => {
    expect(projectEnd(50, 500)).toBe(150);
    expect(projectEnd(-40, -600)).toBe(-160);
    expect(projectEnd(10, 1000, 0.1)).toBe(110);
    expect(projectEnd(25, 0)).toBe(25);
  });

  it("shouldDismissSwipe honours 35% distance, projected rest, and 800px/s flick", () => {
    // Distance threshold (35% of 320 = 112)
    expect(shouldDismissSwipe(115, 0, 320)).toBe(true);
    expect(shouldDismissSwipe(80, 0, 320)).toBe(false);
    // Projected end-point (60 + 300 * 0.2 = 120 >= 112)
    expect(shouldDismissSwipe(60, 300, 320)).toBe(true);
    // Fast flick (>= 800 px/s) even when projected rest (154) is below 35% of 1000 (350)
    expect(shouldDismissSwipe(10, -820, 1000)).toBe(true);
    expect(shouldDismissSwipe(10, -790, 1000)).toBe(false);
    // Gentle flick on a 320px sheet (|10 + (-400)*0.2| = 70 < 112) stays open
    expect(shouldDismissSwipe(10, -400, 320)).toBe(false);
    // Compact toast tuned thresholds
    expect(shouldDismissSwipe(-29, 0, 80, { ratio: 0.35, velocityThreshold: 500 })).toBe(true);
    expect(shouldDismissSwipe(-10, -520, 80, { ratio: 0.35, velocityThreshold: 500 })).toBe(true);
    expect(shouldDismissSwipe(-12, -40, 80, { ratio: 0.35, velocityThreshold: 500 })).toBe(false);
  });

  it("nearestDetent picks the closest snap target for multi-detent sheets", () => {
    const detents = [240, 480, 760];
    expect(nearestDetent(100, detents)).toBe(240);
    expect(nearestDetent(410, detents)).toBe(480);
    expect(nearestDetent(650, detents)).toBe(760);
    expect(nearestDetent(320, [])).toBe(320);
  });

  it("swipeCardRotation clamps tilt cleanly within ±maxDeg", () => {
    expect(swipeCardRotation(0, 300)).toBe(0);
    expect(swipeCardRotation(150, 300)).toBe(5);
    expect(swipeCardRotation(-300, 300)).toBe(-10);
    expect(swipeCardRotation(900, 300)).toBe(10);
    expect(swipeCardRotation(-900, 300, 8)).toBe(-8);
    expect(swipeCardRotation(100, 0)).toBe(0);
  });

  it("exports swipeReturn spring token matching gesture-physics spec", () => {
    expect(springs.swipeReturn).toEqual({ type: "spring", stiffness: 400, damping: 30 });
  });

  it("useSwipeSnap preserves evaluateSwipeSnap and wires pointer capture + rubberBand + projectEnd", () => {
    expect(evaluateSwipeSnap(-80, 10, 250).direction).toBe("left");
    expect(evaluateSwipeSnap(80, 10, 250).direction).toBe("right");
    expect(evaluateSwipeSnap(-10, 80, 200).direction).toBeNull();

    const hookSrc = read("src/hooks/useSwipeSnap.ts");
    expect(hookSrc).toContain("setPointerCapture");
    expect(hookSrc).toContain("releasePointerCapture");
    expect(hookSrc).toContain("rubberBand(");
    expect(hookSrc).toContain("projectEnd(");
    expect(hookSrc).toContain("swipeCardRotation(");
  });

  it("AppModal variant='sheet' renders grab handle, aria-modal, and locks body scroll", async () => {
    await act(async () => {
      root.render(
        <AppModal isOpen={true} onClose={() => {}} title="Gesture Sheet" variant="sheet">
          <p>Sheet content</p>
        </AppModal>
      );
    });
    const dialog = container.querySelector('[role="dialog"]');
    const handle = container.querySelector('[data-testid="sheet-grab-handle"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(handle).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("static guards: surfaces use gesture-physics primitives, keep button/keyboard a11y, and wire scroll-snap", () => {
    const toastSrc = read("src/components/ToastNotification.tsx");
    expect(toastSrc).toContain("shouldDismissSwipe(");
    expect(toastSrc).toContain("springs.swipeReturn");
    expect(toastSrc).toContain('aria-label="Close notification"');

    const drawerSrc = read("src/components/StudentNavigationDrawer.tsx");
    expect(drawerSrc).toContain("shouldDismissSwipe(");
    expect(drawerSrc).toContain("springs.swipeReturn");
    expect(drawerSrc).toContain("useTransform(");
    expect(drawerSrc).toContain('aria-label="Close drawer"');
    expect(drawerSrc).toContain('"Escape"');

    const modalSrc = read("src/components/ui/AppModal.tsx");
    expect(modalSrc).toContain("shouldDismissSwipe(");
    expect(modalSrc).toContain("springs.swipeReturn");
    expect(modalSrc).toContain("useTransform(");
    expect(modalSrc).toContain('aria-label="Close modal"');
    expect(modalSrc).toContain('"Escape"');

    const bannerSrc = read("src/components/BannerSlides.tsx");
    expect(bannerSrc).toContain("projectEnd(");
    expect(bannerSrc).not.toContain("swipePower");

    const liveTestsSrc = read("src/components/LiveTestsTab.tsx");
    expect(liveTestsSrc).toContain("scroll-snap-row");
    expect(liveTestsSrc).toContain("scroll-snap-item");

    const notifSrc = read("src/components/NotificationsPage.tsx");
    expect(notifSrc).toContain("scroll-snap-row");
    expect(notifSrc).toContain("scroll-snap-item");

    const cssSrc = read("src/index.css");
    expect(cssSrc).toContain(".scroll-snap-carousel");
    expect(cssSrc).toContain("scroll-snap-type: x mandatory");
  });
});
