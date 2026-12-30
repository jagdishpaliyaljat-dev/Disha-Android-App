const SITE_URL = "https://dishapyq.online";
const DEFAULT_IMAGE = `${SITE_URL}/og-preview.jpg`;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function stripTags(str) {
  return String(str || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function truncateAtWord(text, max, ellipsis = true) {
  const str = String(text || "");
  if (str.length <= max) return str;
  const cut = str.slice(0, max + 1);
  const lastBreak = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("।"), cut.lastIndexOf(","));
  const trimmed = (lastBreak > 20 ? cut.slice(0, lastBreak) : str.slice(0, max)).trim();
  return ellipsis ? `${trimmed}…` : trimmed;
}

function timeoutSignal(ms = 5000) {
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(ms)
    : undefined;
}

export default async function handler(req, res) {
  const rawId = typeof req.query.id === "string" ? req.query.id.trim() : "";
  if (!rawId) {
    return res.redirect(302, "/topics");
  }

  const cleanId = rawId.split("?")[0].trim();
  const isUserCustomQuestion = /^usr-q-/i.test(cleanId);
  const canonicalUrl = `${SITE_URL}/question/${encodeURIComponent(cleanId)}`;
  const supabaseUrl =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    "https://eaidivceejkdqsshlraj.supabase.co";
  const supabaseKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";

  let row = null;
  const fetchRow = async (cols) => {
    const resp = await fetch(
      // deleted_at=is.null & verified filter: soft-deleted or unverified questions must never be served to crawlers
      `${supabaseUrl}/rest/v1/questions?select=${cols}&deleted_at=is.null&or=(verified.is.null,verified.eq.true)&id=eq.${encodeURIComponent(
        cleanId
      )}&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
        signal: timeoutSignal(),
      }
    );
    if (!resp.ok) return { ok: false, status: resp.status, data: null };
    const data = await resp.json();
    return { ok: true, status: resp.status, data: Array.isArray(data) && data.length > 0 ? data[0] : null };
  };
  try {
    const coreCols = "id,question,options,correct_answer,explanation,exam,year,subject_id,chapter_id,topic_id,created_at";
    let res = await fetchRow(`${coreCols},match_table,table_data`);
    if (!res.ok && res.status === 400) {
      res = await fetchRow(coreCols);
    }
    if (res.ok && res.data) {
      row = res.data;
    }
  } catch {
    // Graceful fallback
  }

  if (!row) {
    const fallbackTitle = "Practice Previous Year Questions (PYQ) | DishaPYQ";
    const fallbackDesc =
      "Solve bilingual RPSC, RSSB, REET, CET, Patwar & SSC MCQs with detailed explanations on DishaPYQ.";
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=3600");
    return res.status(404).send(`<!doctype html>
<html lang="hi"><head><meta charset="UTF-8" /><title>${escapeHtml(fallbackTitle)}</title>
<meta name="description" content="${escapeHtml(fallbackDesc)}" />
<meta name="robots" content="noindex, follow" />
<link rel="canonical" href="${SITE_URL}/topics" /></head>
<body><h1>${escapeHtml(fallbackTitle)}</h1><p>${escapeHtml(fallbackDesc)}</p>
<p><a href="${SITE_URL}/topics">सभी MCQ टॉपिक्स देखें &rarr;</a></p></body></html>`);
  }

  const qText = stripTags(row.question);
  const options = Array.isArray(row.options) ? row.options.map(stripTags) : [];
  let tableHtml = "";
  let structuredSummary = "";
  if (row.match_table && Array.isArray(row.match_table.rows) && row.match_table.rows.length > 0) {
    const lTitle = stripTags(row.match_table.leftTitle || "सूची-I");
    const rTitle = stripTags(row.match_table.rightTitle || "सूची-II");
    const tRows = row.match_table.rows
      .map((r) => `<tr><td style="border:1px solid #cbd5e1;padding:8px 10px;">${escapeHtml(stripTags(r?.left || ""))}</td><td style="border:1px solid #cbd5e1;padding:8px 10px;">${escapeHtml(stripTags(r?.right || ""))}</td></tr>`)
      .join("");
    tableHtml = `<table style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px;"><thead><tr><th style="border:1px solid #cbd5e1;padding:8px 10px;background:#f1f5f9;text-align:left;">${escapeHtml(lTitle)}</th><th style="border:1px solid #cbd5e1;padding:8px 10px;background:#f1f5f9;text-align:left;">${escapeHtml(rTitle)}</th></tr></thead><tbody>${tRows}</tbody></table>`;
    structuredSummary = ` ${lTitle}: ${row.match_table.rows.map((r) => stripTags(r?.left || "")).filter(Boolean).join(", ")} | ${rTitle}: ${row.match_table.rows.map((r) => stripTags(r?.right || "")).filter(Boolean).join(", ")}`;
  } else if (row.table_data && Array.isArray(row.table_data.rows) && row.table_data.rows.length > 0) {
    const hdrs = Array.isArray(row.table_data.headers) ? row.table_data.headers.map(stripTags) : [];
    const headHtml = hdrs.length > 0 ? `<thead><tr>${hdrs.map((h) => `<th style="border:1px solid #cbd5e1;padding:8px 10px;background:#f1f5f9;text-align:left;">${escapeHtml(h)}</th>`).join("")}</tr></thead>` : "";
    const bodyHtml = row.table_data.rows
      .map((r) => {
        const cells = Array.isArray(r) ? r : (r && Array.isArray(r.cells) ? r.cells : []);
        return `<tr>${cells.map((c) => `<td style="border:1px solid #cbd5e1;padding:8px 10px;">${escapeHtml(stripTags(c || ""))}</td>`).join("")}</tr>`;
      })
      .join("");
    tableHtml = `<table style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px;">${headHtml}<tbody>${bodyHtml}</tbody></table>`;
    structuredSummary = " " + row.table_data.rows.map((r) => (Array.isArray(r) ? r : r?.cells || []).map(stripTags).join(" - ")).join("; ");
  }

  const correctIdx =
    typeof row.correct_answer === "number"
      ? row.correct_answer
      : parseInt(String(row.correct_answer ?? "0"), 10) || 0;
  const correctText = options[correctIdx] || options[0] || "";
  const explanation = stripTags(row.explanation);
  const examTag = [row.exam, row.year].filter(Boolean).join(" ").trim();

  const shortQuestion = truncateAtWord(qText, 56);
  const examShort =
    examTag && examTag.length <= 26 ? examTag.replace(/\bpyq\b/gi, "").replace(/\s+/g, " ").trim() : "";
  const pageTitle = examShort
    ? `${shortQuestion} | ${examShort} PYQ | DishaPYQ`
    : `${shortQuestion} | DishaPYQ`;

  const metaFull = `${qText}${structuredSummary} — सही उत्तर: ${correctText}। व्याख्या सहित मुफ़्त प्रैक्टिस करें DishaPYQ पर।`;
  const metaDesc = truncateAtWord(metaFull, 160, false);

  const answerText = explanation
    ? `सही उत्तर: ${correctText}. व्याख्या: ${explanation}`
    : `सही उत्तर: ${correctText}`;

  const qaSchema = {
    "@context": "https://schema.org",
    "@type": "QAPage",
    url: canonicalUrl,
    publisher: {
      "@type": "EducationalOrganization",
      name: "DishaPYQ",
      url: SITE_URL,
    },
    mainEntity: {
      "@type": "Question",
      name: shortQuestion,
      text: qText,
      answerCount: 1,
      // GSC Q&A report flags missing datePublished/author/upvoteCount:
      // mirror the question's own creation date on both entities.
      ...(row.created_at ? { datePublished: row.created_at } : {}),
      author: {
        "@type": "EducationalOrganization",
        name: "DishaPYQ",
        url: SITE_URL,
      },
      acceptedAnswer: {
        "@type": "Answer",
        text: answerText,
        url: canonicalUrl,
        author: { "@type": "Person", name: "DishaPYQ Editorial Team" },
        ...(row.created_at ? { datePublished: row.created_at } : {}),
        upvoteCount: 0,
      },
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Topics & MCQs", item: `${SITE_URL}/topics` },
      { "@type": "ListItem", position: 3, name: shortQuestion, item: canonicalUrl },
    ],
  };

  const optionsHtml = options
    .map((opt, idx) => {
      const letter = String.fromCharCode(65 + idx);
      const isCorrect = idx === correctIdx;
      return `<li style="margin: 8px 0; padding: 10px 14px; border-radius: 10px; border: 1px solid ${
        isCorrect ? "#16a34a" : "#e2e8f0"
      }; background: ${isCorrect ? "#f0fdf4" : "#ffffff"};"><strong>${letter}.</strong> ${escapeHtml(
        opt
      )}${isCorrect ? " <strong>(सही उत्तर)</strong>" : ""}</li>`;
    })
    .join("\n      ");

  let relatedHtml = "";
  try {
    const relFilter = row.topic_id
      ? `&topic_id=eq.${encodeURIComponent(row.topic_id)}`
      : row.subject_id
        ? `&subject_id=eq.${encodeURIComponent(row.subject_id)}`
        : "";
    const relResp = await fetch(
      `${supabaseUrl}/rest/v1/questions?select=id,question&deleted_at=is.null&id=neq.${encodeURIComponent(cleanId)}${relFilter}&limit=8`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
        signal: timeoutSignal(),
      }
    );
    if (relResp.ok) {
      const relRows = await relResp.json();
      if (Array.isArray(relRows) && relRows.length > 0) {
        const links = relRows
          .map((r) => {
            const qUrl = `${SITE_URL}/question/${encodeURIComponent(r.id)}`;
            return `<li style="margin: 6px 0;"><a href="${escapeHtml(qUrl)}" style="color: #7045d8; text-decoration: none;">${escapeHtml(stripTags(r.question).slice(0, 110))}</a></li>`;
          })
          .join("\n");
        relatedHtml = `<section aria-label="Related Questions" style="margin-top: 20px; padding-top: 16px; border-top: 1px solid #e2e8f0;"><h2 style="font-size: 15px; margin: 0 0 8px;">अन्य महत्वपूर्ण प्रश्न (Related MCQs)</h2><ul style="padding-left: 18px; margin: 0;">${links}</ul></section>`;
      }
    }
  } catch {
    // Optional internal links
  }

  const html = `<!doctype html>
<html lang="hi" xml:lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(metaDesc)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta name="robots" content="${isUserCustomQuestion ? "noindex, follow" : "index, follow, max-snippet:-1, max-image-preview:large"}" />

  <meta property="og:type" content="article" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(metaDesc)}" />
  <meta property="og:image" content="${escapeHtml(DEFAULT_IMAGE)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(DEFAULT_IMAGE)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${escapeHtml(pageTitle)}" />
  <meta property="og:site_name" content="DishaPYQ" />
  <meta property="og:locale" content="hi_IN" />
  <meta property="og:locale:alternate" content="en_IN" />

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(metaDesc)}" />
  <meta name="twitter:image" content="${escapeHtml(DEFAULT_IMAGE)}" />
  <meta name="twitter:image:alt" content="${escapeHtml(pageTitle)}" />

  <script type="application/ld+json">${JSON.stringify(qaSchema).replace(/</g, "\\u003c")}</script>
  <script type="application/ld+json">${JSON.stringify(breadcrumbSchema).replace(/</g, "\\u003c")}</script>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; max-width: 760px; margin: 32px auto; color: #0f172a; background: #f8fafc;">
  <main style="background: #ffffff; padding: 24px; border-radius: 16px; border: 1px solid #e2e8f0;">
    ${
      examTag
        ? `<p style="font-size: 12px; font-weight: 700; color: #7045d8; text-transform: uppercase; margin: 0 0 10px;">${escapeHtml(
            examTag
          )}</p>`
        : ""
    }
    <h1 style="font-size: 20px; line-height: 1.5; margin: 0 0 16px;">${escapeHtml(qText)}</h1>
    ${tableHtml}
    <ol style="list-style: none; padding: 0; margin: 0 0 20px;">
      ${optionsHtml}
    </ol>
    <section style="padding: 14px 16px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0;">
      <h2 style="font-size: 15px; margin: 0 0 6px; color: #15803d;">सही उत्तर: ${escapeHtml(correctText)}</h2>
      ${
        explanation
          ? `<p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 6px 0 0;"><strong>व्याख्या:</strong> ${escapeHtml(
              explanation
            )}</p>`
          : ""
      }
    </section>
    <p style="margin-top: 20px;">
      <a href="${escapeHtml(canonicalUrl)}" style="display: inline-block; padding: 10px 18px; border-radius: 10px; background: #7045d8; color: #ffffff; text-decoration: none; font-weight: 700;">DishaPYQ पर इस प्रश्न का अभ्यास करें &rarr;</a>
    </p>
    ${relatedHtml}
    <p style="margin-top: 16px; font-size: 13px;"><a href="${SITE_URL}/topics" style="color: #475569;">सभी विषय और MCQs देखें</a> • <a href="${SITE_URL}/pyq-vault" style="color: #475569;">Official PYQ Vault</a></p>
  </main>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(html);
}
