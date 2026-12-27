import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Dedicated Exam Guide News Article Pages & Mid-Article Play Store CTR Card", () => {
  const news = read("src/components/news/NewsPage.tsx");
  const viewer = read("src/components/news/RawHtmlArticleViewer.tsx");
  const playCard = read("src/components/news/ArticlePlayStoreCard.tsx");
  const quickFacts = read("src/components/news/ArticleQuickFacts.tsx");
  const sectionBar = read("src/components/news/ArticleSectionBar.tsx");
  const directory = read("src/components/news/ExamGuideDirectory.tsx");

  it("wires all 4 focused news-only components inside NewsPage and RawHtmlArticleViewer", () => {
    expect(news).toContain("ArticlePlayStoreCard");
    expect(news).toContain("ArticleQuickFacts");
    expect(news).toContain("ArticleSectionBar");
    expect(news).toContain("ExamGuideDirectory");
    expect(viewer).toContain("splitHtmlForMidCard");
    expect(viewer).toContain("midArticleSlot");
  });

  it("hides Play Store CTR card inside native Android app and tracks web clicks with UTM", () => {
    expect(playCard).toContain("isNativePlatform()");
    expect(playCard).toContain("com.rajexam.prep");
    expect(playCard).toContain('data-cta={ctaTag}');
    expect(playCard).toContain("article-mid-playstore");
    expect(playCard).toContain("utm_medium=");
    expect(playCard).toContain("article_playstore_click");
  });

  it("preserves DESIGN.md constraints (no legacy navy/gold, 12px floor, 44px+ touch targets, GPU-only motion)", () => {
    for (const file of [playCard, quickFacts, sectionBar, directory]) {
      for (const legacy of ["#0b2a63", "#102F65", "#102f65", "#c8962e", "#C8962E"]) {
        expect(file).not.toContain(legacy);
      }
      expect(file).not.toMatch(/text-\[(8|9|10|11)px\]/);
    }
    expect(sectionBar).toContain("min-h-[44px]");
    expect(playCard).toContain("min-h-[48px]");
    expect(directory).toContain("staggerItemCapped");
    expect(directory).toContain("layoutId=");
  });

  it("routes SSC, UPSC, CET sub-levels, Police SI, and LDC articles to specific practice hubs", () => {
    for (const href of [
      '"/exam/ssc"',
      '"/exam/upsc"',
      '"/exam/cet/12th"',
      '"/exam/cet/graduate"',
      '"/exam/reet/level-1"',
      '"/exam/reet/level-2"',
      '"/exam/rajasthan-police"',
    ]) {
      expect(news).toContain(href);
    }
  });

  it("uses grapheme-safe SEO title truncation so Devanagari matras are never cut mid-character", () => {
    expect(news).toContain("truncateTitleGraphemeSafe");
    expect(news).toContain("Intl");
    expect(news).not.toContain("rawArticleTitle.slice(0, 46)");
  });

  it("ships all 5 newly added exam guide articles with payloads, covers, and SQL seed", () => {
    const expectedSlugs = [
      "ssc-cgl-chsl-gd-complete-exam-guide-hindi",
      "upsc-prelims-complete-exam-guide-syllabus-pyq-hindi",
      "rajasthan-police-si-complete-exam-guide-hindi",
      "rssb-ldc-complete-exam-guide-syllabus-pyq-hindi",
      "rajasthan-cet-12th-level-complete-exam-guide-hindi",
    ];
    const index = JSON.parse(read("seo/publish/index.json"));
    const indexedSlugs = new Set(index.articles.map((a: { slug: string }) => a.slug));
    const sql = read("supabase/migrations/20261227_exam_guide_5_new_articles.sql");

    for (const slug of expectedSlugs) {
      expect(indexedSlugs.has(slug)).toBe(true);
      expect(directory).toContain(slug);
      expect(sql).toContain(slug);
      const payload = JSON.parse(read(`seo/publish/${slug}.json`));
      const coverRel = String(payload.cover_image_url || "").replace("https://dishapyq.online/", "public/");
      expect(fs.existsSync(path.join(ROOT, coverRel))).toBe(true);
      expect(payload.faqs.length).toBeGreaterThanOrEqual(4);
    }
  });
});
