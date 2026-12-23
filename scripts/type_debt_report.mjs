#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC_DIR);
const anyRegex = /:\s*any\b|\bas\s+any\b|<any>|Array<any>|Promise<any>/g;
const counts = [];
let totalAny = 0;

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const matches = text.match(anyRegex);
  if (matches && matches.length > 0) {
    totalAny += matches.length;
    counts.push({ file: path.relative(ROOT, file).replace(/\\/g, '/'), count: matches.length });
  }
}

counts.sort((a, b) => b.count - a.count);

console.log(`[type-debt] Scanned ${files.length} TS/TSX files in src/`);
console.log(`[type-debt] Total explicit \`any\` pattern matches: ${totalAny}`);
console.log('[type-debt] Top 10 files:');
for (const row of counts.slice(0, 10)) {
  console.log(`  ${String(row.count).padStart(4, ' ')}  ${row.file}`);
}

try {
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'tsc'),
    ['--noEmit', '--strictNullChecks'],
    { stdio: 'pipe', encoding: 'utf8' }
  );
  console.log('[type-debt] tsc --strictNullChecks: 0 errors');
} catch (err) {
  const output = `${err.stdout || ''}\n${err.stderr || ''}`;
  const errorCount = (output.match(/error TS\d+:/g) || []).length;
  console.log(`[type-debt] tsc --strictNullChecks: ${errorCount} errors remaining`);
}
