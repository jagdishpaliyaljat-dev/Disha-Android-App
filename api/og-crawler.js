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
};

function renderSeoHtml({ title, description, image, canonicalUrl, ogType, bodyLinkHref, bodyLinkLabel, redirectScript }) {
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
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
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
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; max-width: 720px; margin: 40px auto; color: #1e293b;">
  <h1>${safeTitle}</h1>
  <p style="font-size: 16px; line-height: 1.6; color: #475569;">${safeDesc}</p>
  <p><a href="${escapeHtml(bodyLinkHref)}" style="color: #7045d8; text-decoration: underline; font-weight: bold;">${escapeHtml(bodyLinkLabel)} &rarr;</a></p>
</body>
</html>`;
}

export default async function handler(req, res) {
  const { slug, route } = req.query;

  if (route && typeof route === "string") {
    const cleanRoute = route.startsWith("/") ? route.split("?")[0].toLowerCase() : `/${route.toLowerCase()}`;
    const seo = STATIC_ROUTE_SEO[cleanRoute] || {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESC,
    };
    const canonicalUrl = `${SITE_URL}${cleanRoute === "/" ? "/" : cleanRoute}`;
    const html = renderSeoHtml({
      title: seo.title,
      description: seo.description,
      image: DEFAULT_IMAGE,
      canonicalUrl,
      ogType: "website",
      bodyLinkHref: cleanRoute,
      bodyLinkLabel: "दिशा 20-20 (Disha PYQ) खोलें",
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
