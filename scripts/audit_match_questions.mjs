#!/usr/bin/env node
/**
 * Read-only audit script to find truncated/incomplete Match-the-Following
 * (सूची-I को सूची-II से सुमेलित) questions in Supabase `public.questions`.
 *
 * Usage:
 *   node scripts/audit_match_questions.mjs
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

const MATCH_BOTH_LISTS_RE =
  /(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–—]?\s*(?:I|1)\b[\s\S]*(?:सूची|स्तम्भ|स्तंभ|List|Column)\s*[-–—]?\s*(?:II|2)\b/i;
const CODE_HEADER_RE = /(?:कूट|कोड|Codes?)\s*[:：\-–]?\s*(?:\n|\s)*[A-D]\s+[A-D]/i;
const HAS_INLINE_LIST_ITEMS_RE =
  /(?:\([a-dA-D]\)|[a-dA-D][.)])\s*[^\s]{2,}[\s\S]{0,800}(?:\((?:[iIvV]+|[1-4])\)|(?:[iIvV]+|[1-4])[.)])\s*[^\s]{1,}|\(\s*1\s*\)\s*[^\s]{2,}[\s\S]{0,400}\(\s*2\s*\)\s*[^\s]{2,}[\s\S]{0,800}(?:\(\s*(?:[a-dA-D]|[iIvV]+)\s*\)|[a-dA-D][.)]\s*[^\s]{2,})|\(\s*i\s*\)\s*[^\s]{2,}[\s\S]{0,400}\(\s*ii\s*\)\s*[^\s]{2,}[\s\S]{0,800}\(\s*1\s*\)\s*[^\s]{2,}/i;

function isTruncated(row) {
  const text = String(row.question || "").trim();
  if (!text) return false;
  const looksLikeMatch =
    MATCH_BOTH_LISTS_RE.test(text) ||
    (/सुमेलित\s*(?:कीजि(?:ये|ए)|करें)/i.test(text) && CODE_HEADER_RE.test(text));
  if (!looksLikeMatch) return false;

  if (row.match_table && Array.isArray(row.match_table.rows) && row.match_table.rows.length > 0) return false;
  if (row.table_data && Array.isArray(row.table_data.rows) && row.table_data.rows.length >= 2) return false;

  const pipeLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes("|") && !/^\|?[\s\-:|]+\|?$/.test(l));
  if (pipeLines.length >= 2) return false;
  if (HAS_INLINE_LIST_ITEMS_RE.test(text)) return false;

  const arrowJoined = text.replace(/(->|→|=>)\s*\n+\s*/g, "$1 ");
  const validArrowPairs = arrowJoined
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => {
      const m = l.match(/\s*(?:->|→|=>)\s*/);
      if (!m || m.index === undefined) return false;
      const left = l.slice(0, m.index).trim();
      const right = l.slice(m.index + m[0].length).trim();
      if (!left || !right) return false;
      if (/(?:->|→|=>)\s*$/.test(right)) return false;
      if (/(?:सूची|स्तम्भ|स्तंभ|List|Column)/i.test(left) && /(?:सूची|स्तम्भ|स्तंभ|List|Column)/i.test(right) && !/^[A-Da-d1-4][.)]/.test(left)) return false;
      if (/^[A-Da-d][.)]\s/.test(left) && /^[B-Eb-e][.)]\s/.test(right)) return false;
      return true;
    });
  if (validArrowPairs.length >= 2) return false;

  if (
    /सुमेलित\s+नहीं\s+है|सही\s+सुमेलित\s+(?:युग्म|नहीं)|असत्य\s+युग्म|गलत\s+युग्म/i.test(text) &&
    !MATCH_BOTH_LISTS_RE.test(text) &&
    !CODE_HEADER_RE.test(text)
  ) {
    return false;
  }
  return true;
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
  const coreCols = "id,topic_id,chapter_id,subject_id,exam,year,question";
  let cols = `${coreCols},match_table,table_data`;
  const pageSize = 1000;
  let offset = 0;
  let total = 0;
  const broken = [];

  while (true) {
    let rows;
    try {
      rows = await fetchPage(cols, offset, pageSize);
    } catch (err) {
      if (cols !== coreCols && err.status === 400) {
        console.warn("[audit] Structured columns not present yet; scanning core `question` column only.");
        cols = coreCols;
        continue;
      }
      throw err;
    }
    if (!Array.isArray(rows) || rows.length === 0) break;
    total += rows.length;
    for (const r of rows) {
      if (isTruncated(r)) broken.push(r);
    }
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  console.log(`Scanned ${total} active questions.`);
  console.log(`Found ${broken.length} truncated/incomplete Match-the-Following questions.\n`);
  for (const r of broken) {
    const snippet = String(r.question || "").replace(/\s+/g, " ").slice(0, 120);
    console.log(`- ${r.id} | topic=${r.topic_id || "-"} | exam=${r.exam || "-"} ${r.year || ""} | ${snippet}`);
  }
}

main().catch((err) => {
  console.error("Audit failed:", err?.message || err);
  process.exit(1);
});
