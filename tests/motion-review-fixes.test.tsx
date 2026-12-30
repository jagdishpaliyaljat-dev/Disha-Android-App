// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { runViewTransition } from "../src/utils/viewTransition";
import { motionGate } from "../src/lib/motion-tokens";

const rootDir = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

describe("Motion review fixes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (document as any).startViewTransition;
    document.documentElement.removeAttribute("data-vt-direction");
  });

  it("runViewTransition prevents superseded transition from clearing active data-vt-direction", async () => {
    const resolvers: Array<() => void> = [];
    (document as any).startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return {
        ready: Promise.resolve(),
        finished: new Promise<void>((resolve) => {
          resolvers.push(resolve);
        }),
      };
    });
    vi.spyOn(motionGate, "prefersReduced").mockReturnValue(false);
    vi.spyOn(motionGate, "isLowEnd").mockReturnValue(false);

    const update1 = vi.fn();
    const update2 = vi.fn();

    runViewTransition(update1, "forward");
    expect(document.documentElement.getAttribute("data-vt-direction")).toBe("forward");

    // Second transition supersedes first before first finishes
    runViewTransition(update2, "back");
    expect(document.documentElement.getAttribute("data-vt-direction")).toBe("back");

    // Resolving the stale first transition must NOT remove "back"
    resolvers[0]();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.getAttribute("data-vt-direction")).toBe("back");

    // Resolving the active second transition cleans up properly
    resolvers[1]();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.hasAttribute("data-vt-direction")).toBe(false);
  });

  it("RangeSlider animates compositor transform x instead of layout left and cancels in-flight springs", () => {
    const src = read("src/components/ui/RangeSlider.tsx");
    expect(src).toContain("const thumbX = useTransform");
    expect(src).toContain("style={{ x: thumbX }}");
    expect(src).not.toContain("style={{ left: thumbLeft }}");
    expect(src).toContain("snapAnimRef.current?.stop()");
  });

  it("AdminTab pillar cross-fade uses pageTransition tokens and respects reduced motion", () => {
    const src = read("src/components/AdminTab.tsx");
    expect(src).toContain("pt.adminFadeDuration");
    expect(src).toContain("pt.reducedFadeDuration");
    expect(src).toContain("motionTokens.easing.expoOut");
    expect(src).not.toContain("duration: 0.18, ease: [0.16, 1, 0.3, 1]");
  });

  it("Toast, Drawer, and AppModal share swiftSmooth enter, faster exits, and cancel spring returns", () => {
    const toastSrc = read("src/components/ToastNotification.tsx");
    expect(toastSrc).toContain('role={isError || isDelete ? "alert" : "status"}');
    expect(toastSrc).toContain("toastReturnAnimRef.current?.stop()");
    expect(toastSrc).toContain("motionTokens.duration.fast");

    const drawerSrc = read("src/components/StudentNavigationDrawer.tsx");
    expect(drawerSrc).toContain("springs.swiftSmooth");
    expect(drawerSrc).toContain("drawerReturnAnimRef.current?.stop()");
    expect(drawerSrc).toContain("motionTokens.duration.trackFade");
    expect(drawerSrc).not.toContain("damping: 32, stiffness: 280");

    const modalSrc = read("src/components/ui/AppModal.tsx");
    expect(modalSrc).toContain("onCloseRef.current()");
    expect(modalSrc).toContain("sheetReturnAnimRef.current?.stop()");
    expect(modalSrc).toContain("motionTokens.duration.fast");
    expect(modalSrc).toContain("pageTransition.reducedFadeDuration");
  });

  it("BannerSlides cleans up drag timeout, uses reduced-motion fade, and faster exit", () => {
    const src = read("src/components/BannerSlides.tsx");
    expect(src).toContain("didDragTimerRef");
    expect(src).toContain("clearTimeout(didDragTimerRef.current)");
    expect(src).toContain("isReduced ? { opacity: 0 } : { opacity: 0, scale: 1.01 }");
    expect(src).toContain("motionTokens.duration.fast");
    expect(src).toContain("motionTokens.easing.expoOut");
  });

  it("TopicsTab wraps #subtopics-explorer in directional motion.div matching Levels 2-3", () => {
    const src = read("src/components/TopicsTab.tsx");
    const subtopicIdx = src.indexOf('id="subtopics-explorer"');
    expect(subtopicIdx).toBeGreaterThan(-1);
    const slice = src.slice(Math.max(0, subtopicIdx - 600), subtopicIdx + 40);
    expect(slice).toContain("<motion.div");
    expect(slice).toContain("pt.drillSlidePx");
  });

  it("ActionButton and useSwipeSnap source timings from motionTokens", () => {
    const btnSrc = read("src/components/ui/ActionButton.tsx");
    expect(btnSrc).toContain("motionTokens.duration.drawCheck");
    expect(btnSrc).toContain("motionTokens.duration.instant");
    expect(btnSrc).toContain("motionTokens.duration.hover");

    const hookSrc = read("src/hooks/useSwipeSnap.ts");
    expect(hookSrc).toContain("onProgressRef");
    expect(hookSrc).toContain("motionTokens.duration.timing");
    expect(hookSrc).toContain("motionTokens.easing.expoOut");
  });

  it("zero layoutId= remains anywhere across src/", () => {
    const srcDir = path.join(rootDir, "src");
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          if (/layoutId\s*=/.test(fs.readFileSync(full, "utf8"))) {
            hits.push(path.relative(rootDir, full));
          }
        }
      }
    };
    walk(srcDir);
    expect(hits).toEqual([]);
  });
});
