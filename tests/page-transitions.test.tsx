// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  BOTTOM_TAB_ORDER,
  getTabTransitionKind,
  getDrillLevelDirection,
  createScrollMemory,
} from "../src/utils/pageTransition";
import { supportsViewTransitions, runViewTransition } from "../src/utils/viewTransition";
import { motionGate, pageTransition } from "../src/lib/motion-tokens";

const rootDir = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

describe("Page & view transitions system", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (document as any).startViewTransition;
    document.documentElement.removeAttribute("data-vt-direction");
  });

  it("getTabTransitionKind slides sibling tabs directionally and reverses on back", () => {
    expect(BOTTOM_TAB_ORDER).toEqual(["home", "topics", "live_tests", "profile"]);
    expect(getTabTransitionKind("home", "topics")).toEqual({ mode: "slide", direction: 1 });
    expect(getTabTransitionKind("topics", "home")).toEqual({ mode: "slide", direction: -1 });
    expect(getTabTransitionKind("home", "profile")).toEqual({ mode: "slide", direction: 1 });
    // Back reverses the slide direction cleanly
    expect(getTabTransitionKind("topics", "home", true)).toEqual({ mode: "slide", direction: 1 });
    expect(getTabTransitionKind("home", "topics", true)).toEqual({ mode: "slide", direction: -1 });
    // Unrelated routes cross-fade without lateral jump
    expect(getTabTransitionKind("home", "pricing")).toEqual({ mode: "fade", direction: 0 });
    expect(getTabTransitionKind("notifications", "topics")).toEqual({ mode: "fade", direction: 0 });
    // Admin shell stays steady
    expect(getTabTransitionKind("home", "admin")).toEqual({ mode: "none", direction: 0 });
    expect(getTabTransitionKind("admin", "home")).toEqual({ mode: "none", direction: 0 });
    expect(getTabTransitionKind("home", "home")).toEqual({ mode: "none", direction: 0 });
  });

  it("getDrillLevelDirection returns +1 push, -1 pop, and 0 same level", () => {
    expect(getDrillLevelDirection(0, 1)).toBe(1);
    expect(getDrillLevelDirection(2, 3)).toBe(1);
    expect(getDrillLevelDirection(2, 1)).toBe(-1);
    expect(getDrillLevelDirection(1, 0)).toBe(-1);
    expect(getDrillLevelDirection(1, 1)).toBe(0);
  });

  it("createScrollMemory saves, restores, clamps negative values, and bounds size", () => {
    const mem = createScrollMemory(2);
    expect(mem.get("subjects")).toBe(0);
    mem.save("subjects", 420);
    mem.save("subject:geo", -50);
    expect(mem.get("subjects")).toBe(420);
    expect(mem.get("subject:geo")).toBe(0);
    mem.save("chapter:1", 210);
    // Oldest entry ("subjects") evicted at maxEntries = 2
    expect(mem.size()).toBe(2);
    expect(mem.get("subjects")).toBe(0);
    expect(mem.get("chapter:1")).toBe(210);
    mem.clear();
    expect(mem.size()).toBe(0);
  });

  it("runViewTransition falls back safely when API missing, reduced-motion, or low-end", () => {
    const update = vi.fn();
    expect(supportsViewTransitions()).toBe(false);
    runViewTransition(update, "forward");
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.hasAttribute("data-vt-direction")).toBe(false);

    const startMock = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });
    (document as any).startViewTransition = startMock;

    vi.spyOn(motionGate, "prefersReduced").mockReturnValue(true);
    runViewTransition(update, "forward");
    expect(startMock).not.toHaveBeenCalled();

    vi.restoreAllMocks();
    vi.spyOn(motionGate, "isLowEnd").mockReturnValue(true);
    runViewTransition(update, "back");
    expect(startMock).not.toHaveBeenCalled();
  });

  it("runViewTransition calls startViewTransition, sets data-vt-direction, and catches errors", async () => {
    const update = vi.fn();
    let resolveFinished!: () => void;
    const finished = new Promise<void>((res) => {
      resolveFinished = res;
    });
    const startMock = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), finished };
    });
    (document as any).startViewTransition = startMock;
    vi.spyOn(motionGate, "prefersReduced").mockReturnValue(false);
    vi.spyOn(motionGate, "isLowEnd").mockReturnValue(false);

    runViewTransition(update, "back");
    expect(startMock).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.getAttribute("data-vt-direction")).toBe("back");

    resolveFinished();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.hasAttribute("data-vt-direction")).toBe(false);

    // Throws gracefully -> falls back to update()
    (document as any).startViewTransition = () => {
      throw new Error("transition aborted");
    };
    runViewTransition(update, "forward");
    expect(update).toHaveBeenCalledTimes(2);
    expect(document.documentElement.hasAttribute("data-vt-direction")).toBe(false);
  });

  it("exports aligned pageTransition tokens", () => {
    expect(pageTransition.tabSlidePx).toBe(18);
    expect(pageTransition.subTabSlidePx).toBe(14);
    expect(pageTransition.drillSlidePx).toBe(20);
    expect(pageTransition.reducedFadeDuration).toBe(0.12);
  });

  it("static guards: View Transitions CSS, scroll memory, directional tabs, and zero layoutId", () => {
    const css = read("src/index.css");
    expect(css).toContain(".disha-vt-hero");
    expect(css).toContain("view-transition-name: disha-drill-hero");
    expect(css).toContain("::view-transition-old(root)");
    expect(css).toContain("::view-transition-new(root)");
    expect(css).toContain('data-vt-direction="forward"');
    expect(css).toContain('data-vt-direction="back"');

    const appTabSrc = read("src/components/app/AppTabContent.tsx");
    expect(appTabSrc).toContain("tabTransition");
    expect(appTabSrc).toContain("pt.tabSlidePx");

    const backSrc = read("src/hooks/app/useAppBackNavigation.ts");
    expect(backSrc).toContain("getTabTransitionKind(");
    expect(backSrc).toContain("tabScrollPositionsRef");
    expect(backSrc).toContain("lastNavWasBackRef");

    const topicsSrc = read("src/components/TopicsTab.tsx");
    expect(topicsSrc).toContain("createScrollMemory(");
    expect(topicsSrc).toContain("runViewTransition(");
    expect(topicsSrc).toContain("disha-vt-hero");

    const liveSrc = read("src/components/LiveTestsTab.tsx");
    expect(liveSrc).toContain("pt.subTabSlidePx");

    const adminSrc = read("src/components/AdminTab.tsx");
    expect(adminSrc).toContain("key={activePillar}");
  });
});
