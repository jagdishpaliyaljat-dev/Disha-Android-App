import React from "react";
import { AppIcon } from "./ui/AppIcon";
import { Capacitor } from '@capacitor/core';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X } from 'lucide-react';

export const PWAUpdateToast: React.FC = () => {
  if (Capacitor.isNativePlatform()) {
    return null;
  }
  return <PWAUpdateToastInner />;
};

const PWAUpdateToastInner: React.FC = () => {
  const intervalRef = React.useRef<number | null>(null);
  const visibilityHandlerRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      if (visibilityHandlerRef.current) {
        document.removeEventListener("visibilitychange", visibilityHandlerRef.current);
        visibilityHandlerRef.current = null;
      }
    };
  }, []);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      if (!r || !import.meta.env.PROD) return;
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
      }
      if (visibilityHandlerRef.current) {
        document.removeEventListener("visibilitychange", visibilityHandlerRef.current);
      }
      // Check for new deployments hourly and when the user returns to the app
      const checkForUpdate = () => {
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        r.update().catch(() => {});
      };
      const onVisibility = () => {
        if (document.visibilityState === "visible") checkForUpdate();
      };
      intervalRef.current = window.setInterval(checkForUpdate, 60 * 60 * 1000);
      visibilityHandlerRef.current = onVisibility;
      document.addEventListener("visibilitychange", onVisibility);
    },
    onRegisterError(error) {
      console.warn('SW registration notice:', error);
    },
  });

  if (!needRefresh || !import.meta.env.PROD) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 left-3 right-3 sm:left-auto sm:right-6 z-50 sm:max-w-sm sm:w-full bg-slate-900 dark:bg-ink-800 text-white p-3.5 sm:p-4 rounded-2xl shadow-2xl border border-disha-purple/30 flex items-center gap-3 sm:gap-4 transition-ui"
    >
      <div className="w-10 h-10 rounded-xl bg-disha-purple/20 text-disha-purple-light flex items-center justify-center shrink-0">
        <AppIcon name="update-rocket" size={20} />
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="text-xs font-semibold text-disha-purple-light">Naya Update Ready</h4>
        <p className="text-xs text-slate-300 mt-0.5 truncate">Reload karke latest DishaPYQ paao.</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => updateServiceWorker(true)}
          className="min-h-[40px] px-3.5 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-ui active:scale-95 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Update</span>
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          className="p-2 text-slate-300 hover:text-white transition-colors cursor-pointer"
          aria-label="Dismiss update"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
