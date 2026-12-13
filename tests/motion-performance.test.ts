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
    expect(src).toContain("animate={{ scaleX: isHovered ? 0 : 1 }}");
    expect(src).not.toContain('initial={{ width: "0%" }}');
  });

  it("motion audit script and report are present", () => {
    expect(fs.existsSync(path.join(ROOT, "scripts/motion_audit.mjs"))).toBe(true);
    const report = read("MOTION_AUDIT_2026-12-13.md");
    expect(report).toContain("transition-all");
  });
});
