const SITE_URL = "https://dishapyq.online";
const DEFAULT_TITLE = "DishaPYQ — Previous Year Questions & Competitive Exam Preparation";
const DEFAULT_DESC = "Master Rajasthan & Indian competitive exams with authentic Previous Year Questions, Live Mock Tests, and smart analytics.";
const DEFAULT_IMAGE = `${SITE_URL}/og-preview.png`;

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
    title: "RPSC, REET, CET & SSC PYQ Practice App | DishaPYQ",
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
    title: "REET PYQ Papers & Mock Tests — Level 1 & 2 | DishaPYQ",
    description:
      "Practice REET Level 1 & 2 Previous Year Question Papers (व्याख्या सहित हल), Rajasthan GK & Child Psychology MCQs with official answer keys.",
  },
  "/exam/ras": {
    title: "RPSC RAS PYQ Papers & 5th Option Mock Tests | DishaPYQ",
    description:
      "Prepare for RPSC RAS Prelims with official previous year papers, 5th Option (E) OMR tests, History, Polity & Economy solutions on DishaPYQ.",
  },
  "/exam/cet": {
    title: "Rajasthan CET PYQ Papers & Online Mock Test | DishaPYQ",
    description:
      "Attempt RSSB Rajasthan CET (Graduate & 12th Level) previous year question papers with official answer keys and timed mock tests on DishaPYQ.",
  },
  "/exam/patwar": {
    title: "Rajasthan Patwar PYQ Papers & Practice Test | DishaPYQ",
    description:
      "Solve official Rajasthan Patwar previous year question papers (पटवारी पुराने पेपर व्याख्या सहित) and Hindi & GK topic-wise quizzes online.",
  },
  "/exam/rajasthan-police": {
    title: "Rajasthan Police SI & Constable PYQ & Tests | DishaPYQ",
    description:
      "Practice Rajasthan Police Constable & SI previous year papers, reasoning, Computer & Rajasthan GK bilingual mock tests with timer on DishaPYQ.",
  },
  "/exam/1st-grade-teacher": {
    title: "RPSC 1st Grade Lecturer PYQ Papers & Tests | DishaPYQ",
    description:
      "Practice RPSC 1st Grade (स्कूल व्याख्याता) First Paper GK & subject PYQs with official answer keys and 5th Option (E) OMR tests on DishaPYQ.",
  },
  "/exam/2nd-grade-teacher": {
    title: "RPSC 2nd Grade Teacher PYQ Papers & Tests | DishaPYQ",
    description:
      "Solve RPSC 2nd Grade (वरिष्ठ अध्यापक) GK, Education Psychology & Rajasthan PYQs with Hindi/English explanations and merit rank on DishaPYQ.",
  },
  "/exam/high-court-ldc": {
    title: "Rajasthan High Court LDC PYQ & Mock Tests | DishaPYQ",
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
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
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
  if (!cleanRoute.startsWith("/exam/")) return null;
  const slug = cleanRoute.replace(/^\/exam\//, "").replace(/\/+$/, "");
  if (!slug) return null;
  const formatted = formatSlugLabel(slug);
  return {
    title: `${formatted} Previous Year Question Papers (PYQ) & Mock Tests | DishaPYQ`,
    description: `Practice ${formatted} previous year question papers with official answer keys, Hindi & English bilingual MCQs, and 5th Option OMR tests on DishaPYQ.`,
  };
}

const BUNDLED_NEWS_FALLBACKS = new Set([
  "how-to-study-efficiently-for-10-hours-daily",
  "rajasthan-cet-2026-exam-date-syllabus-admit-card",
  "about-disha-20-20",
]);

function renderSeoHtml({ title, description, image, canonicalUrl, ogType, bodyLinkHref, bodyLinkLabel, redirectScript, extraBodyHtml, noindex = false, jsonLdSchemas }) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeImage = escapeHtml(image);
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
            publisher: { "@type": "EducationalOrganization", name: "DishaPYQ", url: SITE_URL },
          },
        ];
  const jsonLdHtml = schemasToEmit
    .map((schema) => `  <script type="application/ld+json">${JSON.stringify(schema)}</script>`)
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

  <!-- OpenGraph Social Cards -->
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:url" content="${safeUrl}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:image" content="${safeImage}" />
  <meta property="og:image:secure_url" content="${safeImage}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${safeTitle}" />
  <meta property="og:site_name" content="DishaPYQ" />
  <meta property="og:locale" content="hi_IN" />
  <meta property="og:locale:alternate" content="en_IN" />

  <!-- Twitter / X Cards -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content="${safeUrl}" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <meta name="twitter:image" content="${safeImage}" />

  ${jsonLdHtml}
  ${redirectScript || ""}
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; max-width: 760px; margin: 32px auto; color: #1e293b;">
  <h1>${safeTitle}</h1>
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
      if (examKey) {
        filter = `&exam=ilike.*${encodeURIComponent(examKey.split(" ")[0])}*`;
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

function renderHomeExtraHtml() {
  return `
  <section aria-label="Primary Navigation" style="margin-top: 20px;">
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
      <li><a href="${SITE_URL}/exam/rajasthan-police">Rajasthan Police Constable &amp; SI PYQs</a></li>
    </ul>
  </section>
  <section aria-label="Disha VIP Plans and Pricing" style="margin-top: 24px;">
    <h2>DishaPYQ Plans &amp; Pricing (INR)</h2>
    <table style="width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 14px;">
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
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Free Plan</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹0</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Forever</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Bilingual PYQs, daily topic practice, current affairs</td>
        </tr>
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">1 Week Trial Auto-Pay</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹1</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">7 Days</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Full VIP access, ad-free practice, AI Doubt Tutor</td>
        </tr>
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Monthly Pass</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹10</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">1 Month</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Unlimited Live Tests, PYQ Vault, AI Tutor, Ad-Free</td>
        </tr>
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">Yearly Pass</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">₹149</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">1 Year</td>
          <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">All VIP features, state merit rank, full test series</td>
        </tr>
      </tbody>
    </table>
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

export default async function handler(req, res) {
  const { slug, route } = req.query;

  if (route && typeof route === "string") {
    const rawRoute = route.startsWith("/") ? route.split("?")[0].toLowerCase() : `/${route.toLowerCase()}`;
    const cleanRoute = rawRoute.length > 1 ? rawRoute.replace(/\/+$/, "") : "/";
    const matchedStatic = STATIC_ROUTE_SEO[cleanRoute];
    const matchedTopic = getTopicFallbackSeo(cleanRoute) || getExamFallbackSeo(cleanRoute);
    const isKnownRoute = Boolean(matchedStatic || matchedTopic);
    const seo = matchedStatic || matchedTopic || {
      title: "Page Not Found — DishaPYQ",
      description: DEFAULT_DESC,
    };
    const canonicalUrl = `${SITE_URL}${cleanRoute === "/" ? "/" : cleanRoute}`;
    const supabaseUrl = process.env.VITE_SUPABASE_URL || "https://eaidivceejkdqsshlraj.supabase.co";
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";
    const extraBodyHtml = cleanRoute === "/"
      ? renderHomeExtraHtml()
      : await fetchSampleMcqsHtml(cleanRoute, supabaseUrl, supabaseKey);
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
                  publisher: { "@type": "EducationalOrganization", name: "DishaPYQ", url: SITE_URL },
                  potentialAction: {
                    "@type": "SearchAction",
                    target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/?q={search_term_string}` },
                    "query-input": "required name=search_term_string",
                  },
                },
              ]
            : [
                {
                  "@context": "https://schema.org",
                  "@type": cleanRoute === "/about" ? "AboutPage" : cleanRoute === "/contact" ? "ContactPage" : "CollectionPage",
                  name: seo.title,
                  description: seo.description,
                  url: canonicalUrl,
                  inLanguage: "hi-IN",
                  publisher: { "@type": "EducationalOrganization", name: "DishaPYQ", url: SITE_URL },
                },
              ]),
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement:
              cleanRoute === "/"
                ? [{ "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` }]
                : [
                    { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
                    { "@type": "ListItem", position: 2, name: seo.title, item: canonicalUrl },
                  ],
          },
        ]
      : [];
    const html = renderSeoHtml({
      title: seo.title,
      description: seo.description,
      image: DEFAULT_IMAGE,
      canonicalUrl,
      ogType: "website",
      bodyLinkHref: cleanRoute,
      bodyLinkLabel: "DishaPYQ खोलें",
      extraBodyHtml,
      noindex: !isKnownRoute,
      jsonLdSchemas: routeSchemas,
    });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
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
      `${supabaseUrl}/rest/v1/news_articles?select=title,seo_title,excerpt,seo_description,cover_image_url,og_image_url,author_name,published_at,category&slug=eq.${encodeURIComponent(cleanSlug)}&status=eq.published&limit=1`,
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
  } catch (err) {
    // Graceful fallback when Supabase lookup fails
  }

  const isFound = Boolean(article || BUNDLED_NEWS_FALLBACKS.has(cleanSlug));
  const title = isFound
    ? (article?.seo_title || (article?.title ? `${article.title} — DishaPYQ` : DEFAULT_TITLE))
    : "Article Not Found — DishaPYQ";
  const description = isFound
    ? (article?.seo_description || article?.excerpt || DEFAULT_DESC)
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
          ...(article?.published_at ? { datePublished: article.published_at, dateModified: article.published_at } : {}),
          inLanguage: "hi-IN",
          author: [{ "@type": "Person", name: article?.author_name || "DishaPYQ Editorial Team" }],
          publisher: {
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

  const html = renderSeoHtml({
    title,
    description,
    image,
    canonicalUrl,
    ogType: isFound ? "article" : "website",
    bodyLinkHref: isFound ? targetPath : "/news",
    bodyLinkLabel: isFound ? "DishaPYQ पर पूरा आर्टिकल पढ़ें" : "DishaPYQ न्यूज़ हब खोलें",
    noindex: !isFound,
    jsonLdSchemas: articleSchemas,
  });

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", isFound ? "s-maxage=3600, stale-while-revalidate=86400" : "no-store");
  return res.status(isFound ? 200 : 404).send(html);
}
