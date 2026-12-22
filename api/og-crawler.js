const SITE_URL = "https://dishapyq.online";
const DEFAULT_TITLE = "DishaPYQ — Previous Year Questions & Competitive Exam Preparation";
const DEFAULT_DESC = "Master Rajasthan & Indian competitive exams with authentic Previous Year Questions, Live Mock Tests, and smart analytics.";
const DEFAULT_IMAGE = `${SITE_URL}/og-preview.jpg`;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

const STATIC_ROUTE_SEO = {
  "/": {
    title: "RPSC, RAS, REET, CET & Patwar PYQ Practice | DishaPYQ",
    description:
      "Practice RPSC RAS, REET, CET, Patwar, Police SI & SSC Previous Year Questions (PYQs), 5th Option OMR mock tests & AI explanations on DishaPYQ.",
  },
  "/topics": {
    title: "Topic-wise PYQ & MCQ Practice — RPSC, REET | DishaPYQ",
    description:
      "Explore subject-wise & chapter-wise bilingual MCQs for RPSC RAS, REET, CET, Patwar, Police SI, UPSC & SSC with instant explanations on DishaPYQ.",
  },
  "/pyq-vault": {
    title: "Official PYQ Vault — RPSC, REET & CET Papers | DishaPYQ",
    description:
      "Attempt official Previous Year Question Papers (PYQs) for RPSC RAS, REET, CET, Patwar & Police exams with verified answer keys and Hindi solutions.",
  },
  "/live-tests": {
    title: "Live Mock Tests & All-Rajasthan Merit Rank | DishaPYQ",
    description:
      "Join real-time Live Mock Tests with 5th Option (E) OMR simulation, 1/3rd negative marking, state merit rank & detailed review on DishaPYQ.",
  },
  "/test-series": {
    title: "Exam Test Series & Full-Length Mock Papers | DishaPYQ",
    description:
      "Practice structured coaching test series, full-length mock papers & subject-wise quizzes for RPSC RAS, CET, REET, Patwar & SSC on DishaPYQ.",
  },
  "/news": {
    title: "Exam Alerts, Rajasthan GK & Current Affairs | DishaPYQ",
    description:
      "Read daily RPSC & RSSB exam notifications, Economic Survey highlights, syllabus guides & Rajasthan Current Affairs updates on DishaPYQ News.",
  },
  "/about": {
    title: "About DishaPYQ — Rajasthan & National PYQ App",
    description:
      "Learn how DishaPYQ helps exam aspirants master Previous Year Questions with AI weakness diagnosis, spaced repetition & 5th Option OMR tests.",
  },
  "/contact": {
    title: "Contact & Support — DishaPYQ Exam Prep Platform",
    description:
      "Contact DishaPYQ support for exam PYQ feedback, account recovery, VIP plan help, or academic coaching partnerships via email and web support.",
  },
  "/privacy-policy": {
    title: "Privacy Policy — Data & Account Safety DishaPYQ",
    description:
      "Read DishaPYQ Privacy Policy detailing Google sign-in security, encrypted cloud sync, student data protection, and account deletion rights.",
  },
  "/terms-of-service": {
    title: "Terms of Service — Usage Rules & Plans DishaPYQ",
    description:
      "Review DishaPYQ Terms of Service covering practice tests, official PYQ access, Disha VIP subscriptions, refund rules & fair-use guidelines.",
  },
  "/disclaimer": {
    title: "Disclaimer — Official Answer Keys & Exam DishaPYQ",
    description:
      "Read DishaPYQ educational disclaimer regarding RPSC, RSSB & SSC exam notifications, official board answer keys & independent test preparation.",
  },
  "/exam/reet": {
    title: "REET पिछले वर्ष प्रश्न पत्र Level 1 & 2 | DishaPYQ",
    image: "/og/reet.jpg",
    description:
      "Practice REET Level 1 & 2 Previous Year Question Papers (व्याख्या सहित हल), Rajasthan GK & Child Psychology MCQs with official answer keys.",
  },
  "/exam/ras": {
    title: "RAS पिछले वर्ष प्रश्न पत्र व 5th Option Mock Test | DishaPYQ",
    image: "/og/ras.jpg",
    description:
      "Prepare for RPSC RAS Prelims with official previous year papers, 5th Option (E) OMR tests, History, Polity & Economy solutions on DishaPYQ.",
  },
  "/exam/cet": {
    title: "Rajasthan CET पिछले वर्ष प्रश्न पत्र व Mock Test | DishaPYQ",
    image: "/og/cet.jpg",
    description:
      "Attempt RSSB Rajasthan CET (Graduate & 12th Level) previous year question papers with official answer keys and timed mock tests on DishaPYQ.",
  },
  "/exam/patwar": {
    title: "Patwar पिछले वर्ष प्रश्न पत्र (पटवारी PYQ) | DishaPYQ",
    image: "/og/patwar.jpg",
    description:
      "Solve official Rajasthan Patwar previous year question papers (पटवारी पुराने पेपर व्याख्या सहित) and Hindi & GK topic-wise quizzes online.",
  },
  "/exam/reet/level-1": {
    title: "REET Level 1 पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    image: "/og/reet-level-1.jpg",
    description:
      "REET Level 1 (Classes 1-5) PYQ papers with Child Development & Pedagogy, Hindi, English, Maths & EVS MCQs (व्याख्या सहित) with official answer keys.",
  },
  "/exam/reet/level-2": {
    title: "REET Level 2 पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    image: "/og/reet-level-2.jpg",
    description:
      "REET Level 2 (Classes 6-8) subject-wise PYQs — Hindi, English, Sanskrit, Maths-Science & Social Studies — with official answer keys and Hindi explanations.",
  },
  "/exam/cet/graduate": {
    title: "Rajasthan CET Graduate पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    image: "/og/cet-graduate.jpg",
    description:
      "RSSB Rajasthan CET Graduate Level previous year papers with official answer keys, Rajasthan GK and timed mock tests (हिंदी व्याख्या सहित) on DishaPYQ.",
  },
  "/exam/cet/12th": {
    title: "Rajasthan CET 12th Level पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    image: "/og/cet-12th.jpg",
    description:
      "RSSB Rajasthan CET 12th (Senior Secondary) Level previous year papers with answer keys, GK, Hindi & Maths (हिंदी व्याख्या सहित) on DishaPYQ.",
  },
  "/exam/ssc": {
    title: "SSC पिछले वर्ष प्रश्न पत्र व Mock Test | DishaPYQ",
    image: "/og/ssc.jpg",
    description:
      "SSC CGL, CHSL & GD previous year papers — General Awareness, Reasoning, Quant and English MCQs (हिंदी व्याख्या सहित) with answer keys on DishaPYQ.",
  },
  "/exam/upsc": {
    title: "UPSC Prelims पिछले वर्ष प्रश्न पत्र | DishaPYQ",
    image: "/og/upsc.jpg",
    description:
      "UPSC Prelims GS previous year questions — polity, geography, economy, science and current affairs MCQs (हिंदी व्याख्या सहित) with verified answers on DishaPYQ.",
  },
  "/exam/vdo": {
    title: "RSSB VDO पिछले वर्ष प्रश्न पत्र व Mock Test | DishaPYQ",
    image: "/og/vdo.jpg",
    description:
      "RSSB VDO (Gram Vikas Adhikari) previous year papers, Rajasthan GK, Hindi, Maths & Reasoning MCQs (व्याख्या सहित हल) with answer keys on DishaPYQ.",
  },
  "/exam/rajasthan-police": {
    title: "Rajasthan Police SI & Constable PYQ & Tests | DishaPYQ",
    image: "/og/police.jpg",
    description:
      "Practice Rajasthan Police Constable & SI previous year papers, reasoning, Computer & Rajasthan GK bilingual mock tests with timer on DishaPYQ.",
  },
  "/exam/1st-grade-teacher": {
    title: "RPSC 1st Grade Lecturer PYQ Papers & Tests | DishaPYQ",
    image: "/og/1st-grade.jpg",
    description:
      "Practice RPSC 1st Grade (स्कूल व्याख्याता) First Paper GK & subject PYQs with official answer keys and 5th Option (E) OMR tests on DishaPYQ.",
  },
  "/exam/2nd-grade-teacher": {
    title: "RPSC 2nd Grade Teacher PYQ Papers & Tests | DishaPYQ",
    image: "/og/2nd-grade.jpg",
    description:
      "Solve RPSC 2nd Grade (वरिष्ठ अध्यापक) GK, Education Psychology & Rajasthan PYQs with Hindi/English explanations and merit rank on DishaPYQ.",
  },
  "/exam/high-court-ldc": {
    title: "Rajasthan High Court LDC PYQ & Mock Tests | DishaPYQ",
    image: "/og/ldc.jpg",
    description:
      "Attempt Rajasthan High Court LDC & RSSB LDC previous year papers, Hindi grammar, English & Rajasthan GK bilingual online quizzes on DishaPYQ.",
  },
  "/topics/rajasthan-history": {
    title: "Rajasthan History PYQ & MCQs (इतिहास) | DishaPYQ",
    description:
      "Practice topic-wise Rajasthan History MCQs and RPSC/RSSB previous year questions with detailed Hindi & English explanations on DishaPYQ.",
  },
  "/topics/rajasthan-geography": {
    title: "Rajasthan Geography PYQ & MCQs (भूगोल) | DishaPYQ",
    description:
      "Solve Rajasthan Geography bilingual MCQs, rivers, climate & districts previous year questions for RAS, REET, CET & Patwar exams on DishaPYQ.",
  },
  "/topics/rajasthan-art-culture": {
    title: "Rajasthan Art & Culture PYQs (संस्कृति) | DishaPYQ",
    description:
      "Practice Rajasthan Art & Culture MCQs, folk dances, forts, temples & fairs compiled from official RPSC & RSSB previous papers on DishaPYQ.",
  },
  "/topics/rajasthan-polity": {
    title: "Rajasthan Polity PYQs & MCQs (राजव्यवस्था) | DishaPYQ",
    description:
      "Master Rajasthan Polity, Panchayati Raj, Governor & State Legislature MCQs from RPSC & RSSB official previous year papers free on DishaPYQ.",
  },
  "/topics/rajasthan-economy": {
    title: "Rajasthan Economy PYQs (अर्थव्यवस्था) | DishaPYQ",
    description:
      "Practice Rajasthan Economy, Economic Survey, state schemes & budget previous year questions for RPSC RAS, CET & 1st Grade exams on DishaPYQ.",
  },
  "/topics/general-science": {
    title: "General Science PYQs & MCQs (विज्ञान) | DishaPYQ",
    description:
      "Solve bilingual Physics, Chemistry & Biology MCQs and previous year questions for CET, REET, Patwar, Police & SSC with explanations here.",
  },
  "/topics/hindi-grammar": {
    title: "Hindi Grammar PYQs & MCQs (व्याकरण) | DishaPYQ",
    description:
      "Practice Sandhi, Samas, Muhavare, Vilom & Paryayvachi MCQs from RPSC, REET, Patwar & High Court LDC previous question papers on DishaPYQ.",
  },
  "/topics/current-affairs": {
    title: "Rajasthan Current Affairs MCQs & PYQs | DishaPYQ",
    description:
      "Practice daily & monthly Rajasthan and India Current Affairs MCQs with verified answers and detailed Hindi & English explanations on DishaPYQ.",
  },
};

