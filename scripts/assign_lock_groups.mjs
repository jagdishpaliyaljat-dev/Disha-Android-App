#!/usr/bin/env node
/**
 * Disha PYQ — Deterministic Feature-Module Lock Group Classifier
 *
 * Preserves existing `loginSystem` and `dishaAiSystem` lockedGroups verbatim
 * and partitions all remaining tracked files into 15 feature/subsystem groups.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  LIVING_FILES,
  loadManifest,
  lockGroup,
  sealFiles,
  writeManifest,
} from './code_lock.mjs';

export const PRESERVED_GROUPS = ['loginSystem', 'dishaAiSystem'];

const ROOT_BUILD_FILES = new Set([
  '.env.example',
  '.gitignore',
  '.npmrc',
  '.nvmrc',
  'eslint.config.js',
  'index.html',
  'metadata.json',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'vite.config.ts',
]);

const GROUP_RULES = [
  ['cloudflareBackend', (p) => p.startsWith('functions/') || p.startsWith('api/') || p === 'wrangler.toml'],
  ['supabaseBackend', (p) => p.startsWith('supabase/')],
  ['androidNative', (p) => p.startsWith('android/') || p === 'capacitor.config.ts'],
  ['buildAndCi', (p) => p.startsWith('.github/') || p.startsWith('.impeccable/') || ROOT_BUILD_FILES.has(p)],
  [
    'adsAndMonetization',
    (p) =>
      p.startsWith('src/components/ads/') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) &&
        /(^|[/_-])(admob|adsense|ad-?banner|rewarded-?ad|ad-?optimization)([A-Z/_.-]|$)/i.test(p)),
  ],
  [
    'paymentSystem',
    (p) =>
      p.startsWith('src/components/payment/') ||
      p.startsWith('src/services/payment/') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) && /(payment|cashfree|razorpay|coupon|subscription|monetization|upgrade-modal)/i.test(p)),
  ],
  [
    'battleSystem',
    (p) =>
      p.startsWith('src/components/battle/') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) && /battle/i.test(p)),
  ],
  [
    'analyzerSystem',
    (p) =>
      p.startsWith('src/components/analyzer/') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) && /(analyzer|weakness)/i.test(p)),
  ],
  [
    'newsArticles',
    (p) =>
      p.startsWith('src/components/news/') ||
      p.startsWith('seo/articles/') ||
      p.startsWith('seo/publish/') ||
      p.startsWith('scripts/seo_generate_') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) &&
        (/(^|[/_-])news([A-Z0-9/_.-]|$)/i.test(p) || /News([A-Z0-9/_.-]|$)/.test(p))),
  ],
  [
    'currentAffairsSystem',
    (p) =>
      p.startsWith('src/components/currentAffairs/') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) && /current.?affairs/i.test(p)),
  ],
  [
    'notificationsSystem',
    (p) =>
      p.startsWith('src/components/notifications/') ||
      p.startsWith('src/services/notifications/') ||
      p === 'public/sw-push-handler.js' ||
      ((p.startsWith('src/') || p.startsWith('tests/')) && /notification|push/i.test(p)),
  ],
  [
    'aiVideoNotesSystem',
    (p) =>
      p.startsWith('src/features/aiVideoNotes/') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) && /video.?notes/i.test(p)),
  ],
  [
    'adminPanelSystem',
    (p) =>
      p.startsWith('src/components/admin/') ||
      p.startsWith('src/services/admin/') ||
      ((p.startsWith('src/') || p.startsWith('tests/')) && /admin/i.test(p)),
  ],
  [
    'websiteSeo',
    (p) =>
      p.startsWith('src/components/seo/') ||
      p.startsWith('seo/') ||
      p.startsWith('public/compare/') ||
      p.startsWith('public/og/') ||
      ((p.startsWith('src/') || p.startsWith('scripts/') || p.startsWith('tests/')) &&
        (/(^|[/_-])seo([A-Z/_.-]|$)/.test(p) ||
          /(^|[/_-])(sitemap|indexnow|geo-visibility|og-crawler)([A-Z/_.-]|$)/i.test(p))),
  ],
  ['coreAppAndQuiz', (p) => p.startsWith('src/')],
  ['scriptsAndAssets', () => true],
];

export function classifyFile(relPath) {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
  for (const [group, matcher] of GROUP_RULES) {
    if (matcher(normalized)) return group;
  }
  return 'scriptsAndAssets';
}

function listGitTrackedFiles(rootDir) {
  const out = execFileSync('git', ['ls-files', '-z'], {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return out
    .split('\0')
    .map((f) => f.replace(/\\/g, '/').replace(/^\.\//, ''))
    .filter((f) => f && !LIVING_FILES.has(f))
    .sort();
}

export function assignAllLockGroups({ rootDir = process.cwd() } = {}) {
  const manifest = loadManifest(rootDir, false);
  const preservedFiles = new Set();

  for (const groupName of PRESERVED_GROUPS) {
    const def = manifest.lockedGroups?.[groupName];
    if (!def) {
      throw new Error(`Required preserved group "${groupName}" missing from manifest.`);
    }
    const list = Array.isArray(def) ? def : def.files || [];
    for (const f of list) preservedFiles.add(f);
  }

  const tracked = listGitTrackedFiles(rootDir);
  const trackedSet = new Set(tracked);

  // Throw if any tracked non-living file is missing on disk
  for (const relPath of tracked) {
    if (!fs.existsSync(path.join(rootDir, relPath))) {
      throw new Error(`Tracked file "${relPath}" is missing on disk.`);
    }
  }

  // Prune stale manifest.files entries and stale empty non-preserved groups before re-assigning
  const existingNonPreservedGroups = Object.keys(manifest.lockedGroups || {}).filter(
    (g) => !PRESERVED_GROUPS.includes(g)
  );
  let pruned = false;
  for (const fileKey of Object.keys(manifest.files || {})) {
    if (!trackedSet.has(fileKey) && !preservedFiles.has(fileKey)) {
      delete manifest.files[fileKey];
      pruned = true;
    }
  }
  for (const groupName of existingNonPreservedGroups) {
    delete manifest.lockedGroups[groupName];
    pruned = true;
  }
  if (pruned) {
    writeManifest(rootDir, manifest);
  }

  const nonPreservedTracked = tracked.filter((f) => !preservedFiles.has(f));

  // Seal any unsealed or modified non-preserved tracked files before assigning groups
  if (nonPreservedTracked.length > 0) {
    sealFiles({
      rootDir,
      files: nonPreservedTracked,
      unlockGroup: existingNonPreservedGroups.join(','),
    });
  }

  const grouped = new Map();
  const ungrouped = [];
  for (const relPath of nonPreservedTracked) {
    const group = classifyFile(relPath);
    if (!group) {
      ungrouped.push(relPath);
      continue;
    }
    if (!grouped.has(group)) grouped.set(group, []);
    grouped.get(group).push(relPath);
  }
  if (ungrouped.length > 0) {
    throw new Error(`Ungrouped tracked files remain: ${ungrouped.join(', ')}`);
  }

  const summary = {};
  for (const groupName of PRESERVED_GROUPS) {
    const def = manifest.lockedGroups[groupName];
    summary[groupName] = (Array.isArray(def) ? def : def.files || []).length;
  }

  for (const [group, files] of Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    lockGroup({ rootDir, group, files });
    summary[group] = files.length;
  }

  return summary;
}

function main() {
  const summary = assignAllLockGroups({ rootDir: process.cwd() });
  const total = Object.values(summary).reduce((acc, n) => acc + n, 0);
  console.log(`[CODE LOCK] Assigned ${total} files across ${Object.keys(summary).length} groups:`);
  for (const [group, count] of Object.entries(summary)) {
    console.log(`  - ${group}: ${count} files`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
