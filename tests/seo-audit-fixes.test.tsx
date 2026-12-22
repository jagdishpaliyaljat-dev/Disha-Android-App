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

    it("configures <html lang='hi'>, keeps noscript fallback, and drops the hidden crawler shell (UA prerender serves bots instead)", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      expect(html).toContain('<html lang="hi" xml:lang="hi">');
      expect(html).not.toContain('id="crawler-fallback-shell"');
      expect(html).toContain("<noscript>");
      expect(html).toContain('id="initial-app-splash"');
      expect(html).toContain('href="/topics"');
      expect(html).toContain('href="/pyq-vault"');
      expect(html).toContain('href="/live-tests"');
      expect(html).toContain('href="/test-series"');
      expect(html).toContain('href="/news"');
      const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
      const qRewrite = vercel.rewrites.find((r: any) => r.source === "/question/:id");
      expect(qRewrite).toBeDefined();
      expect(qRewrite.has[0].value).toContain("Googlebot");
      expect(qRewrite.has[0].value).toContain("meta-externalagent");
    });

    it("keeps splash CSS single-sourced between index.html and src/index.css (P2)", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
      const generator = fs.readFileSync(path.join(ROOT, "scripts/generate_splash_assets.py"), "utf8");
      // Both targets carry the generated-region markers owned by the generator.
      expect(html).toContain("/* SPLASH_CSS:START */");
      expect(html).toContain("/* SPLASH_CSS:END */");
      expect(css).toContain("/* SPLASH_CSS:START */");
      expect(css).toContain("/* SPLASH_CSS:END */");
      expect(generator).toContain("HTML_SPLASH_CSS");
      expect(generator).toContain("REACT_SPLASH_CSS");
      // Shared animation values must not drift between the two copies.
      expect(html).toContain("disha-html-slide 1.25s");
      expect(css).toContain("disha-splash-slide 1.25s");
      expect(html).not.toContain("disha-html-float");
      expect(css).not.toContain("disha-splash-float");
      expect(html).toContain("background-color: #130E26");
      // Dead glow animation from the pre-P0 design stays removed.
      expect(css).not.toContain("disha-splash-glow");
      expect(html).not.toContain("splash-glow");
    });

    it("boot splash exemption set: public SEO + legal tabs only, protected tabs stay gated", () => {
      // App.tsx skips the React boot splash on web when isPublicWebSEOTab(tab)
      // (and no OAuth/payment callback is pending). This guards the tab sets
      // that exemption relies on: content pages exempt, private pages gated.
      for (const tab of ["home", "topics", "pyq_vault", "live_tests", "test_series", "news"] as const) {
        expect(isPublicWebSEOTab(tab), tab).toBe(true);
      }
      for (const tab of ["about", "privacy-policy", "terms-of-service", "contact", "disclaimer"] as const) {
        expect(isLegalInfoTab(tab), tab).toBe(true);
        expect(isPublicWebSEOTab(tab), tab).toBe(true);
      }
      for (const tab of ["admin", "admin_news", "profile", "wrong", "analytics", "notifications", "analyzer", "not_found"] as const) {
        expect(isPublicWebSEOTab(tab), tab).toBe(false);
      }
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

    it("uses canonical kebab-case URLs in api/sitemap.js and sitemapGenerator", () => {
      const sitemapApi = fs.readFileSync(path.join(ROOT, "api/sitemap.js"), "utf8");
      expect(sitemapApi).toContain('"/pyq-vault"');
      expect(sitemapApi).toContain('"/live-tests"');
      expect(sitemapApi).toContain('"/test-series"');
      expect(sitemapApi).not.toContain("pyq_vault");
      expect(sitemapApi).not.toContain("live_tests");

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
      globalThis.fetch = async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u.includes("/rest/v1/pyq_papers")) {
          return {
            ok: true,
            json: async () => [{ id: "paper-1", title: "Sample Official Paper", paper_year: "2024", question_count: 150 }],
          } as Response;
        }
        return { ok: true, json: async () => [] } as Response;
      };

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

  describe("Image Optimization (AVIF/WebP, Dimensions & Alt Text)", () => {
    it("ships compressed AVIF & WebP brand logo assets smaller than PNG fallback", () => {
      const pngStat = fs.statSync(path.join(ROOT, "public/brand-logo.png"));
      const webpStat = fs.statSync(path.join(ROOT, "public/brand-logo.webp"));
      const avifStat = fs.statSync(path.join(ROOT, "public/brand-logo.avif"));

      expect(webpStat.size).toBeGreaterThan(1_000);
      expect(avifStat.size).toBeGreaterThan(1_000);
      expect(webpStat.size).toBeLessThan(pngStat.size);
      expect(avifStat.size).toBeLessThan(pngStat.size);
      expect(webpStat.size).toBeLessThan(20_000);
      expect(avifStat.size).toBeLessThan(20_000);
    });

    it("uses <picture> AVIF/WebP sources with PNG fallback in index.html and AppLogo.tsx", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      expect(html).toContain('type="image/avif"');
      expect(html).toContain('type="image/webp"');
      expect(html).toContain("/brand-logo.avif");
      expect(html).toContain("/brand-logo.webp");

      const appLogo = fs.readFileSync(path.join(ROOT, "src/components/AppLogo.tsx"), "utf8");
      expect(appLogo).toContain('srcSet="/brand-logo.avif"');
      expect(appLogo).toContain('srcSet="/brand-logo.webp"');
      expect(appLogo).toContain("width={64}");
      expect(appLogo).toContain("height={64}");
    });

    it("ensures every <img> in public & student components has explicit width, height, and non-empty alt", () => {
      const componentFiles = [
        "src/components/AppLogo.tsx",
        "src/components/BannerSlides.tsx",
        "src/components/MCQQuestionBlocks.tsx",
        "src/components/RichText.tsx",
        "src/components/ui/LoadingScreen.tsx",
        "src/components/ui/UserAvatar.tsx",
        "src/components/battle/BattleAvatar.tsx",
        "src/components/payment/PremiumUpgradeModal.tsx",
        "src/components/news/GfmMarkdown.tsx",
        "src/components/news/NewsPage.tsx",
      ];

      for (const relPath of componentFiles) {
        const src = fs.readFileSync(path.join(ROOT, relPath), "utf8");
        const imgTags = src.match(/<img[\s\S]*?\/>/g) || [];
        expect(imgTags.length).toBeGreaterThan(0);
        for (const tag of imgTags) {
          expect(tag, `${relPath} missing width`).toMatch(/\bwidth=/);
          expect(tag, `${relPath} missing height`).toMatch(/\bheight=/);
          expect(tag, `${relPath} missing alt`).toMatch(/\balt=/);
          expect(tag, `${relPath} has empty alt=""`).not.toMatch(/\balt=""/);
        }
      }
    });

    it("provides shared client-side WebP compression utility for uploaded assets", async () => {
      const { compressImageToWebP } = await import("../src/utils/imageOptimizer");
      expect(typeof compressImageToWebP).toBe("function");
    });
  });

  describe("Direct Answer (80-120 words) & Semantic HTML <table>", () => {
    it("renders Direct Answer lead (75-130 words) + semantic <table> & Q&A in index.html", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      const shellMatch = html.match(/<noscript>[\s\S]*?<header>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/);
      expect(shellMatch).toBeTruthy();
      const plainWords = shellMatch![1].replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean);
      expect(plainWords.length).toBeGreaterThanOrEqual(75);
      expect(plainWords.length).toBeLessThanOrEqual(130);

      expect(html).toContain("<table");
      expect(html).toContain("<caption>");
      expect(html).toContain('<th scope="col"');
      expect(html).toContain('<th scope="row"');
    });

    it("emits Direct Answer, semantic <table>, and FAQ in api/og-crawler across / and sub-routes", async () => {
      const mod = await import("../api/og-crawler.js");
      const handler = mod.default;
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u.includes("/rest/v1/pyq_papers")) {
          return {
            ok: true,
            json: async () => [{ id: "paper-1", title: "Sample Official Paper", paper_year: "2024", question_count: 150 }],
          } as Response;
        }
        return { ok: true, json: async () => [] } as Response;
      };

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
        for (const route of ["/", "/live-tests", "/exam/ras"]) {
          const mockRes = createMockRes();
          await handler({ query: { route } } as any, mockRes);
          const result = mockRes.getResult();
          expect(result.statusCode).toBe(200);
          expect(result.body).toContain("<table");
          expect(result.body).toContain("<caption>");
          expect(result.body).toContain('<th scope="col"');
          expect(result.body).toContain("Frequently Asked Questions");
        }
      } finally {
        globalThis.fetch = origFetch;
      }
    });

    it("includes semantic responsive HTML <table> in HomeTab, AboutPage, LiveTestsTab & PYQVaultTab", () => {
      for (const file of [
        "src/components/HomeTab.tsx",
        "src/components/AboutPage.tsx",
        "src/components/LiveTestsTab.tsx",
        "src/components/PYQVaultTab.tsx",
      ]) {
        const src = fs.readFileSync(path.join(ROOT, file), "utf8");
        expect(src, `${file} missing overflow-x-auto`).toContain("overflow-x-auto");
        expect(src, `${file} missing <table>`).toContain("<table");
        expect(src, `${file} missing <thead>`).toContain("<thead>");
        expect(src, `${file} missing <th scope="col"`).toContain('<th scope="col"');
        expect(src, `${file} missing <th scope="row"`).toContain('<th scope="row"');
      }
    });
  });

  describe("Internal Linking & Clean Navigation", () => {
    it("keeps <nav> focused strictly on core public routes in App.tsx and index.html", () => {
      const appSrc = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
      const navMatch = appSrc.match(/<nav aria-label="Desktop Navigation"[\s\S]*?<\/nav>/);
      expect(navMatch).toBeTruthy();
      const desktopNav = navMatch![0];
      expect(desktopNav).toContain("href: '/'");
      expect(desktopNav).toContain("href: '/topics'");
      expect(desktopNav).toContain("href: '/pyq-vault'");
      expect(desktopNav).toContain("href: '/live-tests'");
      expect(desktopNav).toContain("href: '/test-series'");
      expect(desktopNav).toContain("href: '/news'");
      expect(desktopNav).not.toContain("href: '/wrong'");
      expect(desktopNav).not.toContain("href: '/analytics'");
      expect(desktopNav).not.toContain("href: '/profile'");
      expect(desktopNav).not.toContain("href: '/admin'");

      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      const navBlocks = html.match(/<nav aria-label="मुख्य नेविगेशन">[\s\S]*?<\/nav>/g) || [];
      expect(navBlocks.length).toBeGreaterThanOrEqual(1);
      for (const navBlock of navBlocks) {
        expect(navBlock).toContain('href="/pyq-vault"');
        expect(navBlock).toContain('href="/news"');
        expect(navBlock).not.toContain('href="/privacy-policy"');
        expect(navBlock).not.toContain('href="/terms-of-service"');
      }
      expect(html).toContain('<footer aria-label="Footer Links"');
    });

    it("provides contextual internal <a href> links across NewsPage, HomeTab, AboutPage, PYQVaultTab, LiveTestsTab & og-crawler", async () => {
      for (const file of [
        "src/components/news/NewsPage.tsx",
        "src/components/HomeTab.tsx",
        "src/components/AboutPage.tsx",
        "src/components/LiveTestsTab.tsx",
      ]) {
        const src = fs.readFileSync(path.join(ROOT, file), "utf8");
        expect(src, `${file} should link to /pyq-vault`).toContain('"/pyq-vault"');
      }

      const pyqSrc = fs.readFileSync(path.join(ROOT, "src/components/PYQVaultTab.tsx"), "utf8");
      expect(pyqSrc).toContain('"/exam/ras"');
      expect(pyqSrc).toContain('"/live-tests"');
      expect(pyqSrc).toContain('"/topics"');

      const newsSrc = fs.readFileSync(path.join(ROOT, "src/components/news/NewsPage.tsx"), "utf8");
      expect(newsSrc).toContain('href={`/news/${encodeURIComponent(relArt.slug)}`}');
      expect(newsSrc).toContain('"/exam/ras"');

      const mod = await import("../api/og-crawler.js");
      const handler = mod.default;
      const createMockRes = () => {
        let statusCode = 200;
        let body = "";
        return {
          setHeader: () => {},
          status: (code: number) => {
            statusCode = code;
            return { send: (html: string) => { body = html; return { statusCode, body }; } };
          },
          getResult: () => ({ statusCode, body }),
        };
      };
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u.includes("/rest/v1/pyq_papers")) {
          return {
            ok: true,
            json: async () => [{ id: "paper-1", title: "Sample Official Paper", paper_year: "2024", question_count: 150 }],
          } as Response;
        }
        return { ok: true, json: async () => [] } as Response;
      };
      try {
        const res = createMockRes();
        await handler({ query: { slug: "rajasthan-cet-2026-exam-date-syllabus-admit-card" } } as any, res);
        const out = res.getResult();
        expect(out.statusCode).toBe(200);
        expect(out.body).toContain('<nav aria-label="Primary Navigation"');
        expect(out.body).toContain("Related Practice Hubs &amp; Exam Guides");
        expect(out.body).toContain("https://dishapyq.online/pyq-vault");
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });

  describe("Google Search Console & Bing Webmaster Tools Integration", () => {
    it("emits google-site-verification and msvalidate.01 meta tags when env vars are configured", async () => {
      const prevGsc = process.env.VITE_GOOGLE_SITE_VERIFICATION;
      const prevBing = process.env.VITE_BING_SITE_VERIFICATION;
      process.env.VITE_GOOGLE_SITE_VERIFICATION = "gsc-test-token-123";
      process.env.VITE_BING_SITE_VERIFICATION = "bing-test-token-456";

      const mod = await import("../api/og-crawler.js");
      const handler = mod.default;
      let body = "";
      let statusCode = 200;
      const res = {
        setHeader: () => {},
        status: (code: number) => {
          statusCode = code;
          return { send: (html: string) => { body = html; } };
        },
      };

      try {
        await handler({ query: { route: "/" } } as any, res);
        expect(statusCode).toBe(200);
        expect(body).toContain('<meta name="google-site-verification" content="gsc-test-token-123" />');
        expect(body).toContain('<meta name="msvalidate.01" content="bing-test-token-456" />');
      } finally {
        if (prevGsc === undefined) delete process.env.VITE_GOOGLE_SITE_VERIFICATION;
        else process.env.VITE_GOOGLE_SITE_VERIFICATION = prevGsc;
        if (prevBing === undefined) delete process.env.VITE_BING_SITE_VERIFICATION;
        else process.env.VITE_BING_SITE_VERIFICATION = prevBing;
      }
    });

    it("serves valid XML from api/sitemap.js and matches IndexNow key file", async () => {
      const keyTxt = fs.readFileSync(path.join(ROOT, "public/dishapyq-indexnow-2026.txt"), "utf8").trim();
      expect(keyTxt).toBe("dishapyq-indexnow-2026");

      const sitemapMod = await import("../api/sitemap.js");
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u.includes("/rest/v1/pyq_papers")) {
          return {
            ok: true,
            json: async () => [{ id: "paper-1", title: "Sample Official Paper", paper_year: "2024", question_count: 150 }],
          } as Response;
        }
        return { ok: true, json: async () => [] } as Response;
      };
      let xml = "";
      let statusCode = 200;
      const headers: Record<string, string> = {};
      const res = {
        setHeader: (k: string, v: string) => {
          headers[k] = v;
        },
        status: (code: number) => {
          statusCode = code;
          return { send: (payload: string) => { xml = payload; } };
        },
      };

      try {
        await sitemapMod.default({} as any, res);
        expect(statusCode).toBe(200);
        expect(headers["Content-Type"]).toContain("application/xml");
        expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
        expect(xml).toContain("https://dishapyq.online/pyq-vault");
        expect(xml).toContain("https://dishapyq.online/exam/ras");
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });

  describe("Search & AI Crawler Permissions (robots.txt + vercel.json)", () => {
    it("explicitly allows Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User & ClaudeBot", () => {
      const robots = fs.readFileSync(path.join(ROOT, "public/robots.txt"), "utf8");
      for (const bot of [
        "Googlebot",
        "Google-Extended",
        "Bingbot",
        "OAI-SearchBot",
        "ChatGPT-User",
        "GPTBot",
        "PerplexityBot",
        "Perplexity-User",
        "ClaudeBot",
        "Claude-SearchBot",
        "Claude-User",
        "Applebot",
        "DuckDuckBot",
      ]) {
        expect(robots).toContain(`User-agent: ${bot}`);
      }
      expect(robots).toContain("Allow: /");
      expect(robots).toContain("Allow: /llms.txt");
      expect(robots).toContain("Allow: /llms-full.txt");

      const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
      const rootRewrite = vercel.rewrites.find((r: any) => r.source === "/");
      expect(rootRewrite.has[0].value).toContain("OAI-SearchBot");
      expect(rootRewrite.has[0].value).toContain("ChatGPT-User");
      expect(rootRewrite.has[0].value).toContain("PerplexityBot");
      expect(rootRewrite.has[0].value).toContain("Perplexity-User");
      expect(rootRewrite.has[0].value).toContain("Bingbot");
      expect(rootRewrite.has[0].value).toContain("Claude-SearchBot");
    });
  });

  describe("Google Analytics (GA4) & Open Graph Social Sharing", () => {
    it("loads real gtag/js for GA4 in index.html and allows GA4/GTM domains in vercel.json CSP", () => {
      const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
      expect(html).toContain("https://www.googletagmanager.com/gtag/js?id=G-4FG18C4EE5");
      expect(html).toContain("send_page_view: false");
      expect(html).toContain('property="og:title"');
      expect(html).toContain('property="og:image" content="https://dishapyq.online/og-preview.png"');
      expect(html).toContain('name="twitter:image" content="https://dishapyq.online/og-preview.png"');

      const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
      const globalHeader = vercel.headers.find((h: any) => h.source === "/(.*)");
      const csp = globalHeader.headers.find((h: any) => h.key === "Content-Security-Policy")?.value || "";
      expect(csp).toContain("https://www.googletagmanager.com");
      expect(csp).toContain("https://www.google-analytics.com");
      expect(csp).toContain("https://*.google-analytics.com");
    });

    it("guards og:image against base64 data: URIs in resolvePublicOgImageUrl and api/og-crawler", async () => {
      const { resolvePublicOgImageUrl } = await import("../src/config/siteConfig");
      expect(resolvePublicOgImageUrl("data:image/webp;base64,AAA", "https://dishapyq.online")).toBe(
        "https://dishapyq.online/og-preview.png"
      );
      expect(resolvePublicOgImageUrl("/custom-card.png", "https://dishapyq.online")).toBe(
        "https://dishapyq.online/custom-card.png"
      );

      const ogMod = await import("../api/og-crawler.js");
      const origFetch = globalThis.fetch;
      globalThis.fetch = async () =>
        ({
          ok: true,
          json: async () => [
            {
              title: "CET Exam Date 2026",
              excerpt: "Official update",
              cover_image_url: "data:image/webp;base64,AAAA",
              category: "CET",
            },
          ],
        }) as Response;

      let body = "";
      let statusCode = 200;
      const res = {
        setHeader: () => {},
        status: (code: number) => {
          statusCode = code;
          return { send: (html: string) => { body = html; } };
        },
      };
      try {
        await ogMod.default({ query: { slug: "cet-exam-date-2026" } } as any, res);
        expect(statusCode).toBe(200);
        expect(body).toContain('<meta property="og:image" content="https://dishapyq.online/og-preview.png" />');
        expect(body).toContain('<meta name="twitter:image:alt"');
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });
});
