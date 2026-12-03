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
    title: "DishaPYQ — RPSC, REET, CET & SSC PYQ App",
    description:
      "Practice RPSC RAS, REET, Rajasthan CET, Patwar, Police SI & SSC Previous Year Questions (PYQs), live mock tests with 5th Option (E) OMR, and AI doubt explanations in Hindi & English.",
  },
  "/topics": {
    title: "Topic-wise MCQ Practice, Current Affairs & Syllabus — RPSC, REET, CET, Patwar | DishaPYQ",
    description:
      "Explore subject-wise, chapter-wise & Current Affairs bilingual MCQs for RPSC RAS, REET, CET, Patwar, Police SI, UPSC, and SSC exams on DishaPYQ.",
  },
  "/pyq-vault": {
    title: "Official PYQ Vault — RPSC RAS, REET, CET, Patwar Previous Year Papers | DishaPYQ",
    description:
      "Attempt authentic official Previous Year Question Papers (PYQs) for RPSC RAS, REET, CET, Patwar, and Police exams with official answer keys and explanations.",
  },
  "/live-tests": {
    title: "Live Mock Tests & All-Rajasthan Merit Rank | DishaPYQ",
    description:
      "Join real-time Live Mock Tests with 5th Option (E) OMR simulation, 1/3rd negative marking, and instant state rank analysis on DishaPYQ.",
  },
  "/test-series": {
    title: "Exam Test Series & Full-Length Mock Papers | DishaPYQ",
    description:
      "Practice structured test series, full-length mock papers, and subject-wise quizzes for RPSC, RSSB, REET, CET, and SSC on DishaPYQ.",
  },
  "/news": {
    title: "Exam Alerts, Rajasthan GK & Current Affairs | DishaPYQ",
    description:
      "Read daily exam notifications, syllabus updates, Rajasthan Current Affairs, and preparation guides on DishaPYQ.",
  },
  "/about": {
    title: "About DishaPYQ — Rajasthan & National Exam Prep Platform",
    description:
      "Learn about DishaPYQ, India's bilingual PYQ, live mock test, and AI tutor platform for RPSC, RSSB, CET, REET, SSC & UPSC.",
  },
  "/contact": {
    title: "Contact & Support — DishaPYQ",
    description: "Get in touch with DishaPYQ support for exam queries, feedback, and partnerships.",
  },
  "/privacy-policy": {
    title: "Privacy Policy — DishaPYQ",
    description: "Read the privacy policy and data protection practices of DishaPYQ.",
  },
  "/terms-of-service": {
    title: "Terms of Service — DishaPYQ",
    description: "Read the terms of service for using DishaPYQ.",
  },
  "/disclaimer": {
    title: "Disclaimer — DishaPYQ",
    description: "Read the official educational disclaimer for DishaPYQ.",
  },
  "/exam/reet": {
    title: "REET Previous Year Questions (PYQ) & Mock Tests — Level 1 & 2 | DishaPYQ",
    description:
      "Practice authentic REET Level 1 & Level 2 Previous Year Question Papers, Rajasthan GK, Psychology & Hindi/English bilingual MCQs on DishaPYQ.",
  },
  "/exam/ras": {
    title: "RPSC RAS Prelims & Mains PYQ Papers & Mock Tests | DishaPYQ",
    description:
      "Prepare for RPSC RAS with official previous year questions, 5th Option (E) OMR tests, Rajasthan History, Polity, Economy & Current Affairs on DishaPYQ.",
  },
  "/exam/cet": {
    title: "Rajasthan CET (Graduate & 12th Level) PYQ & Mock Tests | DishaPYQ",
    description:
      "Attempt RSSB Rajasthan CET previous year papers, topic-wise bilingual MCQs, and timed mock tests with state rank on DishaPYQ.",
  },
  "/exam/patwar": {
    title: "Rajasthan Patwar Previous Year Papers (PYQ) & Practice MCQs | DishaPYQ",
    description:
      "Solve official Rajasthan Patwar previous year question papers and topic-wise quizzes in Hindi & English on DishaPYQ.",
  },
  "/exam/rajasthan-police": {
    title: "Rajasthan Police Constable & SI PYQ Papers & Mock Tests | DishaPYQ",
    description:
      "Practice Rajasthan Police Constable & SI previous year questions, reasoning, GK & mock tests on DishaPYQ.",
  },
  "/topics/rajasthan-history": {
    title: "Rajasthan History MCQs & PYQ Questions (राजस्थान का इतिहास) | DishaPYQ",
    description:
      "Practice topic-wise Rajasthan History MCQs and RPSC/RSSB previous year questions with Hindi & English explanations on DishaPYQ.",
  },
  "/topics/rajasthan-geography": {
    title: "Rajasthan Geography MCQs & PYQ Questions (राजस्थान का भूगोल) | DishaPYQ",
    description:
      "Solve Rajasthan Geography bilingual MCQs, rivers, climate, districts & previous year questions for RAS, REET, CET & Patwar on DishaPYQ.",
  },
  "/topics/rajasthan-art-culture": {
    title: "Rajasthan Art & Culture MCQs & PYQs (कला एवं संस्कृति) | DishaPYQ",
    description:
      "Practice Rajasthan Art & Culture MCQs, folk dances, forts, temples & fairs from official RPSC & RSSB papers on DishaPYQ.",
  },
  "/topics/rajasthan-polity": {
    title: "Rajasthan Polity & Governance MCQs & PYQs (राजव्यवस्था) | DishaPYQ",
    description:
      "Master Rajasthan Polity, Panchayati Raj, Governor & State Legislature MCQs and previous year questions on DishaPYQ.",
  },
  "/topics/rajasthan-economy": {
    title: "Rajasthan Economy & Budget MCQs & PYQs (अर्थव्यवस्था) | DishaPYQ",
    description:
      "Practice Rajasthan Economy, Economic Survey, schemes & previous year questions for RPSC RAS and CET on DishaPYQ.",
  },
  "/topics/general-science": {
    title: "General Science MCQs & PYQs (सामान्य विज्ञान) | DishaPYQ",
    description:
      "Solve bilingual Physics, Chemistry & Biology MCQs and previous year questions for CET, REET, Patwar & SSC on DishaPYQ.",
  },
  "/topics/hindi-grammar": {
    title: "Hindi Grammar MCQs & PYQs (हिन्दी व्याकरण) | DishaPYQ",
    description:
      "Practice Sandhi, Samas, Muhavare, Vilom & Paryayvachi MCQs from RPSC, REET, Patwar & SI previous papers on DishaPYQ.",
  },
  "/topics/current-affairs": {
    title: "Rajasthan & National Current Affairs MCQs (करंट अफेयर्स) | DishaPYQ",
    description:
      "Practice daily & monthly Rajasthan and India Current Affairs MCQs with detailed Hindi & English explanations on DishaPYQ.",
  },
};

