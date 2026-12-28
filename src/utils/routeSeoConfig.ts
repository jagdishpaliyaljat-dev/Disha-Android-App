import { ActiveTab } from "../types";
import { SITE_CONFIG } from "../config/siteConfig";
import { SEOOptions, buildFAQSchema } from "./seoHelper";

export const LEGAL_INFO_TABS: ReadonlySet<ActiveTab> = new Set([
  "about",
  "privacy-policy",
  "terms-of-service",
  "contact",
  "disclaimer",
]);

export const PUBLIC_WEB_SEO_TABS: ReadonlySet<ActiveTab> = new Set([
  "home",
  "topics",
  "pyq_vault",
  "live_tests",
  "test_series",
  "news",
  "pricing",
  "about",
  "privacy-policy",
  "terms-of-service",
  "contact",
  "disclaimer",
]);

export const PRIVATE_NOINDEX_TABS: ReadonlySet<ActiveTab> = new Set([
  "admin",
  "admin_news",
  "profile",
  "wrong",
  "analytics",
  "notifications",
  "analyzer",
  "ai_notes",
  "not_found",
]);

export function isLegalInfoTab(tab: ActiveTab): boolean {
  return LEGAL_INFO_TABS.has(tab);
}

export function isPublicWebSEOTab(tab: ActiveTab): boolean {
  return PUBLIC_WEB_SEO_TABS.has(tab);
}

export interface RouteSEOContext {
  subjectName?: string | null;
  chapterTitle?: string | null;
  articleSlug?: string | null;
  topicSlug?: string | null;
  examSlug?: string | null;
  hasExamPapers?: boolean;
}

