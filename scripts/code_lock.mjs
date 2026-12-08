#!/usr/bin/env node
/**
 * Disha PYQ — Codebase Lock & Integrity Enforcement Tool
 *
 * Freezes all tracked files at an explicit SHA-256 baseline (`code-lock.manifest.json`)
 * so that only functions/features explicitly requested by the user can be modified.
 *
 * Commands:
 *   node scripts/code_lock.mjs init [--version <v>] [--root <dir>]
 *   node scripts/code_lock.mjs verify [--staged] [--allow f1,f2] [--root <dir>]
 *   node scripts/code_lock.mjs status [--root <dir>]
 *   node scripts/code_lock.mjs seal [--remove] <file1> [file2...]
 *   node scripts/code_lock.mjs install-hook [--root <dir>]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const MANIFEST_FILENAME = 'code-lock.manifest.json';
export const LIVING_FILES = new Set(['STATE.md', MANIFEST_FILENAME]);

function normalizeRelPath(relPath) {
  return relPath.replace(/\\/g, '/').replace(/^\.\//, '');
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function git(rootDir, args, encoding = 'utf8') {
  return execFileSync('git', args, {
    cwd: rootDir,
    encoding,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function getHeadCommit(rootDir) {
  try {
    return git(rootDir, ['rev-parse', 'HEAD']).trim();
  } catch {
    return 'uncommitted';
  }
}

function getPackageVersion(rootDir) {
  try {
    const pkgPath = path.join(rootDir, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return pkg.version || 'unknown';
  } catch {
    return 'unknown';
  }
}

function listTrackedFiles(rootDir) {
  const out = git(rootDir, ['ls-files', '-z']);
  return out
    .split('\0')
    .map(normalizeRelPath)
    .filter((f) => f && !LIVING_FILES.has(f))
    .sort();
}

function readStagedBlob(rootDir, relPath) {
  return git(rootDir, ['show', `:${relPath}`], null);
}

function isFileStaged(rootDir, relPath) {
  const out = git(rootDir, ['diff', '--cached', '--name-only', '--', relPath]).trim();
  return out.length > 0;
}

export function loadManifest(rootDir, useStaged = false) {
  const manifestPath = path.join(rootDir, MANIFEST_FILENAME);
  if (useStaged && isFileStaged(rootDir, MANIFEST_FILENAME)) {
    const raw = readStagedBlob(rootDir, MANIFEST_FILENAME).toString('utf8');
    return JSON.parse(raw);
  }
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Lock manifest not found at ${manifestPath}. Run "node scripts/code_lock.mjs init" first.`);
  }
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

export function writeManifest(rootDir, manifest) {
  const sortedFiles = {};
  for (const key of Object.keys(manifest.files).sort()) {
    sortedFiles[key] = manifest.files[key];
  }
  const ordered = {
    ...manifest,
    files: sortedFiles,
  };
  const manifestPath = path.join(rootDir, MANIFEST_FILENAME);
  fs.writeFileSync(manifestPath, `${JSON.stringify(ordered, null, 2)}\n`, 'utf8');
}

export function initLock({ rootDir = process.cwd(), version, baselineCommit } = {}) {
  const tracked = listTrackedFiles(rootDir);
  const files = {};
  for (const relPath of tracked) {
    const absPath = path.join(rootDir, relPath);
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      files[relPath] = sha256Buffer(fs.readFileSync(absPath));
    }
  }

  const manifest = {
    schemaVersion: 1,
    policy: 'LOCKED: Only functions/features explicitly requested by the user may be modified. All other files are frozen.',
    version: version || getPackageVersion(rootDir),
    baselineCommit: baselineCommit || getHeadCommit(rootDir),
    lockedAt: new Date().toISOString(),
    livingFiles: Array.from(LIVING_FILES).sort(),
    unlockedFiles: [],
    files,
  };

  writeManifest(rootDir, manifest);
  return { fileCount: Object.keys(files).length, manifest };
}

export function verifyLock({ rootDir = process.cwd(), staged = false, allow = [] } = {}) {
  const manifest = loadManifest(rootDir, staged);
  const envAllow = (process.env.CODE_LOCK_ALLOW || '')
    .split(',')
    .map((s) => normalizeRelPath(s.trim()))
    .filter(Boolean);
  const allowedSet = new Set([
    ...((manifest.unlockedFiles || []).map(normalizeRelPath)),
    ...allow.map(normalizeRelPath),
    ...envAllow,
  ]);

  const modified = [];
  const missing = [];
  const unsealed = [];

  if (staged) {
    const stagedChanged = git(rootDir, ['diff', '--cached', '--name-only', '--diff-filter=ACMRTUXB'])
      .split(/\r?\n/)
      .map(normalizeRelPath)
      .filter(Boolean);
    const stagedDeleted = git(rootDir, ['diff', '--cached', '--name-only', '--diff-filter=D'])
      .split(/\r?\n/)
      .map(normalizeRelPath)
      .filter(Boolean);

    for (const relPath of stagedDeleted) {
      if (LIVING_FILES.has(relPath) || allowedSet.has(relPath)) continue;
      if (Object.prototype.hasOwnProperty.call(manifest.files, relPath)) {
        missing.push(relPath);
      }
    }

    for (const relPath of stagedChanged) {
      if (LIVING_FILES.has(relPath) || allowedSet.has(relPath)) continue;
      const expected = manifest.files[relPath];
      if (!expected) {
        unsealed.push(relPath);
        continue;
      }
      const actual = sha256Buffer(readStagedBlob(rootDir, relPath));
      if (actual !== expected) {
        modified.push(relPath);
      }
    }
  } else {
    for (const [relPath, expectedHash] of Object.entries(manifest.files)) {
      if (LIVING_FILES.has(relPath) || allowedSet.has(relPath)) continue;
      const absPath = path.join(rootDir, relPath);
      if (!fs.existsSync(absPath)) {
        missing.push(relPath);
        continue;
      }
      const actualHash = sha256Buffer(fs.readFileSync(absPath));
      if (actualHash !== expectedHash) {
        modified.push(relPath);
      }
    }

    const tracked = listTrackedFiles(rootDir);
    for (const relPath of tracked) {
      if (LIVING_FILES.has(relPath) || allowedSet.has(relPath)) continue;
      if (!Object.prototype.hasOwnProperty.call(manifest.files, relPath)) {
        unsealed.push(relPath);
      }
    }
  }

  const ok = modified.length === 0 && missing.length === 0 && unsealed.length === 0;
  return {
    ok,
    version: manifest.version,
    baselineCommit: manifest.baselineCommit,
    totalLocked: Object.keys(manifest.files).length,
    allowed: Array.from(allowedSet),
    modified,
    missing,
    unsealed,
  };
}

export function sealFiles({ rootDir = process.cwd(), files = [], remove = false, all = false } = {}) {
  const manifest = loadManifest(rootDir, false);
  const targets = all ? listTrackedFiles(rootDir) : files.map(normalizeRelPath).filter(Boolean);

  if (targets.length === 0) {
    throw new Error('Specify exact file path(s) to seal, or pass --all explicitly.');
  }

  const updated = [];
  const removed = [];

  for (const relPath of targets) {
    if (LIVING_FILES.has(relPath)) continue;
    const absPath = path.join(rootDir, relPath);
    if (remove || !fs.existsSync(absPath)) {
      if (Object.prototype.hasOwnProperty.call(manifest.files, relPath)) {
        delete manifest.files[relPath];
        removed.push(relPath);
      }
      continue;
    }
    manifest.files[relPath] = sha256Buffer(fs.readFileSync(absPath));
    updated.push(relPath);
  }

  manifest.version = getPackageVersion(rootDir);
  manifest.lastSealedAt = new Date().toISOString();
  writeManifest(rootDir, manifest);
  return { updated, removed, totalLocked: Object.keys(manifest.files).length };
}

export function installPreCommitHook(rootDir = process.cwd()) {
  const hooksDir = path.join(rootDir, '.git', 'hooks');
  if (!fs.existsSync(hooksDir)) {
    throw new Error(`.git/hooks directory not found at ${hooksDir}`);
  }
  const hookPath = path.join(hooksDir, 'pre-commit');
  const script = `#!/usr/bin/env bash
set -euo pipefail

# Disha PYQ Codebase Lock Enforcement
node scripts/code_lock.mjs verify --staged
`;
  fs.writeFileSync(hookPath, script, { mode: 0o755 });
  fs.chmodSync(hookPath, 0o755);
  return hookPath;
}

function parseArgs(argv) {
  const args = [...argv];
  const command = args.shift() || 'status';
  const opts = {
    rootDir: process.cwd(),
    staged: false,
    allow: [],
    remove: false,
    all: false,
    version: undefined,
    baselineCommit: undefined,
    files: [],
  };

  while (args.length > 0) {
    const token = args.shift();
    if (token === '--staged') {
      opts.staged = true;
    } else if (token === '--remove') {
      opts.remove = true;
    } else if (token === '--all') {
      opts.all = true;
    } else if (token === '--root') {
      opts.rootDir = path.resolve(args.shift() || '.');
    } else if (token === '--version') {
      opts.version = args.shift();
    } else if (token === '--baseline') {
      opts.baselineCommit = args.shift();
    } else if (token === '--allow') {
      const val = args.shift() || '';
      opts.allow.push(...val.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (token.startsWith('--allow=')) {
      const val = token.slice('--allow='.length);
      opts.allow.push(...val.split(',').map((s) => s.trim()).filter(Boolean));
    } else {
      opts.files.push(token);
    }
  }

  return { command, opts };
}

function main() {
  const { command, opts } = parseArgs(process.argv.slice(2));

  if (command === 'init') {
    const res = initLock(opts);
    console.log(`[CODE LOCK] Initialized lock manifest (${res.fileCount} files, v${res.manifest.version}, baseline ${res.manifest.baselineCommit.slice(0, 7)})`);
    return;
  }

  if (command === 'install-hook') {
    const hookPath = installPreCommitHook(opts.rootDir);
    console.log(`[CODE LOCK] Installed executable pre-commit hook at ${hookPath}`);
    return;
  }

  if (command === 'seal') {
    const res = sealFiles(opts);
    console.log(`[CODE LOCK] Sealed ${res.updated.length} file(s), removed ${res.removed.length} file(s). Total locked: ${res.totalLocked}`);
    if (res.updated.length > 0) console.log(`  Updated: ${res.updated.join(', ')}`);
    if (res.removed.length > 0) console.log(`  Removed: ${res.removed.join(', ')}`);
    return;
  }

  if (command === 'verify' || command === 'status') {
    const res = verifyLock(opts);
    if (res.ok) {
      console.log(`[CODE LOCK] OK — ${res.totalLocked} locked files intact (v${res.version}, baseline ${res.baselineCommit.slice(0, 7)})`);
      return;
    }

    console.error(`[CODE LOCK] VIOLATION DETECTED (v${res.version}, baseline ${res.baselineCommit.slice(0, 7)})`);
    if (res.modified.length > 0) {
      console.error(`  Modified locked files (${res.modified.length}):\n    - ${res.modified.join('\n    - ')}`);
    }
    if (res.missing.length > 0) {
      console.error(`  Deleted/missing locked files (${res.missing.length}):\n    - ${res.missing.join('\n    - ')}`);
    }
    if (res.unsealed.length > 0) {
      console.error(`  New unsealed tracked/staged files (${res.unsealed.length}):\n    - ${res.unsealed.join('\n    - ')}`);
    }
    console.error('');
    console.error('Only modify files/functions explicitly requested by the user.');
    console.error('To check an approved change: node scripts/code_lock.mjs verify --allow <file1,file2>');
    console.error('To re-seal after user-approved work: node scripts/code_lock.mjs seal <file1> [file2...]');
    process.exitCode = 1;
    return;
  }

  console.error(`Unknown command: ${command}`);
  process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
