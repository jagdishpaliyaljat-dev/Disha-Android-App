// Regression (E2E audit P2): every window.open in src must carry
// noopener (feature string) or sever opener explicitly (invoice print
// window, which needs its handle for document.write).
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

function* walk(dir: string): Generator<string> {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(ts|tsx)$/.test(p)) yield p;
  }
}

describe("window.open noopener coverage", () => {
  it("no bare window.open remains in src", () => {
    const offenders: string[] = [];
    for (const file of walk(join(process.cwd(), "src"))) {
      const src = readFileSync(file, "utf8");
      const lines = src.split("\n");
      lines.forEach((line, i) => {
        if (!line.includes("window.open(")) return;
        const rel = relative(process.cwd(), file);
        if (line.includes("noopener")) return;
        // invoiceService: opener severed on the following lines by design.
        if (rel.endsWith("invoiceService.ts") && src.slice(src.indexOf(line)).includes("opener = null")) return;
        offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
