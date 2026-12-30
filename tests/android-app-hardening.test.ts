import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { transformCssForChrome74 } from "../scripts/chrome74CssCompat";

const root = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Android WebView & Capacitor-only hardening fixes", () => {
  it("emits vh fallbacks for dvh/svh/lvh, hidden fallback for overflow clip, and 16px fallback for max(16px, 1em)", () => {
    const input = [
      ".h-dvh{height:100dvh}",
      ".min-h-dvh{min-height:100dvh}",
      ".max-h-90{max-height:90svh}",
      ".overflow-x-clip{overflow-x:clip}",
      "html.native-android input{font-size:max(16px, 1em)}",
    ].join("\n");

    const out = transformCssForChrome74(input);
    expect(out).toContain("height:100vh;height:100dvh");
    expect(out).toContain("min-height:100vh;min-height:100dvh");
    expect(out).toContain("max-height:90vh;max-height:90svh");
    expect(out).toContain("overflow-x:hidden;overflow-x:clip");
    expect(out).toContain("font-size:16px;font-size:max(16px, 1em)");
  });

  it("keeps native-android touch scrolling on scroll containers instead of html/body", () => {
    const css = read("src/index.css");
    const nativeBlock = css.slice(css.indexOf("html.native-android {"), css.indexOf("html.native-android input:"));
    expect(nativeBlock).not.toContain("touch-action: pan-x pan-y;\n    -webkit-tap-highlight-color");
    expect(nativeBlock).toContain(".admin-scroll");
    expect(nativeBlock).toContain("overscroll-behavior-y: contain");
    expect(nativeBlock).toContain("-webkit-overflow-scrolling: touch");
    expect(nativeBlock).toContain("touch-action: pan-y");
  });

  it("configures Android WebView renderer priority and non-low-RAM offscreen pre-rastering", () => {
    const java = read("android/app/src/main/java/com/rajexam/prep/MainActivity.java");
    expect(java).toContain("setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)");
    expect(java).toContain("isLowRamDevice()");
    expect(java).toContain("setOffscreenPreRaster(true)");
    expect(java).toContain("setGeolocationEnabled(false)");
  });

  it("upgrades IndexedDB to v4 with by_syncStatus indexes and uses indexed pending lookups", () => {
    const db = read("src/utils/localDatabaseEngine.ts");
    expect(db).toContain("export const LOCAL_DB_VERSION = 4;");
    expect(db).toContain("export async function idbGetPendingBySyncStatus");
    expect(db).toContain('store.createIndex("by_syncStatus", "syncStatus"');

    const commit = read("src/lib/mcqImport/commit.ts");
    expect(commit).toContain("idbGetPendingBySyncStatus<Question>(STORES.MCQS)");
    expect(commit).not.toContain("idbGetAll(STORES.MCQS)");

    const bulk = read("src/utils/supabaseSync/bulkAndHealth.ts");
    expect(bulk).toContain("idbGetPendingBySyncStatus<Question>(STORES.MCQS)");
    expect(bulk).toContain("findSyncedIdsAmongCandidates");
    expect(bulk).not.toContain("idbGetAll<Question>(STORES.MCQS)");
  });

  it("defers and throttles automatic startup admin sync in useAppLifecycleSync", () => {
    const lifecycle = read("src/hooks/app/useAppLifecycleSync.ts");
    expect(lifecycle).toContain("PUSH_ADMIN_COOLDOWN_MS = 60_000");
    expect(lifecycle).toContain("pushAdminInFlight");
    expect(lifecycle).toContain("cacheTtlMs: 10_000");
    expect(lifecycle).toContain("15_000");
  });

  it("serializes native AdMob banner show/hide calls to avoid bridge races", () => {
    const admob = read("src/utils/admobService.ts");
    expect(admob).toContain("enqueueBannerOp");
    expect(admob).toContain("bannerOpGeneration");
  });
});
