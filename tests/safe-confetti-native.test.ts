// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockConfetti, mockReset, mockIsNativePlatform } = vi.hoisted(() => ({
  mockConfetti: Object.assign(vi.fn(), { reset: vi.fn() }),
  mockReset: vi.fn(),
  mockIsNativePlatform: vi.fn(() => false),
}));

vi.mock("canvas-confetti", () => ({
  default: Object.assign(mockConfetti, { reset: mockReset }),
}));

vi.mock("../src/utils/mobileAuthService", () => ({
  isNativePlatform: () => mockIsNativePlatform(),
}));

import {
  fireSafeConfetti,
  resetSafeConfetti,
  shouldUseCanvasConfetti,
} from "../src/utils/safeConfetti";

const ROOT = process.cwd();

describe("safeConfetti & Android WebView white-screen prevention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsNativePlatform.mockReturnValue(false);
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
  });

  it("blocks full-screen canvas-confetti inside native Android/iOS WebViews", () => {
    mockIsNativePlatform.mockReturnValue(true);
    expect(shouldUseCanvasConfetti()).toBe(false);

    fireSafeConfetti({ particleCount: 50, zIndex: 9999 });
    expect(mockConfetti).not.toHaveBeenCalled();
  });

  it("respects prefers-reduced-motion on web", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });
    expect(shouldUseCanvasConfetti()).toBe(false);
    fireSafeConfetti({ particleCount: 40 });
    expect(mockConfetti).not.toHaveBeenCalled();
  });

  it("allows canvas-confetti on regular web browsers and resets safely", () => {
    expect(shouldUseCanvasConfetti()).toBe(true);
    fireSafeConfetti({ particleCount: 40, spread: 70 });
    expect(mockConfetti).toHaveBeenCalledWith(
      expect.objectContaining({
        particleCount: 40,
        spread: 70,
        disableForReducedMotion: true,
      })
    );

    resetSafeConfetti();
    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it("removes direct canvas-confetti calls and backdrop-blur from quiz right-answer paths", () => {
    const mcq = fs.readFileSync(path.join(ROOT, "src/components/MCQSessionModal.tsx"), "utf8");
    const fullExam = fs.readFileSync(path.join(ROOT, "src/components/FullExamModal.tsx"), "utf8");
    const celebration = fs.readFileSync(
      path.join(ROOT, "src/components/MotionConfettiCelebration.tsx"),
      "utf8"
    );

    expect(mcq).not.toContain('from "canvas-confetti"');
    expect(mcq).not.toContain('import("canvas-confetti")');
    expect(mcq).toContain("shouldUseCanvasConfetti()");
    expect(mcq).toContain("confettiIntervalRef");

    expect(fullExam).not.toContain('from "canvas-confetti"');
    expect(fullExam).toContain("fireSafeConfetti(");

    expect(celebration).not.toContain('from "canvas-confetti"');
    expect(celebration).not.toContain("backdropFilter");
    expect(celebration).not.toContain("drop-shadow(");
    expect(celebration).toContain("fireSafeConfetti(");
  });
});