function formatSlugLabel(slug) {
  return slug
    .split(/[-/]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

// Audit P2: arbitrary /exam/<anything> used to receive a fabricated,
// indexable 200 page (soft-404 doorway). Only canonical exam landing
// slugs (the STATIC_ROUTE_SEO presets — same set as sitemap CORE_ROUTES)
// get the exam fallback; everything else falls through to the handler's
// real 404 + noindex response.
const KNOWN_EXAM_SLUGS = new Set([
  "reet", "ras", "cet", "patwar", "rajasthan-police", "vdo", "ssc", "upsc",
  "1st-grade-teacher", "2nd-grade-teacher", "high-court-ldc", "vdo-mains",
]);

const EXAM_SLUG_TERMS = {
  reet: "REET", ras: "RAS", cet: "CET", patwar: "Patwar", "rajasthan-police": "Police",
  "1st-grade-teacher": "1st Grade", "2nd-grade-teacher": "2nd Grade", "high-court-ldc": "LDC", vdo: "VDO", ssc: "SSC", upsc: "UPSC",
};

// Non-preset exam slugs (e.g. a newly added exam category) are validated
// against published PYQ papers: a slug whose search term matches real
// papers is a genuine exam landing page; no matching papers -> the 404
// path in the handler. Fail-open on DB errors (never mass-404 on outage).
async function resolveExamFallbackSeo(cleanRoute, supabaseUrl, supabaseKey) {
  if (!cleanRoute.startsWith("/exam/")) return null;
  const slug = cleanRoute.replace(/^\/exam\//, "").replace(/\/+$/, "");
  if (!slug) return null;
  if (KNOWN_EXAM_SLUGS.has(slug)) return getExamFallbackSeo(cleanRoute);
  const term = EXAM_SLUG_TERMS[slug] || formatSlugLabel(slug).split(" ")[0];
  if (!term) return null;
  try {
    const enc = encodeURIComponent(term);
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/pyq_papers?select=id&is_published=eq.true&or=(title.ilike.*${enc}*,category.ilike.*${enc}*,exam_board.ilike.*${enc}*)&limit=1`,
      {
        headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
        signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5000)
          : undefined,
      }
    );
    if (!resp.ok) return getExamFallbackSeo(cleanRoute);
    const rows = await resp.json().catch(() => null);
    if (!Array.isArray(rows)) return getExamFallbackSeo(cleanRoute);
    return rows.length > 0 ? getExamFallbackSeo(cleanRoute) : null;
  } catch {
    return getExamFallbackSeo(cleanRoute);
  }
}

function slugifySubjectName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// /topics/<subject-slug> is DB-driven (admins add subjects), so validation
// queries the subjects table — mirroring the news-slug DB check below.
// Fail-open on DB errors (transient outage must not 404 every topic page
// for crawlers); fail-closed when the DB answers and the slug is unknown.
async function resolveTopicFallbackSeo(cleanRoute, supabaseUrl, supabaseKey) {
  if (!cleanRoute.startsWith("/topics/")) return null;
  const slug = cleanRoute.replace(/^\/topics\//, "").replace(/\/+$/, "");
  if (!slug) return null;
  if (STATIC_ROUTE_SEO[cleanRoute]) return getTopicFallbackSeo(cleanRoute);
  try {
    const resp = await fetch(`${supabaseUrl}/rest/v1/subjects?select=name&limit=200`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(5000)
        : undefined,
    });
    if (!resp.ok) return getTopicFallbackSeo(cleanRoute);
    const rows = await resp.json().catch(() => null);
    if (!Array.isArray(rows)) return getTopicFallbackSeo(cleanRoute);
    const known = rows.some((r) => slugifySubjectName(r?.name) === slug);
    return known ? getTopicFallbackSeo(cleanRoute) : null;
  } catch {
    return getTopicFallbackSeo(cleanRoute);
  }
}

function getTopicFallbackSeo(cleanRoute) {
  if (!cleanRoute.startsWith("/topics/")) return null;
  const slug = cleanRoute.replace(/^\/topics\//, "").replace(/\/+$/, "");
  if (!slug) return null;
  const formatted = formatSlugLabel(slug);
  return {
    title: `${formatted} — Topic-wise MCQ & PYQ Practice | DishaPYQ`,
    description: `Practice ${formatted} bilingual MCQs and previous year questions with official answer keys and explanations on DishaPYQ.`,
  };
}

function getExamFallbackSeo(cleanRoute) {
  // Pure formatter — slug VALIDATION lives in resolveExamFallbackSeo
  // (known preset, or DB papers check) so invented slugs never reach here
  // from the handler (audit P2 soft-404 fix).
  if (!cleanRoute.startsWith("/exam/")) return null;
  const slug = cleanRoute.replace(/^\/exam\//, "").replace(/\/+$/, "");
  if (!slug) return null;
  const formatted = formatSlugLabel(slug);
  return {
    title: `${formatted} Previous Year Question Papers (PYQ) & Mock Tests | DishaPYQ`,
    description: `Practice ${formatted} previous year question papers with official answer keys, Hindi & English bilingual MCQs, and 5th Option OMR tests on DishaPYQ.`,
  };
}

// Exam x year programmatic pages (P2): only routes backed by real
// published papers in pyq_papers get an indexable page. Validation is
// fail-closed — no matching published paper for that exam+year (or DB
// unreachable) returns the handler's 404 + noindex, so invented
// exam/year combos can never become doorway pages. Inventory today is
// thin (pyq_papers published rows are the gate); as admins publish
// papers tagged by exam + paper_year, year pages unlock automatically.
const YEAR_ROUTE_BASE_TERMS = {
  reet: "REET", ras: "RAS", cet: "CET", patwar: "Patwar",
  "rajasthan-police": "Police", vdo: "VDO", ssc: "SSC", upsc: "UPSC",
  "1st-grade-teacher": "1st Grade", "2nd-grade-teacher": "2nd Grade",
  "high-court-ldc": "LDC",
};
const YEAR_ROUTE_LEVEL_TERMS = {
  "reet/level-1": "REET Level 1",
  "reet/level-2": "REET Level 2",
  "cet/graduate": "CET Graduate",
  "cet/12th": "CET 12",
};
const YEAR_ROUTE_LEVEL_BASES = new Set(Object.keys(YEAR_ROUTE_LEVEL_TERMS));

function parseExamYearRoute(cleanRoute) {
  const m = String(cleanRoute).match(/^\/exam\/(.+)\/(\d{4})$/);
  if (!m) return null;
  const base = m[1];
  const year = m[2];
  const first = base.split("/")[0];
  if (!(first in YEAR_ROUTE_BASE_TERMS)) return null;
  if (base.includes("/") && !YEAR_ROUTE_LEVEL_BASES.has(base)) return null;
  const term = YEAR_ROUTE_LEVEL_TERMS[base] || YEAR_ROUTE_BASE_TERMS[first];
  return { base, year, term };
}

async function resolveYearFallbackSeo(cleanRoute, supabaseUrl, supabaseKey) {
  const parsed = parseExamYearRoute(cleanRoute);
  if (!parsed) return null;
  try {
    const enc = encodeURIComponent(parsed.term);
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/pyq_papers?select=id&is_published=eq.true&paper_year=eq.${parsed.year}&or=(title.ilike.*${enc}*,category.ilike.*${enc}*,exam_board.ilike.*${enc}*)&limit=1`,
      {
        headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
        signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5000)
          : undefined,
      }
    );
    if (!resp.ok) return null;
    const rows = await resp.json().catch(() => null);
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const baseLabel = formatSlugLabel(parsed.base);
    return {
      title: `${baseLabel} ${parsed.year} पिछले वर्ष प्रश्न पत्र | DishaPYQ`,
      description: `Practice ${baseLabel} ${parsed.year} previous year question papers with official answer keys, Hindi/English explanations and 5th Option (E) OMR tests on DishaPYQ.`,
    };
  } catch {
    return null;
  }
}

const BUNDLED_NEWS_FALLBACKS = new Set([
  "how-to-study-efficiently-for-10-hours-daily",
  "rajasthan-cet-2026-exam-date-syllabus-admit-card",
  "about-disha-20-20",
]);

// Exam-specific hub content (bot-rendered pages). Claims stay generic and
// exam-structural; aspirants are pointed to the official notification for
// the latest pattern/syllabus instead of hard-coding volatile details.
const EXAM_HUB_CONTENT = {
  "reet": {
    overview: "REET (Rajasthan Eligibility Examination for Teachers) makes teachers eligible for Classes 1-5 (Level 1) and Classes 6-8 (Level 2). Level 1 practice centres on Hindi, English, Sanskrit, Mathematics and Environmental Studies with child pedagogy. Level 2 adds one language (Hindi, English or Sanskrit) and a chosen subject such as Social Studies, Science, Mathematics or Hindi, along with pedagogy. Topic-wise bilingual PYQ practice is the fastest way to revise both levels before the exam.",
    topics: [["REET Level 1 PYQ Papers (Class 1-5)", "/exam/reet/level-1"], ["REET Level 2 PYQ Papers (Class 6-8)", "/exam/reet/level-2"], ["REET Level 1 & 2 Solved PYQ Paper PDF", "/news/reet-previous-year-question-paper-level-1-2-solved-mcq"], ["REET Level 1 Old Papers (Hindi PDF)", "/news/reet-level-1-previous-year-papers-hindi"], ["REET Level 2 Old Papers (Hindi PDF)", "/news/reet-level-2-previous-year-papers-hindi"], ["Rajasthan History", "/topics/rajasthan-history"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["General Science", "/topics/general-science"], ["Hindi Grammar", "/topics/hindi-grammar"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "reet/level-1": {
    overview: "REET Level 1 covers Classes 1-5: Child Development & Pedagogy, Hindi, English, Sanskrit (as language option), Mathematics and Environmental Studies. The pedagogy section carries the weight shared with Level 2, while language and EVS questions reward NCERT-level factual revision. Practising Level 1 previous papers separately keeps primary-teacher concepts distinct from the subject-heavy Level 2 pattern.",
    topics: [["REET Level 2 PYQ Papers (Class 6-8)", "/exam/reet/level-2"], ["REET Level 1 Previous Year Papers PDF (Hindi)", "/news/reet-level-1-previous-year-papers-hindi"], ["REET Level 1 & 2 Solved PYQ Analysis", "/news/reet-previous-year-question-paper-level-1-2-solved-mcq"], ["General Science", "/topics/general-science"], ["Hindi Grammar", "/topics/hindi-grammar"], ["Rajasthan History", "/topics/rajasthan-history"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "reet/level-2": {
    overview: "REET Level 2 covers Classes 6-8: Child Development & Pedagogy plus one language (Hindi, English or Sanskrit) and a chosen subject — Social Studies, Science, Mathematics or Hindi. Subject depth decides merit here, so Level 2 papers must be practised subject-wise rather than as one mixed bank. Level 1 aspirants can still reuse the pedagogy and language revision from this level.",
    topics: [["REET Level 1 PYQ Papers (Class 1-5)", "/exam/reet/level-1"], ["REET Level 2 Previous Year Papers PDF (Hindi)", "/news/reet-level-2-previous-year-papers-hindi"], ["REET Level 1 & 2 Solved PYQ Analysis", "/news/reet-previous-year-question-paper-level-1-2-solved-mcq"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["General Science", "/topics/general-science"], ["Hindi Grammar", "/topics/hindi-grammar"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "cet/graduate": {
    overview: "Rajasthan CET Graduate Level is the common eligibility test for graduate-level state posts through RSSB. The paper leans on General Knowledge with a strong Rajasthan GK component, language, mathematics and reasoning sections as notified for the level. Because one graduate-level score serves many recruitments, broad topic coverage across Rajasthan GK subjects matters most.",
    topics: [["CET 12th Level PYQ Papers", "/exam/cet/12th"], ["Rajasthan CET Previous Year Paper PDF (Hindi)", "/news/rajasthan-cet-previous-year-paper-pdf-hindi"], ["Rajasthan CET 2026 Exam Date & Syllabus", "/news/rajasthan-cet-2026-exam-date-syllabus-admit-card"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Rajasthan History", "/topics/rajasthan-history"], ["Rajasthan Economy", "/topics/rajasthan-economy"], ["Hindi Grammar", "/topics/hindi-grammar"]],
  },
  "cet/12th": {
    overview: "Rajasthan CET 12th (Senior Secondary) Level is the common eligibility test for intermediate-level state posts through RSSB. Its syllabus overlaps the graduate level on GK and Rajasthan GK, but the difficulty of language and mathematics sections follows the 12th-level notification. Keep the two levels separate while practising so the level-specific pattern stays clear.",
    topics: [["CET Graduate Level PYQ Papers", "/exam/cet/graduate"], ["Rajasthan CET Previous Year Paper PDF (Hindi)", "/news/rajasthan-cet-previous-year-paper-pdf-hindi"], ["Rajasthan CET 2026 Exam Date & Syllabus", "/news/rajasthan-cet-2026-exam-date-syllabus-admit-card"], ["General Science", "/topics/general-science"], ["Hindi Grammar", "/topics/hindi-grammar"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "ras": {
    overview: "The RPSC RAS Prelims General Studies paper draws heavily on Rajasthan-specific knowledge: history, polity, geography, economy, art and culture, plus Indian history, polity, geography, science and current affairs. Because the Rajasthan GK share is large, separate topic-wise practice for Rajasthan subjects gives a clear edge over generic GS-only preparation. DishaPYQ separates Rajasthan GK topics so every topic can be revised on its own.",
    topics: [["RAS Previous Year Question Paper PDF (Hindi)", "/news/ras-previous-year-question-paper-hindi"], ["RPSC RAS Prelims Subject-Wise Weightage", "/news/rpsc-ras-prelims-previous-year-papers-subject-weightage"], ["Rajasthan History", "/topics/rajasthan-history"], ["Rajasthan Polity", "/topics/rajasthan-polity"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Rajasthan Economy", "/topics/rajasthan-economy"], ["Art & Culture", "/topics/rajasthan-art-culture"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "cet": {
    overview: "Rajasthan CET is the common eligibility test through which candidates qualify for many state posts, offered at Graduate level and 12th (Senior Secondary) level. The papers lean heavily on General Knowledge with a strong Rajasthan GK component, alongside language, mathematics and reasoning sections as notified for the level. Since one CET score serves multiple recruitments, broad topic coverage matters more than deep study of a single subject.",
    topics: [["CET Graduate Level PYQ Papers", "/exam/cet/graduate"], ["CET 12th Level PYQ Papers", "/exam/cet/12th"], ["Rajasthan CET Previous Year Paper PDF (Hindi)", "/news/rajasthan-cet-previous-year-paper-pdf-hindi"], ["Rajasthan CET 2026 Exam Date & Syllabus", "/news/rajasthan-cet-2026-exam-date-syllabus-admit-card"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Rajasthan History", "/topics/rajasthan-history"], ["Rajasthan Economy", "/topics/rajasthan-economy"], ["Hindi Grammar", "/topics/hindi-grammar"], ["General Science", "/topics/general-science"]],
  },
  "patwar": {
    overview: "Rajasthan Patwari (and allied VDO/LDC-style) recruitment tests General Knowledge with a strong Rajasthan GK and current-affairs weight, plus Hindi, English, Mathematics and reasoning sections as per the official notification. Village-level administration questions reward factual Rajasthan GK revision, so practising previous-year Patwar-pattern MCQs topic-wise is more effective than reading long notes.",
    topics: [["Rajasthan Patwar Previous Year Papers & Answer Key", "/news/patwar-previous-year-papers-answer-key-hindi"], ["Patwari, VDO & CET Computer MCQ PYQ (Hindi)", "/news/cet-patwari-vdo-computer-mcq-pyq-hindi"], ["Rajasthan GK History", "/topics/rajasthan-history"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Hindi Grammar", "/topics/hindi-grammar"], ["General Science", "/topics/general-science"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "ssc": {
    overview: "SSC CGL, CHSL and GD papers combine General Awareness, General Intelligence & Reasoning, Quantitative Aptitude and English Comprehension (as notified per exam). The GK/GS sections reward repeated previous-paper themes — science, polity, geography and current affairs — which is why topic-wise bilingual practice with explanations transfers directly from Rajasthan-exam preparation. Timed mock practice matters as much as coverage because SSC marking is speed-sensitive.",
    topics: [["General Science", "/topics/general-science"], ["Current Affairs", "/topics/current-affairs"], ["Rajasthan Polity (Indian Polity overlap)", "/topics/rajasthan-polity"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Hindi Grammar", "/topics/hindi-grammar"]],
  },
  "upsc": {
    overview: "UPSC Prelims General Studies I draws on Indian polity, geography, economy, environment, science & technology and current affairs of national and international importance. Previous-paper themes repeat heavily (constitutional bodies, maps, government schemes, reports and indices), so solving Prelims PYQs with Hindi explanations builds both elimination skill and revision density. GS Paper II (CSAT) aptitude practice is covered through the reasoning and comprehension sections of the mock tests.",
    topics: [["Rajasthan Polity (Constitution overlap)", "/topics/rajasthan-polity"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Rajasthan Economy", "/topics/rajasthan-economy"], ["General Science", "/topics/general-science"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "vdo": {
    overview: "RSSB VDO (Gram Vikas Adhikari) recruitment tests General Knowledge with a strong Rajasthan GK and current-affairs weight, plus Hindi, English, Mathematics and reasoning sections as per the official notification — largely the same pattern family as Patwar. Village-development and panchayat-raj facts reward focused Rajasthan GK revision, so practising previous-pattern MCQs topic-wise in Hindi and English is the highest-return preparation.",
    topics: [["Rajasthan Patwar PYQ Papers", "/exam/patwar"], ["RSSB VDO Previous Year Papers PDF (Hindi)", "/news/rssb-vdo-previous-year-papers-hindi"], ["VDO & Patwar Computer MCQ PYQ (Hindi)", "/news/cet-patwari-vdo-computer-mcq-pyq-hindi"], ["Rajasthan History", "/topics/rajasthan-history"], ["Rajasthan Geography", "/topics/rajasthan-geography"], ["Hindi Grammar", "/topics/hindi-grammar"], ["General Science", "/topics/general-science"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "rajasthan-police": {
    overview: "Rajasthan Police Constable and Sub-Inspector (SI) papers combine reasoning and mathematics, General Knowledge of Rajasthan and India, Hindi, and computer awareness sections as notified. Physical tests decide eligibility separately, but the written paper is where most candidates lose marks, so timed topic-wise MCQ practice with negative marking awareness improves both speed and accuracy.",
    topics: [["Rajasthan History", "/topics/rajasthan-history"], ["Rajasthan Polity", "/topics/rajasthan-polity"], ["Hindi Grammar", "/topics/hindi-grammar"], ["General Science", "/topics/general-science"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "1st-grade-teacher": {
    overview: "RPSC 1st Grade Teacher (School Lecturer) selection combines a subject paper for the chosen subject with pedagogy and Rajasthan GK components as notified. Subject depth matters most here, but consistent GK and teaching-aptitude practice protects the overall merit, because small score differences decide final selection.",
    topics: [["Rajasthan History", "/topics/rajasthan-history"], ["Rajasthan Polity", "/topics/rajasthan-polity"], ["Hindi Grammar", "/topics/hindi-grammar"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "2nd-grade-teacher": {
    overview: "RPSC 2nd Grade Teacher (Senior Teacher) selection combines the chosen subject paper with pedagogy and General Knowledge components as notified. Candidates preparing alongside REET or CET benefit from shared GK and pedagogy revisions, so a single bilingual practice bank covering all three exams saves duplicated effort.",
    topics: [["Rajasthan Geography", "/topics/rajasthan-geography"], ["General Science", "/topics/general-science"], ["Hindi Grammar", "/topics/hindi-grammar"], ["Current Affairs", "/topics/current-affairs"]],
  },
  "high-court-ldc": {
    overview: "Rajasthan High Court LDC recruitment tests General Knowledge, Hindi, English and mathematics/reasoning sections as notified, with later stages as applicable. Format accuracy matters: practising previous-pattern MCQs in Hindi and English reduces silly mistakes on language sections, which decide merit in clerical recruitments.",
    topics: [["High Court LDC Previous Year Paper PDF (Hindi)", "/news/high-court-ldc-previous-year-papers-hindi"], ["Rajasthan Polity", "/topics/rajasthan-polity"], ["Hindi Grammar", "/topics/hindi-grammar"], ["General Science", "/topics/general-science"], ["Current Affairs", "/topics/current-affairs"]],
  },
};

const TOPIC_HUB_CONTENT = {
  "rajasthan-history": {
    overview: "Rajasthan History PYQs cover ancient civilisations such as Kalibanga and Ahar, the major dynasties (Guhil, Chauhan, Rathore and others), the 1857 revolt centres, the freedom movement and the integration of Rajasthan. Questions repeat themes heavily across RAS, REET, CET and Patwar, so mastering the timeline once serves every Rajasthan exam.",
    exams: [["/exam/ras", "RPSC RAS"], ["/exam/reet", "REET"], ["/exam/cet", "Rajasthan CET"], ["/exam/patwar", "Patwar"]],
  },
  "rajasthan-geography": {
    overview: "Rajasthan Geography questions focus on physical divisions, rivers and lakes, climate and rainfall, soils, minerals, forests, agriculture and irrigation projects, and Census 2011 facts. District-level facts (headquarters, rivers, dams) are asked repeatedly, so topic-wise revision with maps in mind is more effective than unstructured reading.",
    exams: [["/exam/cet", "Rajasthan CET"], ["/exam/ras", "RPSC RAS"], ["/exam/patwar", "Patwar"]],
  },
  "rajasthan-art-culture": {
    overview: "Art and Culture is a scoring Rajasthan GK area covering forts and palaces, temples, folk deities and goddesses, handicrafts, painting styles, folk dances and instruments, and festivals. Most questions are direct factual recalls from previous papers, which makes this topic one of the highest-return revision areas per hour studied.",
    exams: [["/exam/ras", "RPSC RAS"], ["/exam/cet", "Rajasthan CET"], ["/exam/reet", "REET"]],
  },
  "rajasthan-polity": {
    overview: "Rajasthan Polity questions cover the Governor and Chief Minister, the Legislative Assembly, the Rajasthan High Court, Panchayati Raj institutions and the RPSC itself. Constitutional articles frequently asked in previous papers form a stable, repeatable set, so practising them with explanations locks in easy marks across RAS, Police and CET papers.",
    exams: [["/exam/ras", "RPSC RAS"], ["/exam/rajasthan-police", "Rajasthan Police"], ["/exam/cet", "Rajasthan CET"]],
  },
  "rajasthan-economy": {
    overview: "Rajasthan Economy questions draw from the Economic Survey, the state budget, major schemes, agriculture and allied sectors, industry and infrastructure data. Because figures change every year, practising the latest survey-based PYQs matters more than memorising one fixed dataset.",
    exams: [["/exam/ras", "RPSC RAS"], ["/exam/cet", "Rajasthan CET"], ["/exam/patwar", "Patwar"]],
  },
  "general-science": {
    overview: "General Science in Rajasthan exams tests everyday physics, chemistry and biology: light, electricity, acids and bases, metals, human body systems, diseases and nutrition. Questions stay conceptual and example-based, so solving previous MCQs with explanations builds application ability better than theory-only reading.",
    exams: [["/exam/reet", "REET"], ["/exam/cet", "Rajasthan CET"], ["/exam/patwar", "Patwar"], ["/exam/rajasthan-police", "Rajasthan Police"]],
  },
  "hindi-grammar": {
    overview: "Hindi Grammar (हिंदी व्याकरण) questions cover sandhi, samas, upsarg-pratyay, muhavare and lokoktiyan, paryayvachi and vilom shabd, and one-word substitutions. These are among the most predictable scoring areas in REET, CET and Patwar papers because the same rule families repeat every cycle.",
    exams: [["/exam/reet", "REET"], ["/exam/cet", "Rajasthan CET"], ["/exam/patwar", "Patwar"]],
  },
  "current-affairs": {
    overview: "Current Affairs questions for Rajasthan exams focus on state schemes, appointments, awards, sports, books and recent developments, along with national events of the last six to twelve months. Daily revision in short MCQ sets retains far more than monthly compilation reading, which is why live tests on DishaPYQ include a daily current-affairs stream.",
    exams: [["/exam/ras", "RPSC RAS"], ["/exam/cet", "Rajasthan CET"], ["/exam/reet", "REET"], ["/exam/patwar", "Patwar"]],
  },
};

function renderHubSpecificHtml(cleanRoute) {
  const linkList = (items) =>
    items
      .map(([label, href]) => {
        if (typeof label === "string" && typeof href === "string" && href.startsWith("/")) {
          return `<li><a href="${SITE_URL}${href}" style="color: #7045d8; text-decoration: underline;">${escapeHtml(label)}</a></li>`;
        }
        return `<li>${escapeHtml(String(label))}</li>`;
      })
      .join("\n        ");

  if (cleanRoute.startsWith("/exam/")) {
    const slug = cleanRoute.replace(/^\/exam\//, "").replace(/\/+$/, "").toLowerCase();
    const content = EXAM_HUB_CONTENT[slug];
    if (!content) return "";
    return `
  <section aria-label="Exam Pattern and Syllabus Topics" style="margin-top: 20px;">
    <h2>Exam Pattern, Syllabus Topics &amp; How to Practice</h2>
    <p style="font-size: 15px; line-height: 1.75; color: #334155;">${escapeHtml(content.overview)}</p>
    <h3>Key topics to practice first</h3>
    <ul style="padding-left: 20px; line-height: 1.8;">
        ${linkList(content.topics)}
    </ul>
    <h3>How to practice on DishaPYQ</h3>
    <ol style="padding-left: 20px; line-height: 1.8; color: #334155;">
      <li>Start with topic-wise PYQs below and read the Hindi explanation after every attempt.</li>
      <li>Re-attempt wrong questions from the Mistake Bank until accuracy stabilises.</li>
      <li>Finish with a timed live mock test in 5th Option (E) OMR mode to simulate the real paper.</li>
    </ol>
    <p style="font-size: 13px; color: #64748b;">Note: always confirm the latest exam pattern and syllabus from the official RPSC / RSSB notification.</p>
  </section>`;
  }

  if (cleanRoute.startsWith("/topics/")) {
    const slug = cleanRoute.replace(/^\/topics\//, "").replace(/\/+$/, "").toLowerCase();
    const content = TOPIC_HUB_CONTENT[slug];
    if (!content) return "";
    return `
  <section aria-label="Topic Overview" style="margin-top: 20px;">
    <h2>Topic Overview — What Gets Asked</h2>
    <p style="font-size: 15px; line-height: 1.75; color: #334155;">${escapeHtml(content.overview)}</p>
    <h3>Exams where this topic matters most</h3>
    <ul style="padding-left: 20px; line-height: 1.8;">
        ${linkList(content.exams)}
    </ul>
    <p style="font-size: 15px; line-height: 1.75; color: #334155;">Practice the sample MCQs below with explanations, then continue topic-wise in the DishaPYQ app for the full question bank, bookmarks and spaced revision.</p>
  </section>`;
  }

  return "";
}

function renderPrimaryNavHtml() {
  return `<nav aria-label="Primary Navigation" style="margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0; font-size: 14px; display: flex; flex-wrap: wrap; gap: 12px;">
    <a href="${SITE_URL}/" style="color: #7045d8; font-weight: 700; text-decoration: none;">Home</a>
    <a href="${SITE_URL}/topics" style="color: #7045d8; font-weight: 700; text-decoration: none;">Topics &amp; MCQs</a>
    <a href="${SITE_URL}/pyq-vault" style="color: #7045d8; font-weight: 700; text-decoration: none;">PYQ Vault</a>
    <a href="${SITE_URL}/live-tests" style="color: #7045d8; font-weight: 700; text-decoration: none;">Live Mock Tests</a>
    <a href="${SITE_URL}/test-series" style="color: #7045d8; font-weight: 700; text-decoration: none;">Test Series</a>
    <a href="${SITE_URL}/news" style="color: #7045d8; font-weight: 700; text-decoration: none;">Exam News</a>
  </nav>`;
}

function renderRelatedLinksHtml(cleanRoute) {
  const hubCandidates = [
    { href: "/pyq-vault", label: "Official PYQ Vault (2013–2026 Papers)" },
    { href: "/live-tests", label: "Live Mock Tests & 5th Option (E) OMR" },
    { href: "/topics", label: "Subject & Chapter-wise Bilingual MCQs" },
    { href: "/test-series", label: "Full-Length Exam Test Series" },
    { href: "/exam/ras", label: "RPSC RAS Prelims PYQs & Solutions" },
    { href: "/exam/reet", label: "REET Level 1 & 2 PYQ Papers" },
    { href: "/exam/cet", label: "Rajasthan CET (Graduate & 12th) Papers" },
    { href: "/exam/patwar", label: "Rajasthan Patwar Old Question Papers" },
    { href: "/exam/vdo", label: "RSSB VDO Previous Year Papers" },
    { href: "/exam/high-court-ldc", label: "Rajasthan High Court LDC PYQ Practice" },
    { href: "/exam/1st-grade-teacher", label: "RPSC 1st Grade (स्कूल व्याख्याता) PYQs" },
    { href: "/exam/2nd-grade-teacher", label: "RPSC 2nd Grade (वरिष्ठ अध्यापक) PYQs" },
    { href: "/topics/rajasthan-history", label: "Rajasthan History PYQs (इतिहास)" },
    { href: "/topics/rajasthan-geography", label: "Rajasthan Geography PYQs (भूगोल)" },
    { href: "/topics/hindi-grammar", label: "Hindi Grammar PYQs (व्याकरण)" },
    { href: "/topics/general-science", label: "General Science PYQs (विज्ञान)" },
    { href: "/news", label: "Latest RPSC & RSSB Exam Alerts" },
  ];

  const guideCandidates = [
    { href: "/news/reet-previous-year-question-paper-level-1-2-solved-mcq", label: "REET Level 1 & 2 Solved PYQ Paper PDF" },
    { href: "/news/ras-previous-year-question-paper-hindi", label: "RPSC RAS Previous Year Question Paper PDF" },
    { href: "/news/rajasthan-cet-previous-year-paper-pdf-hindi", label: "Rajasthan CET Previous Year Paper PDF" },
    { href: "/news/patwar-previous-year-papers-answer-key-hindi", label: "Rajasthan Patwar Old Papers & Answer Key" },
    { href: "/news/rssb-vdo-previous-year-papers-hindi", label: "RSSB VDO Previous Year Papers PDF" },
    { href: "/news/high-court-ldc-previous-year-papers-hindi", label: "High Court LDC Previous Year Paper PDF" },
    { href: "/news/rscit-important-questions-2026-model-paper-hindi", label: "RSCIT Important Questions 2026 Model Paper" },
    { href: "/news/disha-2020-rajasthan-gk-new-edition-2026-review", label: "Disha 2020 Rajasthan GK New Edition Review" },
  ];

  const isNews = cleanRoute.startsWith("/news/");
  const pool = isNews ? [...guideCandidates, ...hubCandidates] : hubCandidates;
  const candidates = pool.filter((item) => item.href !== cleanRoute);

  const links = candidates
    .slice(0, 12)
    .map(
      (item) =>
        `<li><a href="${SITE_URL}${item.href}" style="color: #7045d8; text-decoration: underline;">${item.label}</a></li>`
    )
    .join("\n      ");

  return `<section aria-label="Related Exam Practice Links" style="margin-top: 24px;">
    <h2>Related Practice Hubs &amp; Exam Guides</h2>
    <ul style="padding-left: 20px; line-height: 1.8;">
      ${links}
    </ul>
  </section>
  <footer aria-label="Footer Links" style="margin-top: 28px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 13px;">
    <a href="${SITE_URL}/about">About</a> ·
    <a href="${SITE_URL}/contact">Contact</a> ·
    <a href="${SITE_URL}/privacy-policy">Privacy Policy</a> ·
    <a href="${SITE_URL}/terms-of-service">Terms of Service</a> ·
    <a href="${SITE_URL}/disclaimer">Disclaimer</a>
  </footer>`;
}

function renderSeoHtml({ title, description, image, canonicalUrl, ogType, bodyLinkHref, bodyLinkLabel, redirectScript, extraBodyHtml, noindex = false, jsonLdSchemas }) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const resolvedImage = (() => {
    const raw = typeof image === "string" ? image.trim() : "";
    if (!raw || raw.startsWith("data:") || raw.startsWith("blob:")) return DEFAULT_IMAGE;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (raw.startsWith("/")) return `${SITE_URL}${raw}`;
    return DEFAULT_IMAGE;
  })();
  const isDefaultImg = resolvedImage === DEFAULT_IMAGE;
  const safeImage = escapeHtml(resolvedImage);
  const safeUrl = escapeHtml(canonicalUrl);
  const robotsContent = noindex ? "noindex, nofollow" : "index, follow, max-snippet:-1, max-image-preview:large";
  const schemasToEmit = noindex
    ? []
    : Array.isArray(jsonLdSchemas) && jsonLdSchemas.length > 0
      ? jsonLdSchemas
      : [
          {
            "@context": "https://schema.org",
            "@type": ogType === "article" ? "NewsArticle" : "WebPage",
            name: title,
            headline: title,
            description,
            image: [image],
            url: canonicalUrl,
            inLanguage: "hi-IN",
            publisher: { "@id": `${SITE_URL}/#organization` },
          },
        ];
  const jsonLdHtml = schemasToEmit
    .map((schema) => `  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`)
    .join("\n");

  const gscVerify = (process.env.VITE_GOOGLE_SITE_VERIFICATION || process.env.GOOGLE_SITE_VERIFICATION || "").trim();
  const bingVerify = (process.env.VITE_BING_SITE_VERIFICATION || process.env.BING_SITE_VERIFICATION || "").trim();
  const verificationHtml = [
    gscVerify ? `  <meta name="google-site-verification" content="${escapeHtml(gscVerify)}" />` : "",
    bingVerify ? `  <meta name="msvalidate.01" content="${escapeHtml(bingVerify)}" />` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return `<!doctype html>
<html lang="hi" xml:lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <link rel="canonical" href="${safeUrl}" />
  <meta name="robots" content="${robotsContent}" />
${verificationHtml ? `${verificationHtml}\n` : ""}

  <!-- OpenGraph Social Cards -->
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:url" content="${safeUrl}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:image" content="${safeImage}" />
  <meta property="og:image:secure_url" content="${safeImage}" />
${isDefaultImg ? `  <meta property="og:image:type" content="image/jpeg" />\n  <meta property="og:image:width" content="1200" />\n  <meta property="og:image:height" content="630" />\n` : ""}  <meta property="og:image:alt" content="${safeTitle}" />
  <meta property="og:site_name" content="DishaPYQ" />
  <meta property="og:locale" content="hi_IN" />

  <!-- Twitter / X Cards -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content="${safeUrl}" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <meta name="twitter:image" content="${safeImage}" />
  <meta name="twitter:image:alt" content="${safeTitle}" />

  ${jsonLdHtml}
  ${redirectScript || ""}
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; max-width: 760px; margin: 32px auto; color: #1e293b;">
  ${renderPrimaryNavHtml()}
  <h1>${safeTitle}</h1>
  ${noindex ? "" : `<img src="${safeImage}" alt="${safeTitle}" width="1200" height="630" loading="eager" decoding="async" style="max-width: 100%; height: auto; border-radius: 10px; margin: 12px 0;" />`}
  <p style="font-size: 16px; line-height: 1.6; color: #475569;">${safeDesc}</p>
  <p><a href="${escapeHtml(bodyLinkHref)}" style="color: #7045d8; text-decoration: underline; font-weight: bold;">${escapeHtml(bodyLinkLabel)} &rarr;</a></p>
  ${extraBodyHtml || ""}
</body>
</html>`;
}

async function fetchSampleMcqsHtml(cleanRoute, supabaseUrl, supabaseKey) {
  if (!cleanRoute.startsWith("/topics") && !cleanRoute.startsWith("/exam/") && cleanRoute !== "/pyq-vault") {
    return "";
  }
  try {
    let filter = "";
    if (cleanRoute.startsWith("/exam/")) {
      const examKey = cleanRoute.replace("/exam/", "").replace(/-/g, " ").trim();
      const firstToken = examKey.split(" ")[0].replace(/[,()*]/g, "").trim();
      if (firstToken) {
        filter = `&exam=ilike.*${encodeURIComponent(firstToken)}*`;
      }
    }
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/questions?select=id,question,options,correct_answer,exam,year&deleted_at=is.null${filter}&order=created_at.desc&limit=12`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
        signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5000)
          : undefined,
      }
    );
    if (!resp.ok) return "";
    const rows = await resp.json();
    if (!Array.isArray(rows) || rows.length === 0) return "";
    const cards = rows
      .map((r, i) => {
        const opts = Array.isArray(r.options) ? r.options : [];
        const cIdx = typeof r.correct_answer === "number" ? r.correct_answer : parseInt(String(r.correct_answer ?? "0"), 10) || 0;
        const cText = opts[cIdx] || opts[0] || "";
        const qUrl = `${SITE_URL}/question/${encodeURIComponent(r.id)}`;
        return `<article style="margin-top: 14px; padding: 14px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="font-size: 15px; margin: 0 0 6px;"><a href="${escapeHtml(qUrl)}" style="color: #0f172a; text-decoration: none;">Q${i + 1}. ${escapeHtml(r.question)}</a></h2>
          ${cText ? `<p style="font-size: 13px; color: #15803d; margin: 0;"><strong>उत्तर:</strong> ${escapeHtml(cText)}</p>` : ""}
        </article>`;
      })
      .join("\n");
    return `<section aria-label="Sample Practice MCQs" style="margin-top: 24px;"><h2>Practice MCQs &amp; Previous Year Questions</h2>${cards}</section>`;
  } catch {
    return "";
  }
}

async function fetchExamYearsHtml(cleanRoute, supabaseUrl, supabaseKey) {
  if (!cleanRoute.startsWith("/exam/")) return "";
  const slug = cleanRoute.replace(/^\/exam\//, "").replace(/\/+$/, "").toLowerCase();
  const termMap = {
    "reet": "REET",
    "ras": "RAS",
    "cet": "CET",
    "patwar": "Patwar",
    "rajasthan-police": "Police",
    "1st-grade-teacher": "1st Grade",
    "2nd-grade-teacher": "2nd Grade",
    "high-court-ldc": "LDC",
    "vdo": "VDO",
    "ssc": "SSC",
    "upsc": "UPSC",
  };
  const term = termMap[slug] || formatSlugLabel(slug).split(" ")[0];
  if (!term) return "";
  const enc = encodeURIComponent(term);
  const yearMatch = cleanRoute.match(/\/(\d{4})$/);
  const yearFilter = yearMatch ? `&paper_year=eq.${yearMatch[1]}` : "";
  try {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/pyq_papers?select=title,paper_year,question_count&is_published=eq.true&or=(title.ilike.*${enc}*,category.ilike.*${enc}*,exam_board.ilike.*${enc}*)${yearFilter}&order=paper_year.desc&limit=12`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
        signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5000)
          : undefined,
      }
    );
    if (!resp.ok) return "";
    const rows = await resp.json();
    if (!Array.isArray(rows) || rows.length === 0) return "";
    const items = rows
      .map((r) => {
        const y = String((r && r.paper_year) || "").trim();
        const title = String((r && r.title) || "").trim();
        const qc = Number(r && r.question_count) || 0;
        const baseLabel = [y, title].filter(Boolean).join(" — ").slice(0, 110);
        if (!baseLabel) return "";
        return `<li><a href="${SITE_URL}/pyq-vault" style="color: #7045d8; text-decoration: underline;">${escapeHtml(baseLabel)}</a>${qc ? ` (${qc} प्रश्न / questions)` : ""} — official answer key के साथ पेपर-wise प्रैक्टिस</li>`;
      })
      .filter(Boolean)
      .join("\n        ");
    if (!items) return "";
    return `
  <section aria-label="Previous Year Papers Available" style="margin-top: 20px;">
    <h2>Previous Year Papers Available — ${escapeHtml(formatSlugLabel(slug))}</h2>
    <p style="font-size: 15px; line-height: 1.75; color: #334155;">Published PYQ papers currently in the DishaPYQ vault for this exam, year-wise. Open the PYQ Vault to practise paper-wise with official answer keys and Hindi explanations, and download the paper-wise answer key (PDF) where available. Source: papers and answer keys as published by RPSC / RSSB; latest pattern always confirm from the official notification.</p>
    <ul style="padding-left: 20px; line-height: 1.8;">
        ${items}
    </ul>
  </section>`;
  } catch {
    return "";
  }
}

function renderHomeExtraHtml() {
  return `
  <section aria-label="Direct Answer Overview" style="margin-top: 16px; padding: 14px 16px; background: #f8fafc; border-left: 4px solid #7045d8; border-radius: 8px;">
    <p style="margin: 0; font-size: 15px; line-height: 1.7; color: #334155;">
      <strong>DishaPYQ</strong> is a bilingual (Hindi &amp; English) exam preparation platform for <strong>RPSC RAS, REET (Level 1 &amp; 2), RSSB Rajasthan CET, Patwar, Police Constable/SI, 1st/2nd Grade Teacher, High Court LDC, SSC, and UPSC Prelims</strong>. Aspirants practice authentic Previous Year Questions (PYQs) with verified official answer keys, detailed Hindi solutions, Mistake Bank revision, and real-time <strong>5th Option (E) OMR + 1/3rd negative marking</strong> simulations. Free PYQ practice costs <strong>₹0</strong>, while <strong>Disha VIP</strong> (ad-free mock tests &amp; AI Doubt Tutor) starts at <strong>₹1 for a 7-day trial</strong>, <strong>₹10/month</strong>, or <strong>₹149/year</strong>.
    </p>
  </section>
  <section aria-label="Disha VIP Plans and Pricing" style="margin-top: 20px;">
    <h2>DishaPYQ Plans &amp; Pricing (INR)</h2>
    <table style="width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 14px;">
      <caption>DishaPYQ Free vs VIP Plans Comparison</caption>
      <thead>
        <tr>
          <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Plan</th>
          <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Price</th>
          <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Validity</th>
          <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Included Features</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">Free Plan</th>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹0</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Forever</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Bilingual PYQs, daily topic practice, current affairs</td>
        </tr>
        <tr>
          <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">1 Week Trial Auto-Pay</th>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹1</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">7 Days</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Full VIP access, ad-free practice, AI Doubt Tutor</td>
        </tr>
        <tr>
          <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">Monthly Pass</th>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹10</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">1 Month</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Unlimited Live Tests, PYQ Vault, AI Tutor, Ad-Free</td>
        </tr>
        <tr>
          <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">Yearly Pass</th>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹149</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">1 Year</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">All VIP features, state merit rank, full test series</td>
        </tr>
      </tbody>
    </table>
  </section>
  <section aria-label="Primary Navigation" style="margin-top: 24px;">
    <h2>Explore DishaPYQ</h2>
    <ul>
      <li><a href="${SITE_URL}/topics">Topics &amp; Bilingual MCQ Practice</a></li>
      <li><a href="${SITE_URL}/pyq-vault">Official PYQ Vault (RPSC, REET, CET, Patwar)</a></li>
      <li><a href="${SITE_URL}/live-tests">Live Mock Tests &amp; 5th Option (E) OMR</a></li>
      <li><a href="${SITE_URL}/test-series">Full-Length Exam Test Series</a></li>
      <li><a href="${SITE_URL}/news">Exam Alerts &amp; Current Affairs</a></li>
      <li><a href="${SITE_URL}/exam/reet">REET PYQs &amp; Mock Tests</a></li>
      <li><a href="${SITE_URL}/exam/ras">RPSC RAS PYQs &amp; Mock Tests</a></li>
      <li><a href="${SITE_URL}/exam/cet">Rajasthan CET PYQs &amp; Mock Tests</a></li>
      <li><a href="${SITE_URL}/exam/patwar">Rajasthan Patwar PYQs</a></li>
      <li><a href="${SITE_URL}/exam/vdo">RSSB VDO PYQs &amp; Mock Tests</a></li>
      <li><a href="${SITE_URL}/exam/rajasthan-police">Rajasthan Police Constable &amp; SI PYQs</a></li>
      <li><a href="${SITE_URL}/exam/1st-grade-teacher">RPSC 1st Grade (स्कूल व्याख्याता) PYQs</a></li>
      <li><a href="${SITE_URL}/exam/2nd-grade-teacher">RPSC 2nd Grade (वरिष्ठ अध्यापक) PYQs</a></li>
      <li><a href="${SITE_URL}/exam/high-court-ldc">Rajasthan High Court LDC PYQs</a></li>
      <li><a href="${SITE_URL}/exam/ssc">SSC PYQs &amp; Mock Tests</a></li>
      <li><a href="${SITE_URL}/exam/upsc">UPSC Prelims PYQs &amp; GK Practice</a></li>
      <li><a href="${SITE_URL}/compare/dishapyq-vs-tayari24">DishaPYQ vs Tayari24 Comparison</a></li>
      <li><a href="${SITE_URL}/compare/dishapyq-vs-testline">DishaPYQ vs Testline Comparison</a></li>
    </ul>
    <h3>Popular PYQ Papers &amp; Study Guides</h3>
    <ul>
      <li><a href="${SITE_URL}/news/reet-mains-previous-year-question-paper-pdf-all-years-hindi">REET Mains Previous Year Question Paper PDF (All Years)</a></li>
      <li><a href="${SITE_URL}/news/reet-previous-year-question-paper-level-1-2-solved-mcq">REET Previous Year Question Paper (Level 1 &amp; 2) Solved PDF</a></li>
      <li><a href="${SITE_URL}/news/ras-previous-year-question-paper-hindi">RPSC RAS Previous Year Question Paper PDF (Hindi)</a></li>
      <li><a href="${SITE_URL}/news/rajasthan-cet-2026-question-paper-pdf-all-shifts-hindi">Rajasthan CET 2026 Question Paper PDF (All Shifts)</a></li>
      <li><a href="${SITE_URL}/news/rajasthan-cet-previous-year-paper-pdf-hindi">Rajasthan CET Previous Year Paper PDF (Graduate &amp; 12th)</a></li>
      <li><a href="${SITE_URL}/news/patwar-previous-year-papers-answer-key-hindi">Rajasthan Patwar Previous Year Papers &amp; Answer Key</a></li>
      <li><a href="${SITE_URL}/news/rssb-vdo-previous-year-papers-hindi">RSSB VDO Previous Year Papers PDF (Hindi)</a></li>
      <li><a href="${SITE_URL}/news/high-court-ldc-previous-year-papers-hindi">High Court LDC Previous Year Paper PDF (2023 Solved)</a></li>
      <li><a href="${SITE_URL}/news/1st-grade-teacher-previous-year-papers-hindi">RPSC 1st Grade Teacher Previous Year Papers PDF</a></li>
      <li><a href="${SITE_URL}/news/2nd-grade-teacher-previous-year-papers-hindi">RPSC 2nd Grade Teacher Previous Year Papers PDF</a></li>
      <li><a href="${SITE_URL}/news/rajasthan-police-constable-pyq-pattern-2026">Rajasthan Police Constable PYQ &amp; Exam Pattern 2026</a></li>
      <li><a href="${SITE_URL}/news/rajasthan-computer-instructor-pyq-syllabus-hindi">Rajasthan Computer Instructor PYQ &amp; Syllabus (Hindi)</a></li>
      <li><a href="${SITE_URL}/news/rajasthan-exams-2026-pyq-strategy-cet-reet-ras-patwari">Rajasthan Exams 2026 PYQ Strategy (CET, REET, RAS, Patwar)</a></li>
      <li><a href="${SITE_URL}/news/rpsc-rssb-most-repeated-rajasthan-gk-questions-pyq">RPSC &amp; RSSB Most Repeated Rajasthan GK Questions (PYQ)</a></li>
      <li><a href="${SITE_URL}/news/rscit-important-questions-2026-model-paper-hindi">RSCIT Important Questions 2026 in Hindi (Model Paper PDF)</a></li>
      <li><a href="${SITE_URL}/news/best-app-for-rpsc-rssb-previous-year-question-papers">Best App for RPSC &amp; RSSB Previous Year Question Papers</a></li>
      <li><a href="${SITE_URL}/news/disha-2020-rajasthan-gk-new-edition-2026-review">Disha 2020 Rajasthan GK New Edition 2026 Review</a></li>
      <li><a href="${SITE_URL}/news/disha-2020-rajasthan-history-culture-geography-review">Disha 2020 Rajasthan History, Culture &amp; Geography Review</a></li>
      <li><a href="${SITE_URL}/news/how-to-study-efficiently-for-10-hours-daily">How to Study Efficiently for 10 Hours Daily</a></li>
      <li><a href="${SITE_URL}/news/about-disha-20-20">About Disha 20-20 &amp; DishaPYQ Platform</a></li>
    </ul>
  </section>
  <section aria-label="Frequently Asked Questions" style="margin-top: 24px;">
    <h2>Frequently Asked Questions</h2>
    <h3>What exams are covered on DishaPYQ?</h3>
    <p>RPSC RAS, REET (Level 1 &amp; 2), RSSB Rajasthan CET (Graduate &amp; 12th Level), Patwar, Police SI &amp; Constable, LDC, SSC, and UPSC Prelims.</p>
    <h3>Does DishaPYQ support RPSC's 5th Option (E) OMR rule?</h3>
    <p>Yes. Live Mock Tests and OMR simulations include the mandatory 5th Option (E) and 1/3rd negative marking.</p>
    <h3>Are questions available in both Hindi and English?</h3>
    <p>Yes, DishaPYQ provides bilingual Hindi and English questions with detailed explanations.</p>
  </section>
  <footer style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 13px;">
    <a href="${SITE_URL}/about">About</a> ·
    <a href="${SITE_URL}/contact">Contact</a> ·
    <a href="${SITE_URL}/privacy-policy">Privacy Policy</a> ·
    <a href="${SITE_URL}/terms-of-service">Terms of Service</a> ·
    <a href="${SITE_URL}/disclaimer">Disclaimer</a>
  </footer>`;
}

function renderRouteExtraHtml(cleanRoute, seo) {
  const safeName = escapeHtml(seo.title.split("|")[0].trim());
  const isLiveOrSeries = cleanRoute === "/live-tests" || cleanRoute === "/test-series";
  const isAboutOrLegal = ["/about", "/contact", "/privacy-policy", "/terms-of-service", "/disclaimer"].includes(cleanRoute);

  const directLead = isLiveOrSeries
    ? `${safeName} on DishaPYQ simulates real RPSC and RSSB CBT/OMR examinations with bilingual Hindi &amp; English papers, timed countdowns, 1/3rd negative marking, and the mandatory 5th Option (E) unattempted rule. Aspirants get instant accuracy breakdowns, wrong-question revision, and All-Rajasthan State Merit Rankings. Free demo tests are included at ₹0, while unlimited Live Tests and Test Series unlock under Disha VIP (₹1 7-day trial, ₹10/month, or ₹149/year).`
    : isAboutOrLegal
      ? `DishaPYQ is an independent competitive-exam preparation platform built for RPSC, RSSB (RSMSSB), REET, CET, Patwar, Police SI, High Court LDC, SSC, and UPSC aspirants. Students access official Previous Year Questions (PYQs) with verified answer keys, Hindi explanations, offline PWA caching, Mistake Bank spaced repetition, and 5th Option (E) mock tests. Core PYQ practice is ₹0 forever, with optional Disha VIP plans at ₹1 (7-day trial), ₹10/month, and ₹149/year.`
      : `${safeName} provides verified Previous Year Question Papers (PYQs), official board answer keys, and bilingual Hindi &amp; English solutions on DishaPYQ. Every paper can be solved chapter-wise or in timed RPSC 5th Option (E) OMR exam mode with 1/3rd negative marking, Mistake Bank tracking, and downloadable PDF keys. Access starts free at ₹0, with unlimited mock tests and AI Doubt Tutor support via Disha VIP (₹1 trial, ₹10/month, ₹149/year).`;

  const tableHtml = isLiveOrSeries
    ? `<table style="width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 14px;">
        <caption>RPSC &amp; RSSB Mock Test Rules and Marking Pattern</caption>
        <thead>
          <tr>
            <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Response / Rule</th>
            <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Marks Impact</th>
            <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Official Regulation</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">Correct Answer</th>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Full Marks (+1 / +2)</td>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Matches official RPSC / RSSB answer key</td>
          </tr>
          <tr>
            <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">Wrong Answer</th>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">-1/3rd Marks</td>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Standard negative marking per incorrect choice</td>
          </tr>
          <tr>
            <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">5th Option (E)</th>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">0 (No Deduction)</td>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Mandatory when skipping a question</td>
          </tr>
          <tr>
            <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">&gt;10% Blank Questions</th>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Disqualified</td>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Latest RPSC OMR compliance simulation</td>
          </tr>
        </tbody>
      </table>`
    : `<table style="width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 14px;">
        <caption>DishaPYQ Exam Formats, Language &amp; Plan Overview</caption>
        <thead>
          <tr>
            <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Feature / Exam Tier</th>
            <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Details</th>
            <th scope="col" style="text-align: left; padding: 8px; border-bottom: 2px solid #cbd5e1;">Access</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">PYQ Vault &amp; Topic Quizzes</th>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Bilingual Hindi &amp; English MCQs with official keys</td>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Free (₹0) / VIP</td>
          </tr>
          <tr>
            <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">5th Option (E) OMR Simulation</th>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">1/3rd negative marking &amp; 10% blank check</td>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Included in Live Tests</td>
          </tr>
          <tr>
            <th scope="row" style="text-align: left; padding: 8px; border-bottom: 1px solid #e2e8f0;">Disha VIP Subscription</th>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">AI Tutor, unlimited test series &amp; ad-free study</td>
            <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹1 Trial / ₹10 Mo / ₹149 Yr</td>
          </tr>
        </tbody>
      </table>`;

  return `
  <section aria-label="Direct Answer" style="margin-top: 16px; padding: 14px 16px; background: #f8fafc; border-left: 4px solid #7045d8; border-radius: 8px;">
    <p style="margin: 0; font-size: 15px; line-height: 1.7; color: #334155;">${directLead}</p>
    <p style="margin: 10px 0 0; font-size: 13px; line-height: 1.7; color: #64748b;"><strong>Source &amp; verification:</strong> Previous year papers and answer keys as published by RPSC / RSSB, hosted in the DishaPYQ PYQ Vault and verified against the official keys (Dec 2026). Exam pattern and syllabus: always confirm from the latest official RPSC / RSSB notification. DishaPYQ is an independent practice platform, not affiliated with any examination board.</p>
  </section>
  <section aria-label="Comparison and Rules" style="margin-top: 20px;">
    <h2>Quick Overview &amp; Rules</h2>
    ${tableHtml}
  </section>
  <section aria-label="Frequently Asked Questions" style="margin-top: 24px;">
    <h2>Frequently Asked Questions</h2>
    <h3>How can I practice ${safeName} on DishaPYQ?</h3>
    <p>Open DishaPYQ directly in your browser or Android app to solve bilingual questions with instant explanations, Mistake Bank tracking, and OMR simulation.</p>
    <h3>Are official answer keys and Hindi explanations included?</h3>
    <p>Yes, every verified previous year question includes official board answer keys and detailed Hindi solutions.</p>
  </section>
  ${renderRelatedLinksHtml(cleanRoute)}`;
}

export default async function handler(req, res) {
  const { slug, route } = req.query;

  if (route && typeof route === "string") {
    const rawRoute = route.startsWith("/") ? route.split("?")[0].toLowerCase() : `/${route.toLowerCase()}`;
    const cleanRoute = rawRoute.length > 1 ? rawRoute.replace(/\/+$/, "") : "/";
    const matchedStatic = STATIC_ROUTE_SEO[cleanRoute];
    const supabaseUrl = process.env.VITE_SUPABASE_URL || "https://eaidivceejkdqsshlraj.supabase.co";
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";
    // Audit P2: topic/exam fallbacks are validated (known exam slugs only;
    // topic slugs checked against preset topics + live subjects table) so
    // invented slugs get the real 404 + noindex below instead of a
    // fabricated indexable 200.
    const matchedTopic =
      (await resolveYearFallbackSeo(cleanRoute, supabaseUrl, supabaseKey)) ||
      (await resolveExamFallbackSeo(cleanRoute, supabaseUrl, supabaseKey)) ||
      (await resolveTopicFallbackSeo(cleanRoute, supabaseUrl, supabaseKey));
    const isKnownRoute = Boolean(matchedStatic || matchedTopic);
    const seo = matchedStatic || matchedTopic || {
      title: "Page Not Found — DishaPYQ",
      description: DEFAULT_DESC,
    };
    const canonicalUrl = `${SITE_URL}${cleanRoute === "/" ? "/" : cleanRoute}`;
    const extraBodyHtml = cleanRoute === "/"
      ? renderHomeExtraHtml()
      : isKnownRoute
        ? `${renderRouteExtraHtml(cleanRoute, seo)}${renderHubSpecificHtml(cleanRoute)}${await fetchExamYearsHtml(cleanRoute, supabaseUrl, supabaseKey)}${await fetchSampleMcqsHtml(cleanRoute, supabaseUrl, supabaseKey)}`
        : "";
    const routeSchemas = isKnownRoute
      ? [
          ...(cleanRoute === "/"
            ? [
                {
                  "@context": "https://schema.org",
                  "@type": "WebSite",
                  "@id": `${SITE_URL}/#website`,
                  url: `${SITE_URL}/`,
                  name: "DishaPYQ",
                  alternateName: "Disha 20-20",
                  inLanguage: "hi-IN",
                  publisher: { "@id": `${SITE_URL}/#organization` },
                  potentialAction: {
                    "@type": "SearchAction",
                    target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/?q={search_term_string}` },
                    "query-input": "required name=search_term_string",
                  },
                },
                {
                  "@context": "https://schema.org",
                  "@type": "EducationalOrganization",
                  "@id": `${SITE_URL}/#organization`,
                  name: "DishaPYQ",
                  alternateName: ["Disha 20-20", "disha2020.in"],
                  description: "Premium competitive-exam preparation platform featuring bilingual MCQs, official PYQ papers, live mock tests, and analytics.",
                  url: SITE_URL,
                  logo: {
                    "@type": "ImageObject",
                    url: `${SITE_URL}/pwa-512x512.png`,
                    width: 512,
                    height: 512,
                  },
                  sameAs: ["https://t.me/disha2020_official"],
                },
                {
                  "@context": "https://schema.org",
                  "@type": "WebApplication",
                  "@id": `${SITE_URL}/#webapp`,
                  name: "DishaPYQ MCQ Web App",
                  url: `${SITE_URL}/`,
                  applicationCategory: "EducationalApplication",
                  operatingSystem: "All",
                  browserRequirements: "Requires JavaScript. Works offline via PWA.",
                  inLanguage: ["hi", "en"],
                  offers: [
                    { "@type": "Offer", name: "Free Plan", price: "0", priceCurrency: "INR", availability: "https://schema.org/InStock" },
                    { "@type": "Offer", name: "1 Week Trial Auto-Pay", price: "1", priceCurrency: "INR", availability: "https://schema.org/InStock" },
                    { "@type": "Offer", name: "Monthly Pass", price: "10", priceCurrency: "INR", availability: "https://schema.org/InStock" },
                    { "@type": "Offer", name: "Yearly Pass", price: "149", priceCurrency: "INR", availability: "https://schema.org/InStock" },
                  ],
                },
                {
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  "@id": `${SITE_URL}/#faq`,
                  mainEntity: [
                    {
                      "@type": "Question",
                      name: "What exams are covered on DishaPYQ?",
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: "RPSC RAS, REET (Level 1 & 2), RSSB Rajasthan CET (Graduate & 12th Level), Patwar, Police SI & Constable, LDC, SSC, and UPSC Prelims.",
                      },
                    },
                    {
                      "@type": "Question",
                      name: "Does DishaPYQ support RPSC's 5th Option (E) OMR rule?",
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: "Yes. Live Mock Tests and OMR simulations include the mandatory 5th Option (E) and 1/3rd negative marking.",
                      },
                    },
                    {
                      "@type": "Question",
                      name: "Are questions available in both Hindi and English?",
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: "Yes, DishaPYQ provides bilingual Hindi and English questions with detailed explanations.",
                      },
                    },
                  ],
                },
              ]
            : [
                {
                  "@context": "https://schema.org",
                  "@type": cleanRoute === "/about"
                    ? "AboutPage"
                    : cleanRoute === "/contact"
                      ? "ContactPage"
                      : ["/privacy-policy", "/terms-of-service", "/disclaimer"].includes(cleanRoute)
                        ? "WebPage"
                        : "CollectionPage",
                  name: seo.title,
                  description: seo.description,
                  url: canonicalUrl,
                  inLanguage: "hi-IN",
                  publisher: { "@id": `${SITE_URL}/#organization` },
                },
              ]),
          ...(cleanRoute === "/"
            ? []
            : [
                {
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
                    { "@type": "ListItem", position: 2, name: seo.title, item: canonicalUrl },
                  ],
                },
              ]),
        ]
      : [];
    const html = renderSeoHtml({
      title: seo.title,
      description: seo.description,
      image: seo.image || DEFAULT_IMAGE,
      canonicalUrl,
      ogType: "website",
      bodyLinkHref: cleanRoute,
      bodyLinkLabel: "DishaPYQ खोलें",
      extraBodyHtml,
      noindex: !isKnownRoute,
      jsonLdSchemas: routeSchemas,
    });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Vary", "User-Agent");
    res.setHeader("Cache-Control", isKnownRoute ? "s-maxage=3600, stale-while-revalidate=86400" : "no-store");
    return res.status(isKnownRoute ? 200 : 404).send(html);
  }

  if (!slug || typeof slug !== "string") {
    return res.redirect(302, "/");
  }

  const cleanSlug = slug.trim().toLowerCase().replace(/\/+$/, "");
  const targetPath = `/news/${encodeURIComponent(cleanSlug)}`;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || "https://eaidivceejkdqsshlraj.supabase.co";
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";

  let article = null;

  try {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/news_articles?select=title,seo_title,subtitle,hindi_title,excerpt,seo_description,content,blocks,faqs,cover_image_url,og_image_url,author_name,published_at,updated_at,category&slug=eq.${encodeURIComponent(cleanSlug)}&status=eq.published&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5000)
          : undefined,
      }
    );
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) {
        article = data[0];
      }
    }
  } catch {
    // Graceful fallback when Supabase lookup fails
  }

  const sanitizeArticleHtml = (rawHtml) => {
    if (typeof rawHtml !== "string" || !rawHtml.trim()) return "";
    const decodeEntities = (str) =>
      str
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16) || 32))
        .replace(/&#([0-9]+);?/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10) || 32));
    return rawHtml
      .replace(/<\s*(script|style|iframe|object|embed|form|input|button|svg|math|meta|base|link)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
      .replace(/<\s*(script|style|iframe|object|embed|form|input|button|svg|math|meta|base|link)[^>]*\/?\s*>/gi, "")
      .replace(/\s+on[a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\b(href|src|xlink:href|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (match, attr, dq, sq, uq) => {
        const rawVal = dq ?? sq ?? uq ?? "";
        const normalized = decodeEntities(rawVal).replace(/[\s\u0000-\u001f]+/g, "").toLowerCase();
        if (/^(javascript|vbscript|data:text\/html):/.test(normalized) || normalized.startsWith("javascript:") || normalized.startsWith("vbscript:")) {
          return `${attr}="#"`;
        }
        return match;
      });
  };

  const renderArticleBodyHtml = (art) => {
    if (!art) return "";
    const parts = [];
    if (art.subtitle) {
      parts.push(`<p style="font-size: 17px; font-weight: 600; color: #334155; margin-bottom: 12px;">${escapeHtml(art.subtitle)}</p>`);
    }
    if (art.hindi_title && art.hindi_title !== art.title) {
      parts.push(`<p style="font-size: 16px; font-weight: 600; color: #475569; margin-bottom: 12px;">${escapeHtml(art.hindi_title)}</p>`);
    }
    const cleanContent = sanitizeArticleHtml(art.content);
    if (cleanContent) {
      parts.push(`<article style="margin-top: 20px; line-height: 1.75; color: #1e293b;">${cleanContent}</article>`);
    } else if (Array.isArray(art.blocks) && art.blocks.length > 0) {
      const blockHtml = art.blocks
        .map((b) => {
          if (!b || typeof b !== "object") return "";
          const text = escapeHtml(b.text || b.content || b.title || "");
          if (!text && !Array.isArray(b.items)) return "";
          if (b.type === "heading" || b.type === "h2") return `<h2>${text}</h2>`;
          if (b.type === "h3") return `<h3>${text}</h3>`;
          if (b.type === "list" && Array.isArray(b.items)) {
            return `<ul>${b.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
          }
          if (b.type === "cta" && b.ctaUrl) {
            return `<p><a href="${escapeHtml(b.ctaUrl)}">${escapeHtml(b.ctaText || text)}</a></p>`;
          }
          return `<p>${text}</p>`;
        })
        .filter(Boolean)
        .join("\n");
      if (blockHtml) {
        parts.push(`<article style="margin-top: 20px; line-height: 1.75; color: #1e293b;">${blockHtml}</article>`);
      }
    }
    if (Array.isArray(art.faqs) && art.faqs.length > 0) {
      const faqItems = art.faqs
        .filter((f) => f && (f.question || f.q) && (f.answer || f.a))
        .map(
          (f) => `<div style="margin-bottom: 14px;">
            <h3 style="font-size: 16px; margin: 0 0 4px; color: #0f172a;">${escapeHtml(f.question || f.q)}</h3>
            <p style="font-size: 14px; margin: 0; color: #475569;">${escapeHtml(f.answer || f.a)}</p>
          </div>`
        )
        .join("\n");
      if (faqItems) {
        parts.push(`<section aria-label="Frequently Asked Questions" style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0;">
          <h2 style="font-size: 20px; margin-bottom: 12px;">Frequently Asked Questions</h2>
          ${faqItems}
        </section>`);
      }
    }
    return parts.join("\n");
  };

  // CTR-optimized SEO overrides for high-impression / rising GSC slugs (<=60 char title, <=160 char description)
  const CTR_SEO_OVERRIDES = {
    "rscit-important-questions-2026-model-paper-hindi": {
      title: "RSCIT Important Questions 2026 in Hindi (Model Paper PDF)",
      description: "RSCIT 2026 Most Important Questions Hindi: VMOU Model Paper PDF, 35 प्रश्न (70 अंक, No Negative Marking) व Free Online Quiz — DishaPYQ।",
    },
    "disha-20-20-all-subjects-hindi-science-computer-reet": {
      title: "Disha 20-20 PYQ Books 2026: Computer, Hindi, GK & REET",
      description: "Disha 20-20 Computer, Rajasthan GK, Hindi, Science व REET PYQ Books का पूरा रिव्यू (2026 Edition) — किस परीक्षा के लिए कौन सी बेस्ट है?",
    },
    "high-court-ldc-previous-year-papers-hindi": {
      title: "High Court LDC Previous Year Paper PDF Hindi (2023 Solved)",
      description: "Rajasthan High Court LDC 2023 Paper PDF Download: 300 अंक लिखित सिलेबस, 100 अंक Typing Test और Free Online PYQ Quiz हिंदी में।",
    },
    "best-pyq-book-rajasthan-gk-disha-2020-vs-others": {
      title: "Best PYQ Book for Rajasthan GK 2026: Disha 2020 vs Nath",
      description: "Disha 2020 vs Nath, Moomal & Lakshya (2026 Edition): कीमत, प्रश्न संख्या और RAS, CET, REET, Patwar के लिए कौन सी PYQ किताब बेस्ट है?",
    },
    "ms-office-networking-dbms-computer-mcq-hindi": {
      title: "Computer MCQ Hindi: MS Office, Networking & DBMS PYQ PDF",
      description: "MS Word, Excel, PowerPoint, Networking व DBMS के Top 50+ Previous Year Questions (व्याख्या सहित) — Patwar, VDO, CET व RSCIT के लिए।",
    },
    "reet-previous-year-question-paper-level-1-2-solved-mcq": {
      title: "REET Previous Year Question Paper (Level 1 & 2) Solved PDF",
      description: "REET Previous Year Paper Level 1 & 2 (2025 Solved PDF + Answer Key): विषय-वार वेटेज, 5th Option नियम और Free Online PYQ Mock Test।",
    },
    "cet-patwari-vdo-computer-mcq-pyq-hindi": {
      title: "Computer MCQ Hindi: CET, Patwari & VDO PYQ (Solved PDF)",
      description: "CET, Rajasthan Patwari व VDO परीक्षाओं के Computer Previous Year Questions (व्याख्या सहित) — MS Office, Networking, Shortcuts व Free Online Quiz।",
    },
    "patwar-previous-year-papers-answer-key-hindi": {
      title: "Rajasthan Patwari Previous Year Paper PDF (Solved & Key)",
      description: "Rajasthan Patwari Previous Year Question Paper PDF Download (सभी शिफ्ट, Official Answer Key सहित) — सिलेबस व Free Online PYQ Mock Test हिंदी में।",
    },
  };
  const seoOverride = CTR_SEO_OVERRIDES[cleanSlug] || null;

  const isFound = Boolean(article || BUNDLED_NEWS_FALLBACKS.has(cleanSlug));
  const title = isFound
    ? (seoOverride?.title || article?.seo_title || (article?.title ? `${article.title} — DishaPYQ` : DEFAULT_TITLE))
    : "Article Not Found — DishaPYQ";
  const description = isFound
    ? (seoOverride?.description || article?.seo_description || article?.excerpt || DEFAULT_DESC)
    : "The requested article could not be found or has been unlisted on DishaPYQ.";
  const image = article?.og_image_url || article?.cover_image_url || DEFAULT_IMAGE;
  const canonicalUrl = isFound ? `${SITE_URL}${targetPath}` : `${SITE_URL}/news`;
  const articleSchemas = isFound
    ? [
        {
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          headline: article?.title || title,
          description,
          image: [image],
          ...(article?.published_at ? { datePublished: article.published_at, dateModified: article.updated_at || article.published_at } : {}),
          inLanguage: "hi-IN",
          author: [{ "@type": "Person", name: article?.author_name || "DishaPYQ Editorial Team" }],
          publisher: {
            "@id": `${SITE_URL}/#organization`,
            "@type": "Organization",
            name: "DishaPYQ",
            url: SITE_URL,
            logo: { "@type": "ImageObject", url: `${SITE_URL}/pwa-512x512.png`, width: 512, height: 512 },
          },
          mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: "Exam News & Guides", item: `${SITE_URL}/news` },
            { "@type": "ListItem", position: 3, name: article?.title || title, item: canonicalUrl },
          ],
        },
      ]
    : [];

  // FAQPage schema for crawlers: the SPA injects this client-side from the
  // same faqs column, but bots that only read the prerendered HTML need it too.
  const articleFaqs = Array.isArray(article?.faqs)
    ? article.faqs.filter((f) => f && (f.question || f.q) && (f.answer || f.a))
    : [];
  if (isFound && articleFaqs.length > 0) {
    // GSC maps these Question/Answer entities into its Q&A report and flags
    // missing author/datePublished/upvoteCount (non-critical but fixable):
    // mirror the article's own author and publish date on both entities.
    const faqAuthor = { "@type": "Person", name: article?.author_name || "DishaPYQ Editorial Team" };
    const faqDate = article?.published_at || null;
    articleSchemas.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: articleFaqs.map((f) => ({
        "@type": "Question",
        name: f.question || f.q,
        ...(faqDate ? { datePublished: faqDate } : {}),
        author: faqAuthor,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer || f.a,
          author: faqAuthor,
          ...(faqDate ? { datePublished: faqDate } : {}),
          upvoteCount: 0,
        },
      })),
    });
  }

  const html = renderSeoHtml({
    title,
    description,
    image,
    canonicalUrl,
    ogType: isFound ? "article" : "website",
    bodyLinkHref: isFound ? targetPath : "/news",
    bodyLinkLabel: isFound ? "DishaPYQ पर पूरा आर्टिकल पढ़ें" : "DishaPYQ न्यूज़ हब खोलें",
    extraBodyHtml: isFound ? `${renderArticleBodyHtml(article)}\n${renderRelatedLinksHtml(targetPath)}` : "",
    noindex: !isFound,
    jsonLdSchemas: articleSchemas,
  });

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Vary", "User-Agent");
  res.setHeader("Cache-Control", isFound ? "s-maxage=3600, stale-while-revalidate=86400" : "no-store");
  return res.status(isFound ? 200 : 404).send(html);
}
