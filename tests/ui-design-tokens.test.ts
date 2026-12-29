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

// Phase 0+1 typography discipline (2026-12-17): user-facing surfaces keep a
// 12px text floor, stay off the 800 faces (font-black/font-extrabold), load
// fonts self-hosted (IBM Plex subsets in public/fonts — no Google Fonts), and
// use Plex tabular figures instead of a mono font. Owner-internal admin
// tools are exempt.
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
const MONO_CLASS = /\bfont-mono\b/;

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

  it("keeps 800-weight faces out of user-facing UI", () => {
    const offenders = files.filter(
      (file) =>
        isUserFacing(file) && WEIGHT_800.test(fs.readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("keeps mono font classes out of user-facing UI (Plex tabular-nums instead)", () => {
    const offenders = files.filter(
      (file) =>
        isUserFacing(file) && MONO_CLASS.test(fs.readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("loads IBM Plex self-hosted only (no Google Fonts anywhere in the shell)", () => {
    const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(indexHtml).not.toContain("fonts.googleapis.com");
    expect(indexHtml).not.toContain("fonts.gstatic.com");
    expect(indexHtml).not.toContain("'Hind'");
    expect(indexHtml).toContain("/fonts/plex-sans-devanagari-devanagari-600.woff2");
    const indexCss = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
    expect(indexCss).toContain("'IBM Plex Sans'");
    expect(indexCss).toContain("'IBM Plex Sans Devanagari'");
    expect(indexCss).toContain("--text-question: 1.0625rem;");
    expect(indexCss).toContain('@import "./styles/fonts.css";');
    expect(indexCss).not.toContain("'Hind'");
    expect(indexCss).not.toContain("JetBrains Mono");
    expect(indexCss).not.toContain("Plus Jakarta Sans");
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

  it("keeps legacy Navy/Blue/Gold palette out of user-facing UI", () => {
    const LEGACY_NAVY =
      /#(?:0B1F5B|155EEF|EEF3FF|E5ECFA|F4F7FC|1E2E5C|152246|FFB800)\b/i;
    const offenders = files.filter(
      (file) =>
        isUserFacing(file) && LEGACY_NAVY.test(fs.readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("keeps Google Fonts out of PDF and invoice exports", () => {
    for (const rel of [
      "src/utils/pdfGenerator.ts",
      "src/services/payment/invoiceService.ts",
    ]) {
      const source = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(source, rel).not.toContain("fonts.googleapis.com");
      expect(source, rel).not.toContain("fonts.gstatic.com");
      expect(source, rel).not.toContain("Plus Jakarta Sans");
      expect(source, rel).toContain("IBM Plex Sans");
    }
  });

  it("caps font weights at 700 in PDF and invoice exports", () => {
    const HEAVY_WEIGHT = /font-weight["']?\s*[:=]\s*["']?(?:800|900)\b/i;
    for (const rel of [
      "src/utils/pdfGenerator.ts",
      "src/services/payment/invoiceService.ts",
    ]) {
      const source = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(HEAVY_WEIGHT.test(source), `${rel} contains 800/900 weight`).toBe(
        false
      );
    }
  });

  it("keeps OnboardingDialog removed from the app shell", () => {
    expect(
      fs.existsSync(path.join(ROOT, "src/components/OnboardingDialog.tsx"))
    ).toBe(false);
    const appSrc = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
    expect(appSrc).not.toContain("OnboardingDialog");
    expect(appSrc).not.toContain("showPreLoginOnboarding");
  });

  it("keeps legacy #130E26 out of Android night styles and launcher backgrounds", () => {
    for (const rel of [
      "android/app/src/main/res/values-night/styles.xml",
      "android/app/src/main/res/drawable/ic_launcher_background.xml",
      "android/app/src/main/res/values/ic_launcher_background.xml",
    ]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, rel).not.toContain("#130E26");
    }
  });

  it("uses AA-safe #047857 for invoice discount row text on white", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/services/payment/invoiceService.ts"),
      "utf8"
    );
    expect(src).not.toContain("color: #059669;");
    expect(src).toContain("color: #047857;");
  });

  it("keeps AppIcon registry synced with real PNG assets (no missing or orphan PNGs)", () => {
    const appIconSrc = fs.readFileSync(
      path.join(ROOT, "src/components/ui/AppIcon.tsx"),
      "utf8"
    );
    const listMatch = appIconSrc.match(
      /export const ALL_APP_ICON_NAMES[^=]*=\s*\[([\s\S]*?)\];/
    );
    expect(listMatch).not.toBeNull();
    const registered = new Set(
      Array.from(listMatch![1].matchAll(/"([a-z0-9-]+)"/g), (m) => m[1])
    );

    const appFiles = fs
      .readdirSync(path.join(ROOT, "public/assets/icons/app"))
      .filter((f) => f.endsWith(".png"))
      .map((f) => f.replace(/\.png$/, ""));
    const brandFiles = fs
      .readdirSync(path.join(ROOT, "public/assets/icons/brand"))
      .filter((f) => f.endsWith(".png"))
      .map((f) => f.replace(/\.png$/, ""));
    const onDisk = new Set([...appFiles, ...brandFiles]);

    const missing = [...registered].filter((n) => !onDisk.has(n));
    const orphans = [...onDisk].filter((n) => !registered.has(n));
    expect(missing, `Missing PNGs for registered AppIcons: ${missing}`).toEqual([]);
    expect(orphans, `Orphan PNGs not in ALL_APP_ICON_NAMES: ${orphans}`).toEqual([]);
  });

  it("keeps AI-slop icon tags out of user-facing UI", () => {
    const SLOP_ICON = /<(?:Sparkles|Bot|Brain|Rocket|Wand2)\b/;
    const offenders = files.filter(
      (file) =>
        isUserFacing(file) && SLOP_ICON.test(fs.readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });
});

