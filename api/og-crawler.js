const SITE_URL = "https://dishapyq.online";
const DEFAULT_TITLE = "Disha PYQ — Previous Year Questions & Competitive Exam Preparation";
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
  "/topics": {
    title: "Topic-wise MCQ Practice, Current Affairs & Syllabus — RPSC, REET, CET, Patwar | Disha PYQ",
    description:
      "Explore subject-wise, chapter-wise & Current Affairs bilingual MCQs for RPSC RAS, REET, CET, Patwar, Police SI, UPSC, and SSC exams on Disha PYQ.",
  },
  "/pyq-vault": {
    title: "Official PYQ Vault — RPSC RAS, REET, CET, Patwar Previous Year Papers | Disha PYQ",
    description:
      "Attempt authentic official Previous Year Question Papers (PYQs) for RPSC RAS, REET, CET, Patwar, and Police exams with official answer keys and explanations.",
  },
  "/live-tests": {
    title: "Live Mock Tests & All-Rajasthan Merit Rank | Disha PYQ",
    description:
      "Join real-time Live Mock Tests with 5th Option (E) OMR simulation, 1/3rd negative marking, and instant state rank analysis on Disha PYQ.",
  },
  "/test-series": {
    title: "Exam Test Series & Full-Length Mock Papers | Disha PYQ",
    description:
      "Practice structured test series, full-length mock papers, and subject-wise quizzes for RPSC, RSSB, REET, CET, and SSC on Disha PYQ.",
  },
  "/news": {
    title: "Exam Alerts, Rajasthan GK & Current Affairs | Disha PYQ",
    description:
      "Read daily exam notifications, syllabus updates, Rajasthan Current Affairs, and preparation guides on Disha PYQ.",
  },
  "/about": {
    title: "About Disha PYQ — Rajasthan & National Exam Prep Platform",
    description:
      "Learn about Disha PYQ (दिशा 20-20), India's bilingual PYQ, live mock test, and AI tutor platform for RPSC, RSSB, CET, REET, SSC & UPSC.",
  },
  "/contact": {
    title: "Contact & Support — Disha PYQ",
    description: "Get in touch with Disha PYQ support for exam queries, feedback, and partnerships.",
  },
  "/privacy-policy": {
    title: "Privacy Policy — Disha PYQ",
    description: "Read the privacy policy and data protection practices of Disha PYQ.",
  },
  "/terms-of-service": {
    title: "Terms of Service — Disha PYQ",
    description: "Read the terms of service for using Disha PYQ.",
  },
  "/disclaimer": {
    title: "Disclaimer — Disha PYQ",
    description: "Read the official educational disclaimer for Disha PYQ.",
  },
  "/exam/reet": {
    title: "REET Previous Year Questions (PYQ) & Mock Tests — Level 1 & 2 | Disha PYQ",
    description:
      "Practice authentic REET Level 1 & Level 2 Previous Year Question Papers, Rajasthan GK, Psychology & Hindi/English bilingual MCQs on Disha PYQ.",
  },
  "/exam/ras": {
    title: "RPSC RAS Prelims & Mains PYQ Papers & Mock Tests | Disha PYQ",
    description:
      "Prepare for RPSC RAS with official previous year questions, 5th Option (E) OMR tests, Rajasthan History, Polity, Economy & Current Affairs on Disha PYQ.",
  },
  "/exam/cet": {
    title: "Rajasthan CET (Graduate & 12th Level) PYQ & Mock Tests | Disha PYQ",
    description:
      "Attempt RSSB Rajasthan CET previous year papers, topic-wise bilingual MCQs, and timed mock tests with state rank on Disha PYQ.",
  },
  "/exam/patwar": {
    title: "Rajasthan Patwar Previous Year Papers (PYQ) & Practice MCQs | Disha PYQ",
    description:
      "Solve official Rajasthan Patwar previous year question papers and topic-wise quizzes in Hindi & English on Disha PYQ.",
  },
  "/exam/rajasthan-police": {
    title: "Rajasthan Police Constable & SI PYQ Papers & Mock Tests | Disha PYQ",
    description:
      "Practice Rajasthan Police Constable & SI previous year questions, reasoning, GK & mock tests on Disha PYQ.",
  },
  "/topics/rajasthan-history": {
    title: "Rajasthan History MCQs & PYQ Questions (राजस्थान का इतिहास) | Disha PYQ",
    description:
      "Practice topic-wise Rajasthan History MCQs and RPSC/RSSB previous year questions with Hindi & English explanations on Disha PYQ.",
  },
  "/topics/rajasthan-geography": {
    title: "Rajasthan Geography MCQs & PYQ Questions (राजस्थान का भूगोल) | Disha PYQ",
    description:
      "Solve Rajasthan Geography bilingual MCQs, rivers, climate, districts & previous year questions for RAS, REET, CET & Patwar on Disha PYQ.",
  },
  "/topics/rajasthan-art-culture": {
    title: "Rajasthan Art & Culture MCQs & PYQs (कला एवं संस्कृति) | Disha PYQ",
    description:
      "Practice Rajasthan Art & Culture MCQs, folk dances, forts, temples & fairs from official RPSC & RSSB papers on Disha PYQ.",
  },
  "/topics/rajasthan-polity": {
    title: "Rajasthan Polity & Governance MCQs & PYQs (राजव्यवस्था) | Disha PYQ",
    description:
      "Master Rajasthan Polity, Panchayati Raj, Governor & State Legislature MCQs and previous year questions on Disha PYQ.",
  },
  "/topics/rajasthan-economy": {
    title: "Rajasthan Economy & Budget MCQs & PYQs (अर्थव्यवस्था) | Disha PYQ",
    description:
      "Practice Rajasthan Economy, Economic Survey, schemes & previous year questions for RPSC RAS and CET on Disha PYQ.",
  },
  "/topics/general-science": {
    title: "General Science MCQs & PYQs (सामान्य विज्ञान) | Disha PYQ",
    description:
      "Solve bilingual Physics, Chemistry & Biology MCQs and previous year questions for CET, REET, Patwar & SSC on Disha PYQ.",
  },
  "/topics/hindi-grammar": {
    title: "Hindi Grammar MCQs & PYQs (हिन्दी व्याकरण) | Disha PYQ",
    description:
      "Practice Sandhi, Samas, Muhavare, Vilom & Paryayvachi MCQs from RPSC, REET, Patwar & SI previous papers on Disha PYQ.",
  },
  "/topics/current-affairs": {
    title: "Rajasthan & National Current Affairs MCQs (करंट अफेयर्स) | Disha PYQ",
    description:
      "Practice daily & monthly Rajasthan and India Current Affairs MCQs with detailed Hindi & English explanations on Disha PYQ.",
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
    title: `${formatted} — Topic-wise MCQ & PYQ Practice | Disha PYQ`,
    description: `Practice ${formatted} bilingual MCQs and previous year questions with detailed explanations on Disha PYQ.`,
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
  <meta property="og:site_name" content="Disha PYQ" />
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
    publisher: { "@type": "EducationalOrganization", name: "Disha PYQ", url: SITE_URL },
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

export default async function handler(req, res) {
  const { slug, route } = req.query;

  if (route && typeof route === "string") {
    const cleanRoute = route.startsWith("/") ? route.split("?")[0].toLowerCase() : `/${route.toLowerCase()}`;
    const seo = STATIC_ROUTE_SEO[cleanRoute] ||
      getTopicFallbackSeo(cleanRoute) || {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESC,
      };
    const canonicalUrl = `${SITE_URL}${cleanRoute === "/" ? "/" : cleanRoute}`;
    const supabaseUrl = process.env.VITE_SUPABASE_URL || "https://eaidivceejkdqsshlraj.supabase.co";
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";
    const extraBodyHtml = await fetchSampleMcqsHtml(cleanRoute, supabaseUrl, supabaseKey);
    const html = renderSeoHtml({
      title: seo.title,
      description: seo.description,
      image: DEFAULT_IMAGE,
      canonicalUrl,
      ogType: "website",
      bodyLinkHref: cleanRoute,
      bodyLinkLabel: "दिशा 20-20 (Disha PYQ) खोलें",
      extraBodyHtml,
    });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).send(html);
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
      `${supabaseUrl}/rest/v1/news_articles?select=title,summary,featured_image,author_name,published_at,category&slug=eq.${encodeURIComponent(cleanSlug)}&limit=1`,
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

  const title = article?.title ? `${article.title} — Disha PYQ` : DEFAULT_TITLE;
  const description = article?.summary || DEFAULT_DESC;
  const image = article?.featured_image || DEFAULT_IMAGE;
  const targetPath = `/news/${encodeURIComponent(cleanSlug)}`;
  const redirectScript = `
  <script>
    window.location.replace(${JSON.stringify(targetPath)});
  </script>
  <noscript>
    <meta http-equiv="refresh" content="0;url=${targetPath}" />
  </noscript>`;

  const html = renderSeoHtml({
    title,
    description,
    image,
    canonicalUrl,
    ogType: "article",
    bodyLinkHref: targetPath,
    bodyLinkLabel: "दिशा 20-20 पर पूरा आर्टिकल पढ़ें",
    redirectScript,
  });

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(html);
}
