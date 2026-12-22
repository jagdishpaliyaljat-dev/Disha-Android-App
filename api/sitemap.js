const SITE_URL = "https://dishapyq.online";

// Stable lastmod for hand-maintained core routes. Using `today` on every
// request teaches Google to ignore the lastmod hint (SEO audit 2026-12-15).
const CORE_LASTMOD = "2026-12-15";

const CORE_ROUTES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/news", changefreq: "daily", priority: "0.9" },
  { path: "/topics", changefreq: "weekly", priority: "0.9" },
  { path: "/pyq-vault", changefreq: "weekly", priority: "0.9" },
  { path: "/live-tests", changefreq: "weekly", priority: "0.8" },
  { path: "/test-series", changefreq: "weekly", priority: "0.8" },
  { path: "/exam/reet", changefreq: "daily", priority: "0.9" },
  { path: "/exam/ras", changefreq: "daily", priority: "0.9" },
  { path: "/exam/cet", changefreq: "daily", priority: "0.9" },
  { path: "/exam/reet/level-1", changefreq: "weekly", priority: "0.85" },
  { path: "/exam/reet/level-2", changefreq: "weekly", priority: "0.85" },
  { path: "/exam/cet/graduate", changefreq: "weekly", priority: "0.85" },
  { path: "/exam/cet/12th", changefreq: "weekly", priority: "0.85" },
  { path: "/exam/patwar", changefreq: "weekly", priority: "0.8" },
  { path: "/exam/vdo", changefreq: "weekly", priority: "0.8" },
  { path: "/exam/ssc", changefreq: "weekly", priority: "0.7" },
  { path: "/exam/upsc", changefreq: "weekly", priority: "0.7" },
  { path: "/exam/rajasthan-police", changefreq: "weekly", priority: "0.8" },
  { path: "/exam/1st-grade-teacher", changefreq: "weekly", priority: "0.8" },
  { path: "/exam/2nd-grade-teacher", changefreq: "weekly", priority: "0.8" },
  { path: "/exam/high-court-ldc", changefreq: "weekly", priority: "0.7" },
  { path: "/topics/rajasthan-history", changefreq: "weekly", priority: "0.85" },
  { path: "/topics/rajasthan-geography", changefreq: "weekly", priority: "0.85" },
  { path: "/topics/rajasthan-art-culture", changefreq: "weekly", priority: "0.85" },
  { path: "/topics/rajasthan-polity", changefreq: "weekly", priority: "0.85" },
  { path: "/topics/rajasthan-economy", changefreq: "weekly", priority: "0.8" },
  { path: "/topics/general-science", changefreq: "weekly", priority: "0.8" },
  { path: "/topics/hindi-grammar", changefreq: "weekly", priority: "0.8" },
  { path: "/topics/current-affairs", changefreq: "daily", priority: "0.9" },
  { path: "/pricing", changefreq: "weekly", priority: "0.8" },
  { path: "/about", changefreq: "monthly", priority: "0.6" },
  { path: "/contact", changefreq: "monthly", priority: "0.5" },
  { path: "/privacy-policy", changefreq: "yearly", priority: "0.3" },
  { path: "/terms-of-service", changefreq: "yearly", priority: "0.3" },
  { path: "/disclaimer", changefreq: "yearly", priority: "0.3" },
  { path: "/compare", changefreq: "monthly", priority: "0.65" },
  { path: "/compare/dishapyq-vs-tayari24", changefreq: "monthly", priority: "0.6" },
  { path: "/compare/dishapyq-vs-testline", changefreq: "monthly", priority: "0.6" },
];

// Bundled fallbacks mirror BUNDLED_NEWS_FALLBACKS in api/og-crawler.js so
// these articles stay in the sitemap even when the DB lookup is unreachable.
const FALLBACK_ARTICLE_SLUGS = [
  "how-to-study-efficiently-for-10-hours-daily",
  "rajasthan-cet-2026-exam-date-syllabus-admit-card",
  "about-disha-20-20",
];

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDate(input) {
  try {
    const d = input ? new Date(input) : new Date();
    return Number.isNaN(d.getTime())
      ? new Date().toISOString().split("T")[0]
      : d.toISOString().split("T")[0];
  } catch {
    return new Date().toISOString().split("T")[0];
  }
}

