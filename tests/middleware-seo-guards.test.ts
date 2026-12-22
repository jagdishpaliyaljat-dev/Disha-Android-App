import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { adaptVercelHandler } from "../functions/_shared/vercel-adapter.js";
import ogHandler from "../api/og-crawler.js";
import questionHandler from "../api/question-seo.js";
import sitemapHandler from "../api/sitemap.js";
import { resolvePathToNavigationState } from "../src/utils/routeNavigation";
import { getSEOForRoute } from "../src/utils/routeSeoConfig";

vi.mock("../functions/api/og-crawler.js", () => ({
  onRequest: adaptVercelHandler(ogHandler),
}));
vi.mock("../functions/api/question-seo.js", () => ({
  onRequest: adaptVercelHandler(questionHandler),
}));
vi.mock("../functions/api/sitemap.js", () => ({
  onRequest: adaptVercelHandler(sitemapHandler),
}));

const ROOT = path.resolve(__dirname, "..");
const REAL_INDEX_HTML = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const REAL_404_HTML = fs.readFileSync(path.join(ROOT, "public/404.html"), "utf8");

function makeContext(urlStr: string, opts: { ua?: string; method?: string } = {}) {
  const headers = new Headers();
  if (opts.ua) headers.set("User-Agent", opts.ua);
  const request = new Request(urlStr, {
    method: opts.method || "GET",
    headers,
  });

  const env = {
    ASSETS: {
      async fetch(assetUrlStr: string) {
        const u = new URL(assetUrlStr);
        if (u.pathname === "/404.html") {
          return new Response(REAL_404_HTML, {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }
        return new Response(REAL_INDEX_HTML, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      },
    },
  };

  return {
    request,
    env,
    params: {},
    waitUntil: () => {},
    passThroughOnException: () => {},
    async next() {
      return new Response(REAL_INDEX_HTML, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  };
}

describe("Cloudflare _middleware SEO guards", () => {
  let onRequest: (ctx: any) => Promise<Response>;

  beforeEach(async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      const u = String(url);
      if (u.includes("/rest/v1/subjects")) {
        return {
          ok: true,
          status: 200,
          json: async () => [{ name: "Rajasthan History" }],
        };
      }
      if (u.includes("/rest/v1/pyq_papers") && u.includes("id=eq.published-paper-1")) {
        return {
          ok: true,
          status: 200,
          json: async () => [{ id: "published-paper-1", title: "RAS Prelims 2023" }],
        };
      }
      return { ok: true, status: 200, json: async () => [] };
    });

    ({ onRequest } = await import("../functions/_middleware.js"));
  });

  it("returns HTTP 404 for invalid dynamic routes on browser/curl UAs (no soft-404)", async () => {
    const invalidPaths = [
      "/exam/no-such-exam-xyz",
      "/topics/no-such-topic-xyz",
      "/news/no-such-news-xyz",
      "/pyq-vault/no-such-xyz",
      "/news/a/b",
      "/topics/a/b",
      "/pyq-vault/a/b",
      "/exam/a/b",
    ];
    for (const p of invalidPaths) {
      const res = await onRequest(
        makeContext(`https://dishapyq.online${p}`, { ua: "curl/8.5.0" })
      );
      expect(res.status, p).toBe(404);
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    }
  });

  it("returns HTTP 404 for invalid dynamic routes on bot UAs including /pyq-vault/*", async () => {
    for (const p of [
      "/exam/no-such-exam-xyz",
      "/topics/no-such-topic-xyz",
      "/news/no-such-news-xyz",
      "/pyq-vault/no-such-xyz",
    ]) {
      const res = await onRequest(
        makeContext(`https://dishapyq.online${p}`, { ua: "Googlebot/2.1" })
      );
      expect(res.status, p).toBe(404);
    }
  });

  it("serves HTTP 200 with route-matching canonical on browser UA (never hardcoded '/')", async () => {
    const validPaths = [
      "/exam/cet",
      "/topics/rajasthan-history",
      "/news/about-disha-20-20",
      "/pyq-vault",
      "/pricing",
      "/pyq-vault/published-paper-1",
    ];
    for (const p of validPaths) {
      const res = await onRequest(
        makeContext(`https://dishapyq.online${p}`, { ua: "Mozilla/5.0" })
      );
      expect(res.status, p).toBe(200);
      const html = await res.text();
      expect(html, p).toContain(`<link rel="canonical" href="https://dishapyq.online${p}" />`);
      expect(html, p).not.toContain('<link rel="canonical" href="https://dishapyq.online/" />');
    }
  });

  it("adds X-Robots-Tag: noindex on query-parameterized URLs for GET and HEAD", async () => {
    for (const method of ["GET", "HEAD"]) {
      const res = await onRequest(
        makeContext("https://dishapyq.online/pyq-vault?session=1", {
          ua: "curl/8.5.0",
          method,
        })
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    }

    const rootQueryRes = await onRequest(
      makeContext("https://dishapyq.online/?q=ras", { ua: "curl/8.5.0", method: "HEAD" })
    );
    expect(rootQueryRes.headers.get("x-robots-tag")).toContain("noindex");

    const botQueryRes = await onRequest(
      makeContext("https://dishapyq.online/pyq-vault?session=1", {
        ua: "Googlebot/2.1",
        method: "HEAD",
      })
    );
    expect(botQueryRes.headers.get("x-robots-tag")).toContain("noindex");

    const cleanRes = await onRequest(
      makeContext("https://dishapyq.online/pyq-vault", { ua: "curl/8.5.0", method: "HEAD" })
    );
    expect(cleanRes.headers.get("x-robots-tag")).toBeNull();
  });

  it("renders /pricing as plain text with ₹ prices for AI search bots", async () => {
    for (const ua of ["GPTBot", "OAI-SearchBot", "PerplexityBot", "ClaudeBot"]) {
      const res = await onRequest(
        makeContext("https://dishapyq.online/pricing", { ua })
      );
      expect(res.status, ua).toBe(200);
      const html = await res.text();
      expect(html, ua).toContain('<link rel="canonical" href="https://dishapyq.online/pricing" />');
      const prices = Array.from(new Set(html.match(/₹[0-9][0-9,.]*/g) || []));
      expect(prices, ua).toEqual(expect.arrayContaining(["₹0", "₹1", "₹10", "₹29", "₹59", "₹149", "₹249"]));
    }
  });

  it("resolves /pricing in client-side router and SEO metadata config", () => {
    const nav = resolvePathToNavigationState("/pricing", new URLSearchParams());
    expect(nav.tab).toBe("pricing");
    expect(nav.isNotFound).toBe(false);

    const seo = getSEOForRoute("pricing");
    expect(seo.canonicalUrl).toBe("https://dishapyq.online/pricing");
    expect(seo.noindex).toBeFalsy();
  });
});
