import { createHash } from "node:crypto";

const DEFAULT_SUPABASE_URL = "https://eaidivceejkdqsshlraj.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";
const DEFAULT_ORIGIN = "https://dishapyq.online";

const ALLOWED_ORIGINS = new Set([
  "https://dishapyq.online",
  "https://www.dishapyq.online",
  "https://localhost",
  "http://localhost",
  "http://localhost:5173",
  "http://localhost:3000",
  "capacitor://localhost",
]);

const QUESTION_SELECT =
  "id,question,options,correct_answer,explanation,subject_id,chapter_id,topic_id,subtopic_id,exam,year,level,verified,created_at,updated_at";
const DELTA_PAGE_SIZE = 500;
const FULL_PAGE_SIZE = 800;
const UPSTREAM_TIMEOUT_MS = 8000;

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === "https:" &&
      parsed.origin === origin &&
      !parsed.port &&
      /^disha[a-z0-9-]*\.vercel\.app$/i.test(parsed.hostname)
    );
  } catch {
    return false;
  }
}

function applyCors(req, res) {
  const origin = String(req.headers?.origin || "").trim();
  const allowOrigin = isAllowedOrigin(origin) ? origin : DEFAULT_ORIGIN;
  res.setHeader("Access-Control-Allow-Origin", allowOrigin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, If-None-Match");
}

function sendEmpty(res, statusCode, body = "") {
  const target = res.status(statusCode);
  if (typeof target.send === "function" && body !== "") {
    return target.send(body);
  }
  if (typeof target.end === "function") {
    return target.end(body || undefined);
  }
  if (typeof target.send === "function") {
    return target.send(body);
  }
  return target.json(null);
}

async function supabaseRest(pathWithQuery, extraHeaders = {}) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

  const response = await fetch(`${supabaseUrl}/rest/v1/${pathWithQuery}`, {
    method: "GET",
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      Accept: "application/json",
      ...extraHeaders,
    },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Supabase REST error: ${response.status}`);
  }

  const data = await response.json();
  return {
    data: Array.isArray(data) ? data : [],
    headers: response.headers,
  };
}

function parseTotalFromContentRange(contentRange) {
  if (!contentRange) return null;
  const slashIndex = String(contentRange).lastIndexOf("/");
  if (slashIndex === -1) return null;
  const totalPart = String(contentRange).slice(slashIndex + 1).trim();
  if (!totalPart || totalPart === "*") return null;
  const parsed = Number.parseInt(totalPart, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parseNonNegativeInt(raw, fallback = 0) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const parsed = Number.parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}

function getLatestIsoTimestamp(rowsList) {
  let maxMs = -Infinity;
  let maxIso = null;

  for (const rows of rowsList) {
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      for (const candidate of [row.updated_at, row.created_at]) {
        if (typeof candidate !== "string" || !candidate.trim()) continue;
        const ms = Date.parse(candidate);
        if (!Number.isNaN(ms) && ms > maxMs) {
          maxMs = ms;
          maxIso = new Date(ms).toISOString();
        }
      }
    }
  }

  return maxIso;
}

function computeVersionHash({ subjects, chapters, topics, subtopics = [], totalQuestions, latestUpdatedAt }) {
  const fingerprint = JSON.stringify({
    sCount: subjects.length,
    cCount: chapters.length,
    tCount: topics.length,
    stCount: subtopics.length,
    totalQuestions,
    latestUpdatedAt,
    sSig: subjects.map((s) => `${s.id}:${s.updated_at || ""}`),
    cSig: chapters.map((c) => `${c.id}:${c.updated_at || ""}`),
    tSig: topics.map((t) => `${t.id}:${t.updated_at || ""}`),
    stSig: subtopics.map((st) => `${st.id}:${st.updated_at || ""}`),
  });
  return createHash("sha256").update(fingerprint).digest("hex").slice(0, 16);
}

function normalizeEtagToken(token) {
  return String(token || "")
    .trim()
    .replace(/^W\//i, "")
    .replace(/^"+|"+$/g, "");
}

function etagMatches(ifNoneMatchHeader, etag) {
  if (!ifNoneMatchHeader || typeof ifNoneMatchHeader !== "string") return false;
  const target = normalizeEtagToken(etag);
  return ifNoneMatchHeader
    .split(",")
    .map((part) => part.trim())
    .some((part) => part === "*" || normalizeEtagToken(part) === target);
}

async function handleMeta(req, res) {
  const [subjectsRes, chaptersRes, topicsRes, subtopicsRes, questionsMetaRes] = await Promise.all([
    supabaseRest(
      "subjects?select=id,name,hindi_name,description,icon,color,order_index,is_premium,created_at,updated_at&order=order_index.asc&limit=1000"
    ),
    supabaseRest(
      "chapters?select=id,subject_id,name,hindi_name,order_index,is_premium,created_at,updated_at&order=order_index.asc&limit=5000"
    ),
    supabaseRest(
      "topics?select=id,chapter_id,subject_id,name,hindi_name,order_index,is_premium,created_at,updated_at&order=order_index.asc&limit=10000"
    ),
    supabaseRest(
      "subtopics?select=id,topic_id,chapter_id,subject_id,name,hindi_name,order_index,is_premium,created_at,updated_at&order=order_index.asc&limit=20000"
    ).catch((err) => {
      if (
        err &&
        (err.name === "TimeoutError" ||
          err.name === "AbortError" ||
          (typeof err.message === "string" && /Supabase REST error: 5\d\d/.test(err.message)))
      ) {
        throw err;
      }
      return { data: [] };
    }),
    supabaseRest(
      "questions?select=updated_at,created_at&deleted_at=is.null&or=(verified.is.null,verified.eq.true)&order=updated_at.desc.nullslast,created_at.desc.nullslast&limit=1",
      { Prefer: "count=exact" }
    ),
  ]);

  const subjects = subjectsRes.data;
  const chapters = chaptersRes.data;
  const topics = topicsRes.data;
  const subtopics = subtopicsRes.data;
  const parsedCount = parseTotalFromContentRange(
    questionsMetaRes.headers.get("content-range")
  );
  const totalQuestions = parsedCount ?? questionsMetaRes.data.length;
  const latestUpdatedAt = getLatestIsoTimestamp([
    questionsMetaRes.data,
    subjects,
    chapters,
    topics,
    subtopics,
  ]);
  const versionHash = computeVersionHash({
    subjects,
    chapters,
    topics,
    subtopics,
    totalQuestions,
    latestUpdatedAt,
  });
  const etag = `"${versionHash}"`;

  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=86400");
  res.setHeader("ETag", etag);

  if (etagMatches(req.headers?.["if-none-match"], etag)) {
    return sendEmpty(res, 304);
  }

  return res.status(200).json({
    subjects,
    chapters,
    topics,
    subtopics,
    totalQuestions,
    latestUpdatedAt,
    versionHash,
  });
}

async function handleDelta(req, res) {
  const rawSince = typeof req.query?.since === "string" ? req.query.since.trim() : "";
  const parsedSinceMs = rawSince ? Date.parse(rawSince) : Number.NaN;
  if (!rawSince || Number.isNaN(parsedSinceMs)) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).json({ error: "Invalid or missing 'since' ISO timestamp" });
  }

  const isoSince = new Date(parsedSinceMs).toISOString();
  const page = parseNonNegativeInt(req.query?.page, 0);
  const offset = page * DELTA_PAGE_SIZE;

  const { data: questions } = await supabaseRest(
    `questions?select=${QUESTION_SELECT}&deleted_at=is.null&or=(verified.is.null,verified.eq.true)&updated_at=gt.${encodeURIComponent(
      isoSince
    )}&order=updated_at.asc,id.asc&offset=${offset}&limit=${DELTA_PAGE_SIZE}`
  );

  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  return res.status(200).json({
    questions,
    page,
    pageSize: DELTA_PAGE_SIZE,
    hasMore: questions.length === DELTA_PAGE_SIZE,
    serverTime: new Date().toISOString(),
  });
}

async function handlePage(req, res) {
  const page = parseNonNegativeInt(req.query?.page, 0);
  const offset = page * FULL_PAGE_SIZE;

  const { data: questions, headers } = await supabaseRest(
    `questions?select=${QUESTION_SELECT}&deleted_at=is.null&or=(verified.is.null,verified.eq.true)&order=id.asc&offset=${offset}&limit=${FULL_PAGE_SIZE}`,
    { Prefer: "count=exact" }
  );

  const parsedTotal = parseTotalFromContentRange(headers.get("content-range"));
  const totalQuestions = parsedTotal ?? offset + questions.length;
  const hasMore =
    parsedTotal !== null
      ? offset + questions.length < parsedTotal
      : questions.length === FULL_PAGE_SIZE;

  res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=86400");
  return res.status(200).json({
    questions,
    page,
    pageSize: FULL_PAGE_SIZE,
    hasMore,
    totalQuestions,
  });
}

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === "OPTIONS") {
    return sendEmpty(res, 200, "ok");
  }

  if (req.method !== "GET") {
    res.setHeader("Cache-Control", "no-store");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const mode = typeof req.query?.mode === "string" ? req.query.mode.trim() : "";

  try {
    if (mode === "meta") {
      return await handleMeta(req, res);
    }
    if (mode === "delta") {
      return await handleDelta(req, res);
    }
    if (mode === "page") {
      return await handlePage(req, res);
    }

    res.setHeader("Cache-Control", "no-store");
    return res.status(400).json({ error: "Invalid mode. Expected meta, delta, or page." });
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "Upstream curriculum sync failed" });
  }
}
