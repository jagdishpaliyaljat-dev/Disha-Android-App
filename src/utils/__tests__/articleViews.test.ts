import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockUpsert, mockFrom } = vi.hoisted(() => {
  const mockRpc = vi.fn();
  const mockUpsert = vi.fn();
  const mockFrom = vi.fn(() => ({
    upsert: mockUpsert,
  }));
  return { mockRpc, mockUpsert, mockFrom };
});

vi.mock("../../lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    rpc: mockRpc,
    from: mockFrom,
  },
}));

vi.mock("../userProfileStorage", () => ({
  isUserAdmin: () => true,
  loadUserProfile: () => ({ role: "admin" }),
}));

vi.mock("../sitemapGenerator", () => ({
  updateSitemapFileOnServer: vi.fn().mockResolvedValue(undefined),
}));

import { incrementArticleViews, saveArticleAdmin } from "../articleStorage";

describe("articleStorage view tracking", () => {
  beforeEach(() => {
    mockRpc.mockReset();
    mockUpsert.mockReset();
    mockFrom.mockClear();
    mockRpc.mockResolvedValue({ data: 5, error: null });
    mockUpsert.mockResolvedValue({ error: null });
  });

  it("increments article views via RPC once per session for a valid slug", async () => {
    const first = await incrementArticleViews("rajasthan-cet-2026-guide");
    expect(first).toBe(5);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("increment_article_views", {
      p_slug: "rajasthan-cet-2026-guide",
    });

    // Second call for the same slug in the same session must be deduplicated
    const second = await incrementArticleViews("rajasthan-cet-2026-guide");
    expect(second).toBeNull();
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it("ignores empty or invalid slugs", async () => {
    expect(await incrementArticleViews("")).toBeNull();
    expect(await incrementArticleViews("   ")).toBeNull();
    expect(await incrementArticleViews("///")).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("omits views from Supabase upsert payload in saveArticleAdmin so live views are not overwritten", async () => {
    await saveArticleAdmin({
      id: "art-1",
      slug: "test-article-views",
      title: "Test Article",
      content: "<p>Hello</p>",
      category: "Exam Alerts",
      status: "published",
      views: 0,
    });

    expect(mockFrom).toHaveBeenCalledWith("news_articles");
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const payload = mockUpsert.mock.calls[0][0];
    expect(payload).not.toHaveProperty("views");
  });
});
