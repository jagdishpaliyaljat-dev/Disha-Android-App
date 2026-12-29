// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";

const channelMock = vi.fn(() => {
  const ch: any = {
    on: vi.fn(() => ch),
    subscribe: vi.fn(() => ch),
    track: vi.fn(async () => {}),
    untrack: vi.fn(async () => {}),
    state: "joined",
  };
  return ch;
});

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    channel: channelMock,
    removeChannel: vi.fn(async () => {}),
    from: vi.fn(),
  },
}));

vi.mock("../src/utils/userProfileStorage", () => ({
  loadUserProfile: () => ({ id: "student-123", role: "student" }),
  isUserAdmin: () => false,
}));

describe("Zero-Realtime for normal students (200-socket Free-tier cap)", () => {
  beforeEach(() => {
    channelMock.mockClear();
  });

  it("initStudentPresence opens 0 Realtime channels for non-admin students", async () => {
    const { initStudentPresence } = await import("../src/utils/presenceService");
    const cleanup = initStudentPresence({ page: "home", isLoggedIn: true });
    expect(channelMock).not.toHaveBeenCalled();
    expect(typeof cleanup).toBe("function");
    cleanup();
  });

  it("subscribeToUserDirectNotifications opens 0 Realtime channels by default", async () => {
    const { subscribeToUserDirectNotifications } = await import(
      "../src/utils/directNotificationService"
    );
    const cleanup = subscribeToUserDirectNotifications("student-123", () => {});
    expect(channelMock).not.toHaveBeenCalled();
    cleanup();
  });

  it("subscribeToUserDirectNotifications opens a channel only when enableRealtime=true", async () => {
    const { subscribeToUserDirectNotifications } = await import(
      "../src/utils/directNotificationService"
    );
    const cleanup = subscribeToUserDirectNotifications("student-123", () => {}, {
      enableRealtime: true,
    });
    expect(channelMock).toHaveBeenCalledTimes(1);
    cleanup();
  });
});
