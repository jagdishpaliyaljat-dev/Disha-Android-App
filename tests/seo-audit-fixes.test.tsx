// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import { getSEOForRoute, isLegalInfoTab, isPublicWebSEOTab } from "../src/utils/routeSeoConfig";
import { updateSEOHead, getCanonicalOrigin, buildQuizSchema, buildFAQSchema } from "../src/utils/seoHelper";
import { getCoreStaticEntries } from "../src/utils/sitemapGenerator";
import { resolvePathToNavigationState } from "../src/utils/routeNavigation";

const ROOT = path.resolve(import.meta.dirname, "..");

describe("Website & Web App SEO Audit Fixes", () => {
  beforeEach(() => {
    document.head.innerHTML = "";
    document.title = "";
    document.documentElement.setAttribute("lang", "en");
  });

  describe("Static index.html, robots.txt, sitemap.xml & og-preview.png", () => {
    it("unifies canonical, OG, Twitter, and JSON-LD URLs to https://dishapyq.online without vercel.app leaks", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      expect(html).not.toContain("disha-2020.vercel.app");
      expect(html).toContain('<link rel="canonical" href="https://dishapyq.online/"');
      expect(html).toContain('property="og:url" content="https://dishapyq.online/"');
      expect(html).toContain('property="og:image" content="https://dishapyq.online/og-preview.png"');
      expect(html).toContain('property="og:image:width" content="1200"');
      expect(html).toContain('property="og:image:height" content="630"');
      expect(html).toContain('https://dishapyq.online/pwa-512x512.png');
      expect(html).toContain('https://t.me/disha2020_official');
      expect(html).not.toContain('<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>');
    });

    it("configures <html lang='hi'> and provides crawler-friendly pre-rendered fallback skeleton inside #root", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      expect(html).toContain('<html lang="hi" xml:lang="hi">');
      expect(html).toContain('id="crawler-fallback-shell"');
      expect(html).toContain('href="/topics"');
      expect(html).toContain('href="/pyq-vault"');
      expect(html).toContain('href="/live-tests"');
      expect(html).toContain('href="/test-series"');
      expect(html).toContain('href="/news"');
    });

    it("includes official WebSite Schema with SearchAction and preconnects to Supabase", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      expect(html).toContain('"@type": "WebSite"');
      expect(html).toContain('"@type": "SearchAction"');
      expect(html).toContain('https://dishapyq.online/?q={search_term_string}');
      expect(html).toContain('<link rel="preconnect" href="https://eaidivceejkdqsshlraj.supabase.co" crossorigin />');
    });

    it("provides a real 1200x630 public/og-preview.png asset", () => {
      const ogPath = path.join(ROOT, "public/og-preview.png");
      expect(fs.existsSync(ogPath)).toBe(true);
      const stat = fs.statSync(ogPath);
      expect(stat.size).toBeGreaterThan(10_000);
    });

    it("configures robots.txt to block private routes and expose canonical sitemap", () => {
      const robots = fs.readFileSync(path.join(ROOT, "public/robots.txt"), "utf8");
      expect(robots).toContain("Disallow: /admin");
      expect(robots).toContain("Disallow: /profile");
      expect(robots).toContain("Disallow: /wrong");
      expect(robots).toContain("Disallow: /analytics");
      expect(robots).toContain("Sitemap: https://dishapyq.online/sitemap.xml");
    });

    it("uses canonical kebab-case URLs in public/sitemap.xml and sitemapGenerator", () => {
      const xml = fs.readFileSync(path.join(ROOT, "public/sitemap.xml"), "utf8");
      expect(xml).toContain("https://dishapyq.online/pyq-vault");
      expect(xml).toContain("https://dishapyq.online/live-tests");
      expect(xml).toContain("https://dishapyq.online/test-series");
      expect(xml).not.toContain("pyq_vault");
      expect(xml).not.toContain("live_tests");

      const coreLocs = getCoreStaticEntries().map((e) => e.loc);
      expect(coreLocs).toContain("https://dishapyq.online/pyq-vault");
      expect(coreLocs).toContain("https://dishapyq.online/live-tests");
      expect(coreLocs).not.toContain("https://dishapyq.online/pyq_vault");
    });
  });

  describe("Social Bot Crawler Pre-rendering & vercel.json", () => {
    it("configures vercel.json rewrite for social scrapers pointing to api/og-crawler", () => {
      const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
      expect(vercel.rewrites).toBeDefined();
      const crawlerRewrite = vercel.rewrites.find(
        (r: any) => r.source === "/news/:slug" && r.destination === "/api/og-crawler?slug=:slug"
      );
      expect(crawlerRewrite).toBeDefined();
      expect(crawlerRewrite.has[0].value).toContain("facebookexternalhit|WhatsApp|TelegramBot|Twitterbot");
    });

    it("creates api/og-crawler.js with escapeHtml and fallback handling", () => {
      const crawlerScript = fs.readFileSync(path.join(ROOT, "api/og-crawler.js"), "utf8");
      expect(crawlerScript).toContain("export default async function handler");
      expect(crawlerScript).toContain("og:image");
      expect(crawlerScript).toContain("renderHomeExtraHtml");
      expect(crawlerScript).not.toContain("window.location.replace");
    });
  });

  describe("Semantic Heading Structure & HomeTab H1", () => {
    it("ensures HomeTab.tsx has a prominent keyword-rich <h1>", () => {
      const homeTabContent = fs.readFileSync(path.join(ROOT, "src/components/HomeTab.tsx"), "utf8");
      expect(homeTabContent).toContain("<h1");
      expect(homeTabContent).toContain("DishaPYQ — राजस्थान प्रतियोगी परीक्षाएं एवं PYQ अभ्यास");
    });
  });

  describe("SearchAction & Query Navigation Parsing", () => {
    it("parses ?q=ras and ?search=cet from URL into searchQuery state", () => {
      const nav1 = resolvePathToNavigationState("/", new URLSearchParams("?q=ras"));
      expect(nav1.tab).toBe("home");
      expect(nav1.searchQuery).toBe("ras");

      const nav2 = resolvePathToNavigationState("/topics", new URLSearchParams("?search=geography"));
      expect(nav2.tab).toBe("topics");
      expect(nav2.searchQuery).toBe("geography");
    });
  });

  describe("Google Rich Results: Practice Problems (Quiz) & FAQPage Schemas", () => {
    it("builds compliant schema.org/Quiz structured data with Question & Answer elements", () => {
      const mockQuestions = [
        {
          id: "q1",
          topicId: "t1",
          chapterId: "c1",
          text: "कालीबंगा सभ्यता किस नदी के किनारे स्थित थी?",
          options: ["घग्घर नदी", "बनास नदी", "चम्बल नदी", "लूणी नदी"],
          correctIndex: 0,
          explanation: "कालीबंगा राजस्थान के हनुमानगढ़ जिले में घग्घर नदी के किनारे स्थित है।",
        },
      ];

      const schema = buildQuizSchema("राजस्थान इतिहास महत्वपूर्ण प्रश्न", mockQuestions, "https://disha2020.in/topics");
      expect(schema["@type"]).toBe("Quiz");
      expect(schema.name).toBe("राजस्थान इतिहास महत्वपूर्ण प्रश्न");
      expect(schema.hasPart.length).toBe(1);
      expect(schema.hasPart[0]["@type"]).toBe("Question");
      expect(schema.hasPart[0].text).toBe("कालीबंगा सभ्यता किस नदी के किनारे स्थित थी?");
      expect(schema.hasPart[0].acceptedAnswer.text).toBe("घग्घर नदी");
      expect(schema.hasPart[0].acceptedAnswer.comment.text).toContain("घग्घर नदी के किनारे स्थित है");
    });

    it("builds compliant schema.org/FAQPage structured data", () => {
      const faqs = [
        { question: "क्या दिशा 20-20 फ्री है?", answer: "हाँ, दिशा 20-20 पर PYQ अभ्यास निशुल्क है।" },
      ];
      const faqSchema = buildFAQSchema(faqs);
      expect(faqSchema["@type"]).toBe("FAQPage");
      expect(faqSchema.mainEntity.length).toBe(1);
      expect(faqSchema.mainEntity[0].name).toBe("क्या दिशा 20-20 फ्री है?");
      expect(faqSchema.mainEntity[0].acceptedAnswer.text).toBe("हाँ, दिशा 20-20 पर PYQ अभ्यास निशुल्क है।");
    });

    it("enriches home and about routes with FAQPage schema", () => {
      const homeSEO = getSEOForRoute("home");
      const hasFaq = homeSEO.jsonLdSchemas?.some((s: any) => s["@type"] === "FAQPage");
      const hasWebSite = homeSEO.jsonLdSchemas?.some((s: any) => s["@type"] === "WebSite");
      expect(hasFaq).toBe(true);
      expect(hasWebSite).toBe(true);

      const aboutSEO = getSEOForRoute("about");
      const aboutHasFaq = aboutSEO.jsonLdSchemas?.some((s: any) => s["@type"] === "FAQPage");
      expect(aboutHasFaq).toBe(true);
    });
  });

  describe("Route Crawlability & Private Auth Boundaries", () => {
    it("allows legal/info tabs universally and public SEO tabs on Web", () => {
      expect(isLegalInfoTab("terms-of-service")).toBe(true);
      expect(isLegalInfoTab("privacy-policy")).toBe(true);
      expect(isLegalInfoTab("about")).toBe(true);
      expect(isLegalInfoTab("home")).toBe(false);

      expect(isPublicWebSEOTab("home")).toBe(true);
      expect(isPublicWebSEOTab("topics")).toBe(true);
      expect(isPublicWebSEOTab("pyq_vault")).toBe(true);
      expect(isPublicWebSEOTab("live_tests")).toBe(true);
      expect(isPublicWebSEOTab("news")).toBe(true);

      // Private user/admin routes remain gated
      expect(isPublicWebSEOTab("admin")).toBe(false);
      expect(isPublicWebSEOTab("profile")).toBe(false);
      expect(isPublicWebSEOTab("wrong")).toBe(false);
      expect(isPublicWebSEOTab("analytics")).toBe(false);
    });
  });

  describe("Dynamic Route SEO Metadata & DOM Injection", () => {
    it("updates document.title, canonical, robots, lang attribute, and enforces https://dishapyq.online", () => {
      expect(getCanonicalOrigin()).toBe("http://localhost:3000");

      const origLocation = window.location;
      Object.defineProperty(window, "location", {
        configurable: true,
        value: { ...origLocation, hostname: "disha-2020.vercel.app", origin: "https://disha-2020.vercel.app", pathname: "/pyq-vault" },
      });

      try {
        expect(getCanonicalOrigin()).toBe("https://dishapyq.online");

        updateSEOHead(getSEOForRoute("pyq_vault"));
        expect(document.title).toContain("Official PYQ Vault");
        expect(document.documentElement.getAttribute("lang")).toBe("hi");
        expect(document.documentElement.getAttribute("xml:lang")).toBe("hi");
        expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
          "https://dishapyq.online/pyq-vault"
        );
        expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toContain("index, follow");

        // Now switch to a private route and ensure noindex applies
        updateSEOHead(getSEOForRoute("profile"));
        expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
        expect(document.querySelector('meta[name="googlebot"]')?.getAttribute("content")).toBe("noindex, nofollow");
        expect(document.querySelector('link[rel="alternate"][hreflang="x-default"]')).toBeNull();
      } finally {
        Object.defineProperty(window, "location", {
          configurable: true,
          value: origLocation,
        });
      }
    });

    it("normalizes trailing slashes in canonical URLs and omits duplicate ?lang=hi alternates", () => {
      const origLocation = window.location;
      Object.defineProperty(window, "location", {
        configurable: true,
        value: { ...origLocation, hostname: "dishapyq.online", origin: "https://dishapyq.online", pathname: "/topics/" },
      });

      try {
        updateSEOHead({
          title: "Topics | DishaPYQ",
          description: "Practice topic-wise PYQs",
        });

        expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
          "https://dishapyq.online/topics"
        );
        expect(document.querySelector('link[rel="alternate"][hreflang="hi"]')).toBeNull();
        expect(document.querySelector('link[rel="alternate"][hreflang="en"]')).toBeNull();
        expect(document.querySelector('link[rel="alternate"][hreflang="x-default"]')?.getAttribute("href")).toBe(
          "https://dishapyq.online/topics"
        );

        updateSEOHead({
          title: "Rajasthan History | DishaPYQ",
          description: "Practice Rajasthan History PYQs",
          canonicalUrl: "https://dishapyq.online/topics/rajasthan-history/",
        });
        expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
          "https://dishapyq.online/topics/rajasthan-history"
        );
      } finally {
        Object.defineProperty(window, "location", {
          configurable: true,
          value: origLocation,
        });
      }
    });

    it("returns 404 + noindex in api/og-crawler for unknown /news/:slug instead of soft-404", async () => {
      const { default: ogHandler } = await import("../api/og-crawler.js");
      const origFetch = globalThis.fetch;
      globalThis.fetch = async () => ({
        ok: true,
        json: async () => [],
      }) as Response;

      const createMockRes = () => {
        const headers: Record<string, string> = {};
        let statusCode = 200;
        let body = "";
        return {
          setHeader: (k: string, v: string) => {
            headers[k.toLowerCase()] = v;
          },
          status: (code: number) => {
            statusCode = code;
            return {
              send: (html: string) => {
                body = html;
                return { statusCode, headers, body };
              },
            };
          },
          getResult: () => ({ statusCode, headers, body }),
        };
      };

      try {
        const missingRes = createMockRes();
        await ogHandler({ query: { slug: "non-existent-slug-xyz" } }, missingRes);
        const missing = missingRes.getResult();
        expect(missing.statusCode).toBe(404);
        expect(missing.headers["cache-control"]).toBe("no-store");
        expect(missing.body).toContain('<meta name="robots" content="noindex, nofollow" />');
        expect(missing.body).toContain('<link rel="canonical" href="https://dishapyq.online/news" />');

        const trailingRouteRes = createMockRes();
        await ogHandler({ query: { route: "/topics/" } }, trailingRouteRes);
        const trailingRoute = trailingRouteRes.getResult();
        expect(trailingRoute.statusCode).toBe(200);
        expect(trailingRoute.body).toContain('<link rel="canonical" href="https://dishapyq.online/topics" />');
        expect(trailingRoute.body).toContain('<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />');
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });

  describe("HTTPS Security & Clean URLs", () => {
    it("enforces HTTPS redirects, HSTS, upgrade-insecure-requests CSP, trailingSlash: false, and clean redirects in vercel.json", () => {
      const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
      expect(vercel.trailingSlash).toBe(false);

      const hasDeleteAccountRedirect = vercel.redirects?.some(
        (r: any) => r.source === "/delete-account.html" && r.destination === "/delete-account" && r.permanent === true
      );
      const hasHomeRedirect = vercel.redirects?.some(
        (r: any) => r.source === "/home" && r.destination === "/" && r.permanent === true
      );
      const hasLegacyHttpsRedirect = vercel.redirects?.some(
        (r: any) => r.destination === "https://dishapyq.online/:path*" && r.permanent === true
      );
      expect(hasDeleteAccountRedirect).toBe(true);
      expect(hasHomeRedirect).toBe(true);
      expect(hasLegacyHttpsRedirect).toBe(true);

      const globalHeaders = vercel.headers.find((h: any) => h.source === "/(.*)")?.headers || [];
      const headerMap = Object.fromEntries(globalHeaders.map((h: any) => [h.key, h.value]));
      expect(headerMap["Strict-Transport-Security"]).toContain("max-age=63072000");
      expect(headerMap["Strict-Transport-Security"]).toContain("preload");
      expect(headerMap["Content-Security-Policy"]).toContain("upgrade-insecure-requests;");
    });

    it("produces clean kebab-case URLs in buildCanonicalPath without underscores", async () => {
      const { buildCanonicalPath } = await import("../src/utils/routeNavigation");
      expect(buildCanonicalPath("pyq_vault", null, null, null, null, null, null, null, false)).toBe("/pyq-vault");
      expect(buildCanonicalPath("live_tests", null, null, null, null, null, null, null, false)).toBe("/live-tests");
      expect(buildCanonicalPath("payment_return", null, null, null, null, null, null, null, false)).toBe("/payment-return");
      expect(buildCanonicalPath("admin_news", null, null, null, null, null, null, null, false)).toBe("/admin/news");
    });

    it("provides permanent redirects in vercel.json and routes aliases without 404 or broken internal links", async () => {
      const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
      const redirectMap = Object.fromEntries(
        (vercel.redirects || [])
          .filter((r: any) => !r.has && r.permanent === true)
          .map((r: any) => [r.source, r.destination])
      );

      expect(redirectMap["/practice"]).toBe("/topics");
      expect(redirectMap["/subjects"]).toBe("/topics");
      expect(redirectMap["/pyq_vault"]).toBe("/pyq-vault");
      expect(redirectMap["/exam"]).toBe("/pyq-vault");
      expect(redirectMap["/live_tests"]).toBe("/live-tests");
      expect(redirectMap["/test_series"]).toBe("/test-series");
      expect(redirectMap["/about-us"]).toBe("/about");
      expect(redirectMap["/contact-us"]).toBe("/contact");
      expect(redirectMap["/privacy"]).toBe("/privacy-policy");
      expect(redirectMap["/terms"]).toBe("/terms-of-service");

      expect(resolvePathToNavigationState("/practice").tab).toBe("topics");
      expect(resolvePathToNavigationState("/exam").tab).toBe("pyq_vault");
      expect(resolvePathToNavigationState("/question").tab).toBe("topics");
      expect(resolvePathToNavigationState("/exam/reet").tab).toBe("pyq_vault");
      expect(resolvePathToNavigationState("/exam/reet").examId).toBe("reet");

      const blockEditorSrc = fs.readFileSync(
        path.join(ROOT, "src/components/admin/ArticleBlockEditorModal.tsx"),
        "utf8"
      );
      expect(blockEditorSrc).not.toContain('href="/practice"');
      expect(blockEditorSrc).toContain('href="/topics"');

      const appConfigSrc = fs.readFileSync(
        path.join(ROOT, "src/services/admin/appConfigCenterService.ts"),
        "utf8"
      );
      expect(appConfigSrc).not.toContain("dishapyq.in/privacy");
      expect(appConfigSrc).toContain("https://dishapyq.online/privacy-policy");
      expect(appConfigSrc).toContain("https://dishapyq.online/terms-of-service");
    });
  });

  describe("Structured Data / Schema Markup (JSON-LD)", () => {
    it("removes #static-root-jsonld on SPA navigation, strips JSON-LD on noindex routes, and builds QAPage + route schemas", async () => {
      const staticScript = document.createElement("script");
      staticScript.id = "static-root-jsonld";
      staticScript.type = "application/ld+json";
      staticScript.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage" });
      document.head.appendChild(staticScript);

      updateSEOHead(getSEOForRoute("about"));
      expect(document.getElementById("static-root-jsonld")).toBeNull();
      const aboutScripts = Array.from(document.querySelectorAll('script[data-seo-jsonld]'));
      expect(aboutScripts.length).toBeGreaterThanOrEqual(2);
      const aboutTypes = aboutScripts.map((s) => JSON.parse(s.textContent || "{}")["@type"]);
      expect(aboutTypes).toContain("AboutPage");
      expect(aboutTypes).toContain("BreadcrumbList");
      expect(aboutTypes.filter((t) => t === "FAQPage").length).toBe(1);

      // Private / noindex route must emit zero JSON-LD blocks
      updateSEOHead(getSEOForRoute("profile"));
      expect(document.querySelectorAll('script[data-seo-jsonld]').length).toBe(0);

      // /question/:id QAPage + BreadcrumbList schema
      const { buildQuestionQAPageSchemas } = await import("../src/utils/seoHelper");
      const qaSchemas = buildQuestionQAPageSchemas(
        {
          id: "q-123",
          text: "कालीबंगा सभ्यता किस नदी के किनारे स्थित है?",
          options: ["घग्घर नदी", "बनास नदी", "चम्बल नदी", "लूणी नदी"],
          correctIndex: 0,
          explanation: "कालीबंगा हनुमानगढ़ में घग्घर नदी के किनारे स्थित है।",
        },
        "https://dishapyq.online"
      );
      expect(qaSchemas[0]["@type"]).toBe("QAPage");
      expect(qaSchemas[0].mainEntity["@type"]).toBe("Question");
      expect(qaSchemas[0].mainEntity.acceptedAnswer.text).toContain("घग्घर नदी");
      expect(qaSchemas[1]["@type"]).toBe("BreadcrumbList");

      // Public routes have JSON-LD coverage
      for (const tab of ["test_series", "news", "contact", "privacy-policy", "terms-of-service", "disclaimer"] as const) {
        const seo = getSEOForRoute(tab);
        const types = (seo.jsonLdSchemas || []).map((s: any) => s["@type"]);
        expect(types).toContain("BreadcrumbList");
      }
    });

    it("emits valid NewsArticle + BreadcrumbList JSON-LD for valid news slugs and none for 404 responses", async () => {
      const { default: ogHandler } = await import("../api/og-crawler.js");
      const origFetch = globalThis.fetch;
      globalThis.fetch = async () => ({
        ok: true,
        json: async () => [
          {
            title: "Rajasthan CET 2026 Notification",
            seo_title: "Rajasthan CET 2026 Exam Date",
            excerpt: "Official CET dates and syllabus summary.",
            published_at: "2026-12-01T08:00:00Z",
            author_name: "DishaPYQ Desk",
          },
        ],
      }) as Response;

      const createMockRes = () => {
        let statusCode = 200;
        let body = "";
        return {
          setHeader: () => {},
          status: (code: number) => {
            statusCode = code;
            return {
              send: (html: string) => {
                body = html;
                return { statusCode, body };
              },
            };
          },
          getResult: () => ({ statusCode, body }),
        };
      };

      try {
        const okRes = createMockRes();
        await ogHandler({ query: { slug: "rajasthan-cet-2026" } }, okRes);
        const ok = okRes.getResult();
        expect(ok.statusCode).toBe(200);
        expect(ok.body).toContain('"@type":"NewsArticle"');
        expect(ok.body).toContain('"@type":"BreadcrumbList"');
        expect(ok.body).toContain('"headline":"Rajasthan CET 2026 Notification"');

        globalThis.fetch = async () => ({ ok: true, json: async () => [] }) as Response;
        const missingRes = createMockRes();
        await ogHandler({ query: { slug: "does-not-exist-999" } }, missingRes);
        const missing = missingRes.getResult();
        expect(missing.statusCode).toBe(404);
        expect(missing.body).not.toContain('<script type="application/ld+json">');
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });

  describe("Search Intent & Exam/Topic Keyword SEO Coverage", () => {
    it("serves 200 + indexable SEO metadata in api/og-crawler for all sitemap /exam/* routes", async () => {
      const { default: ogHandler } = await import("../api/og-crawler.js");
      const origFetch = globalThis.fetch;
      globalThis.fetch = async () => ({ ok: true, json: async () => [] }) as Response;

      const createMockRes = () => {
        let statusCode = 200;
        let body = "";
        return {
          setHeader: () => {},
          status: (code: number) => {
            statusCode = code;
            return {
              send: (html: string) => {
                body = html;
                return { statusCode, body };
              },
            };
          },
          getResult: () => ({ statusCode, body }),
        };
      };

      try {
        for (const route of [
          "/exam/1st-grade-teacher",
          "/exam/2nd-grade-teacher",
          "/exam/high-court-ldc",
          "/exam/vdo-mains",
        ]) {
          const mockRes = createMockRes();
          await ogHandler({ query: { route } }, mockRes);
          const result = mockRes.getResult();
          expect(result.statusCode).toBe(200);
          expect(result.body).toContain('<meta name="robots" content="index, follow');
          expect(result.body).toContain(`<link rel="canonical" href="https://dishapyq.online${route}" />`);
        }
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it("computes exam & topic Search Intent titles, canonicals, and 3-level BreadcrumbList in getSEOForRoute", () => {
      const examSeo = getSEOForRoute("pyq_vault", { examSlug: "high-court-ldc" });
      expect(examSeo.title).toContain("High Court LDC");
      expect(examSeo.canonicalUrl).toBe("https://dishapyq.online/exam/high-court-ldc");
      const examCrumb = examSeo.jsonLdSchemas?.find((s: any) => s["@type"] === "BreadcrumbList") as any;
      expect(examCrumb?.itemListElement?.length).toBe(3);

      const topicSeo = getSEOForRoute("topics", { topicSlug: "rajasthan-history" });
      expect(topicSeo.title).toContain("Rajasthan History");
      expect(topicSeo.canonicalUrl).toBe("https://dishapyq.online/topics/rajasthan-history");
      const topicCrumb = topicSeo.jsonLdSchemas?.find((s: any) => s["@type"] === "BreadcrumbList") as any;
      expect(topicCrumb?.itemListElement?.length).toBe(3);
    });
  });

  describe("Title Tag & Meta Description Optimization", () => {
    it("keeps every public route title unique & <= 60 chars and descriptions between 135-156 chars", () => {
      const publicTabs = [
        "home",
        "topics",
        "pyq_vault",
        "live_tests",
        "test_series",
        "news",
        "about",
        "contact",
        "privacy-policy",
        "terms-of-service",
        "disclaimer",
      ] as const;

      const seenTitles = new Set<string>();
      for (const tab of publicTabs) {
        const seo = getSEOForRoute(tab);
        expect(seo.title.length).toBeGreaterThanOrEqual(42);
        expect(seo.title.length).toBeLessThanOrEqual(60);
        expect(seenTitles.has(seo.title)).toBe(false);
        seenTitles.add(seo.title);

        expect(seo.description.length).toBeGreaterThanOrEqual(135);
        expect(seo.description.length).toBeLessThanOrEqual(156);
      }

      for (const examSlug of [
        "reet",
        "ras",
        "cet",
        "patwar",
        "rajasthan-police",
        "1st-grade-teacher",
        "2nd-grade-teacher",
        "high-court-ldc",
      ]) {
        const seo = getSEOForRoute("pyq_vault", { examSlug });
        expect(seo.title.length).toBeGreaterThanOrEqual(42);
        expect(seo.title.length).toBeLessThanOrEqual(60);
        expect(seo.description.length).toBeGreaterThanOrEqual(135);
        expect(seo.description.length).toBeLessThanOrEqual(156);
      }

      const deleteAccountHtml = fs.readFileSync(path.join(ROOT, "public/delete-account.html"), "utf8");
      const descMatch = deleteAccountHtml.match(/<meta name="description" content="([^"]+)"/);
      expect(descMatch).toBeTruthy();
      expect(descMatch![1].length).toBeGreaterThanOrEqual(135);
      expect(descMatch![1].length).toBeLessThanOrEqual(156);
    });
  });
});
