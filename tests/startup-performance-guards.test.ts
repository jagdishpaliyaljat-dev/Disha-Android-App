import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Android startup performance, black screen & hang guards", () => {
  it("MainActivity registers Capacitor WebViewListener onRenderProcessGone recovery with cooldown guard", () => {
    const java = read("android/app/src/main/java/com/rajexam/prep/MainActivity.java");
    expect(java).toContain("addWebViewListener");
    expect(java).toContain("onRenderProcessGone");
    expect(java).toContain("RENDER_RECOVERY_COOLDOWN_MS");
    expect(java).toContain("recreate()");
    expect(java).toContain('Color.parseColor("#0F0B1F")');
    expect(java).toContain("webView.setBackgroundColor");
    expect(java.indexOf("super.onCreate(savedInstanceState);")).toBeLessThan(
      java.indexOf("EdgeToEdge.enable(this);")
    );
  });

  it("styles.xml sets windowBackground, disables ActionBar on launch theme, and avoids android:background splash leak", () => {
    const styles = read("android/app/src/main/res/values/styles.xml");
    expect(styles).toContain('<item name="android:windowBackground">@color/splashscreen_background</item>');
    expect(styles).toContain('<item name="android:windowBackground">@drawable/splash</item>');
    expect(styles).not.toContain('<item name="android:background">@drawable/splash</item>');
    expect(styles).not.toContain('android:fitsSystemWindows');
    expect(styles.match(/<item name="windowActionBar">false<\/item>/g)?.length).toBeGreaterThanOrEqual(2);
    expect(styles.match(/<item name="windowNoTitle">true<\/item>/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("main.tsx detects low-end devices before first paint and hides native splash within 1.2s safety cap", () => {
    const main = read("src/main.tsx");
    expect(main).toContain('document.documentElement.classList.add("disha-low-end")');
    expect(main).toContain("deviceMemory <= 3");
    expect(main).toContain("setTimeout(hideNativeSplash, 1200)");
    expect(main).not.toContain("setTimeout(hideNativeSplash, 4000)");
  });

  it("QuestionsContext defers IDB/R2 hydration off initial render and uses React.startTransition", () => {
    const ctx = read("src/context/QuestionsContext.tsx");
    expect(ctx).toContain("skipBackgroundHydration: true");
    expect(ctx).toContain("React.startTransition");
    expect(ctx).toContain("requestIdleCallback");
  });

  it("questionsStorage coalesces local IDB dispatches into a single store update", () => {
    const qs = read("src/utils/questionsStorage.ts");
    expect(qs).toContain("let localHydrationDirty = false;");
    expect(qs).toContain("if (localHydrationDirty && storeSaveGeneration === hydrationStartGeneration)");
  });

  it("App.tsx lazy-loads non-critical overlays and defers heavy 16k-question derivations", () => {
    const app = [
      read("src/components/app/lazyViews.ts"),
      read("src/hooks/app/useCurriculumCloudSync.ts"),
      read("src/hooks/app/useAppKeyboardAndUrls.ts"),
      read("src/components/app/AppModalsLayer.tsx"),
    ].join("\n");
    for (const comp of [
      "StudentNavigationDrawer",
      "FloatingAIAssistant",
      "PWAUpdateToast",
      "AppUpdateModal",
      "PlayStoreDownloadModal",
    ]) {
      expect(app, `${comp} should use safeLazy`).toMatch(new RegExp(`const ${comp} = safeLazy<`));
    }
    expect(app).toContain("React.useDeferredValue(questionsStore)");
    expect(app).toContain("const hasQuestionPath = path.startsWith('/question/');");
    expect(app).toContain("isStudentDrawerOpen &&");
    expect(app).toContain("isUpdateModalOpen &&");
  });

  it("sentryInit and posthogInit keep non-requestIdleCallback fallbacks at 2500ms", () => {
    const sentry = read("src/utils/sentryInit.ts");
    const posthog = read("src/utils/posthogInit.ts");
    expect(sentry).toContain("}, 2500);");
    expect(posthog).toContain("}, 2500);");
  });

  it("index.css disables backdrop-filter and shimmer sweeps under html.disha-low-end", () => {
    const css = read("src/index.css");
    expect(css).toContain("html.disha-low-end .disha-shimmer::after");
    expect(css).toContain("backdrop-filter: none !important;");
  });

  it("avoids Capacitor 8 SystemBars plugin name collision and conflicting inset/background configs", () => {
    const pluginJava = read("android/app/src/main/java/com/rajexam/prep/SystemBarsPlugin.java");
    const syncTs = read("src/utils/statusBarSync.ts");
    const mainJava = read("android/app/src/main/java/com/rajexam/prep/MainActivity.java");
    const layout = read("android/app/src/main/res/layout/activity_main.xml");
    const capCfg = read("capacitor.config.ts");

    expect(pluginJava).toContain('@CapacitorPlugin(name = "DishaSystemBars")');
    expect(syncTs).toContain('registerPlugin<SystemBarsPlugin>("DishaSystemBars")');
    expect(syncTs).toContain("lastSyncedKey");
    expect(mainJava).toContain("View.OVER_SCROLL_NEVER");
    expect(layout).not.toContain("fitsSystemWindows");
    expect(layout).not.toContain("#FFF9EF");
    expect(capCfg).toContain("SystemBars:");
    expect(capCfg).toContain("initialViewportFitValueHint: 'cover'");
    expect(capCfg).not.toContain("resizeOnFullScreen");
  });

  it("eliminates boot splash fade-in blink, PullToRefresh drag re-renders, and full-tab scale jitter", () => {
    const html = read("index.html");
    const prepaint = read("public/boot/theme-prepaint.js");
    const ptr = read("src/components/ui/PullToRefresh.tsx");
    const bottomNav = read("src/components/BottomNav.tsx");
    const app = [
      read("src/App.tsx"),
      read("src/hooks/app/useAppLifecycleSync.ts"),
    ].join("\n");
    const css = read("src/index.css");

    expect(html).not.toMatch(/\.splash-stage\s*\{[^}]*disha-html-enter/);
    expect(prepaint).not.toContain("amoled-black");
    expect(prepaint).toContain("darkMode");
    expect(ptr).not.toContain("setPullDistance");
    expect(bottomNav).not.toContain("layoutId=");
    expect(app).toContain("overflow-x-clip");
    expect(app).not.toContain("scale: 0.992");
    expect(app).toContain("}, [settings.darkMode]);");
    expect(app).not.toContain('window.addEventListener("disha2020_store_updated"');
    // Native app scroll feel (commit c276e3b replaced scrollbar-gutter with hidden scrollbars)
    expect(css).toContain("scrollbar-width: none;");
    expect(css).toMatch(/html::-webkit-scrollbar[\s\S]*display:\s*none;/);
  });
});
