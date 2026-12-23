// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock supabase before importing services under test
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock("../src/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  isRealUserId: (id?: string) => Boolean(id && id !== "guest" && !id.startsWith("guest-")),
  supabase: {
    from: (...args: any[]) => mockFrom(...args),
    rpc: (...args: any[]) => mockRpc(...args),
    channel: () => ({
      on: function () { return this; },
      subscribe: function () { return this; },
    }),
    removeChannel: () => Promise.resolve(),
  },
}));

describe("Supabase egress reduction fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
  });

  it("fetchPYQPapers requests metadata-only columns (excludes questions blob) and caches via TTL", async () => {
    const selectSpy = vi.fn().mockReturnValue({
      order: vi.fn().mockResolvedValue({
        data: [
          {
            id: "pyq-1",
            title: "CET 2026",
            exam_board: "RSMSSB",
            paper_year: "2026",
            question_count: 150,
            is_published: true,
          },
        ],
        error: null,
      }),
    });
    mockFrom.mockReturnValue({ select: selectSpy });

    const { fetchPYQPapers } = await import("../src/utils/pyqStorage");
    const first = await fetchPYQPapers({ force: true });
    expect(first).toHaveLength(1);
    expect(selectSpy).toHaveBeenCalledTimes(1);
    const cols = String(selectSpy.mock.calls[0][0]);
    expect(cols).not.toBe("*");
    expect(cols.split(",")).not.toContain("questions");

    // Second call within TTL must hit local cache, not Supabase
    const second = await fetchPYQPapers();
    expect(second).toHaveLength(1);
    expect(selectSpy).toHaveBeenCalledTimes(1);
  });

  it("fetchActiveBanners uses explicit column projection and caches via TTL", async () => {
    const selectSpy = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        order: vi.fn().mockResolvedValue({
          data: [
            {
              id: "b-1",
              title: "Promo",
              subtitle: "Sub",
              badge: "NEW",
              color: "from-a to-b",
              icon_name: "Image",
              action_label: "Go",
              action_tab: "home",
              image_url: "https://cdn.example.com/banner.webp",
              is_active: true,
              display_order: 1,
            },
          ],
          error: null,
        }),
      }),
    });
    mockFrom.mockReturnValue({ select: selectSpy });

    const { fetchActiveBanners } = await import("../src/utils/bannerStorage");
    await fetchActiveBanners({ force: true });
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(String(selectSpy.mock.calls[0][0])).not.toBe("*");

    // Second call within TTL hits local cache
    await fetchActiveBanners();
    expect(selectSpy).toHaveBeenCalledTimes(1);
  });

  it("fetchActiveBroadcasts uses explicit column projection and caches via TTL", async () => {
    const selectSpy = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        gte: vi.fn().mockReturnValue({
          order: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue({
              data: [
                {
                  id: "n-1",
                  title: "Notice",
                  hindi_title: "सूचना",
                  message: "Hello",
                  hindi_message: "नमस्ते",
                  created_at: new Date().toISOString(),
                  is_active: true,
                },
              ],
              error: null,
            }),
          }),
        }),
      }),
    });
    mockFrom.mockReturnValue({ select: selectSpy });

    const { fetchActiveBroadcasts } = await import("../src/utils/broadcastNotificationService");
    await fetchActiveBroadcasts({ force: true });
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(String(selectSpy.mock.calls[0][0])).not.toBe("*");

    await fetchActiveBroadcasts();
    expect(selectSpy).toHaveBeenCalledTimes(1);
  });

  it("fetchAllServerQuestions supports incremental delta sync with gt(updated_at, sinceIso)", async () => {
    const gtSpy = vi.fn();
    const builder: any = {
      select: () => builder,
      gt: (...args: any[]) => {
        gtSpy(...args);
        return builder;
      },
      order: () => builder,
      range: async () => ({
        data: [{ id: "q-delta-1", question: "Q1", updated_at: "2026-12-23T12:00:00Z" }],
        error: null,
      }),
    };
    mockFrom.mockReturnValue(builder);

    const { fetchAllServerQuestions } = await import("../src/utils/supabaseSyncService");
    const rows = await fetchAllServerQuestions({ sinceIso: "2026-12-23T10:00:00Z" });
    expect(rows).toHaveLength(1);
    expect(gtSpy).toHaveBeenCalledWith("updated_at", "2026-12-23T10:00:00Z");
  });

  it("LeaderboardManagerService persists 403 RLS denial for 24h in localStorage", async () => {
    const upsertSpy = vi.fn().mockResolvedValue({
      error: { code: "42501", message: "new row violates row-level security policy" },
    });
    mockFrom.mockReturnValue({ upsert: upsertSpy });

    const { LeaderboardManagerService } = await import("../src/utils/leaderboardManagerService");
    // Reset static in-memory latch for clean test isolation
    (LeaderboardManagerService as any).weeklyWriteDenied = false;

    const entry = {
      userId: "user-abc-123",
      userName: "Test",
      weekId: "2026-12-21",
      totalAttempted: 10,
      totalCorrect: 8,
      averageAccuracy: 80,
      totalPoints: 80,
      streakDays: 2,
    };

    const first = await LeaderboardManagerService.upsertOwnWeeklyEntry(entry);
    expect(first).toBe(false);
    expect(upsertSpy).toHaveBeenCalledTimes(1);

    // Simulate page reload by clearing in-memory latch only (keep localStorage)
    (LeaderboardManagerService as any).weeklyWriteDenied = false;
    const second = await LeaderboardManagerService.upsertOwnWeeklyEntry(entry);
    expect(second).toBe(false);
    expect(upsertSpy).toHaveBeenCalledTimes(1);
  });

  it("R2 config and PYQ index loaders append ?v=<hash> from manifest and cache in memory", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes("/manifest.json")) {
        return new Response(
          JSON.stringify({
            version: 1,
            generatedAt: "2026-12-23T20:00:00Z",
            totalQuestions: 10,
            curriculumHash: "curr123",
            configHash: "cfg456",
            pyqIndexHash: "pyq789",
            topicHashes: {},
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/config.json")) {
        return new Response(
          JSON.stringify({ appSettings: { admob_config: { value: { enabled: false } } }, banners: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/pyq_index.json")) {
        return new Response(
          JSON.stringify({ count: 1, papers: [{ id: "pyq-r2-1", title: "CET", is_published: true }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    try {
      const { fetchR2ConfigBundle, fetchR2PyqIndex, clearR2CurriculumCache } = await import(
        "../src/utils/r2CurriculumLoader"
      );
      clearR2CurriculumCache();

      const cfg1 = await fetchR2ConfigBundle();
      const cfg2 = await fetchR2ConfigBundle();
      expect(cfg1?.appSettings?.admob_config?.value?.enabled).toBe(false);
      expect(cfg2).toEqual(cfg1);

      const pyq1 = await fetchR2PyqIndex();
      const pyq2 = await fetchR2PyqIndex();
      expect(pyq1?.papers).toHaveLength(1);
      expect(pyq2).toEqual(pyq1);

      const urls = fetchSpy.mock.calls.map((c) => String(c[0]));
      expect(urls).toContain("https://cdn.dishapyq.online/config.json?v=cfg456");
      expect(urls).toContain("https://cdn.dishapyq.online/pyq_index.json?v=pyq789");
      // Manifest fetched once + config once + pyq_index once = 3 total
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("buildCompactUserProgressSummary strictly stays under 3,500 bytes even with huge local history", async () => {
    const { buildCompactUserProgressSummary } = await import("../src/services/sync/userProgressService");
    const bigTopics: Record<string, [number, number]> = {};
    for (let i = 0; i < 200; i++) {
      bigTopics[`custom-topic-very-long-id-${i}`] = [500 - i, 400 - i];
    }
    const bigBookmarks = Array.from({ length: 500 }, (_, i) => `usr-q-custom-topic-very-long-id-${i}-bookmark`);
    const bigWrong = Array.from({ length: 500 }, (_, i) => `usr-q-custom-topic-very-long-id-${i}-wrong`);

    const summary = buildCompactUserProgressSummary({
      xp: 99999,
      streakDays: 42,
      lastActiveDay: "2026-12-23",
      attempted: 5000,
      correct: 4100,
      timeSpentSec: 120000,
      topicStats: bigTopics,
      bookmarks: bigBookmarks,
      wrongIds: bigWrong,
    });

    const bytes = new TextEncoder().encode(JSON.stringify(summary)).byteLength;
    expect(bytes).toBeLessThanOrEqual(3500);
    expect(summary.tot).toEqual([5000, 4100, 120000]);
    expect(summary.v).toBe(1);
    expect(Object.keys(summary.ts).length).toBeLessThanOrEqual(60);
    expect(summary.bm.length).toBeLessThanOrEqual(80);
    expect(summary.wr.length).toBeLessThanOrEqual(100);
  });
});
