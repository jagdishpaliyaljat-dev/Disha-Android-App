import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Article open premium redesign", () => {
  const news = read("src/components/news/NewsPage.tsx");
  const viewer = read("src/components/news/RawHtmlArticleViewer.tsx");
  const table = read("src/components/news/ArticleTable.tsx");

  it("routes every practice CTA to an exam-specific destination", () => {
    expect(news).toContain("getExamPracticeTarget");
    for (const href of ["/exam/ras", "/exam/reet", "/exam/cet", "/exam/patwar", "/exam/high-court-ldc", "/pyq-vault"]) {
      expect(news).toContain(`"${href}"`);
    }
  });

  it("labels every conversion placement for measurement", () => {
    for (const cta of [
      "article-top-practice",
      "article-sticky-practice",
      "article-sidebar-practice",
      "article-share-whatsapp",
    ]) {
      expect(news).toContain(`data-cta="${cta}"`);
    }
    expect(news).toContain('data-cta={isEnd ? "article-end-practice" : "article-inline-practice"}');
    expect(news).toContain('"article-hub-pyq"');
    expect(news).toContain('"article-hub-live-test"');
  });

  it("shows a dismissible mobile sticky bar that hides at the final CTA", () => {
    expect(news).toContain("stickyBarDismissed");
    expect(news).toContain("article-sticky-practice");
    expect(news).toContain('getElementById("article-end-cta")');
    expect(news).toContain("IntersectionObserver");
    expect(news).toContain("Dismiss practice bar");
  });

  it("keeps all reader controls at 44px and drops the dead gradient hero", () => {
    expect(news).not.toContain("min-h-[38px]");
    // Font-size controls now live in the Aa popover: 44px targets, slim 52px header.
    expect(news).toContain('aria-label="Text size options"');
    expect(news).toContain("min-h-[44px] flex-1");
    expect(news).toContain("h-[52px]");
    expect(news).not.toContain("renderRajasthanHero");
  });

  it("Pass-2: transform progress, latched sticky bar, editorial display font", () => {
    expect(news).toContain("scaleX: progressSpring");
    expect(news).toContain("entry.boundingClientRect.top < 0");
    expect(news).toContain("endCtaLatchedRef");
    expect(news).toContain("ARTICLE_DISPLAY_FONT");
    expect(news).toContain("Fraunces");
    expect(news).toContain("Noto Serif Devanagari");
    expect(viewer).toContain(".seo-figure");
    expect(viewer).toContain("hr.seo-divider");
  });

  it("connects the reader font scale and practice continuation into the HTML viewer", () => {
    expect(news).toContain("fontScale={fontScale}");
    expect(news).toContain("onPracticeClick={handleInternalLinkClick}");
    expect(viewer).toContain("onPracticeClick");
    expect(viewer).toContain("rx-quiz-practice-link");
    expect(viewer).toContain("article-inline-mcq-practice");
  });

  it("keeps the legacy navy/gold editorial palette out of article chrome and tables", () => {
    for (const legacy of ["#0b2a63", "#102F65", "#102f65", "#c8962e", "#C8962E"]) {
      expect(viewer).not.toContain(legacy);
      expect(table).not.toContain(legacy);
    }
    expect(table).toContain("bg-disha-purple-deep");
  });
});
