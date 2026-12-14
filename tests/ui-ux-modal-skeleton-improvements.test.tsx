// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AppModal } from "../src/components/ui/AppModal";
import {
  BootSplashScreen,
  TabContentSkeleton,
  QuestionCardSkeleton,
  PremiumSkeleton,
} from "../src/components/ui/LoadingScreen";
import { OnboardingDialog } from "../src/components/OnboardingDialog";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

// Mock audio/haptics
vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

describe("UI/UX Improvements — Popups, Buttons & Skeletons", () => {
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
  });

  it("AppModal renders with role=dialog, aria-modal=true and closes on Escape key", async () => {
    const handleClose = vi.fn();
    await act(async () => {
      root.render(
        <AppModal
          isOpen={true}
          onClose={handleClose}
          title="Test Modal Title"
          subtitle="Subtitle test"
        >
          <div>Modal Body Content</div>
        </AppModal>
      );
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");

    const closeBtn = container.querySelector('button[aria-label="Close modal"]');
    expect(closeBtn).not.toBeNull();
    expect(closeBtn?.className).toContain("w-11");
    expect(closeBtn?.className).toContain("h-11");

    // Press Escape key on window
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it("TabContentSkeleton renders with role=status and layout-matched shimmer elements", async () => {
    await act(async () => {
      root.render(<TabContentSkeleton />);
    });
    const status = container.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status?.getAttribute("aria-label")).toBe("Loading content...");
  });

  it("QuestionCardSkeleton renders with role=status and option skeletons", async () => {
    await act(async () => {
      root.render(<QuestionCardSkeleton />);
    });
    const status = container.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status?.getAttribute("aria-label")).toBe("Loading question...");
  });

  it("PremiumSkeleton renders cleanly without throwing", async () => {
    await act(async () => {
      root.render(<PremiumSkeleton className="h-6 w-32" />);
    });
    expect(container.firstChild).not.toBeNull();
  });

  it("BootSplashScreen renders branded splash immediately and reveals Continue button only after delay", async () => {
    vi.useFakeTimers();
    const handleContinue = vi.fn();
    try {
      await act(async () => {
        root.render(
          <BootSplashScreen
            message="आपका स्टडी स्पेस तैयार हो रहा है..."
            onContinue={handleContinue}
          />
        );
      });

      const status = container.querySelector('[role="status"]');
      expect(status).not.toBeNull();
      // P0 unified splash: wordmark logo shown once (transparent asset),
      // no duplicated DISHA/PYQ DOM text under it.
      const logoImg = container.querySelector('img[src="/brand-logo-transparent.png"]');
      expect(logoImg).not.toBeNull();
      expect(logoImg?.getAttribute("alt")).toContain("DishaPYQ");
      expect(status?.textContent).toContain("आपका स्टडी स्पेस तैयार हो रहा है...");
      // Should NOT show Skip/Continue button immediately at 0ms
      expect(container.querySelector("button")).toBeNull();

      // P1 timing: default Continue threshold is 1500ms (before the 2s safety).
      await act(async () => {
        vi.advanceTimersByTime(1550);
      });

      const continueBtn = container.querySelector("button");
      expect(continueBtn).not.toBeNull();
      await act(async () => {
        continueBtn?.click();
      });
      expect(handleContinue).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("BootSplashScreen exiting state fades out and hides the Continue button", async () => {
    await act(async () => {
      root.render(
        <BootSplashScreen
          exiting
          message="आपका स्टडी स्पेस तैयार हो रहा है..."
          onContinue={vi.fn()}
        />
      );
    });
    // Exiting splash is leaving the a11y tree: hidden from AT, no live region.
    const splash = container.firstElementChild;
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(splash?.getAttribute("aria-hidden")).toBe("true");
    expect(splash?.className).toContain("opacity-0");
    expect(splash?.className).toContain("pointer-events-none");
    expect(container.querySelector("button")).toBeNull();
  });

  it("OnboardingDialog auto-shows on first run when allowed and completion key is absent", async () => {
    localStorage.removeItem("disha_onboarding_done_v1");
    await act(async () => {
      root.render(<OnboardingDialog allowAutoOnboarding />);
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("OnboardingDialog stays hidden when already done or auto-show is off", async () => {
    localStorage.setItem("disha_onboarding_done_v1", "1");
    await act(async () => {
      root.render(<OnboardingDialog allowAutoOnboarding />);
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    localStorage.removeItem("disha_onboarding_done_v1");
    await act(async () => {
      root.render(<OnboardingDialog />);
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
