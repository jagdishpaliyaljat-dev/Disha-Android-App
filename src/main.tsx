import React from "react";
import ReactDOM from "react-dom/client";
import App from './App';
import { Disha2020Provider } from './context/Disha2020Provider';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { ensureCleanSlateOnStartup } from './utils/cleanSlate';
import { initSentry, captureSentryError } from './utils/sentryInit';
import { initPostHog } from './utils/posthogInit';
import './index.css';
import './styles/katex-custom.css';

// Initialize Sentry crash reporting FIRST (before any React render)
initSentry();
// Schedule PostHog product analytics after first paint
initPostHog();

// Capture incoming app-handover OAuth redirects only when explicitly targeting /auth-callback or ?app_handover=1
if (typeof window !== "undefined") {
  try {
    const isAppHandoverLanding =
      window.location.pathname.includes("auth-callback") ||
      window.location.search.includes("app_handover=1");
    if (isAppHandoverLanding) {
      sessionStorage.setItem("disha_oauth_redirect_pending", "true");
    }
  } catch (_) {}
}

// Deep cache purge and URL cleanup when booting in recovery mode (?recovery=1 / ?repaired=1)
if (typeof window !== "undefined") {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has("recovery") || urlParams.has("repaired") || urlParams.has("_v")) {
      if ("caches" in window) {
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {});
      }
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister()))).catch(() => {});
      }
      urlParams.delete("recovery");
      urlParams.delete("repaired");
      urlParams.delete("_v");
      urlParams.delete("_t");
      const cleanQs = urlParams.toString();
      const cleanUrl = window.location.pathname + (cleanQs ? `?${cleanQs}` : "") + window.location.hash;
      window.history.replaceState({}, "", cleanUrl);
    }
  } catch (_) {}

  // Seamless recovery if a stale Service Worker or old tab tries to import a chunk hash replaced by a newer deploy
  try {
    const PRELOAD_RETRY_KEY = "disha_preload_reload_ts";
    window.addEventListener("vite:preloadError", (event) => {
      event.preventDefault();
      const now = Date.now();
      let lastTs = 0;
      try {
        lastTs = Number(sessionStorage.getItem(PRELOAD_RETRY_KEY) || "0");
      } catch {}
      if (now - lastTs < 30_000) return;
      try {
        sessionStorage.setItem(PRELOAD_RETRY_KEY, String(now));
      } catch {}
      const win = window;
      if ("caches" in win) {
        win.caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => win.caches.delete(k))))
          .catch(() => {})
          .finally(() => win.location.reload());
      } else {
        globalThis.location.reload();
      }
    });
  } catch (_) {}

  // Self-heal returning clients whose older SW cached opaque/failed YouTube thumbnails
  try {
    const win = window;
    if ("caches" in win) {
      win.caches
        .open("static-quiz-media-cache")
        .then(async (cache) => {
          const reqs = await cache.keys();
          await Promise.all(
            reqs
              .filter((r) => /ytimg\.com|img\.youtube\.com/i.test(r.url))
              .map((r) => cache.delete(r))
          );
        })
        .catch(() => {});
    }
  } catch (_) {}
}

// Detect low-RAM / low-core / reduced-motion devices before first paint so CSS can
// disable expensive backdrop-blur and continuous shimmer animations cleanly.
if (typeof window !== "undefined" && typeof document !== "undefined") {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowMem = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 3;
    const lowCores = typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 4;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (lowMem || lowCores || reduced) {
      document.documentElement.classList.add("disha-low-end");
    }
  } catch {}

  // Native Android feel: block browser long-press callout/context menu on UI chrome
  // (buttons, nav, headers, cards) while preserving it for selectable question text & inputs.
  const SELECTABLE_ALLOW_RE =
    'input, textarea, [contenteditable="true"], pre, code, .selectable-text, [data-selectable="true"]';
  const CHROME_BLOCK_RE = 'button, [role="button"], nav, header';
  document.addEventListener("contextmenu", (event) => {
    if (!document.documentElement.classList.contains("native-android")) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) {
      event.preventDefault();
      return;
    }
    if (target.closest(SELECTABLE_ALLOW_RE)) return;
    if (target.closest(".rich-text-container") && !target.closest(CHROME_BLOCK_RE)) return;
    event.preventDefault();
  });

  // Native Android keyboard handling: scroll focused form fields into view so the soft
  // keyboard never covers inputs/selects/textareas.
  document.addEventListener("focusin", (event) => {
    if (!document.documentElement.classList.contains("native-android")) return;
    const el = event.target;
    if (
      !(el instanceof HTMLInputElement) &&
      !(el instanceof HTMLTextAreaElement) &&
      !(el instanceof HTMLSelectElement)
    ) {
      return;
    }
    const type = el instanceof HTMLInputElement ? el.type : "";
    if (type === "checkbox" || type === "radio" || type === "hidden") return;
    window.setTimeout(() => {
      try {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      } catch {}
    }, 250);
  });
}

ReactDOM.createRoot(document.getElementById('root')!, {
  onUncaughtError: (error, errorInfo) => {
    captureSentryError(error, { hook: "react.onUncaughtError", componentStack: errorInfo?.componentStack });
  },
  onCaughtError: (error, errorInfo) => {
    captureSentryError(error, { hook: "react.onCaughtError", componentStack: errorInfo?.componentStack });
  },
  onRecoverableError: (error, errorInfo) => {
    captureSentryError(error, { hook: "react.onRecoverableError", componentStack: errorInfo?.componentStack });
  },
}).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <Disha2020Provider>
        <App />
      </Disha2020Provider>
    </AppErrorBoundary>
  </React.StrictMode>
);

// Purge legacy test/mock keys after initial mount so boot paint is never blocked
if (typeof window !== "undefined") {
  const runCleanSlate = () => {
    try {
      ensureCleanSlateOnStartup();
    } catch (_) {}
  };
  if (typeof (window as any).requestIdleCallback === "function") {
    (window as any).requestIdleCallback(runCleanSlate, { timeout: 1500 });
  } else {
    setTimeout(runCleanSlate, 0);
  }
}

// Unified splash (P0): capacitor.config.ts sets launchAutoHide:false, so the
// native splash stays until hidden here — after React's first paint replaced
// the HTML boot splash with the visually identical BootSplashScreen.
// The 2s safety call guarantees a slow/blocked boot can never strand it.
if (typeof window !== "undefined") {
  let splashHidden = false;
  const hideNativeSplash = () => {
    if (splashHidden) return;
    splashHidden = true;
    import('@capacitor/splash-screen')
      .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 120 }))
      .catch(() => {});
  };
  requestAnimationFrame(() => requestAnimationFrame(hideNativeSplash));
  setTimeout(hideNativeSplash, 2000);
}
