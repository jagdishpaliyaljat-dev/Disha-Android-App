// @vitest-environment jsdom
// Regression (E2E audit P1-12): account deletion must NOT wipe local data or
// show "Account & data purged" when the server-side delete-account call
// fails. Previously the invoke result was ignored (catch{}), local storage
// was cleared anyway, and a fake success was announced.
import React, { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ProfileTab } from "../src/components/ProfileTab";
import { DEFAULT_USER_PROFILE } from "../src/utils/userProfileStorage";
import type { AppSettings } from "../src/types";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const state = vi.hoisted(() => ({
  token: "tok-real" as string | null,
  invokeError: null as any,
  invokeData: null as any,
  invokeCalls: 0,
}));

vi.mock("../src/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: state.token ? { access_token: state.token } : null } }),
      updateUser: async () => ({ data: {}, error: null }),
    },
    functions: {
      invoke: async () => {
        state.invokeCalls += 1;
        return { data: state.invokeData, error: state.invokeError };
      },
    },
  },
  isSupabaseConfigured: () => true,
}));

vi.mock("../src/utils/audioFeedback", () => ({
  triggerHaptic: vi.fn(),
  playClickSound: vi.fn(),
}));

vi.mock("../src/utils/indexedDbCache", () => ({
  clearIndexedDB: vi.fn().mockResolvedValue(undefined),
}));

const baseSettings = {
  darkMode: false, amoledBlack: false, eyeComfort: false, fontSize: "medium",
  language: "hi", dailyGoal: 40, soundEffects: true, hapticFeedback: true,
} as AppSettings;

describe("ProfileTab account deletion (P1-12 regression)", () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;
  let onLogout: ReturnType<typeof vi.fn>;

  const findButton = (text: string) =>
    Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(text));

  const openDeleteModalAndConfirm = async () => {
    // Delete controls live inside the collapsed "Reset & Delete Account" danger zone.
    const expander = findButton("Reset & Delete Account");
    expect(expander, "danger-zone expander").toBeTruthy();
    await act(async () => { expander!.click(); });

    const opener = findButton("Permanently Delete Account");
    expect(opener, "delete opener").toBeTruthy();
    await act(async () => { opener!.click(); });

    const input = container.querySelector<HTMLInputElement>("#profile-delete-confirm");
    expect(input, "confirm input").toBeTruthy();
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setter.call(input, "DELETE");
      input!.dispatchEvent(new Event("input", { bubbles: true }));
    });

    // Exact match: the opener button text ("Permanently Delete Account")
    // also contains this phrase and comes first in the DOM.
    const confirmBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Permanently Delete"
    );
    expect(confirmBtn, "confirm button").toBeTruthy();
    expect((confirmBtn as HTMLButtonElement).disabled).toBe(false);
    await act(async () => { confirmBtn!.click(); });
    // Handler is async (dynamic import + invoke); flush microtasks/timers.
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  };

  beforeEach(() => {
    state.token = "tok-real";
    state.invokeError = null;
    state.invokeData = { success: true };
    state.invokeCalls = 0;
    localStorage.setItem("sentinel_keep_me", "1");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    onLogout = vi.fn();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  });

  const renderProfile = async (userOverrides: any = {}, isAuthenticated = true) => {
    await act(async () => {
      root.render(
        <ProfileTab
          user={{ ...DEFAULT_USER_PROFILE, id: "u_real_1", email: "real@example.com", ...userOverrides }}
          isAuthenticated={isAuthenticated}
          progressStore={{}}
          settings={baseSettings}
          onUpdateSettings={vi.fn()}
          onResetProgress={vi.fn()}
          onLogout={onLogout}
        />
      );
    });
  };

  it("aborts WITHOUT wiping local data when delete-account returns an error", async () => {
    state.invokeError = { message: "edge function exploded" };
    await renderProfile();
    await openDeleteModalAndConfirm();

    expect(state.invokeCalls).toBe(1);
    expect(onLogout).not.toHaveBeenCalled();
    expect(localStorage.getItem("sentinel_keep_me")).toBe("1");
    // No fake success announcement.
    expect(container.textContent).not.toContain("Account & data purged");
  });

  it("aborts when there is a real account but no session token (expired session)", async () => {
    state.token = null;
    await renderProfile();
    await openDeleteModalAndConfirm();

    expect(state.invokeCalls).toBe(0);
    expect(onLogout).not.toHaveBeenCalled();
    expect(localStorage.getItem("sentinel_keep_me")).toBe("1");
    expect(container.textContent).not.toContain("Account & data purged");
  });
});
