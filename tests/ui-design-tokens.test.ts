import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");
const MANIFEST = JSON.parse(
  fs.readFileSync(path.join(ROOT, "code-lock.manifest.json"), "utf8")
);
const FROZEN = new Set<string>(
  Object.values(MANIFEST.lockedGroups ?? {}).flatMap((group: any) => group.files ?? [])
);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

// Values now owned by @theme: disha-purple / disha-purple-deep /
// disha-purple-light and ink-900 / ink-800 / ink-700 / ink-600.
const BRAND_HEX =
  /\[#(?:7045D8|5B32BF|A78BFA|130E26|1B1536|241D48|31275E)\]/i;
const STONE = /\bstone-\d{2,3}\b/;

describe("UI design tokens (Phase 2)", () => {
  const files = walk(path.join(ROOT, "src")).filter(
    (file) => !FROZEN.has(path.relative(ROOT, file))
  );

  it("keeps brand colours on @theme tokens outside frozen groups", () => {
    const offenders = files.filter((file) =>
      BRAND_HEX.test(fs.readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("keeps the retired warm stone scale out of component chrome", () => {
    const offenders = files.filter((file) =>
      STONE.test(fs.readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("routes all five legal documents through the shared header", () => {
    for (const name of [
      "AboutPage",
      "ContactUsPage",
      "PrivacyPolicyPage",
      "TermsOfServicePage",
      "DisclaimerPage",
    ]) {
      const source = fs.readFileSync(
        path.join(ROOT, `src/components/${name}.tsx`),
        "utf8"
      );
      expect(source, `${name} should use LegalPageHeader`).toContain(
        "LegalPageHeader"
      );
      expect(source, `${name} should not hand-roll a header`).not.toContain(
        "<header"
      );
    }

    const header = fs.readFileSync(
      path.join(ROOT, "src/components/legal/LegalPageHeader.tsx"),
      "utf8"
    );
    expect(header).toContain("min-h-[44px]");
    expect(header).toContain("focus-visible:ring-disha-purple");
  });
});
