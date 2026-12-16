// @vitest-environment jsdom
// Alerts (Smart Notification Hub) mobile redesign (2026-12-16): Campaigns
// is the default tab, single-row tab bar (no grouped nav, no Segments tab),
// one KPI location on Overview, campaign list search + status select +
// per-campaign stats + Edit-to-builder + More-actions sheet (Send-Test),
// Send-Now confirmation sheet, human channel labels, and the ready-made
// template picker in the builder.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SmartNotificationHub } from "../src/components/admin/notifications/SmartNotificationHub";
import { CampaignManagerTab } from "../src/components/admin/notifications/CampaignManagerTab";
import type { NotificationCampaign } from "../src/types/smartNotifications";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const dispatchMock = vi.fn().mockResolvedValue({ success: true, deliveredCount: 1 });

const baseCampaign: NotificationCampaign = {
  id: "camp-draft",
  name: "CET Mega Test Alert",
  title: "CET Mega Test",
  hindiTitle: "CET मेगा टेस्ट अलर्ट",
  message: "Mega test is live",
  hindiMessage: "मेगा टेस्ट शुरू हो गया है",
  category: "test",
  priority: "normal",
  status: "DRAFT",
  channels: ["in_app", "web_push"],
  deepLinkScreen: "live_tests",
  actionButtonLabel: "अभी देखें",
  targetSegment: { segmentType: "all", targetExam: "all" },
  estimatedAudience: 500,
  abTestEnabled: false,
  sentCount: 0,
  deliveredCount: 0,
  failedCount: 0,
  readCount: 0,
  clickCount: 0,
  createdBy: "admin@disha.test",
  createdAt: "2026-12-10T00:00:00.000Z",
};

const completedCampaign: NotificationCampaign = {
  ...baseCampaign,
  id: "camp-done",
  name: "Revision Reminder Done",
  hindiTitle: "रिवीज़न रिमाइंडर",
  status: "COMPLETED",
  sentCount: 1000,
  deliveredCount: 800,
  failedCount: 200,
  readCount: 300,
  clickCount: 80,
};

const summary = {
  totalSent: 1000,
  totalDelivered: 900,
  totalFailed: 100,
  totalRead: 400,
  totalUnread: 500,
  totalClicked: 80,
  ctrPercent: 8,
  activeScheduledCount: 3,
  pendingCampaignsCount: 2,
  dailyTrend: [],
  channelStats: {
    in_app: { sent: 500, delivered: 450, failed: 50 },
    web_push: { sent: 300, delivered: 270, failed: 30 },
    android_push: { sent: 200, delivered: 180, failed: 20 },
    email: { sent: 0, delivered: 0, failed: 0 },
  },
};

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

vi.mock("../src/utils/adminToast", () => ({
  triggerAdminToast: vi.fn(),
  triggerDatabaseSavedToast: vi.fn(),
}));

vi.mock("../src/services/notifications/smartNotificationService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/services/notifications/smartNotificationService")>();
  return {
    ...actual,
    fetchNotificationDashboardAnalytics: vi.fn(() => Promise.resolve(summary)),
    fetchCampaigns: vi.fn(() => Promise.resolve([baseCampaign, completedCampaign])),
    fetchChannelCapabilities: vi.fn(() =>
      Promise.resolve({
        in_app: { configured: true, label: "In-app inbox active" },
        web_push: { configured: true, label: "Web push active" },
        android_push: { configured: false, label: "FCM not configured" },
        email: { configured: false, label: "Email not configured" },
      })
    ),
    fetchTemplates: vi.fn().mockResolvedValue([
      {
        id: "tpl_test_2",
        templateKey: "weekend_mega_test",
        category: "test",
        name: "Weekend Mega Test",
        titleEn: "Weekend Mega Test is Live: {{test_name}}",
        titleHi: "वीकेंड मेगा टेस्ट शुरू: {{test_name}}",
        messageEn: "Attempt {{test_name}} today.",
        messageHi: "{{test_name}} आज ही दें।",
        variables: ["test_name"],
        defaultDeepLink: "live_tests",
        defaultActionLabel: "टेस्ट शुरू करें",
        isActive: true,
      },
    ]),
    estimateSegmentAudience: vi.fn().mockResolvedValue({
      segmentType: "all",
      estimatedCount: 500,
      userIds: [],
      source: "local_fallback",
    }),
    dispatchCampaign: (...args: any[]) => dispatchMock(...args),
    duplicateCampaign: vi.fn().mockResolvedValue({ success: true }),
    updateCampaignStatus: vi.fn().mockResolvedValue({ success: true }),
    saveCampaign: vi.fn(() => Promise.resolve({ success: true, campaign: baseCampaign })),
  };
});

