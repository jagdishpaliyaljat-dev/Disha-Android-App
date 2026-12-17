import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockOrder, mockSelectList, mockUpdateSelect, mockUpdateEq, mockUpdate, mockFrom } = vi.hoisted(() => {
  const mockOrder = vi.fn();
  const mockSelectList = vi.fn(() => ({ order: mockOrder }));
  const mockUpdateSelect = vi.fn();
  const mockUpdateEq = vi.fn(() => ({ select: mockUpdateSelect }));
  const mockUpdate = vi.fn(() => ({ eq: mockUpdateEq }));
  const mockFrom = vi.fn(() => ({
    select: mockSelectList,
    update: mockUpdate,
  }));
  return { mockOrder, mockSelectList, mockUpdateSelect, mockUpdateEq, mockUpdate, mockFrom };
});

vi.mock("../../lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  supabase: {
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

import { bulkRefreshArticlesPublishDate } from "../articleStorage";

describe("bulkRefreshArticlesPublishDate", () => {
  beforeEach(() => {
    mockFrom.mockClear();
    mockSelectList.mockClear();
    mockOrder.mockReset();
    mockUpdate.mockClear();
    mockUpdateEq.mockClear();
    mockUpdateSelect.mockReset();

    mockOrder.mockResolvedValue({
      data: [
        { id: "a1", slug: "s1", title: "Art 1", status: "published", published_at: "2026-01-01T00:00:00Z" },
        { id: "a2", slug: "s2", title: "Art 2", status: "draft", published_at: null },
      ],
      error: null,
    });
    mockUpdateSelect.mockResolvedValue({ data: [{ id: "a1" }], error: null });
  });

  it("updates published_at and updated_at in Supabase for published articles", async () => {
    const res = await bulkRefreshArticlesPublishDate();

    expect(res.success).toBe(true);
    expect(res.count).toBe(1);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    const payload = mockUpdate.mock.calls[0][0];
    expect(typeof payload.published_at).toBe("string");
    expect(typeof payload.updated_at).toBe("string");
    expect(payload.published_at).toBe(payload.updated_at);
    expect(mockUpdateEq).toHaveBeenCalledWith("status", "published");
    expect(mockUpdateSelect).toHaveBeenCalledWith("id");
  });

  it("throws when Supabase update returns an error", async () => {
    mockUpdateSelect.mockResolvedValue({
      data: null,
      error: { message: "permission denied for table news_articles" },
    });

    await expect(bulkRefreshArticlesPublishDate()).rejects.toThrow(
      "permission denied for table news_articles"
    );
  });

  it("throws when Supabase updates 0 rows despite published articles existing", async () => {
    mockUpdateSelect.mockResolvedValue({ data: [], error: null });

    await expect(bulkRefreshArticlesPublishDate()).rejects.toThrow(
      "No published articles were updated in cloud"
    );
  });
});
