import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

/**
 * Guard rails for the admin premium redesign:
 * - 3-mode theme tokens exist (light / charcoal dark / AMOLED)
 * - legacy maroon/cream palette and indigo/blue utilities stay out of admin
 * - shared premium primitives are wired (segmented control, theme toggle, skeleton)
 */

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8");

const LEGACY_PALETTE = [
  "#E8D9C0",
  "#800020",
  "#F47B20",
  "#EDE7DE",
  "#FFF9EF",
  "#171923",
  "#52576A",
  "#121724",
  "#252E42",
  "#1A2234",
  "#C99A45",
];

function walkTsx(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsx(full));
    else if (entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

describe("Admin premium theme system", () => {
  it("defines elevated/skeleton/shadow tokens for all three modes", () => {
    const css = read("src/index.css");
    for (const token of [
      "--disha-bg-elevated",
      "--disha-skeleton-base",
      "--disha-skeleton-soft",
      "--disha-shadow-card",
      "--disha-shadow-pop",
      "--disha-scrim",
    ]) {
      expect(css, `missing token ${token}`).toContain(token);
    }
    // AMOLED overrides the premium tokens too
    const amoledIdx = css.indexOf(":root.dark.amoled-black");
    expect(amoledIdx).toBeGreaterThan(-1);
    const amoledBlock = css.slice(amoledIdx, amoledIdx + 1200);
    expect(amoledBlock).toContain("--disha-bg-elevated");
    expect(amoledBlock).toContain("--disha-skeleton-base");
  });

  it("exposes semantic admin utilities (surface/elevated/skeleton/lift)", () => {
    const css = read("src/index.css");
    for (const cls of [".admin-surface", ".admin-elevated", ".admin-skeleton", ".admin-lift", ".admin-scroll"]) {
      expect(css, `missing utility ${cls}`).toContain(cls);
    }
    // Hover lift must be pointer-gated and transform-only
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");
  });

  it("keeps the legacy maroon/cream palette out of admin files", () => {
    const files = [
      ...walkTsx(path.resolve(root, "src/components/admin")),
      path.resolve(root, "src/components/AdminTab.tsx"),
    ];
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8").toUpperCase();
      for (const hex of LEGACY_PALETTE) {
        if (content.includes(hex)) {
          offenders.push(`${path.relative(root, file)} contains ${hex}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps indigo/blue utility shades out of admin (brand purple only, widget accents excluded)", () => {
    const files = [
      ...walkTsx(path.resolve(root, "src/components/admin")),
      path.resolve(root, "src/components/AdminTab.tsx"),
    ];
    const offenders: string[] = [];
    const re = /(?:bg|text|border|from|to|via|ring|shadow)-(?:indigo|blue)-\d+/;
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (re.test(content)) offenders.push(path.relative(root, file));
    }
    expect(offenders).toEqual([]);
  });

  it("wires the 3-state theme from App settings into AdminTab (single source of truth)", () => {
    const app = read("src/App.tsx");
    expect(app).toContain("handleSetThemeMode");
    expect(app).toContain('settings.amoledBlack ? "amoled" : "dark"');
    expect(app).toContain("onSetThemeMode={handleSetThemeMode}");

    const adminTab = read("src/components/AdminTab.tsx");
    expect(adminTab).toContain("effectiveThemeMode");
    expect(adminTab).toContain("props.onCycleTheme");
    // Header uses the animated 3-state toggle, not a binary Sun/Moon swap:
    expect(adminTab).toContain('<AdminThemeToggle mode={effectiveThemeMode} onCycle={toggleTheme} variant="icon" />');
  });

  it("uses AdminSegmentedControl sliding pills for pillar tab bars", () => {
    const adminTab = read("src/components/AdminTab.tsx");
    const usages = adminTab.split("<AdminSegmentedControl").length - 1;
    expect(usages).toBeGreaterThanOrEqual(5);
  });

  it("skeleton system is token-driven with shimmer (no pulse-only blocks)", () => {
    const skel = read("src/components/admin/AdminSkeletonLoaders.tsx");
    expect(skel).toContain("disha-shimmer");
    expect(skel).toContain("admin-skeleton");
    expect(skel).not.toContain("animate-pulse");
    for (const loader of ["PageShellSkeleton", "FormFieldsSkeleton", "ChartSkeleton", "TreeSkeleton", "DrawerSkeleton", "AdminSectionLoader"]) {
      expect(skel, `missing ${loader}`).toContain(loader);
    }
  });

  it("AdminCard and ConfirmDialog are built on shared premium primitives", () => {
    const card = read("src/components/admin/AdminCard.tsx");
    expect(card).toContain("admin-surface");
    expect(card).toContain("admin-lift");

    const confirm = read("src/components/admin/ConfirmDialog.tsx");
    expect(confirm).toContain("AdminModalShell");
    expect(confirm).not.toContain("bg-white rounded-[20px]"); // old light-only panel

    // Sealed files must match their locked hashes (design-system integrity)
    const manifest = JSON.parse(read("code-lock.manifest.json")) as {
      files: Record<string, string>;
    };
    for (const rel of [
      "src/index.css",
      "src/components/admin/AdminCard.tsx",
      "src/components/admin/AdminSkeletonLoaders.tsx",
    ]) {
      const hash = crypto.createHash("sha256").update(fs.readFileSync(path.resolve(root, rel))).digest("hex");
      expect(manifest.files[rel], `${rel} not sealed`).toBe(hash);
    }
  });
});
