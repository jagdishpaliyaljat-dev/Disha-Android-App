import React from "react";
import ReactDOM from "react-dom/client";
import App from './App';
import { Disha2020Provider } from './context/Disha2020Provider';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { ensureCleanSlateOnStartup } from './utils/cleanSlate';
import { initSentry, captureSentryError } from './utils/sentryInit';
import { initPostHog } from './utils/posthogInit';
import './index.css';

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
// The 4s safety call guarantees a slow/blocked boot can never strand it.
if (typeof window !== "undefined") {
  const hideNativeSplash = () => {
    import('@capacitor/splash-screen')
      .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 150 }))
      .catch(() => {});
  };
  requestAnimationFrame(() => requestAnimationFrame(hideNativeSplash));
  setTimeout(hideNativeSplash, 4000);
}
