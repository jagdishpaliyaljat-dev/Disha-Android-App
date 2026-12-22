import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi } from "vitest";
import { getSEOForRoute, HOME_FAQS } from "../src/utils/routeSeoConfig";

const ROOT = path.resolve(__dirname, "..");

describe("AI Search Visibility (GEO) Fixes", () => {
  it("updates llms.txt and llms-full.txt to 100% Free (₹0), disambiguation, live counts, and removes /question/{id}", () => {
    const llms = fs.readFileSync(path.join(ROOT, "public/llms.txt"), "utf8");
    expect(llms).toContain("100% Free (₹0)");
    expect(llms).toContain("not affiliated with Disha Publication");
    expect(llms).toContain("com.rajexam.prep");
    expect(llms).toContain("16,004 bilingual MCQs");
    expect(llms).toContain("6 CET 12th Level official papers (719 questions)");
    expect(llms).not.toMatch(/₹1\b|₹10\b|₹149\b|Disha VIP/);
    expect(llms).not.toContain("/question/");

    const llmsFull = fs.readFileSync(path.join(ROOT, "public/llms-full.txt"), "utf8");
    expect(llmsFull).toContain("100% Free (₹0)");
    expect(llmsFull).toContain("not affiliated with Disha Publication");
    expect(llmsFull).toContain("com.rajexam.prep");
    expect(llmsFull).not.toMatch(/₹1\b|₹10\b|₹149\b|Disha VIP/);
    expect(llmsFull).not.toContain("/question/");
  });

  it("updates index.html, AboutPage.tsx, HOME_FAQS, and compare pages to 100% Free (₹0) + disambiguation", () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(indexHtml).toContain("Disha PYQ App");
    expect(indexHtml).toContain("disambiguatingDescription");
    expect(indexHtml).toContain("not affiliated with Disha Publication");
    expect(indexHtml).not.toMatch(/₹1\b|₹10\b|₹149\b|Disha VIP/);

    const aboutTsx = fs.readFileSync(path.join(ROOT, "src/components/AboutPage.tsx"), "utf8");
    expect(aboutTsx).toContain("100% Free (₹0)");
    expect(aboutTsx).toContain("not affiliated with Disha Publication");
    expect(aboutTsx).toContain("com.rajexam.prep");
    expect(aboutTsx).not.toMatch(/₹1\b|₹10\b|₹149\b|Disha VIP/);

    expect(HOME_FAQS.map((f) => f.answer).join(" ")).not.toMatch(/₹1\b|₹10\b|₹149\b|Disha VIP/);

    for (const cmp of ["public/compare/dishapyq-vs-tayari24.html", "public/compare/dishapyq-vs-testline.html"]) {
      const html = fs.readFileSync(path.join(ROOT, cmp), "utf8");
      expect(html, cmp).toContain("100% Free (₹0)");
      expect(html, cmp).toContain("16,004");
      expect(html, cmp).toContain("6 CET 12th Level papers (719 questions)");
      expect(html, cmp).toContain("<h2>");
      expect(html, cmp).toMatch(/<h2>[^<]+\?<\/h2>/);
      expect(html, cmp).not.toMatch(/₹1\b|₹10\b|₹149\b|Disha VIP/);
    }
  });

  it("includes Play Store + Telegram sameAs and Disha Publication disambiguation in routeSeoConfig", () => {
    for (const tab of ["home", "about"] as const) {
      const seo = getSEOForRoute(tab);
      const org = (seo.jsonLdSchemas || []).find((s: any) => s["@type"] === "EducationalOrganization") as any;
      expect(org, tab).toBeTruthy();
      expect(org.alternateName).toContain("Disha PYQ App");
      expect(org.disambiguatingDescription).toContain("Disha Publication");
      expect(org.sameAs).toEqual(
        expect.arrayContaining([
          "https://play.google.com/store/apps/details?id=com.rajexam.prep",
          "https://t.me/disha2020_official",
        ])
      );
    }

    const emptyHubSeo = getSEOForRoute("pyq_vault", { examSlug: "reet", hasExamPapers: false });
    expect(emptyHubSeo.noindex).toBe(true);
  });

  it("strips emoji headings in /news/* bot HTML, omits boilerplate FAQ on legal pages, and emits disambiguation in og-crawler", async () => {
    const origFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string) => {
      const u = String(url);
      if (u.includes("/rest/v1/news_articles")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              title: "Best App for RPSC PYQs",
              seo_title: "Best App for RPSC PYQs",
              excerpt: "Guide",
              content: "<h2>📊 Comparison Table</h2><h2>🚀 Key Features</h2><p>Content</p>",
              published_at: "2026-12-23T00:00:00Z",
            },
          ],
        } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => [] } as unknown as Response;
    });

    try {
      const ogHandler = (await import("../api/og-crawler.js")).default;
      const runRoute = async (query: Record<string, string>) => {
        let statusCode = 200;
        let body = "";
        const res = {
          setHeader: () => {},
          status: (c: number) => {
            statusCode = c;
            return { send: (html: string) => { body = html; } };
          },
        };
        await ogHandler({ query } as any, res);
        return { statusCode, body };
      };

      const homeOut = await runRoute({ route: "/" });
      expect(homeOut.statusCode).toBe(200);
      expect(homeOut.body).toContain("100% Free (₹0)");
      expect(homeOut.body).toContain("com.rajexam.prep");
      expect(homeOut.body).not.toMatch(/₹1\b|₹10\b|₹149\b|Disha VIP/);

      const privacyOut = await runRoute({ route: "/privacy-policy" });
      expect(privacyOut.statusCode).toBe(200);
      expect(privacyOut.body).not.toContain("Frequently Asked Questions");

      const newsOut = await runRoute({ slug: "best-app-for-rpsc-rssb-previous-year-question-papers" });
      expect(newsOut.statusCode).toBe(200);
      expect(newsOut.body).toContain("<h2>Comparison Table</h2>");
      expect(newsOut.body).toContain("<h2>Key Features</h2>");
      expect(newsOut.body).not.toContain("📊");
      expect(newsOut.body).not.toContain("🚀");
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
