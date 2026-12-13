#!/usr/bin/env node
/**
 * Replace `transition-all` with the specific-property `.transition-ui`
 * utility (defined in src/index.css). Lines carrying layout-transition
 * utilities (max-h-*, grid-rows) are skipped for manual review, as are
 * comment lines. Run per directory batch:
 *
 *   node scripts/codemod_transition_all.mjs src/components/ui
 *   node scripts/codemod_transition_all.mjs src/App.tsx src/components/*.tsx
 *
 * (shell globs are expanded by the shell before node sees them)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function collect(target, out = []) {
  const full = path.join(root, target);
  if (!fs.existsSync(full)) return out;
  const stat = fs.statSync(full);
  if (stat.isFile()) {
    if (/\.(tsx?|css)$/.test(full)) out.push(full);
    return out;
  }
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const p = path.join(full, entry.name);
    if (entry.isDirectory()) collect(path.relative(root, p), out);
    else if (/\.(tsx?|css)$/.test(p)) out.push(p);
  }
  return out;
}

// Never touch the completely-frozen loginSystem group (see code-lock manifest).
const manifest = JSON.parse(fs.readFileSync(path.join(root, "code-lock.manifest.json"), "utf8"));
const frozenLoginFiles = new Set(
  (manifest.lockedGroups?.loginSystem?.files || []).map((f) => path.join(root, f))
);

const targets = process.argv.slice(2);
if (!targets.length) {
  console.error("Usage: node scripts/codemod_transition_all.mjs <file-or-dir> [...]");
  process.exit(1);
}

let totalFiles = 0;
let totalReplacements = 0;
let totalSkipped = 0;
const changedFiles = [];

for (const file of targets.flatMap((t) => collect(t))) {
  if (frozenLoginFiles.has(file)) {
    console.log(`  skipped (loginSystem frozen): ${path.relative(root, file)}`);
    continue;
  }
  const original = fs.readFileSync(file, "utf8");
  if (!original.includes("transition-all")) continue;
  const lines = original.split("\n");
  let replacements = 0;
  let skipped = 0;
  const next = lines.map((line) => {
    if (!line.includes("transition-all")) return line;
    const trimmed = line.trimStart();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
      skipped += (line.match(/transition-all/g) || []).length;
      return line;
    }
    if (/(max-h-|grid-rows)/.test(line)) {
      skipped += (line.match(/transition-all/g) || []).length;
      return line;
    }
    const count = (line.match(/transition-all/g) || []).length;
    replacements += count;
    return line.replaceAll("transition-all", "transition-ui");
  });
  if (replacements > 0) {
    fs.writeFileSync(file, next.join("\n"));
    totalFiles++;
    totalReplacements += replacements;
    totalSkipped += skipped;
    changedFiles.push(path.relative(root, file));
  }
}

console.log(`Replaced ${totalReplacements} transition-all in ${totalFiles} file(s); skipped ${totalSkipped} (manual/comment lines).`);
for (const f of changedFiles) console.log(`  ${f}`);