export default async function handler(req, res) {
  const today = formatDate(new Date());
  const supabaseUrl =
    process.env.VITE_SUPABASE_URL || "https://eaidivceejkdqsshlraj.supabase.co";
  const supabaseKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";

  const entries = CORE_ROUTES.map((r) => ({
    loc: `${SITE_URL}${r.path}`,
    lastmod: CORE_LASTMOD,
    changefreq: r.changefreq,
    priority: r.priority,
  }));

  const seenUrls = new Set(entries.map((e) => e.loc));

  try {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/news_articles?select=slug,updated_at,published_at,status&status=eq.published&order=published_at.desc&limit=500`,
      {
        signal: AbortSignal.timeout(15000),
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
      }
    );

    if (resp.ok) {
      const rows = await resp.json();
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const slug = typeof row.slug === "string" ? row.slug.trim() : "";
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) continue;
          const loc = `${SITE_URL}/news/${encodeURIComponent(slug)}`;
          if (seenUrls.has(loc)) continue;
          seenUrls.add(loc);
          entries.push({
            loc,
            lastmod: formatDate(row.updated_at || row.published_at),
            changefreq: "weekly",
            priority: "0.8",
          });
        }
      }
    }
  } catch {
    // Gracefully fall back to bundled slugs below
  }

  for (const slug of FALLBACK_ARTICLE_SLUGS) {
    const loc = `${SITE_URL}/news/${slug}`;
    if (!seenUrls.has(loc)) {
      seenUrls.add(loc);
      entries.push({
        loc,
        lastmod: today,
        changefreq: "weekly",
        priority: "0.8",
      });
    }
  }

  // Exam x year programmatic URLs (P2): derived live from published
  // pyq_papers so only real exam+year combos enter the sitemap (the
  // matching bot route in api/og-crawler.js validates against the same
  // table and 404s anything without published papers). Board names not
  // in this map are skipped deliberately — extend the map when new
  // boards are published instead of guessing URL slugs.
  const BOARD_YEAR_SLUG_PATH = {
    "cet 12th level": "cet/12th",
    "cet graduate level": "cet/graduate",
    cet: "cet",
    ras: "ras",
    "rpsc ras": "ras",
    reet: "reet",
    patwar: "patwar",
    "rajasthan police": "rajasthan-police",
    vdo: "vdo",
    ssc: "ssc",
    upsc: "upsc",
    "1st grade teacher": "1st-grade-teacher",
    "2nd grade teacher": "2nd-grade-teacher",
    "high court ldc": "high-court-ldc",
  };

  try {
    const yResp = await fetch(
      `${supabaseUrl}/rest/v1/pyq_papers?select=exam_board,paper_year&is_published=eq.true&limit=1000`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(15000),
      }
    );
    if (yResp.ok) {
      const yRows = await yResp.json();
      if (Array.isArray(yRows)) {
        const seenYearUrls = new Set();
        for (const row of yRows) {
          const boardKey = String(row.exam_board || "").trim().toLowerCase();
          const basePath = BOARD_YEAR_SLUG_PATH[boardKey];
          const year = String(row.paper_year || "").trim();
          if (!basePath || !/^\d{4}$/.test(year)) continue;
          const loc = `${SITE_URL}/exam/${basePath}/${year}`;
          if (seenUrls.has(loc) || seenYearUrls.has(loc)) continue;
          seenYearUrls.add(loc);
          entries.push({
            loc,
            lastmod: today,
            changefreq: "monthly",
            priority: "0.7",
          });
        }
      }
    }
  } catch {
    // Year URLs are additive; core + news entries above still ship.
  }

  // Policy (SEO audit 2026-12-13): individual /question/{id} pages are
  // crawlable (bot prerender + QAPage in api/question-seo.js) but are NOT
  // mass-listed in the sitemap. Listing up to ~45k question URLs before
  // proven search demand risks index bloat / thin-page collapse. Revisit
  // once question-level impressions are visible in Search Console, then
  // add a capped, split sitemap (sitemap-questions.xml) instead of
  // growing this single file.

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (e) => `  <url>
    <loc>${escapeXml(e.loc)}</loc>
    <lastmod>${escapeXml(e.lastmod)}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(xml);
}
