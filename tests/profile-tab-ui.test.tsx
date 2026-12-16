// @vitest-environment jsdom
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { ProfileTab } from "../src/components/ProfileTab";
import { DEFAULT_USER_PROFILE } from "../src/utils/userProfileStorage";
import * as premiumConfigService from "../src/services/payment/premiumConfigService";
import { AppSettings } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

const baseSettings: AppSettings = {
  darkMode: false,
  amoledBlack: false,
  eyeComfort: false,
  fontSize: "medium",
  language: "hi",
  dailyGoal: 40,
  soundEffects: true,
  hapticFeedback: true,
} as AppSettings;

describe("ProfileTab UI & UX Flow", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    vi.spyOn(premiumConfigService, "isVipProgramEnabled").mockReturnValue(true);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("renders prioritized sections, 3-pill study stats, VIP card for guests & opens Edit Profile modal", async () => {
    const progressStore: any = {
      q1: { status: "correct" },
      q2: { status: "wrong" },
    };

    await act(async () => {
      root.render(
        <ProfileTab
          user={{
            ...DEFAULT_USER_PROFILE,
            id: "u_student_1",
            name: "राहुल शर्मा",
            email: "rahul@example.com",
            isPremium: true,
            premiumUntil: new Date(Date.now() + 10 * 86400_000).toISOString(),
            dailyGoalQuestions: 50,
          }}
          isAuthenticated={true}
          progressStore={progressStore}
          settings={baseSettings}
          onUpdateSettings={vi.fn()}
          onResetProgress={vi.fn()}
        />
      );
    });

    const text = container.textContent || "";
    expect(text).toContain("Profile");
    expect(text).toContain("राहुल शर्मा");
    expect(text).toContain("50%");
    expect(text).not.toContain("Today Goal");
    expect(text).toContain("VIP Pass Active");
    expect(text).toContain("Valid until:");

    // Verify Study & App Settings section is removed from Profile body and moved to top-right Settings icon
    expect(text).not.toContain("पढ़ाई और ऐप सेटिंग्स");
    expect(text).not.toContain("प्रोफ़ाइल एवं सेटिंग्स");

    // Verify priority order: Community BEFORE Legal BEFORE Account
    const idxComm = text.indexOf("Community & Sharing");
    const idxLegal = text.indexOf("Legal & Support");
    const idxAcct = text.indexOf("Account & Data");
    expect(idxComm).toBeGreaterThan(-1);
    expect(idxComm).toBeLessThan(idxLegal);
    expect(idxLegal).toBeLessThan(idxAcct);

    // Clicking top-right Settings icon opens AppSettingsModal
    const settingsBtn = container.querySelector('button[aria-label="App & Practice Settings"]') as HTMLButtonElement | null;
    expect(settingsBtn).not.toBeNull();

    // Clicking Edit button opens Edit Aspirant Profile modal
    const editBtn = container.querySelector('button[aria-label="Edit Profile"]') as HTMLButtonElement | null;
    expect(editBtn).not.toBeNull();
    await act(async () => {
      editBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"][aria-label="Edit Profile"]')).not.toBeNull();
  }, 15000);

  it("shows VIP upgrade card for unauthenticated guest users when monetization is enabled", async () => {
    await act(async () => {
      root.render(
        <ProfileTab
          user={null}
          isAuthenticated={false}
          progressStore={{}}
          settings={baseSettings}
          onUpdateSettings={vi.fn()}
          onResetProgress={vi.fn()}
        />
      );
    });

    const text = container.textContent || "";
    expect(text).toContain("Unlock Disha VIP Pass");
    expect(text).toContain("Sign In");
  });

  it("displays linked phone and dual-login phone/email fields in Edit Profile modal", async () => {
    await act(async () => {
      root.render(
        <ProfileTab
          user={{
            ...DEFAULT_USER_PROFILE,
            id: "u_student_2",
            name: "अनीता शर्मा",
            email: "anita@example.com",
            phone: "9829012345",
          }}
          isAuthenticated={true}
          progressStore={{}}
          settings={baseSettings}
          onUpdateSettings={vi.fn()}
          onResetProgress={vi.fn()}
        />
      );
    });

    expect(container.textContent).toContain("anita@example.com");
    expect(container.textContent).toContain("9829012345");

    const editBtn = container.querySelector('button[aria-label="Edit Profile"]') as HTMLButtonElement;
    await act(async () => {
      editBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const phoneInput = container.querySelector("#profile-edit-phone") as HTMLInputElement;
    const emailInput = container.querySelector("#profile-edit-email") as HTMLInputElement;
    expect(phoneInput?.value).toBe("9829012345");
    expect(emailInput?.value).toBe("anita@example.com");
  });

  it("shows email-linking recovery nudge for mobile-only accounts and opens Edit Profile modal on click", async () => {
    await act(async () => {
      root.render(
        <ProfileTab
          user={{
            ...DEFAULT_USER_PROFILE,
            id: "u_student_mobile_only",
            name: "राहुल मीणा",
            email: "9876543210@phone.disha.app",
            phone: "9876543210",
          }}
          isAuthenticated={true}
          progressStore={{}}
          settings={baseSettings}
          onUpdateSettings={vi.fn()}
          onResetProgress={vi.fn()}
        />
      );
    });

    const text = container.textContent || "";
    expect(text).toContain("9876543210");
    expect(text).not.toContain("@phone.disha.app");
    expect(text).toContain("Add your email for password reset");

    const nudgeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Add Email")
    ) as HTMLButtonElement;
    expect(nudgeBtn).toBeTruthy();

    await act(async () => {
      nudgeBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container.querySelector('[role="dialog"][aria-label="Edit Profile"]')).not.toBeNull();
    expect((container.querySelector("#profile-edit-email") as HTMLInputElement)?.value).toBe("");
    expect((container.querySelector("#profile-edit-phone") as HTMLInputElement)?.value).toBe("9876543210");
  });

  it("premium hierarchy: Level/Streak strip, deduped Invite/Telegram/Rate rows (P0 reconcile + P3)", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null as any);
    await act(async () => {
      root.render(
        <ProfileTab
          user={{
            ...DEFAULT_USER_PROFILE,
            id: "u_student_p0",
            name: "Reconcile Student",
            email: "reconcile@example.com",
            streakDays: 5,
          }}
          isAuthenticated={true}
          progressStore={
            {
              q1: { status: "correct" },
              q2: { status: "wrong" },
            } as any
          }
          settings={baseSettings}
          onUpdateSettings={vi.fn()}
          onResetProgress={vi.fn()}
        />
      );
    });

    const text = container.textContent || "";
    // Level & Streak strip removed; Profile completion remains
    expect(text).not.toContain("Level 1 Aspirant");
    expect(text).not.toContain("Qs to next level");
    expect(text).not.toContain("day streak");
    expect(text).toContain("Profile 3/4 complete");

    // Community deduped (P3): Invite Friends (ShareModal w/ WhatsApp+Telegram
    // channels inside) -> Join Telegram Channel -> Rate the App. No separate
    // duplicate "Share on WhatsApp" / "Share with Friends" rows.
    expect(text).not.toContain("Share on WhatsApp");
    expect(text).not.toContain("Share with Friends");
    const idxInvite = text.indexOf("Invite Friends");
    const idxTelegram = text.indexOf("Join Telegram Channel");
    const idxRate = text.indexOf("Rate the App");
    expect(idxInvite).toBeGreaterThan(-1);
    expect(idxTelegram).toBeGreaterThan(idxInvite);
    expect(idxRate).toBeGreaterThan(idxTelegram);

    // Invite Friends opens ShareModal (WhatsApp/Telegram channel buttons inside)
    const inviteBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Invite Friends")
    ) as HTMLButtonElement;
    expect(inviteBtn).toBeTruthy();
    await act(async () => {
      inviteBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector('[aria-label="Direct share URL"]')).not.toBeNull();

    const telegramBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Join Telegram Channel")
    ) as HTMLButtonElement;
    expect(telegramBtn).toBeTruthy();
    await act(async () => {
      telegramBtn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(openSpy).toHaveBeenCalledWith(
      "https://t.me/disha2020_official",
      "_blank",
      "noopener,noreferrer"
    );
  });
});
