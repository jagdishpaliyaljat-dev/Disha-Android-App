// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { keyframePresets, motionGate, springs } from "../src/lib/motion-tokens";
import { AnimatedNumber } from "../src/components/ui/AnimatedNumber";
import { SymbolEffect } from "../src/components/motion/SymbolEffect";
import { AppModal } from "../src/components/ui/AppModal";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
  playCorrectSound: vi.fn(),
}));

const rootDir = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

describe("SwiftUI-inspired motion polish", () => {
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

  it("exports swiftSmooth spring and keyframePresets matching SwiftUI spec", () => {
    expect(springs.swiftSmooth).toEqual({ type: "spring", stiffness: 320, damping: 30, mass: 0.85 });
    expect(keyframePresets.bounce.scale).toEqual([1, 1.24, 0.94, 1]);
    expect(keyframePresets.shake.x).toEqual([0, -5, 5, -2.5, 0]);
    expect(keyframePresets.pop.scale).toEqual([1, 1.06, 1]);
  });

  it("AnimatedNumber renders prefix, suffix, and formatted instant value under reduced motion", async () => {
    vi.spyOn(motionGate, "shouldAnimateRich").mockReturnValue(false);
    await act(async () => {
      root.render(<AnimatedNumber value={87} prefix="~" suffix="%" />);
    });
    expect(container.textContent).toBe("~87%");
  });

  it("SymbolEffect renders cleanly in both bounce and replace modes under reduced motion", async () => {
    vi.spyOn(motionGate, "prefersReduced").mockReturnValue(true);
    await act(async () => {
      root.render(
        <div>
          <SymbolEffect mode="bounce" trigger={true}>
            <span>BookmarkIcon</span>
          </SymbolEffect>
          <SymbolEffect mode="replace" trigger="toast-1">
            <span>StatusIcon</span>
          </SymbolEffect>
        </div>
      );
    });
    expect(container.textContent).toContain("BookmarkIcon");
    expect(container.textContent).toContain("StatusIcon");
  });

  it("AppModal supports dialog and sheet variants with aria-modal and scroll lock", async () => {
    await act(async () => {
      root.render(
        <AppModal isOpen={true} onClose={() => {}} title="Bottom Sheet" variant="sheet">
          <p>Sheet content</p>
        </AppModal>
      );
    });
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(dialog?.className).toContain("rounded-t-3xl");
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("static guards: ToastNotification removes layout prop, AdminAnimatedNumber reuses AnimatedNumber, CSS defines scroll-snap utilities", () => {
    const toastSrc = read("src/components/ToastNotification.tsx");
    expect(toastSrc).not.toMatch(/<motion\.div\s+layout\b/);
    expect(toastSrc).toContain("springs.swiftSmooth");
    expect(toastSrc).toContain("<SymbolEffect");

    const adminNumSrc = read("src/components/admin/AdminAnimatedNumber.tsx");
    expect(adminNumSrc).toContain("AnimatedNumber");
    expect(adminNumSrc).not.toContain("useSpring");

    const bookmarkSrc = read("src/components/SmartBookmarkButton.tsx");
    expect(bookmarkSrc).toContain("<SymbolEffect");

    const cssSrc = read("src/index.css");
    expect(cssSrc).toContain(".scroll-snap-row");
    expect(cssSrc).toContain(".scroll-snap-item");
    expect(cssSrc).toContain("scroll-snap-type: x proximity");
  });
});
