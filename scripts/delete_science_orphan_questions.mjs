#!/usr/bin/env node
/**
 * Permanent cleanup of the 97 mis-mapped "Science 10th" orphan questions.
 *
 * Default mode is a dry-run: it only counts matching rows and prints them.
 * Actual deletion requires BOTH --confirm-delete AND a service-role key:
 *
 *   SUPABASE_SERVICE_ROLE_KEY=... node scripts/delete_science_orphan_questions.mjs --confirm-delete
 *
 * (The anon/publishable key cannot delete: RLS silently returns 0 rows.
 *  Alternatively run supabase/cleanup_science_orphan_questions_2026-12-12.sql
 *  in the Supabase Dashboard SQL editor.)
 *
 * Safety: refuses to delete unless the matching count is exactly 97, and
 * verifies 0 remain afterwards. Matching rows must still be exported to a
 * backup JSON first (see the SQL file header for details).
 */
import fs from 'node:fs';
import path from 'node:path';

function loadDotEnvFile(fileName) {
  const envPath = path.resolve(process.cwd(), fileName);
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadDotEnvFile('.env.local');
loadDotEnvFile('.env');

const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || 'https://eaidivceejkdqsshlraj.supabase.co').replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const CONFIRM = process.argv.includes('--confirm-delete');

const SCIENCE_SUBJECT_ID = 'subj-1797061268394-128qq';
const ORPHAN_TOPIC_IDS = [
  'salvage_custom-ch-1796526916525-q13jz_general',
  'custom-topic-1796565071545-vos4b',
];
const EXPECTED_COUNT = 97;

const filterQuery = `subject_id=eq.${SCIENCE_SUBJECT_ID}&topic_id=in.(${ORPHAN_TOPIC_IDS.join(',')})&deleted_at=is.null`;

async function rest(pathWithQuery, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery}`, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(30000),
    ...options,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function main() {
  if (!SERVICE_KEY) {
    console.error('SUPABASE_SERVICE_ROLE_KEY is required (add it to .env.local or pass it in the shell env).');
    console.error('Or run supabase/cleanup_science_orphan_questions_2026-12-12.sql in the Supabase SQL editor.');
    process.exit(1);
  }

  const { status, body: rows } = await rest(`questions?select=id,topic_id&${filterQuery}&limit=500`);
  if (status >= 300 || !Array.isArray(rows)) {
    console.error(`Fetch failed: HTTP ${status}`, rows);
    process.exit(1);
  }
  console.log(`[Cleanup] Matching orphan questions: ${rows.length} (expected ${EXPECTED_COUNT})`);
  if (rows.length !== EXPECTED_COUNT) {
    console.error('ABORT: count mismatch — refusing to delete anything.');
    process.exit(1);
  }

  if (!CONFIRM) {
    console.log('[Cleanup] DRY RUN only. Re-run with --confirm-delete to permanently delete these rows.');
    return;
  }

  const ids = rows.map((r) => r.id);
  let deleted = 0;
  for (let i = 0; i < ids.length; i += 25) {
    const chunk = ids.slice(i, i + 25);
    const res = await rest(`questions?id=in.(${chunk.join(',')})`, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation,count=exact' },
    });
    if (res.status >= 300 || !Array.isArray(res.body)) {
      console.error(`DELETE chunk failed: HTTP ${res.status}`, res.body);
      process.exit(1);
    }
    deleted += res.body.length;
    console.log(`[Cleanup] Deleted chunk ${i / 25 + 1}: ${res.body.length} rows`);
  }

  const verify = await rest(`questions?select=id&${filterQuery}&limit=5`);
  const remaining = Array.isArray(verify.body) ? verify.body.length : -1;
  console.log(`[Cleanup] Total deleted: ${deleted}; remaining matching: ${remaining}`);
  if (remaining !== 0) {
    console.error('VERIFY FAILED: orphan rows still remain.');
    process.exit(1);
  }
  console.log('[Cleanup] Done. Now re-publish the student snapshot: pnpm sync:r2');
}

main().catch((err) => {
  console.error('[Cleanup] Failed:', err);
  process.exit(1);
});
