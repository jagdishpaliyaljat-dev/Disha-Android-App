import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Motion performance (P0): progress bars animate transforms, not layout", () => {
  it("MCQ session progress bars use scaleX with origin-left", () => {
    const src = read("src/components/MCQSessionModal.tsx");
    expect(src).toContain("scaleX: progressPercent / 100");
    expect(src).toContain("scaleX: (currentIndex + 1) / totalQuestions");
    expect(src).not.toContain("initial={{ width: 0 }}");
    expect(src).not.toContain("animate={{ width: `${progressPercent}%` }}");
  });

  it("analytics bars use scaleY/scaleX instead of height/width animation", () => {
    const src = read("src/components/AnalyticsTab.tsx");
    expect(src).toContain("scaleY: heightPct / 100");
    expect(src).toContain("scaleX: Math.min(sub.accuracy, 100) / 100");
    expect(src).toContain("origin-bottom");
  });

  it("banner autoplay indicator uses scaleX", () => {
    const src = read("src/components/BannerSlides.tsx");
    expect(src).toContain("animate={{ scaleX: bannerPaused ? 0 : 1 }}");
    expect(src).not.toContain('initial={{ width: "0%" }}');
  });

  it("no actionable transition-all remains outside the frozen loginSystem files", () => {
    const manifest = JSON.parse(read("code-lock.manifest.json"));
    const frozen = new Set<string>(manifest.lockedGroups?.loginSystem?.files || []);
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx?|css)$/.test(entry.name)) {
          const rel = path.relative(ROOT, full);
          if (frozen.has(rel)) continue;
          fs.readFileSync(full, "utf8").split("\n").forEach((line, i) => {
            const t = line.trimStart();
            if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
            if (line.includes("transition-all")) hits.push(`${rel}:${i + 1}`);
          });
        }
      }
    };
    walk(path.join(ROOT, "src"));
    expect(hits).toEqual([]);
    // Login screen was intentionally redesigned (loginSystem scoped unlock) to use transition-ui.
    expect(read("src/components/LoginPage.tsx")).not.toContain("transition-all");
    expect(read("src/components/LoginPage.tsx")).toContain("transition-ui");
  });

  it("transition-ui utility animates specific properties, not all", () => {
    const css = read("src/index.css");
    expect(css).toContain(".transition-ui");
    expect(css).toContain("transition-property: transform, translate, scale, rotate, opacity");
  });

  it("bottom navigation avoids always-on blur compositing", () => {
    const src = read("src/components/BottomNav.tsx");
    expect(src).not.toContain("backdrop-blur");
    expect(src).not.toContain("blur-2xl");
    expect(src).not.toContain("blur-md");
    expect(src).toContain("bg-white dark:bg-ink-900");
  });

  it("always-visible floating AI button does not run an infinite blur pulse", () => {
    const src = read("src/components/FloatingAIAssistant.tsx");
    expect(src).not.toContain("repeat: Infinity");
    expect(src).not.toContain("backdrop-blur");
    expect(src).not.toContain("blur-xs");
  });

  it("empty-state float pauses while offscreen", () => {
    const src = read("src/components/ui/AppEmptyState.tsx");
    expect(src).toContain("useInView");
    expect(src).toContain("repeat: isInView ? Infinity : 0");
  });

  it("confetti sunburst does not rotate a heavily blurred layer", () => {
    const src = read("src/components/MotionConfettiCelebration.tsx");
    expect(src).not.toContain("blur-2xl");
  });

  it("motion audit script and report are present", () => {
    expect(fs.existsSync(path.join(ROOT, "scripts/motion_audit.mjs"))).toBe(true);
    const report = read("MOTION_AUDIT_2026-12-13.md");
    expect(report).toContain("transition-all");
  });
});