const EXAM_SEO_META: Record<string, { name: string; title: string; desc: string; keywords: string[] }> = {
  reet: {
    name: "REET (Level 1 & 2)",
    title: "REET पिछले वर्ष प्रश्न पत्र Level 1 & 2 | DishaPYQ",
    desc: "Practice REET Level 1 & 2 Previous Year Question Papers (व्याख्या सहित हल), Rajasthan GK & Child Psychology MCQs with official answer keys.",
    keywords: ["REET previous year paper Hindi", "REET level 1 2 PYQ", "REET mock test online"],
  },
  ras: {
    name: "RPSC RAS Prelims & Mains",
    title: "RAS पिछले वर्ष प्रश्न पत्र व 5th Option Mock Test | DishaPYQ",
    desc: "Prepare for RPSC RAS Prelims with official previous year papers, 5th Option (E) OMR tests, History, Polity & Economy solutions on DishaPYQ.",
    keywords: ["RPSC RAS PYQ", "RAS prelims old papers Hindi", "5th option OMR mock test"],
  },
  cet: {
    name: "Rajasthan CET (Graduate & 12th)",
    title: "Rajasthan CET पिछले वर्ष प्रश्न पत्र व Mock Test | DishaPYQ",
    desc: "Attempt RSSB Rajasthan CET (Graduate & 12th Level) previous year question papers with official answer keys and timed mock tests on DishaPYQ.",
    keywords: ["Rajasthan CET previous year paper", "CET 12th level mock test", "RSSB CET PYQ"],
  },
  patwar: {
    name: "Rajasthan Patwar",
    title: "Patwar पिछले वर्ष प्रश्न पत्र (पटवारी PYQ) | DishaPYQ",
    desc: "Solve official Rajasthan Patwar previous year question papers (पटवारी पुराने पेपर व्याख्या सहित) and Hindi & GK topic-wise quizzes online.",
    keywords: ["Rajasthan Patwar PYQ", "Patwari old paper Hindi", "Patwar online mock test"],
  },
  "rajasthan-police": {
    name: "Rajasthan Police Constable & SI",
    title: "Rajasthan Police SI & Constable PYQ & Tests | DishaPYQ",
    desc: "Practice Rajasthan Police Constable & SI previous year papers, reasoning, Computer & Rajasthan GK bilingual mock tests with timer on DishaPYQ.",
    keywords: ["Rajasthan Police SI PYQ", "Police Constable old paper", "Rajasthan Police mock test"],
  },
  "1st-grade-teacher": {
    name: "RPSC 1st Grade School Lecturer",
    title: "RPSC 1st Grade Lecturer PYQ Papers & Tests | DishaPYQ",
    desc: "Practice RPSC 1st Grade (स्कूल व्याख्याता) First Paper GK & subject PYQs with official answer keys and 5th Option (E) OMR tests on DishaPYQ.",
    keywords: ["RPSC 1st grade PYQ", "School lecturer previous paper", "1st grade GK mock test"],
  },
  "2nd-grade-teacher": {
    name: "RPSC 2nd Grade Senior Teacher",
    title: "RPSC 2nd Grade Teacher PYQ Papers & Tests | DishaPYQ",
    desc: "Solve RPSC 2nd Grade (वरिष्ठ अध्यापक) GK, Education Psychology & Rajasthan PYQs with Hindi/English explanations and merit rank on DishaPYQ.",
    keywords: ["RPSC 2nd grade PYQ", "Senior teacher old paper", "2nd grade GK mock test"],
  },
  "high-court-ldc": {
    name: "Rajasthan High Court LDC",
    title: "Rajasthan High Court LDC PYQ & Mock Tests | DishaPYQ",
    desc: "Attempt Rajasthan High Court LDC & RSSB LDC previous year papers, Hindi grammar, English & Rajasthan GK bilingual online quizzes on DishaPYQ.",
    keywords: ["High Court LDC PYQ", "RSSB LDC old paper Hindi", "Rajasthan LDC mock test"],
  },
  ssc: {
    name: "SSC (CGL, CHSL, GD)",
    title: "SSC पिछले वर्ष प्रश्न पत्र व Mock Test | DishaPYQ",
    desc: "SSC CGL, CHSL & GD previous year papers — General Awareness, Reasoning, Quant and English MCQs (हिंदी व्याख्या सहित) with answer keys on DishaPYQ.",
    keywords: ["SSC previous year paper Hindi", "SSC CGL PYQ mock test", "SSC GK questions Hindi"],
  },
  upsc: {
    name: "UPSC Prelims (GS)",
    title: "UPSC Prelims पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    desc: "UPSC Prelims GS previous year questions — polity, geography, economy, science and current affairs MCQs (हिंदी व्याख्या सहित) with verified answers on DishaPYQ.",
    keywords: ["UPSC prelims previous year paper Hindi", "UPSC GS PYQ mock test", "UPSC current affairs MCQ Hindi"],
  },
  vdo: {
    name: "RSSB VDO (Gram Vikas Adhikari)",
    title: "RSSB VDO पिछले वर्ष प्रश्न पत्र व Mock Test | DishaPYQ",
    desc: "RSSB VDO (Gram Vikas Adhikari) previous year papers, Rajasthan GK, Hindi, Maths & Reasoning MCQs (व्याख्या सहित हल) with answer keys on DishaPYQ.",
    keywords: ["RSSB VDO previous year paper", "ग्राम विकास अधिकारी VDO पेपर", "VDO mock test Hindi"],
  },
  "reet/level-1": {
    name: "REET Level 1 (Class 1-5)",
    title: "REET Level 1 पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    desc: "REET Level 1 (Classes 1-5) PYQ papers with Child Development & Pedagogy, Hindi, English, Maths & EVS MCQs (व्याख्या सहित) with official answer keys.",
    keywords: ["REET level 1 previous year paper Hindi", "रीट लेवल 1 पिछले वर्ष का पेपर", "REET L1 mock test"],
  },
  "reet/level-2": {
    name: "REET Level 2 (Class 6-8)",
    title: "REET Level 2 पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    desc: "REET Level 2 (Classes 6-8) subject-wise PYQs — Hindi, English, Sanskrit, Maths-Science & Social Studies — with official answer keys and Hindi explanations.",
    keywords: ["REET level 2 previous year paper Hindi", "रीट लेवल 2 पिछले वर्ष का पेपर", "REET L2 mock test"],
  },
  "cet/graduate": {
    name: "Rajasthan CET Graduate Level",
    title: "Rajasthan CET Graduate पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    desc: "RSSB Rajasthan CET Graduate Level previous year papers with official answer keys, Rajasthan GK and timed mock tests (हिंदी व्याख्या सहित) on DishaPYQ.",
    keywords: ["Rajasthan CET graduate previous year paper", "CET स्नातक स्तर पिछले वर्ष प्रश्न पत्र", "RSSB CET graduate mock test"],
  },
  "cet/12th": {
    name: "Rajasthan CET 12th Level",
    title: "Rajasthan CET 12th Level पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    desc: "RSSB Rajasthan CET 12th (Senior Secondary) Level previous year papers with answer keys, GK, Hindi & Maths (हिंदी व्याख्या सहित) on DishaPYQ.",
    keywords: ["Rajasthan CET 12th level previous year paper", "राजस्थान CET 12वीं स्तर पिछले वर्ष का पेपर", "RSSB CET 12th mock test"],
  },
};

