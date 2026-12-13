// Regression (E2E audit P2): sitemapGenerator's core priorities had drifted
// from api/sitemap.js (the live dynamic sitemap), and
// updateSitemapFileOnServer POSTed to a non-existent /api/sitemap/generate
// endpoint (always failing silently through the SPA catch-all).
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  getCoreStaticEntries,
  buildSitemapXml,
  updateSitemapFileOnServer,
} from "../src/utils/sitemapGenerator";

function apiPriorities(): Map<string, string> {
  const src = readFileSync(join(process.cwd(), "api/sitemap.js"), "utf8");
  const map = new Map<string, string>();
  for (const m of src.matchAll(/path:\s*"([^"]+)"[^}]*priority:\s*"([\d.]+)"/g)) {
    map.set(m[1], m[2]);
  }
  return map;
}

describe("sitemap generator <-> api/sitemap.js sync (P2 regression)", () => {
  it("core priorities match the live dynamic sitemap", () => {
    const api = apiPriorities();
    const gen = new Map(
      getCoreStaticEntries().map((e) => [new URL(e.loc).pathname, e.priority])
    );
    expect(api.size).toBeGreaterThan(20);
    for (const [path, apiPri] of api) {
      expect(gen.has(path), `generator missing ${path}`).toBe(true);
      expect(Number(gen.get(path)), `priority drift on ${path}`).toBeCloseTo(Number(apiPri), 2);
    }
  });

  it("buildSitemapXml preserves 0.85 priorities (no toFixed(1) rounding)", () => {
    const xml = buildSitemapXml(getCoreStaticEntries());
    expect(xml).toContain("<priority>0.85</priority>");
    expect(xml).toContain("<priority>1.0</priority>");
  });

  it("updateSitemapFileOnServer regenerates locally without calling the dead endpoint", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch" as any).mockRejectedValue(new Error("network should not be used"));
    try {
      const res = await updateSitemapFileOnServer();
      expect(res.success).toBe(true);
      expect(res.xml).toContain("<urlset");
      const calledUrls = fetchSpy.mock.calls.map((c) => String(c[0]));
      expect(calledUrls.some((u) => u.includes("/api/sitemap/generate"))).toBe(false);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
