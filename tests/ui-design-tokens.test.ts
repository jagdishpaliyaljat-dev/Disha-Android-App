import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "..");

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

// Phase 0 typography discipline (2026-12-17): user-facing surfaces keep a
// 12px text floor and stay off the 800 faces (font-black/font-extrabold).
// Owner-internal admin tools are exempt; AppLogo keeps font-black only for
// the DISHA brand wordmark.
const ADMIN_TOOL_BASENAMES = new Set([
  "AdminTab.tsx",
  "AIImportModal.tsx",
  "AddQuestionsModal.tsx",
  "ApiSettingsModal.tsx",
]);
function isUserFacing(file: string): boolean {
  const rel = path.relative(path.join(ROOT, "src"), file);
  const parts = rel.split(path.sep);
  if (parts.includes("admin")) return false;
  const base = path.basename(rel);
  if (ADMIN_TOOL_BASENAMES.has(base) || base.startsWith("Manage")) return false;
  return true;
}
const SUB_12PX = /(?:^|[\s:{`'"])(?:[a-zA-Z][\w-]*:)*text-\[(?:8|9|10|11)px\]/;
const WEIGHT_800 = /\bfont-(?:black|extrabold)\b/;

describe("UI design tokens (Phase 2)", () => {
  const files = walk(path.join(ROOT, "src"));

  it("keeps brand colours on @theme tokens everywhere, frozen groups included", () => {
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

  it("keeps user-facing text at 12px or larger (Phase 0 typography floor)", () => {
    const offenders = files.filter(
      (file) =>
        isUserFacing(file) && SUB_12PX.test(fs.readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("keeps 800-weight faces out of user-facing UI (AppLogo brand excepted)", () => {
    const offenders = files.filter(
      (file) =>
        isUserFacing(file) &&
        path.basename(file) !== "AppLogo.tsx" &&
        WEIGHT_800.test(fs.readFileSync(file, "utf8"))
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