function formatSlugDisplay(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Single source of truth for the home-page FAQ: rendered visibly in
 * HomeTab's SEO section AND emitted as FAQPage JSON-LD below, so the
 * visible text and the schema can never drift apart.
 */
export const HOME_FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: "DishaPYQ क्या है?",
    answer:
      "DishaPYQ राजस्थान की सभी प्रतियोगी परीक्षाओं जैसे RPSC RAS, REET, CET, Patwar, Police SI के पिछले वर्षों के प्रश्नों (PYQs) और लाइव टेस्ट का डिजिटल अभ्यास मंच है।",
  },
  {
    question: "क्या प्रश्न हिंदी और अंग्रेजी दोनों भाषाओं में हैं?",
    answer: "हाँ, प्रश्न, विकल्प और व्याख्या हिंदी तथा अंग्रेजी दोनों में उपलब्ध हैं।",
  },
  {
    question: "क्या DishaPYQ पर PYQs का अभ्यास निशुल्क है?",
    answer:
      "हाँ, DishaPYQ 100% निशुल्क (₹0) है। सभी 16,004 विषयवार MCQs, आधिकारिक PYQ पेपर्स, 5th Option (E) OMR मॉक टेस्ट और हिंदी-अंग्रेज़ी व्याख्या बिना किसी पेड सब्सक्रिप्शन के उपलब्ध हैं।",
  },
  {
    question: "क्या प्रश्नों के साथ 5वां विकल्प (अनुत्तरित प्रश्न) OMR नियम लागू है?",
    answer:
      "हाँ, RPSC और RSMSSB के नवीनतम नियमों के अनुसार 5वें विकल्प (E) और 1/3 नेगेटिव मार्किंग की सटीक सिमुलेशन प्रदान की जाती है। लाइव मॉक टेस्ट व फुल एग्जाम मोड में 5th Option (E) नियम लागू रहता है।",
  },
];

export interface SeoLandingMeta {
  /** Visible heading for the landing strip (mirrors the <title> preset name). */
  heading: string;
  /** Visible description — intentionally identical to the meta description. */
  description: string;
  parentLabel: string;
  parentHref: string;
  ctaLabel: string;
  ctaHref: string;
}

function cleanSlug(slugRaw: string | null | undefined): string {
  return slugRaw?.trim().toLowerCase() || "";
}

/** Landing-strip copy for /exam/:slug — reuses EXAM_SEO_META so head and body match. */
export function getExamLandingMeta(slugRaw: string | null | undefined): SeoLandingMeta | null {
  const slug = cleanSlug(slugRaw);
  if (!slug) return null;
  const preset = EXAM_SEO_META[slug];
  const name = preset?.name || formatSlugDisplay(slug);
  return {
    heading: `${name} PYQ Papers & Mock Tests`,
    description:
      preset?.desc ||
      `Attempt ${name} previous year question papers with official answer keys, Hindi/English solutions & 5th Option (E) OMR tests on DishaPYQ.`,
    parentLabel: "Official PYQ Vault",
    parentHref: "/pyq-vault",
    ctaLabel: "Practice Topic-Wise",
    ctaHref: "/topics",
  };
}

/** Landing-strip copy for /topics/:slug — same templates as the topics <head> config. */
export function getTopicLandingMeta(slugRaw: string | null | undefined): SeoLandingMeta | null {
  const slug = cleanSlug(slugRaw);
  if (!slug) return null;
  const name = formatSlugDisplay(slug);
  return {
    heading: `${name} PYQs & MCQs Practice`,
    description: `Practice ${name} bilingual MCQs and previous year questions with official answer keys, Hindi solutions and negative marking tests on DishaPYQ.`,
    parentLabel: "Topics & Syllabus",
    parentHref: "/topics",
    ctaLabel: "Open Official PYQ Vault",
    ctaHref: "/pyq-vault",
  };
}

function buildBreadcrumbSchema(items: Array<{ name: string; url: string }>): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function buildPageSchema(
  type: "WebPage" | "CollectionPage" | "AboutPage" | "ContactPage",
  name: string,
  description: string,
  url: string,
  domain: string
): object {
  return {
    "@context": "https://schema.org",
    "@type": type,
    name,
    description,
    url,
    inLanguage: "hi-IN",
    isPartOf: { "@id": `${domain}/#website` },
    publisher: { "@id": `${domain}/#organization` },
  };
}