function getTopicFallbackSeo(cleanRoute) {
  if (!cleanRoute.startsWith("/topics/")) return null;
  const slug = cleanRoute.replace(/^\/topics\//, "").replace(/\/+$/, "");
  if (!slug) return null;
  const formatted = slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return {
    title: `${formatted} — Topic-wise MCQ & PYQ Practice | DishaPYQ`,
    description: `Practice ${formatted} bilingual MCQs and previous year questions with detailed explanations on DishaPYQ.`,
  };
}

function renderSeoHtml({ title, description, image, canonicalUrl, ogType, bodyLinkHref, bodyLinkLabel, redirectScript, extraBodyHtml }) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeImage = escapeHtml(image);
  const safeUrl = escapeHtml(canonicalUrl);

  return `<!doctype html>
<html lang="hi" xml:lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <link rel="canonical" href="${safeUrl}" />
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />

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

  <script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": ogType === "article" ? "Article" : "WebPage",
    name: title,
    description,
    url: canonicalUrl,
    inLanguage: "hi-IN",
    publisher: { "@type": "EducationalOrganization", name: "DishaPYQ", url: SITE_URL },
  })}</script>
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
    const cleanRoute = route.startsWith("/") ? route.split("?")[0].toLowerCase() : `/${route.toLowerCase()}`;
    const matchedStatic = STATIC_ROUTE_SEO[cleanRoute];
    const matchedTopic = getTopicFallbackSeo(cleanRoute);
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
    const html = renderSeoHtml({
      title: seo.title,
      description: seo.description,
      image: DEFAULT_IMAGE,
      canonicalUrl,
      ogType: "website",
      bodyLinkHref: cleanRoute,
      bodyLinkLabel: "DishaPYQ खोलें",
      extraBodyHtml,
    });
    const finalHtml = isKnownRoute
      ? html
      : html.replace(
          '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />',
          '<meta name="robots" content="noindex, nofollow" />'
        );
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", isKnownRoute ? "s-maxage=3600, stale-while-revalidate=86400" : "no-store");
    return res.status(isKnownRoute ? 200 : 404).send(finalHtml);
  }

  if (!slug || typeof slug !== "string") {
    return res.redirect(302, "/");
  }

  const cleanSlug = slug.trim().toLowerCase();
  const canonicalUrl = `${SITE_URL}/news/${encodeURIComponent(cleanSlug)}`;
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
      }
    );
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) {
        article = data[0];
      }
    }
  } catch (err) {
    // Graceful fallback to default metadata
  }

  const title = article?.seo_title || (article?.title ? `${article.title} — DishaPYQ` : DEFAULT_TITLE);
  const description = article?.seo_description || article?.excerpt || DEFAULT_DESC;
  const image = article?.og_image_url || article?.cover_image_url || DEFAULT_IMAGE;
  const targetPath = `/news/${encodeURIComponent(cleanSlug)}`;

  const html = renderSeoHtml({
    title,
    description,
    image,
    canonicalUrl,
    ogType: "article",
    bodyLinkHref: targetPath,
    bodyLinkLabel: "DishaPYQ पर पूरा आर्टिकल पढ़ें",
  });

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(html);
}
