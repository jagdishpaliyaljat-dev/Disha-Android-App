#!/usr/bin/env node
/**
 * Zero-dependency Cloudflare R2 Curriculum & Topic-wise MCQ Exporter/Uploader.
 *
 * Required env vars (in .env.local/.env or shell; R2_* only needed for live upload, not DRY_RUN):
 *   R2_ACCOUNT_ID         - Cloudflare Account ID
 *   R2_ACCESS_KEY_ID      - R2 S3 API Access Key ID
 *   R2_SECRET_ACCESS_KEY  - R2 S3 API Secret Access Key
 *   R2_BUCKET_NAME        - Target R2 Bucket Name
 *
 * Optional env vars:
 *   VITE_SUPABASE_URL     - Defaults to Disha Supabase URL
 *   VITE_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
 *   R2_PREFIX             - Optional key prefix (e.g. "v1")
 *   DRY_RUN=1             - Build JSONs locally in $TMPDIR/r2-export without uploading
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

function loadDotEnvFile(fileName) {
  const envPath = path.resolve(process.cwd(), fileName);
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function loadDotEnv() {
  // Project convention is .env.local (see .env.example); fall back to .env.
  // Shell/environment values always win over file values.
  loadDotEnvFile('.env.local');
  loadDotEnvFile('.env');
}

loadDotEnv();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://eaidivceejkdqsshlraj.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0';

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || '';
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || '';
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || '';
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || '';
const R2_PREFIX = (process.env.R2_PREFIX || '').replace(/^\/+|\/+$/g, '');
const DRY_RUN = process.env.DRY_RUN === '1';

const CORE_QUESTION_SELECT =
  'id,question,options,correct_answer,explanation,subject_id,chapter_id,topic_id,subtopic_id,exam,year,level,verified,approval_status,created_at,updated_at';
const STRUCTURED_QUESTION_SELECT =
  `${CORE_QUESTION_SELECT},question_type,match_table,table_data,statements,assertion,reason,instruction,passage,sequence_items,important_fact`;
let activeQuestionSelect = STRUCTURED_QUESTION_SELECT;

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function getSignatureKey(secretKey, dateStamp, regionName, serviceName) {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, regionName);
  const kService = hmacSha256(kRegion, serviceName);
  return hmacSha256(kService, 'aws4_request');
}

async function uploadToR2(key, bodyString, cacheControl) {
  const fullKey = R2_PREFIX ? `${R2_PREFIX}/${key}` : key;
  if (DRY_RUN) {
    const outDir = path.join(process.env.TMPDIR || '/tmp', 'r2-export', path.dirname(fullKey));
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(process.env.TMPDIR || '/tmp', 'r2-export', fullKey), bodyString, 'utf8');
    return;
  }

  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const endpoint = `https://${host}/${R2_BUCKET_NAME}/${fullKey}`;
  const method = 'PUT';
  const region = 'auto';
  const service = 's3';

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  // Objects are stored gzip-compressed: R2 serves the stored
  // Content-Encoding as-is and browsers decompress transparently.
  const body = gzipSync(Buffer.from(bodyString, 'utf8'));
  const payloadHash = sha256Hex(body);

  const canonicalUri = `/${R2_BUCKET_NAME}/${fullKey}`;
  const canonicalHeaders =
    `cache-control:${cacheControl}\n` +
    `content-encoding:gzip\n` +
    `content-type:application/json; charset=utf-8\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'cache-control;content-encoding;content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSignatureKey(R2_SECRET_ACCESS_KEY, dateStamp, region, service);
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(endpoint, {
    method,
    headers: {
      'Cache-Control': cacheControl,
      'Content-Encoding': 'gzip',
      'Content-Type': 'application/json; charset=utf-8',
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`R2 upload failed for ${fullKey}: ${res.status} ${errText}`);
  }
}

async function deleteFromR2(key) {
  const fullKey = R2_PREFIX ? `${R2_PREFIX}/${key}` : key;
  if (DRY_RUN) {
    const target = path.join(process.env.TMPDIR || '/tmp', 'r2-export', fullKey);
    if (fs.existsSync(target)) fs.unlinkSync(target);
    return;
  }

  const host = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const endpoint = `https://${host}/${R2_BUCKET_NAME}/${fullKey}`;
  const method = 'DELETE';
  const region = 'auto';
  const service = 's3';

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex('');

  const canonicalUri = `/${R2_BUCKET_NAME}/${fullKey}`;
  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSignatureKey(R2_SECRET_ACCESS_KEY, dateStamp, region, service);
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(endpoint, {
    method,
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  });

  if (!res.ok && res.status !== 404) {
    const errText = await res.text().catch(() => '');
    console.warn(`[R2 Sync] Warning: failed to delete stale object ${fullKey}: ${res.status} ${errText.slice(0, 200)}`);
  }
}

async function fetchSupabaseRest(pathWithQuery, maxAttempts = 3) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery}`, {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Supabase REST ${pathWithQuery} failed: ${res.status} ${errText.slice(0, 300)}`);
      }
      return res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
      }
    }
  }
  throw lastErr;
}

async function fetchSupabaseHeadCount(pathWithQuery) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery}`, {
    method: 'HEAD',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Prefer: 'count=exact',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const range = res.headers.get('content-range') || '';
  const match = range.match(/\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

async function fetchAllQuestions() {
  const all = [];
  const pageSize = 500;
  let lastId = null;
  let totalBytes = 0;
  while (true) {
    const cursorFilter = lastId !== null ? `&id=gt.${encodeURIComponent(lastId)}` : '';
    let rows;
    try {
      rows = await fetchSupabaseRest(
        `questions?select=${activeQuestionSelect}&deleted_at=is.null&or=(verified.is.null,verified.eq.true)${cursorFilter}&order=id.asc&limit=${pageSize}`
      );
    } catch (err) {
      const msg = String(err?.message || err);
      if (
        activeQuestionSelect !== CORE_QUESTION_SELECT &&
        (/400/.test(msg) || /column.*does not exist|schema cache|42703/i.test(msg))
      ) {
        console.warn('[R2 Sync] Structured columns not present yet; falling back to CORE_QUESTION_SELECT.');
        activeQuestionSelect = CORE_QUESTION_SELECT;
        continue;
      }
      throw err;
    }
    if (!Array.isArray(rows) || rows.length === 0) break;
    totalBytes += Buffer.byteLength(JSON.stringify(rows), 'utf8');
    all.push(...rows);
    if (rows.length < pageSize) break;
    const nextLastId = rows[rows.length - 1]?.id;
    const nextCursor = nextLastId !== undefined && nextLastId !== null ? String(nextLastId) : '';
    if (!nextCursor || nextCursor === lastId) break;
    lastId = nextCursor;
  }
  console.log(`[R2 Sync] Downloaded ~${(totalBytes / (1024 * 1024)).toFixed(2)} MB raw JSON for ${all.length} questions.`);
  return all;
}

async function fetchAllRestRows(table, select = '*') {
  const all = [];
  const pageSize = 500;
  let offset = 0;
  while (true) {
    const rows = await fetchSupabaseRest(
      `${table}?select=${select}&order=id.asc&offset=${offset}&limit=${pageSize}`
    );
    if (!Array.isArray(rows) || rows.length === 0) break;
    all.push(...rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

const CDN_BASE = (process.env.VITE_CURRICULUM_CDN_URL || 'https://cdn.dishapyq.online').replace(/\/+$/, '');
const R2_MUTABLE_CACHE_CONTROL = 'public, max-age=30, s-maxage=60, stale-while-revalidate=60';
const R2_CHUNK_CACHE_CONTROL = 'public, max-age=604800, s-maxage=2592000';
const LIVE_TESTS_SELECT =
  'id,title,hindi_title,exam_category,coaching_id,exam_id,series_id,status,duration_minutes,total_marks,marks_per_question,negative_marking,question_count,instructions,participant_count,start_time,end_time,created_at,updated_at';

async function fetchRemoteManifest() {
  const fullKey = R2_PREFIX ? `${R2_PREFIX}/manifest.json` : 'manifest.json';
  try {
    const res = await fetch(`${CDN_BASE}/${fullKey}?cb=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchRemoteConfigJson() {
  const fullKey = R2_PREFIX ? `${R2_PREFIX}/config.json` : 'config.json';
  try {
    const res = await fetch(`${CDN_BASE}/${fullKey}?cb=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
}

async function fetchRemotePyqIndex(versionHash = '') {
  const fullKey = R2_PREFIX ? `${R2_PREFIX}/pyq_index.json` : 'pyq_index.json';
  const qs = versionHash ? `?v=${encodeURIComponent(versionHash)}` : `?cb=${Date.now()}`;
  try {
    const res = await fetch(`${CDN_BASE}/${fullKey}${qs}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function getMaxTimestamp(table, column = 'updated_at', extraFilter = '') {
  const rows = await fetchSupabaseRest(
    `${table}?select=${column}${extraFilter}&order=${column}.desc.nullslast&limit=1`
  ).catch(() => []);
  return Array.isArray(rows) && rows[0]?.[column] ? String(rows[0][column]) : '';
}

async function getMaxUpdatedAt(table, extraFilter = '') {
  return getMaxTimestamp(table, 'updated_at', extraFilter);
}

async function main() {
  if (!DRY_RUN && (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME)) {
    console.error('Missing R2 credentials. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME in .env (or use DRY_RUN=1).');
    process.exit(1);
  }

  const PUBLIC_SETTINGS_KEYS = [
    'admob_config',
    'app_global_configuration_live',
    'feature_flags',
    'free_plan_config',
    'monetization_config',
    'paywall_rules',
    'pdf_export_config',
    'premium_plans_config',
    'subscription_renewal_window_days',
    'payment_gateway_public_config',
    'users_app_control_v2',
  ];
  const settingsFilter = `key=in.(${PUBLIC_SETTINGS_KEYS.join(',')})`;
  const forceSync = process.env.FORCE_R2_SYNC === '1';
  const configOnlyMode = process.env.R2_CONFIG_ONLY === '1';
  const PUBLISHED_Q_FILTER = 'deleted_at=is.null&or=(verified.is.null,verified.eq.true)&or=(approval_status.is.null,approval_status.eq.published)';
  const maxIsoStrings = (values) => {
    let maxMs = 0;
    let maxIso = '';
    for (const val of values) {
      if (!val) continue;
      const ms = Date.parse(val);
      if (Number.isFinite(ms) && ms > maxMs) {
        maxMs = ms;
        maxIso = String(val);
      }
    }
    return maxIso;
  };
  let preFetchedCurriculumCounts = null;
  let preFetchedMaxCurriculumUpdatedAt = '';
  let preFetchedPyqCount = null;
  let preFetchedMaxPyqUpdatedAt = '';
  let preFetchedConfigTablesSig = '';
  let remoteManifestForPrune = null;

  if (!DRY_RUN && (!forceSync || configOnlyMode)) {
    const [
      remoteManifest,
      qCount,
      qMaxUpdated,
      settingsMaxUpdated,
      subCount,
      chapCount,
      topCount,
      subTopCount,
      subMaxUpdated,
      chapMaxUpdated,
      topMaxUpdated,
      subTopMaxUpdated,
      pyqCount,
      pyqMaxUpdated,
      bannersCount,
      bannersMaxUpdated,
      liveTestsCount,
      liveTestsMaxUpdated,
      broadcastCount,
      broadcastMaxCreated,
      plansCount,
      plansMaxUpdated,
      featureAccessCount,
      featureAccessMaxUpdated,
    ] = await Promise.all([
      fetchRemoteManifest(),
      fetchSupabaseHeadCount(`questions?select=id&${PUBLISHED_Q_FILTER}`),
      getMaxUpdatedAt('questions', `&${PUBLISHED_Q_FILTER}`),
      getMaxUpdatedAt('app_settings', `&${settingsFilter}`),
      fetchSupabaseHeadCount('subjects?select=id'),
      fetchSupabaseHeadCount('chapters?select=id'),
      fetchSupabaseHeadCount('topics?select=id'),
      fetchSupabaseHeadCount('subtopics?select=id'),
      getMaxUpdatedAt('subjects'),
      getMaxUpdatedAt('chapters'),
      getMaxUpdatedAt('topics'),
      getMaxUpdatedAt('subtopics'),
      fetchSupabaseHeadCount('pyq_papers?select=id&is_published=eq.true'),
      getMaxUpdatedAt('pyq_papers', '&is_published=eq.true'),
      fetchSupabaseHeadCount('banners?select=id&is_active=eq.true'),
      getMaxUpdatedAt('banners', '&is_active=eq.true'),
      fetchSupabaseHeadCount('live_tests?select=id&status=neq.draft'),
      getMaxUpdatedAt('live_tests', '&status=neq.draft'),
      fetchSupabaseHeadCount('broadcast_notifications?select=id&is_active=eq.true'),
      getMaxTimestamp('broadcast_notifications', 'created_at', '&is_active=eq.true'),
      fetchSupabaseHeadCount('subscription_plans?select=id'),
      getMaxUpdatedAt('subscription_plans'),
      fetchSupabaseHeadCount('feature_access?select=feature_key'),
      getMaxUpdatedAt('feature_access'),
    ]);

    remoteManifestForPrune = remoteManifest;

    preFetchedCurriculumCounts =
      typeof subCount === 'number' && typeof chapCount === 'number' && typeof topCount === 'number'
        ? {
            subjects: subCount,
            chapters: chapCount,
            topics: topCount,
            subtopics: typeof subTopCount === 'number' ? subTopCount : 0,
          }
        : null;
    preFetchedMaxCurriculumUpdatedAt = maxIsoStrings([
      subMaxUpdated,
      chapMaxUpdated,
      topMaxUpdated,
      subTopMaxUpdated,
    ]);
    preFetchedPyqCount = typeof pyqCount === 'number' ? pyqCount : null;
    preFetchedMaxPyqUpdatedAt = pyqMaxUpdated || '';
    preFetchedConfigTablesSig = [
      `b:${bannersCount ?? 'x'}@${bannersMaxUpdated || ''}`,
      `lt:${liveTestsCount ?? 'x'}@${liveTestsMaxUpdated || ''}`,
      `bn:${broadcastCount ?? 'x'}@${broadcastMaxCreated || ''}`,
      `sp:${plansCount ?? 'x'}@${plansMaxUpdated || ''}`,
      `fa:${featureAccessCount ?? 'x'}@${featureAccessMaxUpdated || ''}`,
    ].join('|');

    const remoteQuarantined = typeof remoteManifest?.quarantinedOrphansCount === 'number'
      ? remoteManifest.quarantinedOrphansCount
      : 0;
    const questionsUnchanged =
      remoteManifest &&
      remoteManifest.configHash &&
      typeof remoteManifest.pyqCount === 'number' &&
      typeof qCount === 'number' &&
      (remoteManifest.totalQuestions + remoteQuarantined) === qCount &&
      remoteManifest.maxQuestionUpdatedAt &&
      remoteManifest.maxQuestionUpdatedAt === qMaxUpdated;
    const settingsUnchanged =
      Boolean(remoteManifest?.maxSettingsUpdatedAt) &&
      remoteManifest.maxSettingsUpdatedAt === settingsMaxUpdated &&
      Boolean(remoteManifest?.configTablesSig) &&
      remoteManifest.configTablesSig === preFetchedConfigTablesSig;
    const remoteCurrCounts = remoteManifest?.curriculumCounts;
    const curriculumUnchanged =
      Boolean(remoteCurrCounts) &&
      Boolean(preFetchedCurriculumCounts) &&
      remoteCurrCounts.subjects === preFetchedCurriculumCounts.subjects &&
      remoteCurrCounts.chapters === preFetchedCurriculumCounts.chapters &&
      remoteCurrCounts.topics === preFetchedCurriculumCounts.topics &&
      remoteCurrCounts.subtopics === preFetchedCurriculumCounts.subtopics &&
      (remoteManifest?.maxCurriculumUpdatedAt || '') === preFetchedMaxCurriculumUpdatedAt;
    const pyqUnchanged =
      typeof remoteManifest?.pyqCount === 'number' &&
      typeof preFetchedPyqCount === 'number' &&
      remoteManifest.pyqCount === preFetchedPyqCount &&
      (remoteManifest?.maxPyqUpdatedAt || '') === preFetchedMaxPyqUpdatedAt;

    if (!forceSync && !configOnlyMode && questionsUnchanged && settingsUnchanged && curriculumUnchanged && pyqUnchanged) {
      console.log(
        `[R2 Sync] No changes detected (questions=${qCount}, maxUpdatedAt=${qMaxUpdated}, maxSettingsUpdatedAt=${settingsMaxUpdated}, configTablesSig=${preFetchedConfigTablesSig}, curriculum=${JSON.stringify(preFetchedCurriculumCounts)}@${preFetchedMaxCurriculumUpdatedAt}, pyq=${preFetchedPyqCount}@${preFetchedMaxPyqUpdatedAt}). Skipping export to save Supabase egress.`
      );
      return;
    }

    if ((configOnlyMode && remoteManifest) || (questionsUnchanged && pyqUnchanged && (!settingsUnchanged || !curriculumUnchanged))) {
      const nextManifest = {
        ...remoteManifest,
        generatedAt: new Date().toISOString(),
      };

      const shouldRefreshConfig = configOnlyMode || !settingsUnchanged;
      if (shouldRefreshConfig) {
        console.log(
          `[R2 Sync] Config/public tables changed (settings=${remoteManifest?.maxSettingsUpdatedAt ?? 'none'}->${settingsMaxUpdated}, tables=${remoteManifest?.configTablesSig ?? 'none'}->${preFetchedConfigTablesSig}, configOnly=${configOnlyMode}). Refreshing config.json + manifest.json only.`
        );
        const broadcastSinceIsoFast = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const fetchSectionWithFallback = async (label, path, prevValue) => {
          try {
            const rows = await fetchSupabaseRest(path);
            return Array.isArray(rows) ? rows : prevValue;
          } catch (err) {
            console.warn(`[R2 Sync] Fast-sync ${label} fetch failed, keeping previous value:`, err?.message || err);
            return prevValue;
          }
        };

        const prevConfigJson = await fetchRemoteConfigJson();

        const [
          publicSettingsRowsFast,
          subscriptionPlansRowsFast,
          featureAccessRowsFast,
          activeBannersRowsFast,
          broadcastRowsFast,
          liveTestsMetaRowsFast,
        ] = await Promise.all([
          fetchSectionWithFallback('app_settings', `app_settings?select=key,value,updated_at,updated_by&${settingsFilter}`, null),
          fetchSectionWithFallback('subscription_plans', 'subscription_plans?select=id,type,name,hindi_name,amount,original_amount,duration_days,duration_type,tag,benefits,feature_permissions,is_popular,is_autopay,is_active,is_archived,display_order,created_at,updated_at,updated_by&order=display_order.asc', prevConfigJson?.subscriptionPlans || []),
          fetchSectionWithFallback('feature_access', 'feature_access?select=feature_key,category,title_hi,title_en,access_level,daily_limit,free_daily_limit,monthly_limit,upgrade_required,custom_lock_message,is_enabled,sort_order&order=sort_order.asc', prevConfigJson?.featureAccess || []),
          fetchSectionWithFallback('banners', 'banners?select=id,title,subtitle,badge,color,icon_name,action_label,action_tab,image_url,is_active,display_order,created_at,updated_at&is_active=eq.true&order=display_order.asc', prevConfigJson?.banners || []),
          fetchSectionWithFallback('broadcast_notifications', `broadcast_notifications?select=id,title,hindi_title,message,hindi_message,category,priority,target_exam,action_type,action_url,action_payload,sent_by,created_at,expires_at,is_active&is_active=eq.true&created_at=gte.${encodeURIComponent(broadcastSinceIsoFast)}&order=created_at.desc&limit=50`, prevConfigJson?.broadcastNotifications || []),
          fetchSectionWithFallback('live_tests', `live_tests?select=${LIVE_TESTS_SELECT}&status=neq.draft&order=created_at.desc&limit=100`, prevConfigJson?.liveTestsMeta || []),
        ]);
        const publicSettingsFast =
          prevConfigJson?.appSettings && typeof prevConfigJson.appSettings === 'object' && !Array.isArray(publicSettingsRowsFast)
            ? prevConfigJson.appSettings
            : {};
        if (Array.isArray(publicSettingsRowsFast)) {
          for (const row of publicSettingsRowsFast) {
            if (row?.key && PUBLIC_SETTINGS_KEYS.includes(row.key)) {
              publicSettingsFast[row.key] = {
                value: row.value,
                updated_at: row.updated_at || null,
                updated_by: row.updated_by || null,
              };
            }
          }
        }
        const configPayloadFast = JSON.stringify({
          generatedAt: new Date().toISOString(),
          appSettings: publicSettingsFast,
          subscriptionPlans: Array.isArray(subscriptionPlansRowsFast) ? subscriptionPlansRowsFast : [],
          featureAccess: Array.isArray(featureAccessRowsFast) ? featureAccessRowsFast : [],
          banners: Array.isArray(activeBannersRowsFast) ? activeBannersRowsFast : [],
          broadcastNotifications: Array.isArray(broadcastRowsFast) ? broadcastRowsFast : [],
          liveTestsMeta: Array.isArray(liveTestsMetaRowsFast) ? liveTestsMetaRowsFast : [],
        });
        await uploadToR2('config.json', configPayloadFast, R2_MUTABLE_CACHE_CONTROL);
        if (settingsMaxUpdated) nextManifest.maxSettingsUpdatedAt = settingsMaxUpdated;
        nextManifest.configTablesSig = preFetchedConfigTablesSig;
        nextManifest.configHash = sha256Hex(configPayloadFast).slice(0, 12);
      }

      if (!configOnlyMode && !curriculumUnchanged) {
        console.log(
          `[R2 Sync] Curriculum metadata changed (${JSON.stringify(remoteCurrCounts || {})}@${remoteManifest?.maxCurriculumUpdatedAt || 'none'} -> ${JSON.stringify(preFetchedCurriculumCounts || {})}@${preFetchedMaxCurriculumUpdatedAt}) with questions unchanged. Refreshing curriculum.json + manifest.json only (zero question egress).`
        );
        const [subjectsFast, chaptersFast, topicsFast, subtopicsFast] = await Promise.all([
          fetchAllRestRows('subjects'),
          fetchAllRestRows('chapters'),
          fetchAllRestRows('topics'),
          fetchAllRestRows('subtopics').catch(() => []),
        ]);
        const prevTopicCounts = remoteManifest?.topicCounts || {};
        const prevCurriculumQs = remoteManifest?.curriculumHash
          ? `?v=${encodeURIComponent(remoteManifest.curriculumHash)}`
          : `?cb=${Date.now()}`;
        const prevCurriculumRes = await fetch(`${CDN_BASE}/${R2_PREFIX ? `${R2_PREFIX}/` : ''}curriculum.json${prevCurriculumQs}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const prevSubTopicCounts = new Map();
        for (const st of Array.isArray(prevCurriculumRes?.subtopics) ? prevCurriculumRes.subtopics : []) {
          if (st?.id && typeof st.question_count === 'number') {
            prevSubTopicCounts.set(st.id, st.question_count);
          }
        }
        const chapterToSubjectFast = new Map();
        for (const c of chaptersFast) {
          if (c?.id && c?.subject_id) chapterToSubjectFast.set(c.id, c.subject_id);
        }
        const chapterCountsFast = {};
        const subjectCountsFast = {};
        for (const t of topicsFast) {
          const n = typeof prevTopicCounts[t.id] === 'number' ? prevTopicCounts[t.id] : 0;
          if (t.chapter_id) chapterCountsFast[t.chapter_id] = (chapterCountsFast[t.chapter_id] || 0) + n;
          const sid = t.subject_id || (t.chapter_id ? chapterToSubjectFast.get(t.chapter_id) : '');
          if (sid) subjectCountsFast[sid] = (subjectCountsFast[sid] || 0) + n;
        }
        const curriculumPayloadFast = JSON.stringify({
          generatedAt: new Date().toISOString(),
          subjects: subjectsFast.map((s) => ({ ...s, question_count: subjectCountsFast[s.id] || 0 })),
          chapters: chaptersFast.map((c) => ({ ...c, question_count: chapterCountsFast[c.id] || 0 })),
          topics: topicsFast.map((t) => ({ ...t, question_count: typeof prevTopicCounts[t.id] === 'number' ? prevTopicCounts[t.id] : 0 })),
          subtopics: subtopicsFast.map((st) => ({ ...st, question_count: prevSubTopicCounts.get(st.id) || 0 })),
        });
        await uploadToR2('curriculum.json', curriculumPayloadFast, R2_CHUNK_CACHE_CONTROL);
        nextManifest.curriculumHash = sha256Hex(curriculumPayloadFast).slice(0, 12);
        nextManifest.curriculumCounts = {
          subjects: subjectsFast.length,
          chapters: chaptersFast.length,
          topics: topicsFast.length,
          subtopics: subtopicsFast.length,
        };
        nextManifest.maxCurriculumUpdatedAt = preFetchedMaxCurriculumUpdatedAt;
      }

      if (preFetchedPyqCount !== null) nextManifest.pyqCount = preFetchedPyqCount;
      if (preFetchedMaxPyqUpdatedAt) nextManifest.maxPyqUpdatedAt = preFetchedMaxPyqUpdatedAt;

      await uploadToR2('manifest.json', JSON.stringify(nextManifest), R2_MUTABLE_CACHE_CONTROL);
      console.log(`[R2 Sync] Fast metadata refresh complete (configOnly=${configOnlyMode}, settingsChanged=${!settingsUnchanged}, curriculumChanged=${!curriculumUnchanged}).`);
      return;
    }

    console.log(
      `[R2 Sync] Change detected (remote=${remoteManifest?.totalQuestions ?? 'none'}+${remoteQuarantined}@${remoteManifest?.maxQuestionUpdatedAt ?? 'none'} vs db=${qCount}@${qMaxUpdated}, pyq=${remoteManifest?.pyqCount ?? 'none'}->${preFetchedPyqCount}). Running full export.`
    );
  }

  console.log('[R2 Sync] Fetching curriculum metadata from Supabase...');
  const [subjects, chapters, topics, subtopics] = await Promise.all([
    fetchAllRestRows('subjects'),
    fetchAllRestRows('chapters'),
    fetchAllRestRows('topics'),
    fetchAllRestRows('subtopics').catch(() => []),
  ]);

  console.log('[R2 Sync] Fetching verified questions...');
  let questions = await fetchAllQuestions();

  // Only published content may reach students. Rows without an approval
  // status (legacy) are treated as published; explicit non-published
  // statuses (pending_review/rejected/draft) are excluded and reported.
  const beforeApprovalFilter = questions.length;
  questions = questions.filter((q) => !q.approval_status || q.approval_status === 'published');
  if (questions.length !== beforeApprovalFilter) {
    console.log(`[R2 Sync] Excluded ${beforeApprovalFilter - questions.length} unpublished question(s) from student publish.`);
  }

  console.log(`[R2 Sync] Loaded ${subjects.length} subjects, ${chapters.length} chapters, ${topics.length} topics, ${questions.length} questions.`);

  // Orphan / inconsistency guard: a question whose topic belongs to a
  // different subject (or chapter) than the question itself is unreachable
  // from its own subject in the student app. Report loudly; with
  // STRICT_ORPHAN_CHECK=1 (used by the publish workflow) abort instead of
  // silently publishing inconsistent data.
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const orphans = [];
  for (const q of questions) {
    const t = q.topic_id ? topicById.get(q.topic_id) : undefined;
    if (!t) {
      if (q.topic_id) orphans.push({ id: q.id, reason: 'topic_missing', topic_id: q.topic_id, subject_id: q.subject_id });
      continue;
    }
    if (t.subject_id && q.subject_id && t.subject_id !== q.subject_id) {
      orphans.push({ id: q.id, reason: 'subject_mismatch', topic_id: q.topic_id, question_subject_id: q.subject_id, topic_subject_id: t.subject_id });
    } else if (t.chapter_id && q.chapter_id && t.chapter_id !== q.chapter_id) {
      orphans.push({ id: q.id, reason: 'chapter_mismatch', topic_id: q.topic_id, question_chapter_id: q.chapter_id, topic_chapter_id: t.chapter_id });
    }
  }
  if (orphans.length > 0) {
    console.warn(`[R2 Sync] ORPHAN REPORT: ${orphans.length} question(s) with inconsistent subject/chapter/topic:`);
    for (const o of orphans.slice(0, 20)) console.warn('  ', JSON.stringify(o));
    if (process.env.ABORT_ON_ORPHAN === '1') {
      console.error('[R2 Sync] ABORT_ON_ORPHAN=1 — aborting publish until orphans are fixed.');
      process.exit(1);
    }
    if (process.env.STRICT_ORPHAN_CHECK === '1') {
      const orphanIds = new Set(orphans.map((o) => o.id));
      questions = questions.filter((q) => !orphanIds.has(q.id));
      console.warn(`[R2 Sync] Quarantined ${orphanIds.size} orphan question(s); continuing publish with ${questions.length} verified question(s).`);
    }
  } else {
    console.log('[R2 Sync] Orphan check: 0 inconsistencies.');
  }

  // News/Exam Guides moved to dishapyq.online website; skip news_articles egress.
  // PUBLIC_SETTINGS_KEYS / settingsFilter defined above for fast config-only diffing.
  const broadcastSinceIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  console.log('[R2 Sync] Fetching public config bundle & PYQ papers...');
  const fetchFullSection = async (label, path, prevValue) => {
    try {
      const rows = await fetchSupabaseRest(path);
      return Array.isArray(rows) ? rows : prevValue;
    } catch (err) {
      console.warn(`[R2 Sync] Full-sync ${label} fetch failed, preserving previous value:`, err?.message || err);
      return prevValue;
    }
  };
  const [prevConfigFull, prevPyqIndex] = await Promise.all([
    fetchRemoteConfigJson(),
    remoteManifestForPrune?.pyqIndexHash
      ? fetchRemotePyqIndex(remoteManifestForPrune.pyqIndexHash)
      : fetchRemotePyqIndex(),
  ]);

  const [
    publicSettingsRows,
    subscriptionPlansRows,
    featureAccessRows,
    activeBannersRows,
    broadcastRows,
    liveTestsMetaRows,
    pyqPaperRows,
  ] = await Promise.all([
    fetchFullSection('app_settings', `app_settings?select=key,value,updated_at,updated_by&${settingsFilter}`, null),
    fetchFullSection('subscription_plans', 'subscription_plans?select=id,type,name,hindi_name,amount,original_amount,duration_days,duration_type,tag,benefits,feature_permissions,is_popular,is_autopay,is_active,is_archived,display_order,created_at,updated_at,updated_by&order=display_order.asc', prevConfigFull?.subscriptionPlans || []),
    fetchFullSection('feature_access', 'feature_access?select=feature_key,category,title_hi,title_en,access_level,daily_limit,free_daily_limit,monthly_limit,upgrade_required,custom_lock_message,is_enabled,sort_order&order=sort_order.asc', prevConfigFull?.featureAccess || []),
    fetchFullSection(
      'banners',
      'banners?select=id,title,subtitle,badge,color,icon_name,action_label,action_tab,image_url,is_active,display_order,created_at,updated_at&is_active=eq.true&order=display_order.asc',
      prevConfigFull?.banners || []
    ),
    fetchFullSection(
      'broadcast_notifications',
      `broadcast_notifications?select=id,title,hindi_title,message,hindi_message,category,priority,target_exam,action_type,action_url,action_payload,sent_by,created_at,expires_at,is_active&is_active=eq.true&created_at=gte.${encodeURIComponent(broadcastSinceIso)}&order=created_at.desc&limit=50`,
      prevConfigFull?.broadcastNotifications || []
    ),
    fetchFullSection(
      'live_tests',
      `live_tests?select=${LIVE_TESTS_SELECT}&status=neq.draft&order=created_at.desc&limit=100`,
      prevConfigFull?.liveTestsMeta || []
    ),
    fetchFullSection('pyq_papers', 'pyq_papers?select=*&is_published=eq.true&order=paper_year.desc', null),
  ]);

  // Preserve previous appSettings if the Supabase fetch failed (null) so a
  // transient outage never wipes AdMob/maintenance/flags/plans for students.
  const publicSettings =
    !Array.isArray(publicSettingsRows) && prevConfigFull?.appSettings && typeof prevConfigFull.appSettings === 'object'
      ? prevConfigFull.appSettings
      : {};
  if (Array.isArray(publicSettingsRows)) {
    for (const row of publicSettingsRows) {
      if (row?.key && PUBLIC_SETTINGS_KEYS.includes(row.key)) {
        publicSettings[row.key] = {
          value: row.value,
          updated_at: row.updated_at || null,
          updated_by: row.updated_by || null,
        };
      }
    }
  }

  const pyqFetchSucceeded = Array.isArray(pyqPaperRows);
  const pyqIndexPapers = [];
  const activePyqIds = new Set();
  let uploadedPyqCount = 0;
  if (pyqFetchSucceeded) {
    for (const paper of pyqPaperRows) {
      if (!paper?.id) continue;
      activePyqIds.add(String(paper.id));
      const { questions: paperQuestions, ...meta } = paper;
      const qList = Array.isArray(paperQuestions) ? paperQuestions : [];
      const paperPayload = JSON.stringify({
        paperId: paper.id,
        count: qList.length,
        questions: qList,
      });
      const paperHash = sha256Hex(paperPayload).slice(0, 12);
      await uploadToR2(
        `pyq/${encodeURIComponent(paper.id)}.json`,
        paperPayload,
        R2_CHUNK_CACHE_CONTROL
      );
      pyqIndexPapers.push({
        ...meta,
        question_count: typeof meta.question_count === 'number' ? meta.question_count : qList.length,
        r2Hash: paperHash,
      });
      uploadedPyqCount++;
    }
  } else {
    console.warn('[R2 Sync] Skipping PYQ chunk upload/prune because pyq_papers fetch failed; preserving previous pyq_index.json.');
  }

  const byTopic = new Map();
  for (const q of questions) {
    const tid = q.topic_id || 'uncategorized';
    if (!byTopic.has(tid)) byTopic.set(tid, []);
    byTopic.get(tid).push(q);
  }

  // Per-level question counts so the student app can show exact MCQ counts
  // (Subject / Chapter / Topic / SubTopic) on first paint without loading questions.
  const topicCounts = {};
  for (const t of topics) topicCounts[t.id] = byTopic.get(t.id)?.length || 0;
  for (const [tid, qs] of byTopic.entries()) {
    if (!(tid in topicCounts)) topicCounts[tid] = qs.length;
  }
  const subTopicCounts = {};
  for (const q of questions) {
    if (q.subtopic_id) subTopicCounts[q.subtopic_id] = (subTopicCounts[q.subtopic_id] || 0) + 1;
  }
  const chapterToSubject = new Map();
  for (const c of chapters) {
    if (c?.id && c?.subject_id) chapterToSubject.set(c.id, c.subject_id);
  }
  const chapterQuestionCounts = {};
  const subjectQuestionCounts = {};
  for (const t of topics) {
    const n = topicCounts[t.id] || 0;
    if (t.chapter_id) chapterQuestionCounts[t.chapter_id] = (chapterQuestionCounts[t.chapter_id] || 0) + n;
    const resolvedSid = t.subject_id || (t.chapter_id ? chapterToSubject.get(t.chapter_id) : '');
    if (resolvedSid) subjectQuestionCounts[resolvedSid] = (subjectQuestionCounts[resolvedSid] || 0) + n;
  }
  const subjectsWithCounts = subjects.map((s) => ({ ...s, question_count: subjectQuestionCounts[s.id] || 0 }));
  const chaptersWithCounts = chapters.map((c) => ({ ...c, question_count: chapterQuestionCounts[c.id] || 0 }));
  const topicsWithCounts = topics.map((t) => ({ ...t, question_count: topicCounts[t.id] || 0 }));
  const subtopicsWithCounts = subtopics.map((st) => ({ ...st, question_count: subTopicCounts[st.id] || 0 }));

  const topicHashes = {};
  let uploadedTopics = 0;

  for (const [topicId, topicQuestions] of byTopic.entries()) {
    const payload = JSON.stringify({
      topicId,
      count: topicQuestions.length,
      questions: topicQuestions,
    });
    topicHashes[topicId] = sha256Hex(payload).slice(0, 12);
    await uploadToR2(
      `topics/${encodeURIComponent(topicId)}.json`,
      payload,
      R2_CHUNK_CACHE_CONTROL
    );
    uploadedTopics++;
  }

  // Prune removed/emptied topic chunks and unpublished/deleted PYQ chunks
  let prunedTopics = 0;
  for (const prevTopicId of Object.keys(remoteManifestForPrune?.topicHashes || {})) {
    if (!topicHashes[prevTopicId]) {
      await deleteFromR2(`topics/${encodeURIComponent(prevTopicId)}.json`);
      prunedTopics++;
    }
  }
  let prunedPyqs = 0;
  if (pyqFetchSucceeded) {
    for (const prevPaper of Array.isArray(prevPyqIndex?.papers) ? prevPyqIndex.papers : []) {
      if (prevPaper?.id && !activePyqIds.has(String(prevPaper.id))) {
        await deleteFromR2(`pyq/${encodeURIComponent(prevPaper.id)}.json`);
        prunedPyqs++;
      }
    }
  }
  if (prunedTopics > 0 || prunedPyqs > 0) {
    console.log(`[R2 Sync] Pruned ${prunedTopics} stale topic chunk(s) and ${prunedPyqs} stale PYQ chunk(s).`);
  }

  const curriculumPayload = JSON.stringify({
    generatedAt: new Date().toISOString(),
    subjects: subjectsWithCounts,
    chapters: chaptersWithCounts,
    topics: topicsWithCounts,
    subtopics: subtopicsWithCounts,
  });
  await uploadToR2('curriculum.json', curriculumPayload, R2_CHUNK_CACHE_CONTROL);

  const configPayload = JSON.stringify({
    generatedAt: new Date().toISOString(),
    appSettings: publicSettings,
    subscriptionPlans: Array.isArray(subscriptionPlansRows) ? subscriptionPlansRows : [],
    featureAccess: Array.isArray(featureAccessRows) ? featureAccessRows : [],
    banners: Array.isArray(activeBannersRows) ? activeBannersRows : [],
    broadcastNotifications: Array.isArray(broadcastRows) ? broadcastRows : [],
    liveTestsMeta: Array.isArray(liveTestsMetaRows) ? liveTestsMetaRows : [],
  });
  await uploadToR2('config.json', configPayload, R2_MUTABLE_CACHE_CONTROL);

  let pyqIndexHash = remoteManifestForPrune?.pyqIndexHash || '';
  if (pyqFetchSucceeded) {
    const pyqIndexPayload = JSON.stringify({
      generatedAt: new Date().toISOString(),
      count: pyqIndexPapers.length,
      papers: pyqIndexPapers,
    });
    await uploadToR2('pyq_index.json', pyqIndexPayload, R2_CHUNK_CACHE_CONTROL);
    pyqIndexHash = sha256Hex(pyqIndexPayload).slice(0, 12);
  }

  const maxIsoFromRows = (rows) => {
    let maxMs = 0;
    let maxIso = '';
    for (const r of rows) {
      const val = r?.updated_at;
      if (!val) continue;
      const ms = Date.parse(val);
      if (Number.isFinite(ms) && ms > maxMs) {
        maxMs = ms;
        maxIso = String(val);
      }
    }
    return maxIso;
  };

  const manifestPayload = JSON.stringify({
    version: 1,
    generatedAt: new Date().toISOString(),
    totalQuestions: questions.length,
    quarantinedOrphansCount: orphans.length,
    maxQuestionUpdatedAt: maxIsoFromRows(questions),
    maxSettingsUpdatedAt: Array.isArray(publicSettingsRows)
      ? maxIsoFromRows(publicSettingsRows)
      : (remoteManifestForPrune?.maxSettingsUpdatedAt || ''),
    configTablesSig: preFetchedConfigTablesSig || remoteManifestForPrune?.configTablesSig || '',
    maxCurriculumUpdatedAt: maxIsoStrings([
      maxIsoFromRows(subjects),
      maxIsoFromRows(chapters),
      maxIsoFromRows(topics),
      maxIsoFromRows(subtopics),
    ]),
    curriculumCounts: {
      subjects: subjects.length,
      chapters: chapters.length,
      topics: topics.length,
      subtopics: subtopics.length,
    },
    pyqCount: pyqFetchSucceeded ? pyqIndexPapers.length : (remoteManifestForPrune?.pyqCount ?? 0),
    maxPyqUpdatedAt: pyqFetchSucceeded ? maxIsoFromRows(pyqPaperRows) : (remoteManifestForPrune?.maxPyqUpdatedAt || ''),
    pyqIndexHash,
    configHash: sha256Hex(configPayload).slice(0, 12),
    curriculumHash: sha256Hex(curriculumPayload).slice(0, 12),
    topicHashes,
    topicCounts,
  });
  await uploadToR2('manifest.json', manifestPayload, R2_MUTABLE_CACHE_CONTROL);

  console.log(`[R2 Sync] Done! ${DRY_RUN ? '(DRY RUN) ' : ''}Uploaded ${uploadedTopics} topic chunks + ${uploadedPyqCount} PYQ chunks + curriculum.json + config.json + pyq_index.json + manifest.json.`);
  console.log('[R2 Sync] Students fetch these files from VITE_CURRICULUM_CDN_URL (bucket public r2.dev / custom domain).');
}

main().catch((err) => {
  console.error('[R2 Sync] Failed:', err);
  process.exit(1);
});
