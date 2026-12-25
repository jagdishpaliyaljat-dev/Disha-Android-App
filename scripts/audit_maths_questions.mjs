#!/usr/bin/env node
/**
 * Read-only audit script to detect formatting issues in Maths/Science questions
 * stored in Supabase `public.questions` (unbalanced `$`, raw `<sup>`/`<sub>`,
 * bare LaTeX commands outside math mode, raw MathML leaks, unescaped `%` in math,
 * and schema availability of structured columns).
 *
 * Usage:
 *   node scripts/audit_maths_questions.mjs
 */

import fs from "node:fs";
import path from "node:path";

function loadDotEnvFile(fileName) {
  const envPath = path.resolve(process.cwd(), fileName);
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadDotEnvFile(".env.local");
loadDotEnvFile(".env");

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://eaidivceejkdqsshlraj.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";

const RAW_HTML_SUP_SUB_RE = /<\/?(?:sup|sub)\b[^>]*>/i;
const RAW_MATHML_RE = /<(?:math|semantics|annotation)\b[^>]*>/i;
const BARE_LATEX_CMD_RE = /\\(?:frac|sqrt|begin|end|matrix|pmatrix|bmatrix|tabular|array|sum|int|lim|infty|alpha|beta|gamma|theta|pi|sigma|Delta)\b/;
const LATEX_ENV_RE = /\\begin\{(?:tabular|array|matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|cases|aligned)\}/i;
const UNESCAPED_PCT_IN_MATH_RE = /(?<!\\)%/;
const RAW_BRACED_EXP_RE = /[A-Za-z0-9)]\^\{[^}]+\}/;

function stripMathSpans(text) {
  return text.replace(
    /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$[^$\n]+?(?<!\\)\$/g,
    " "
  );
}

function hasUnbalancedDollar(text) {
  if (!text || !text.includes("$")) return false;
  // Remove escaped \$ and $$ display pairs and bare currency tokens like $10, $100.50
  let s = text.replace(/\\\$/g, "");
  s = s.replace(/\$\$/g, "");
  s = s.replace(/\$\d[\d,.]*(?=\s|$|[^\w^_{}\\])/g, "");
  const count = (s.match(/\$/g) || []).length;
  return count % 2 !== 0;
}

function hasUnescapedPercentInMath(text) {
  const mathMatches = text.match(/\$\$[\s\S]+?\$\$|(?<!\\)\$[^$\n]+?(?<!\\)\$/g) || [];
  return mathMatches.some((span) => UNESCAPED_PCT_IN_MATH_RE.test(span));
}

function collectOptionsText(options) {
  if (!options) return [];
  if (Array.isArray(options)) return options.map((o) => String(o ?? ""));
  if (typeof options === "string") {
    try {
      const parsed = JSON.parse(options);
      if (Array.isArray(parsed)) return parsed.map((o) => String(o ?? ""));
    } catch {
      return [options];
    }
  }
  return [];
}

function analyzeRow(row) {
  const fields = [
    String(row.question || ""),
    ...collectOptionsText(row.options),
    String(row.explanation || ""),
  ];
  const combined = fields.join("\n");
  if (!combined.trim()) return [];

  const issues = [];
  if (fields.some((f) => hasUnbalancedDollar(f))) issues.push("unbalanced_dollar");
  if (RAW_HTML_SUP_SUB_RE.test(combined)) issues.push("raw_html_sup_sub");
  if (RAW_MATHML_RE.test(combined)) issues.push("raw_mathml");
  if (hasUnescapedPercentInMath(combined)) issues.push("unescaped_percent_in_math");

  const outsideMath = stripMathSpans(combined);
  if (LATEX_ENV_RE.test(outsideMath)) {
    issues.push("bare_latex_env");
  } else if (BARE_LATEX_CMD_RE.test(outsideMath)) {
    issues.push("bare_latex_cmd");
  }
  if (RAW_BRACED_EXP_RE.test(outsideMath)) issues.push("bare_braced_exponent");

  return issues;
}

async function fetchPage(cols, offset, limit) {
  const url = `${SUPABASE_URL}/rest/v1/questions?select=${cols}&deleted_at=is.null&order=id.asc&offset=${offset}&limit=${limit}`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const err = new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function main() {
  const coreCols = "id,topic_id,chapter_id,subject_id,exam,year,question,options,explanation";
  let cols = `${coreCols},question_type,match_table,table_data`;
  let structuredColumnsPresent = true;
  const pageSize = 1000;
  let offset = 0;
  let total = 0;
  const counts = {};
  const samples = [];

  while (true) {
    let rows;
    try {
      rows = await fetchPage(cols, offset, pageSize);
    } catch (err) {
      if (cols !== coreCols && err.status === 400) {
        structuredColumnsPresent = false;
        cols = coreCols;
        continue;
      }
      throw err;
    }
    if (!Array.isArray(rows) || rows.length === 0) break;
    total += rows.length;
    for (const r of rows) {
      const issues = analyzeRow(r);
      if (issues.length === 0) continue;
      for (const issue of issues) counts[issue] = (counts[issue] || 0) + 1;
      if (samples.length < 30) {
        samples.push({
          id: r.id,
          topic_id: r.topic_id || "-",
          exam: r.exam || "-",
          year: r.year || "",
          issues,
          snippet: String(r.question || "").replace(/\s+/g, " ").slice(0, 120),
        });
      }
    }
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  console.log(`Scanned ${total} active questions.`);
  console.log(`Structured columns (question_type, match_table, table_data): ${structuredColumnsPresent ? "PRESENT" : "MISSING"}`);
  console.log("Issue summary:", JSON.stringify(counts, null, 2));
  if (samples.length > 0) {
    console.log(`\nFirst ${samples.length} flagged questions:`);
    for (const s of samples) {
      console.log(`- ${s.id} | ${s.issues.join(",")} | topic=${s.topic_id} | exam=${s.exam} ${s.year} | ${s.snippet}`);
    }
  }
}

main().catch((err) => {
  console.error("Maths audit failed:", err?.message || err);
  process.exit(1);
});