/**
 * Computes canonical metadata, page title, description, robots directive,
 * and Breadcrumb/WebPage structured data for every route in the app.
 */
export function getSEOForRoute(tab: ActiveTab, context: RouteSEOContext = {}): SEOOptions {
  const domain = SITE_CONFIG.domain;

  if (PRIVATE_NOINDEX_TABS.has(tab)) {
    const labelMap: Partial<Record<ActiveTab, { title: string; path: string; desc: string }>> = {
      admin: {
        title: "Admin Control Panel — DishaPYQ",
        path: "/admin",
        desc: "Administrative dashboard for DishaPYQ question bank and platform operations.",
      },
      admin_news: {
        title: "Editorial News Manager — DishaPYQ",
        path: "/admin/news",
        desc: "Editorial publishing and SEO management console for DishaPYQ.",
      },
      profile: {
        title: "Student Profile & Settings — DishaPYQ",
        path: "/profile",
        desc: "Manage your DishaPYQ account, exam preferences, and cloud sync.",
      },
      wrong: {
        title: "Mistake Bank & Smart Bookmarks — DishaPYQ",
        path: "/wrong",
        desc: "Review bookmarked MCQs and practice your incorrect questions.",
      },
      analytics: {
        title: "Performance Analytics & AI Weakness Report — DishaPYQ",
        path: "/analytics",
        desc: "Detailed exam readiness score, accuracy trends, and AI weakness diagnosis.",
      },
      notifications: {
        title: "Notifications & Alerts — DishaPYQ",
        path: "/notifications",
        desc: "Latest exam reminders and platform notifications.",
      },
      analyzer: {
        title: "Exam Paper Analyzer — DishaPYQ",
        path: "/analyzer",
        desc: "Analyze question papers and extract practice MCQs.",
      },
      ai_notes: {
        title: "AI Video Notes — DishaPYQ",
        path: "/ai-notes",
        desc: "Turn a YouTube lecture into topper-style notes, MCQ practice and a printable PDF.",
      },
      not_found: {
        title: "404 Page Not Found — DishaPYQ",
        path: "/404",
        desc: "The requested page could not be found on DishaPYQ.",
      },
    };

    const meta = labelMap[tab] || labelMap.not_found!;
    return {
      title: meta.title,
      description: meta.desc,
      canonicalUrl: `${domain}${meta.path}`,
      noindex: true,
    };
  }

  switch (tab) {
    case "topics": {
      const cleanTopicSlug = context.topicSlug?.trim().toLowerCase() || "";
      const slugTitle = cleanTopicSlug ? formatSlugDisplay(cleanTopicSlug) : null;
      const scope = context.chapterTitle || context.subjectName || slugTitle;
      const canonical = cleanTopicSlug
        ? `${domain}/topics/${encodeURIComponent(cleanTopicSlug)}`
        : `${domain}/topics`;
      const breadcrumbs = [
        { name: "Home", url: `${domain}/` },
        { name: "Topics & Syllabus", url: `${domain}/topics` },
        ...(cleanTopicSlug && scope ? [{ name: scope, url: canonical }] : []),
      ];
      return {
        title: scope
          ? `${scope} PYQs & MCQs Practice | DishaPYQ`
          : "Topic-wise PYQ & MCQ Practice — RPSC, REET | DishaPYQ",
        description: scope
          ? `Practice ${scope} bilingual MCQs and previous year questions with official answer keys, Hindi solutions and negative marking tests on DishaPYQ.`
          : "Explore subject-wise & chapter-wise bilingual MCQs for RPSC RAS, REET, CET, Patwar, Police SI, UPSC & SSC with instant explanations on DishaPYQ.",
        canonicalUrl: canonical,
        keywords: [
          "Topic-wise MCQ practice",
          "Rajasthan Current Affairs MCQ",
          "Rajasthan GK MCQ",
          "RPSC syllabus quiz",
          "REET CET practice questions",
          ...(scope ? [scope, `${scope} PYQ`, `${scope} MCQ in Hindi`] : ["DishaPYQ syllabus"]),
        ],
        jsonLdSchemas: [buildBreadcrumbSchema(breadcrumbs)],
      };
    }

    case "pyq_vault": {
      const cleanExamSlug = context.examSlug?.trim().toLowerCase() || "";
      const preset = cleanExamSlug ? EXAM_SEO_META[cleanExamSlug] : undefined;
      const examDisplay = preset?.name || (cleanExamSlug ? formatSlugDisplay(cleanExamSlug) : null);
      const canonical = cleanExamSlug
        ? `${domain}/exam/${encodeURIComponent(cleanExamSlug)}`
        : `${domain}/pyq-vault`;
      const breadcrumbs = [
        { name: "Home", url: `${domain}/` },
        { name: "Official PYQ Vault", url: `${domain}/pyq-vault` },
        ...(cleanExamSlug && examDisplay ? [{ name: examDisplay, url: canonical }] : []),
      ];
      const isEmptyExamHub = Boolean(cleanExamSlug && context.hasExamPapers === false);
      return {
        title:
          preset?.title ||
          (examDisplay
            ? `${examDisplay} PYQ Papers & Mock Tests | DishaPYQ`
            : "Official PYQ Vault — RPSC, REET & CET Papers | DishaPYQ"),
        description:
          preset?.desc ||
          (examDisplay
            ? `Attempt ${examDisplay} previous year question papers with official answer keys, Hindi/English solutions & 5th Option (E) OMR tests on DishaPYQ.`
            : "Attempt official Previous Year Question Papers (PYQs) for RPSC RAS, REET, CET, Patwar & Police exams with verified answer keys and Hindi solutions."),
        canonicalUrl: canonical,
        noindex: isEmptyExamHub,
        keywords: preset?.keywords || [
          "Official PYQ Vault",
          "RAS previous year paper",
          "REET old question papers",
          "CET Rajasthan PYQ",
          "RPSC PYQ MCQ",
          ...(examDisplay ? [`${examDisplay} PYQ`, `${examDisplay} mock test`] : []),
        ],
        jsonLdSchemas: isEmptyExamHub ? [] : [buildBreadcrumbSchema(breadcrumbs)],
      };
    }

    case "live_tests":
      return {
        title: "Live Mock Tests & All-Rajasthan Merit Rank | DishaPYQ",
        description:
          "Join real-time Live Mock Tests with 5th Option (E) OMR simulation, 1/3rd negative marking, state merit rank & detailed review on DishaPYQ.",
        canonicalUrl: `${domain}/live-tests`,
        keywords: [
          "Live mock test RPSC",
          "Rajasthan online test series",
          "5th option OMR mock test",
          "DishaPYQ live tests",
        ],
        jsonLdSchemas: [
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${domain}/` },
              { "@type": "ListItem", position: 2, name: "Live Mock Tests", item: `${domain}/live-tests` },
            ],
          },
        ],
      };

    case "test_series":
      return {
        title: "Exam Test Series & Full-Length Mock Papers | DishaPYQ",
        description:
          "Practice structured premium test series, full-length mock papers & subject-wise quizzes for RPSC RAS, CET, REET, Patwar & SSC on DishaPYQ.",
        canonicalUrl: `${domain}/test-series`,
        keywords: ["Exam Test Series", "RAS Test Series", "REET Mock Series", "DishaPYQ"],
        jsonLdSchemas: [
          buildPageSchema(
            "CollectionPage",
            "Exam Test Series & Full-Length Mock Papers | DishaPYQ",
            "Practice structured premium test series, full-length mock papers & subject-wise quizzes for RPSC RAS, CET, REET, Patwar & SSC on DishaPYQ.",
            `${domain}/test-series`,
            domain
          ),
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "Test Series", url: `${domain}/test-series` },
          ]),
        ],
      };

    case "news":
      return {
        title: "Exam Alerts, Rajasthan GK & Current Affairs | DishaPYQ",
        description:
          "Read daily RPSC & RSSB exam notifications, Economic Survey highlights, syllabus guides & Rajasthan Current Affairs updates on DishaPYQ News.",
        canonicalUrl: `${domain}/news`,
        keywords: ["RPSC exam news", "Rajasthan CET 2026", "Economic Survey notes", "DishaPYQ news"],
        jsonLdSchemas: [
          buildPageSchema(
            "CollectionPage",
            "Exam Alerts, Rajasthan GK & Current Affairs | DishaPYQ",
            "Read daily RPSC & RSSB exam notifications, Economic Survey highlights, syllabus guides & Rajasthan Current Affairs updates on DishaPYQ News.",
            `${domain}/news`,
            domain
          ),
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "Exam News & Guides", url: `${domain}/news` },
          ]),
        ],
      };

    case "pricing":
      return {
        title: "DishaPYQ Pricing — 100% Free (₹0) RPSC & RSSB PYQ App | DishaPYQ",
        description:
          "DishaPYQ is currently 100% Free (₹0): practice 16,004 bilingual topic MCQs, official PYQ papers, 5th Option (E) OMR mock tests, and AI doubt explanations at zero cost.",
        canonicalUrl: `${domain}/pricing`,
        jsonLdSchemas: [
          buildPageSchema(
            "WebPage",
            "DishaPYQ Pricing — 100% Free (₹0) RPSC & RSSB PYQ App | DishaPYQ",
            "DishaPYQ is currently 100% Free (₹0): practice 16,004 bilingual topic MCQs, official PYQ papers, 5th Option (E) OMR mock tests, and AI doubt explanations at zero cost.",
            `${domain}/pricing`,
            domain
          ),
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "Plans & Pricing", url: `${domain}/pricing` },
          ]),
        ],
      };

    case "about":
      return {
        title: "About DishaPYQ — Rajasthan & National PYQ App",
        description:
          "Learn how DishaPYQ helps exam aspirants master Previous Year Questions with AI weakness diagnosis, spaced repetition & 5th Option OMR tests.",
        canonicalUrl: `${domain}/about`,
        jsonLdSchemas: [
          buildPageSchema(
            "AboutPage",
            "About DishaPYQ — Rajasthan & National PYQ App",
            "Learn how DishaPYQ helps exam aspirants master Previous Year Questions with AI weakness diagnosis, spaced repetition & 5th Option OMR tests.",
            `${domain}/about`,
            domain
          ),
          {
            "@context": "https://schema.org",
            "@type": "EducationalOrganization",
            "@id": `${domain}/#organization`,
            name: "DishaPYQ",
            alternateName: ["Disha PYQ App", "Disha 20-20", "disha2020.in"],
            description:
              "100% free (₹0), bilingual (Hindi & English) online practice platform and Android app (com.rajexam.prep) for RPSC and RSSB Previous Year Questions. Independent digital practice app, not affiliated with Disha Publication or any government board.",
            disambiguatingDescription:
              "Independent digital PYQ practice platform and Android app (com.rajexam.prep); not affiliated with Disha Publication (dishapublication.com) or any government examination board.",
            url: domain,
            sameAs: [
              "https://play.google.com/store/apps/details?id=com.rajexam.prep",
              "https://t.me/disha2020_official",
            ],
          },
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "About Us", url: `${domain}/about` },
          ]),
          buildFAQSchema([
            {
              question: "DishaPYQ का मुख्य उद्देश्य क्या है?",
              answer: "हमारा उद्देश्य प्रत्येक प्रतियोगी छात्र को 100% निशुल्क (₹0) पिछले वर्षों के प्रामाणिक प्रश्नों का विषयवार और टॉपिकवार अभ्यास उपलब्ध कराना है।",
            },
            {
              question: "क्या यह ऐप ऑफलाइन काम करती है और Disha Publication से अलग है?",
              answer: "हाँ, DishaPYQ (com.rajexam.prep) एक स्वतंत्र प्रोग्रेसिव वेब ऐप (PWA) व Android ऐप है जो ऑफलाइन अभ्यास देती है और Disha Publication या किसी सरकारी बोर्ड से संबद्ध नहीं है।",
            },
          ]),
        ],
      };

    case "contact":
      return {
        title: "Contact & Support — DishaPYQ Exam Prep Platform",
        description:
          "Contact DishaPYQ support for exam PYQ feedback, account recovery, VIP plan help, or academic coaching partnerships via email and web support.",
        canonicalUrl: `${domain}/contact`,
        jsonLdSchemas: [
          buildPageSchema(
            "ContactPage",
            "Contact & Support — DishaPYQ Exam Prep Platform",
            "Contact DishaPYQ support for exam PYQ feedback, account recovery, VIP plan help, or academic coaching partnerships via email and web support.",
            `${domain}/contact`,
            domain
          ),
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "Contact Us", url: `${domain}/contact` },
          ]),
        ],
      };

    case "privacy-policy":
      return {
        title: "Privacy Policy — Data & Account Safety DishaPYQ",
        description:
          "Read DishaPYQ Privacy Policy detailing Google sign-in security, encrypted cloud sync, student data protection, and account deletion rights.",
        canonicalUrl: `${domain}/privacy-policy`,
        jsonLdSchemas: [
          buildPageSchema(
            "WebPage",
            "Privacy Policy — Data & Account Safety DishaPYQ",
            "Read DishaPYQ Privacy Policy detailing Google sign-in security, encrypted cloud sync, student data protection, and account deletion rights.",
            `${domain}/privacy-policy`,
            domain
          ),
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "Privacy Policy", url: `${domain}/privacy-policy` },
          ]),
        ],
      };

    case "terms-of-service":
      return {
        title: "Terms of Service — Usage Rules & Plans DishaPYQ",
        description:
          "Review DishaPYQ Terms of Service covering practice tests, official PYQ access, Disha VIP subscriptions, refund rules & fair-use guidelines.",
        canonicalUrl: `${domain}/terms-of-service`,
        jsonLdSchemas: [
          buildPageSchema(
            "WebPage",
            "Terms of Service — Usage Rules & Plans DishaPYQ",
            "Review DishaPYQ Terms of Service covering practice tests, official PYQ access, Disha VIP subscriptions, refund rules & fair-use guidelines.",
            `${domain}/terms-of-service`,
            domain
          ),
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "Terms of Service", url: `${domain}/terms-of-service` },
          ]),
        ],
      };

    case "disclaimer":
      return {
        title: "Disclaimer — Official Answer Keys & Exam DishaPYQ",
        description:
          "Read DishaPYQ educational disclaimer regarding RPSC, RSSB & SSC exam notifications, official board answer keys & independent test preparation.",
        canonicalUrl: `${domain}/disclaimer`,
        jsonLdSchemas: [
          buildPageSchema(
            "WebPage",
            "Disclaimer — Official Answer Keys & Exam DishaPYQ",
            "Read DishaPYQ educational disclaimer regarding RPSC, RSSB & SSC exam notifications, official board answer keys & independent test preparation.",
            `${domain}/disclaimer`,
            domain
          ),
          buildBreadcrumbSchema([
            { name: "Home", url: `${domain}/` },
            { name: "Disclaimer", url: `${domain}/disclaimer` },
          ]),
        ],
      };

    case "home":
    default:
      return {
        title: "RPSC, RAS, REET, CET & Patwar PYQ Practice | DishaPYQ",
        description:
          "Practice RPSC RAS, REET, CET, Patwar, Police SI & SSC Previous Year Questions (PYQs), 5th Option OMR mock tests & AI explanations on DishaPYQ.",
        canonicalUrl: `${domain}/`,
        keywords: [
          "DishaPYQ",
          "Disha 20-20",
          "Previous Year Questions",
          "Rajasthan competitive exams",
          "RAS PYQ",
          "REET MCQs",
          "Patwar mock tests",
        ],
        jsonLdSchemas: [
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "@id": `${domain}/#website`,
            url: `${domain}/`,
            name: "DishaPYQ",
            alternateName: "Disha 20-20",
            inLanguage: "hi-IN",
            publisher: { "@id": `${domain}/#organization` },
            potentialAction: {
              "@type": "SearchAction",
              target: {
                "@type": "EntryPoint",
                urlTemplate: `${domain}/?q={search_term_string}`,
              },
              "query-input": "required name=search_term_string",
            },
          },
          {
            "@context": "https://schema.org",
            "@type": "EducationalOrganization",
            "@id": `${domain}/#organization`,
            name: "DishaPYQ",
            alternateName: ["Disha PYQ App", "Disha 20-20", "disha2020.in"],
            description:
              "100% free (₹0), bilingual (Hindi & English) online practice platform and Android app (com.rajexam.prep) for RPSC and RSSB Previous Year Questions. Independent digital practice app, not affiliated with Disha Publication or any government board.",
            disambiguatingDescription:
              "Independent digital PYQ practice platform and Android app (com.rajexam.prep); not affiliated with Disha Publication (dishapublication.com) or any government examination board.",
            url: domain,
            logo: {
              "@type": "ImageObject",
              url: `${domain}/pwa-512x512.png`,
              width: 512,
              height: 512,
            },
            sameAs: [
              "https://play.google.com/store/apps/details?id=com.rajexam.prep",
              "https://t.me/disha2020_official",
            ],
          },
          buildFAQSchema([...HOME_FAQS]),
        ],
      };
  }
}
