// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const isNativeMock = vi.fn(() => false);
vi.mock("../src/utils/mobileAuthService", () => ({
  isNativePlatform: () => isNativeMock(),
}));

import {
  PlayStoreDownloadModal,
  PLAY_STORE_URL,
  PLAY_STORE_PROMPT_DISMISS_KEY,
  PLAY_STORE_DISMISS_COOLDOWN_MS,
  isPlayStorePromptDismissed,
  dismissPlayStorePromptForCooldown,
} from "../src/components/PlayStoreDownloadModal";

describe("PlayStoreDownloadModal", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    document.body.style.overflow = "";
    isNativeMock.mockReturnValue(false);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
    document.body.style.overflow = "";
    vi.restoreAllMocks();
  });

  it("renders nothing when closed", async () => {
    await act(async () => {
      root.render(
        <PlayStoreDownloadModal isOpen={false} onClose={() => {}} />
      );
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("renders nothing on native platforms", async () => {
    isNativeMock.mockReturnValue(true);
    await act(async () => {
      root.render(
        <PlayStoreDownloadModal isOpen={true} onClose={() => {}} />
      );
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("renders DishaPYQ branding, official AppLogo, Hinglish copy, features, and Google Play CTA", async () => {
    await act(async () => {
      root.render(
        <PlayStoreDownloadModal isOpen={true} onClose={() => {}} />
      );
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-modal")).toBe("true");

    const logoImg = container.querySelector('img[src="/brand-logo.png"]');
    expect(logoImg).not.toBeNull();
    expect(container.querySelector('source[srcset="/brand-logo.avif"]')).not.toBeNull();
    expect(container.querySelector('source[srcset="/brand-logo.webp"]')).not.toBeNull();

    const text = container.textContent || "";
    expect(text).toContain("Official App");
    expect(text).toContain("DISHA");
    expect(text).toContain("PYQ");
    expect(text).toContain("Faster Native UI");
    expect(text).toContain("Offline PYQs");
    expect(text).toContain("Exam Alerts");
    expect(text).toContain("5th Option (E) OMR");
    expect(text).toContain("GET IT ON");
    expect(text).toContain("Google Play");
    expect(text).toContain("Continue on Web");

    const ctaLink = container.querySelector(
      `a[href="${PLAY_STORE_URL}"]`
    ) as HTMLAnchorElement | null;
    expect(ctaLink).not.toBeNull();
    expect(ctaLink?.getAttribute("target")).toBe("_blank");
    expect(ctaLink?.getAttribute("rel")).toContain("noopener");

    // Locks background body scroll while open
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("calls onClose on Escape key without setting 24h cooldown", async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(<PlayStoreDownloadModal isOpen={true} onClose={onClose} />);
    });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(PLAY_STORE_PROMPT_DISMISS_KEY)).toBeNull();
  });

  it("calls onClose on Close (X) button without setting 24h cooldown", async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(<PlayStoreDownloadModal isOpen={true} onClose={onClose} />);
    });

    const closeBtn = container.querySelector(
      'button[aria-label="Close"]'
    ) as HTMLButtonElement | null;
    expect(closeBtn).not.toBeNull();

    await act(async () => {
      closeBtn?.click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(PLAY_STORE_PROMPT_DISMISS_KEY)).toBeNull();
  });

  it("sets 24h cooldown when clicking Continue on Web and suppresses reopen within cooldown", async () => {
    const onClose = vi.fn();
    await act(async () => {
      root.render(<PlayStoreDownloadModal isOpen={true} onClose={onClose} />);
    });

    const continueBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Continue on Web")
    );
    expect(continueBtn).toBeDefined();

    await act(async () => {
      continueBtn?.click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(isPlayStorePromptDismissed()).toBe(true);

    // Reopening within 24h renders nothing and calls onClose to reset parent state
    const onReopenClose = vi.fn();
    await act(async () => {
      root.render(
        <PlayStoreDownloadModal isOpen={true} onClose={onReopenClose} />
      );
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(onReopenClose).toHaveBeenCalledTimes(1);
  });

  it("allows showing again after 24h cooldown expires", () => {
    const start = Date.now() - PLAY_STORE_DISMISS_COOLDOWN_MS - 1000;
    dismissPlayStorePromptForCooldown(start);
    expect(isPlayStorePromptDismissed()).toBe(false);
  });

  it("restores body scroll lock on unmount", async () => {
    document.body.style.overflow = "auto";
    await act(async () => {
      root.render(
        <PlayStoreDownloadModal isOpen={true} onClose={() => {}} />
      );
    });
    expect(document.body.style.overflow).toBe("hidden");

    await act(async () => {
      root.unmount();
    });
    expect(document.body.style.overflow).toBe("auto");

    // Re-create root so afterEach cleanup stays clean
    root = ReactDOM.createRoot(container);
  });
});
