// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { AppBanner } from "../src/types";
import {
  resolveBannerAction,
  normalizeBannerActionValue,
  formatBannerActionSummary,
  getBannerActionAriaLabel,
  openBannerExternalUrl,
  executeBannerAction,
} from "../src/utils/bannerAction";
import { normalizeBanner, mapBannerToRow } from "../src/utils/bannerStorage";
import { BannerSlides } from "../src/components/BannerSlides";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@capacitor/browser", () => ({
  Browser: {
    open: vi.fn(async () => undefined),
  },
}));

function makeBanner(overrides: Partial<AppBanner> = {}): AppBanner {
  return {
    id: "b1",
    title: "Join Telegram",
    subtitle: "Daily quizzes",
    badge: "LIVE",
    color: "",
    iconName: "Image",
    actionLabel: "Open Now",
    actionTab: "https://t.me/disha2020_official",
    imageUrl: "https://cdn.example.com/banner.webp",
    isActive: true,
    order: 0,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("resolveBannerAction", () => {
  it("classifies Telegram, YouTube, WhatsApp, email, tel, and generic web links", () => {
    expect(resolveBannerAction("https://t.me/disha2020_official")).toEqual({
      kind: "external",
      url: "https://t.me/disha2020_official",
      platform: "telegram",
      schemeType: "http",
    });

    expect(resolveBannerAction("  t.me/disha2020_official  ")).toEqual({
      kind: "external",
      url: "https://t.me/disha2020_official",
      platform: "telegram",
      schemeType: "http",
    });

    expect(resolveBannerAction("https://www.youtube.com/watch?v=abc123")).toEqual({
      kind: "external",
      url: "https://www.youtube.com/watch?v=abc123",
      platform: "youtube",
      schemeType: "http",
    });

    expect(resolveBannerAction("youtu.be/abc123")).toEqual({
      kind: "external",
      url: "https://youtu.be/abc123",
      platform: "youtube",
      schemeType: "http",
    });

    expect(resolveBannerAction("https://wa.me/919999999999")).toEqual({
      kind: "external",
      url: "https://wa.me/919999999999",
      platform: "whatsapp",
      schemeType: "http",
    });

    expect(resolveBannerAction("tg://resolve?domain=disha2020_official")).toEqual({
      kind: "external",
      url: "tg://resolve?domain=disha2020_official",
      platform: "telegram",
      schemeType: "custom",
    });

    expect(resolveBannerAction("whatsapp://send?phone=919999999999")).toEqual({
      kind: "external",
      url: "whatsapp://send?phone=919999999999",
      platform: "whatsapp",
      schemeType: "custom",
    });

    expect(resolveBannerAction("mailto:support@dishapyq.online")).toEqual({
      kind: "external",
      url: "mailto:support@dishapyq.online",
      platform: "email",
      schemeType: "custom",
    });

    expect(resolveBannerAction("tel:+919999999999")).toEqual({
      kind: "external",
      url: "tel:+919999999999",
      platform: "phone",
      schemeType: "custom",
    });

    expect(resolveBannerAction("//rpsc.rajasthan.gov.in/advertisements")).toEqual({
      kind: "external",
      url: "https://rpsc.rajasthan.gov.in/advertisements",
      platform: "web",
      schemeType: "http",
    });
  });

  it("blocks unsafe schemes and empty values", () => {
    expect(resolveBannerAction("")).toEqual({ kind: "none" });
    expect(resolveBannerAction("   ")).toEqual({ kind: "none" });
    expect(resolveBannerAction("none")).toEqual({ kind: "none" });
    expect(resolveBannerAction("javascript:alert(1)")).toEqual({ kind: "none" });
    expect(resolveBannerAction("data:text/html,<script>alert(1)</script>")).toEqual({ kind: "none" });
    expect(resolveBannerAction("vbscript:msgbox(1)")).toEqual({ kind: "none" });
    expect(resolveBannerAction("file:///etc/passwd")).toEqual({ kind: "none" });
    expect(resolveBannerAction("mailto:not-an-email")).toEqual({ kind: "none" });
    expect(resolveBannerAction("tel:12")).toEqual({ kind: "none" });
    expect(resolveBannerAction("/definitely-not-a-real-route-xyz")).toEqual({ kind: "none" });
  });

  it("resolves internal app tabs, modals, aliases, deep links, /paths, and same-origin URLs", () => {
    const liveTests = resolveBannerAction("live_tests");
    expect(liveTests.kind).toBe("internal_target");
    if (liveTests.kind === "internal_target") {
      expect(liveTests.key).toBe("live_tests");
      expect(liveTests.isModal).toBe(false);
    }

    const battle = resolveBannerAction("live_battle");
    expect(battle.kind).toBe("internal_target");
    if (battle.kind === "internal_target") {
      expect(battle.key).toBe("live_battle");
      expect(battle.isModal).toBe(true);
    }

    const alias = resolveBannerAction("disha://tab/live-tests");
    expect(alias.kind).toBe("internal_target");
    if (alias.kind === "internal_target") {
      expect(alias.key).toBe("live_tests");
    }

    const pricingAlias = resolveBannerAction("membership");
    expect(pricingAlias.kind).toBe("internal_target");
    if (pricingAlias.kind === "internal_target") {
      expect(pricingAlias.key).toBe("pricing");
    }

    const examRoute = resolveBannerAction("/exam/reet");
    expect(examRoute.kind).toBe("internal_path");
    if (examRoute.kind === "internal_path") {
      expect(examRoute.path).toBe("/exam/reet");
      expect(examRoute.navState.tab).toBe("pyq_vault");
    }

    const modalQuery = resolveBannerAction("/?open=live_battle");
    expect(modalQuery.kind).toBe("internal_target");
    if (modalQuery.kind === "internal_target") {
      expect(modalQuery.key).toBe("live_battle");
      expect(modalQuery.isModal).toBe(true);
    }

    const sameOrigin = resolveBannerAction("https://dishapyq.online/news/rpsc-update");
    expect(sameOrigin.kind).toBe("internal_path");
    if (sameOrigin.kind === "internal_path") {
      expect(sameOrigin.path).toBe("/news/rpsc-update");
      expect(sameOrigin.navState.tab).toBe("news");
    }
  });

  it("normalizes and formats readable summaries and aria-labels", () => {
    expect(normalizeBannerActionValue("t.me/disha2020_official")).toBe("https://t.me/disha2020_official");
    expect(normalizeBannerActionValue("live-tests")).toBe("live_tests");
    expect(normalizeBannerActionValue("javascript:alert(1)")).toBe("");
    expect(formatBannerActionSummary("https://t.me/disha2020_official")).toContain("Telegram");
    expect(formatBannerActionSummary("live_tests")).toBe("Live Mock Tests");
    expect(formatBannerActionSummary("")).toBe("No link");
    expect(getBannerActionAriaLabel("Join Us", "https://t.me/disha2020_official")).toBe(
      "Join Us — Opens Telegram"
    );
    expect(getBannerActionAriaLabel("Static Banner", "")).toBeUndefined();
  });
});

describe("openBannerExternalUrl & executeBannerAction", () => {
  const originalOpen = window.open;
  const originalCap = (window as any).Capacitor;

  beforeEach(() => {
    delete (window as any).Capacitor;
    vi.clearAllMocks();
  });

  afterEach(() => {
    window.open = originalOpen;
    if (originalCap === undefined) {
      delete (window as any).Capacitor;
    } else {
      (window as any).Capacitor = originalCap;
    }
  });

  it("opens HTTP links synchronously on Web with noopener,noreferrer", () => {
    const openSpy = vi.fn(() => ({} as Window));
    window.open = openSpy;

    const ok = openBannerExternalUrl("t.me/disha2020_official");
    expect(ok).toBe(true);
    expect(openSpy).toHaveBeenCalledWith(
      "https://t.me/disha2020_official",
      "_blank",
      "noopener,noreferrer"
    );
  });

  it("does not double-launch a second tab when spec-compliant window.open returns null with noopener", () => {
    const openSpy = vi.fn(() => null);
    window.open = openSpy;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const ok = openBannerExternalUrl("https://www.youtube.com/watch?v=xyz");
    expect(ok).toBe(true);
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).not.toHaveBeenCalled();
    clickSpy.mockRestore();
  });

  it("falls back to synthetic anchor click when window.open throws", () => {
    window.open = vi.fn(() => {
      throw new Error("blocked");
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const ok = openBannerExternalUrl("https://www.youtube.com/watch?v=xyz");
    expect(ok).toBe(true);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });

  it("uses native _system handoff without double-launching Browser.open for Telegram/YouTube on Capacitor, and Browser.open for generic web URLs", async () => {
    (window as any).Capacitor = { isNativePlatform: () => true };
    const openSpy = vi.fn(() => null);
    window.open = openSpy;
    const { Browser } = await import("@capacitor/browser");

    const tgResult = openBannerExternalUrl("https://t.me/dishapyq20");
    expect(tgResult).toBe(true);
    expect(openSpy).toHaveBeenCalledWith(
      "https://t.me/dishapyq20",
      "_system",
      "noopener,noreferrer"
    );
    expect(Browser.open).not.toHaveBeenCalled();

    await openBannerExternalUrl("https://rpsc.rajasthan.gov.in");
    expect(Browser.open).toHaveBeenCalledWith({ url: "https://rpsc.rajasthan.gov.in/" });
  });

  it("dispatches internal targets, paths, and external links via executeBannerAction", () => {
    const openSpy = vi.fn(() => ({} as Window));
    window.open = openSpy;
    const onNavigateTab = vi.fn();
    const onOpenTarget = vi.fn();
    const onNavigatePath = vi.fn();

    expect(
      executeBannerAction("https://youtu.be/test123", { onNavigateTab, onOpenTarget, onNavigatePath })
    ).toBe(true);
    expect(openSpy).toHaveBeenCalledWith("https://youtu.be/test123", "_blank", "noopener,noreferrer");
    expect(onNavigateTab).not.toHaveBeenCalled();

    expect(
      executeBannerAction("live_battle", { onNavigateTab, onOpenTarget, onNavigatePath })
    ).toBe(true);
    expect(onOpenTarget).toHaveBeenCalledWith("live_battle");

    expect(
      executeBannerAction("/exam/reet", { onNavigateTab, onOpenTarget, onNavigatePath })
    ).toBe(true);
    expect(onNavigatePath).toHaveBeenCalledWith("/exam/reet");
  });
});

describe("bannerStorage normalization", () => {
  it("trims actionTab and supports legacy action_tab/actionUrl fields", () => {
    expect(normalizeBanner({ id: "1", actionTab: "  https://t.me/test  " }).actionTab).toBe(
      "https://t.me/test"
    );
    expect(normalizeBanner({ id: "2", action_tab: "  live_tests " }).actionTab).toBe("live_tests");
    expect(normalizeBanner({ id: "3", actionUrl: "https://youtu.be/abc" }).actionTab).toBe(
      "https://youtu.be/abc"
    );
    expect(normalizeBanner({ id: "4", actionTab: "   " }).actionTab).toBeUndefined();
    expect(
      mapBannerToRow(normalizeBanner({ id: "5", actionTab: "  /pricing  " })).action_tab
    ).toBe("/pricing");
    expect(mapBannerToRow(normalizeBanner({ id: "6", actionTab: "   " })).action_tab).toBeNull();
  });
});

describe("BannerSlides click & keyboard handling", () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalOpen = window.open;

  beforeEach(() => {
    delete (window as any).Capacitor;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    window.open = originalOpen;
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("opens Telegram externally when tapping a banner image and does not call onNavigateTab", async () => {
    const openSpy = vi.fn(() => ({} as Window));
    window.open = openSpy;
    const onNavigateTab = vi.fn();
    const onOpenTarget = vi.fn();

    await act(async () => {
      root.render(
        <BannerSlides
          banners={[makeBanner({ actionTab: "t.me/disha2020_official" })]}
          onNavigateTab={onNavigateTab}
          onOpenTarget={onOpenTarget}
        />
      );
    });

    const slide = container.querySelector('[role="link"]') as HTMLElement;
    expect(slide).toBeTruthy();
    expect(slide.getAttribute("aria-label")).toBe("Join Telegram — Opens Telegram");

    const img = slide.querySelector("img") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute("draggable")).toBe("false");

    await act(async () => {
      img.click();
    });

    expect(openSpy).toHaveBeenCalledWith(
      "https://t.me/disha2020_official",
      "_blank",
      "noopener,noreferrer"
    );
    expect(onNavigateTab).not.toHaveBeenCalled();
    expect(onOpenTarget).not.toHaveBeenCalled();
  });

  it("lands on internal modal target and /path route from image banners", async () => {
    const onOpenTarget = vi.fn();
    const onNavigatePath = vi.fn();

    await act(async () => {
      root.render(
        <BannerSlides
          banners={[makeBanner({ id: "b_modal", title: "1v1 Battle", actionTab: "live_battle" })]}
          onOpenTarget={onOpenTarget}
          onNavigatePath={onNavigatePath}
        />
      );
    });

    const slide = container.querySelector('[role="link"]') as HTMLElement;
    await act(async () => {
      slide.click();
    });
    expect(onOpenTarget).toHaveBeenCalledWith("live_battle");

    await act(async () => {
      root.render(
        <BannerSlides
          banners={[makeBanner({ id: "b_path", title: "REET Papers", actionTab: "/exam/reet" })]}
          onOpenTarget={onOpenTarget}
          onNavigatePath={onNavigatePath}
        />
      );
    });

    const pathSlide = container.querySelector('[aria-label^="REET Papers"]') as HTMLElement;
    expect(pathSlide).toBeTruthy();
    await act(async () => {
      pathSlide.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onNavigatePath).toHaveBeenCalledWith("/exam/reet");
  });

  it("does not expose role=link for non-interactive banners and fires text CTA once", async () => {
    const openSpy = vi.fn(() => ({} as Window));
    window.open = openSpy;

    await act(async () => {
      root.render(
        <BannerSlides
          banners={[makeBanner({ id: "b_static", imageUrl: undefined, actionTab: "" })]}
        />
      );
    });

    expect(container.querySelector('[role="link"]')).toBeNull();
    expect(container.querySelector("button")?.textContent).not.toBe("Open Now");

    await act(async () => {
      root.render(
        <BannerSlides
          banners={[
            makeBanner({
              id: "b_yt",
              imageUrl: undefined,
              actionLabel: "Watch Class",
              actionTab: "https://youtu.be/demo99",
            }),
          ]}
        />
      );
    });

    const cta = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Watch Class"
    );
    expect(cta).toBeTruthy();

    await act(async () => {
      cta!.click();
    });

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith("https://youtu.be/demo99", "_blank", "noopener,noreferrer");
  });
});
