import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const WORKFLOWS_DIR = path.resolve(__dirname, "../.github/workflows");

function getWorkflowFiles(): string[] {
  return fs
    .readdirSync(WORKFLOWS_DIR)
    .filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"))
    .sort();
}

describe("CI Hardening guards", () => {
  const workflowFiles = getWorkflowFiles();

  it("pins every GitHub Actions uses: reference to a 40-char commit SHA", () => {
    const unpinned: string[] = [];
    for (const file of workflowFiles) {
      const content = fs.readFileSync(path.join(WORKFLOWS_DIR, file), "utf8");
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        const match = line.match(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/);
        if (!match) return;
        const ref = match[1];
        // Allow local composite actions (./...) and docker:// only if pinned by sha256 digest
        if (ref.startsWith("./")) return;
        if (!/@[0-9a-f]{40}$/.test(ref)) {
          unpinned.push(`${file}:${idx + 1} -> ${ref}`);
        }
      });
    }
    expect(unpinned).toEqual([]);
  });

  it("declares explicit permissions in every workflow file", () => {
    const missing: string[] = [];
    for (const file of workflowFiles) {
      const content = fs.readFileSync(path.join(WORKFLOWS_DIR, file), "utf8");
      if (!/^\s*permissions:/m.test(content)) {
        missing.push(file);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps build-aab.yml strictly tag-only (v*) or manual workflow_dispatch", () => {
    const src = fs.readFileSync(path.join(WORKFLOWS_DIR, "build-aab.yml"), "utf8");
    const onBlock = src.split(/^jobs:/m)[0] || "";
    expect(onBlock).toContain("workflow_dispatch:");
    expect(onBlock).toContain("tags:");
    expect(onBlock).toContain("- 'v*'");
    expect(onBlock).not.toMatch(/\bbranches\s*:/);
    expect(src).toContain("persist-credentials: false");
    expect(src).toContain("concurrency:");
  });

  it("runs blocking prod pnpm audit in build-check.yml", () => {
    const src = fs.readFileSync(path.join(WORKFLOWS_DIR, "build-check.yml"), "utf8");
    expect(src).toContain("pnpm audit --prod --audit-level=high");
    expect(src).toContain("pnpm install --frozen-lockfile");
  });

  it("keeps supabase-deploy.yml on an existing pinned setup-cli SHA with env-bound FUNCTION_NAME", () => {
    const src = fs.readFileSync(path.join(WORKFLOWS_DIR, "supabase-deploy.yml"), "utf8");
    expect(src).not.toContain("supabase/setup-cli@v1");
    expect(src).toContain("FUNCTION_NAME: ${{ inputs.function_name }}");
    expect(src).not.toMatch(/run:.*\$\{\{\s*inputs\.function_name\s*\}\}/);
  });

  it("includes package.json and pnpm-workspace.yaml patch overrides for cross-spawn and terser", () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"));
    expect(pkg.pnpm?.overrides?.["cross-spawn"]).toBe(">=7.1.2 <8");
    expect(pkg.pnpm?.overrides?.terser).toBe(">=5.51.4 <6");
    const ws = fs.readFileSync(path.resolve(__dirname, "../pnpm-workspace.yaml"), "utf8");
    expect(ws).toContain("cross-spawn: '>=7.1.2 <8'");
    expect(ws).toContain("terser: '>=5.51.4 <6'");
  });

  it("keeps @google/genai client SDK removed from dependencies and src/", () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"));
    expect(pkg.dependencies?.["@google/genai"]).toBeUndefined();
    expect(pkg.devDependencies?.["@google/genai"]).toBeUndefined();
    const ws = fs.readFileSync(path.resolve(__dirname, "../pnpm-workspace.yaml"), "utf8");
    expect(ws).not.toContain("@google/genai");

    const srcDir = path.resolve(__dirname, "../src");
    const stack = [srcDir];
    const offenders: string[] = [];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8");
          if (text.includes("@google/genai") || text.includes("GoogleGenAI")) {
            offenders.push(path.relative(srcDir, full));
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