const flush = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
};

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("Alerts hub redesign", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.clearAllMocks();
    dispatchMock.mockResolvedValue({ success: true, deliveredCount: 1 });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const renderHub = async () => {
    await act(async () => {
      root.render(<SmartNotificationHub adminEmail="admin@disha.test" adminRole="super_admin" />);
    });
    await flush();
    await flush();
  };

  const clickButton = async (text: string) => {
    const btn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(text));
    expect(btn, `button "${text}"`).toBeTruthy();
    await act(async () => {
      btn!.click();
    });
    await flush();
  };

  it("defaults to Campaigns with single-row tabs (no groups, no Segments)", async () => {
    await renderHub();
    // Default landing is the campaign list now, not Overview statistics.
    expect(container.textContent).toContain("Campaign Manager");
    expect(container.textContent).toContain("CET Mega Test Alert");
    // Old grouped navigation + Segments tab are gone.
    expect(container.textContent).not.toContain("Track & Settings");
    const labels = Array.from(container.querySelectorAll("button")).map((b) =>
      b.getAttribute("aria-label")
    );
    expect(labels).not.toContain("Segments");
    expect(labels).toContain("Campaigns");
    expect(labels).toContain("Overview");
    expect(labels).toContain("Logs");
    expect(labels).toContain("Settings");
    expect(container.textContent).toContain("New Campaign");
  });

  it("Overview hosts the single KPI set (no duplicate hub strip)", async () => {
    await renderHub();
    const overviewBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Overview"
    ) as HTMLButtonElement;
    expect(overviewBtn, "overview tab").toBeTruthy();
    await act(async () => {
      overviewBtn.click();
    });
    await flush();
    await flush();
    expect(container.textContent).toContain("1,000");
    expect(container.textContent).toContain("900");
    expect(container.textContent).toContain("8.0%");
    expect(container.textContent).toContain("Delivery Logs");
    expect(container.textContent).toContain("Ready");
  });

  it("New Campaign header CTA opens the campaign builder", async () => {
    await renderHub();
    // Header primary CTA (first New Campaign button is the header/dash quick action)
    const cta = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "New Campaign"
    ) as HTMLButtonElement;
    expect(cta, "New Campaign CTA").toBeTruthy();
    await act(async () => {
      cta.click();
    });
    await flush();
    await flush();
    expect(container.textContent).toContain("Campaign Manager");
    expect(container.textContent).toContain("Campaign Name");
  });

  it("campaign list shows delivery stats and Edit loads the builder", async () => {
    await act(async () => {
      root.render(
        <CampaignManagerTab adminEmail="admin@disha.test" adminRole="super_admin" canDispatch={true} />
      );
    });
    await flush();
    await flush();

    expect(container.textContent).toContain("CET Mega Test Alert");
    // Completed campaign stats chips: 80% delivered, reads/clicks
    expect(container.textContent).toContain("Delivered 80%");
    expect(container.textContent).toContain("Read 300");
    expect(container.textContent).toContain("Clicks 80");

    const editBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Edit CET Mega Test Alert"
    ) as HTMLButtonElement;
    expect(editBtn, "edit campaign button").toBeTruthy();
    await act(async () => {
      editBtn.click();
    });
    await flush();

    const nameInput = Array.from(container.querySelectorAll("input")).find(
      (i) => i.value === "CET Mega Test Alert"
    ) as HTMLInputElement;
    expect(nameInput, "builder loaded with campaign name").toBeTruthy();
  });

  it("campaign list search filters by name", async () => {
    await act(async () => {
      root.render(
        <CampaignManagerTab adminEmail="admin@disha.test" adminRole="super_admin" canDispatch={true} />
      );
    });
    await flush();
    await flush();

    const search = container.querySelector('input[aria-label="Search campaigns"]') as HTMLInputElement;
    expect(search, "campaign search input").toBeTruthy();
    await act(async () => {
      setInputValue(search, "Revision Reminder");
    });
    await flush();

    expect(container.textContent).toContain("Revision Reminder Done");
    expect(container.textContent).not.toContain("CET Mega Test Alert");
  });

  it("Send Test lives in the More-actions sheet and dispatches a test campaign", async () => {
    await act(async () => {
      root.render(
        <CampaignManagerTab adminEmail="admin@disha.test" adminRole="super_admin" canDispatch={true} />
      );
    });
    await flush();
    await flush();

    const moreBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "More actions for CET Mega Test Alert"
    ) as HTMLButtonElement;
    expect(moreBtn, "more actions button").toBeTruthy();
    await act(async () => {
      moreBtn.click();
    });
    await flush();

    const testBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Send test alert for CET Mega Test Alert"
    ) as HTMLButtonElement;
    expect(testBtn, "send test button in sheet").toBeTruthy();
    await act(async () => {
      testBtn.click();
    });
    await flush();

    expect(dispatchMock).toHaveBeenCalledWith(
      "camp-draft",
      "admin@disha.test",
      "super_admin",
      expect.objectContaining({ isTest: true })
    );
  });

  it("builder hides unconfigured channels (android_push/email), shows configured ones", async () => {
    await act(async () => {
      root.render(
        <CampaignManagerTab adminEmail="admin@disha.test" adminRole="super_admin" canDispatch={true} />
      );
    });
    await flush();
    await flush();

    await clickButton("नया अभियान बनाएं");
    await flush();

    const channelBtnTexts = Array.from(container.querySelectorAll("button")).map((b) => b.textContent?.trim());
    // Configured (mock caps: in_app + web_push true; android_push + email false)
    // shown with human labels, unconfigured ones hidden entirely.
    expect(channelBtnTexts).toContain("App के अंदर");
    expect(channelBtnTexts).toContain("Browser Push");
    expect(channelBtnTexts).not.toContain("in_app");
    expect(channelBtnTexts).not.toContain("web_push");
    expect(channelBtnTexts).not.toContain("android_push");
    expect(channelBtnTexts).not.toContain("email");
  });

  it("template picker applies a ready-made template into the builder", async () => {
    await act(async () => {
      root.render(
        <CampaignManagerTab adminEmail="admin@disha.test" adminRole="super_admin" canDispatch={true} />
      );
    });
    await flush();
    await flush();

    await clickButton("नया अभियान बनाएं");
    await flush();
    await clickButton("Template चुनें");
    await flush();

    const useBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Use template Weekend Mega Test"
    ) as HTMLButtonElement;
    expect(useBtn, "template use button").toBeTruthy();
    await act(async () => {
      useBtn.click();
    });
    await flush();

    const titleInput = container.querySelector("#camp-title") as HTMLInputElement;
    expect(titleInput, "hindi title input").toBeTruthy();
    expect(titleInput.value).toContain("वीकेंड मेगा टेस्ट शुरू");
    expect(container.textContent).toContain("Template: Weekend Mega Test");
    // A/B split-testing UI is removed from the builder.
    expect(container.textContent).not.toContain("A/B Split Testing");
  });

  it("Send Now requires confirmation before dispatching", async () => {
    await act(async () => {
      root.render(
        <CampaignManagerTab adminEmail="admin@disha.test" adminRole="super_admin" canDispatch={true} />
      );
    });
    await flush();
    await flush();

    await clickButton("नया अभियान बनाएं");
    await flush();
    await clickButton("Template चुनें");
    await flush();
    const useBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Use template Weekend Mega Test"
    ) as HTMLButtonElement;
    await act(async () => {
      useBtn.click();
    });
    await flush();

    const sendNowBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Send Now")
    ) as HTMLButtonElement;
    expect(sendNowBtn, "send now button").toBeTruthy();
    await act(async () => {
      sendNowBtn.click();
    });
    await flush();

    // Nothing dispatched yet — confirmation sheet must be shown first.
    expect(dispatchMock).not.toHaveBeenCalled();
    expect(container.textContent).toContain("क्या आप वाकई यह नोटिफिकेशन भेजना चाहते हैं?");

    const confirmBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("हाँ, भेजें")
    ) as HTMLButtonElement;
    expect(confirmBtn, "confirm send button").toBeTruthy();
    await act(async () => {
      confirmBtn.click();
    });
    await flush();
    await flush();

    expect(dispatchMock).toHaveBeenCalledWith(
      "camp-draft",
      "admin@disha.test",
      "super_admin",
      expect.objectContaining({ isTest: false })
    );
  });
});
