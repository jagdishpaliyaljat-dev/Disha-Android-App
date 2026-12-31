import * as React from "react";
import { ActiveTab, AppSettings, MCQSession, Question, QuestionProgress, UserProfile, UserQuestionsStore } from "../../types";
import { FeatureKey } from "../../utils/featureControlService";
import { isProfileAuthenticated, isUserAdmin } from "../../utils/userProfileStorage";
import { syncNativeStatusBar } from "../../utils/statusBarSync";
import { prefetchCoreRoutes } from "../../utils/routePrefetcher";
import { loadProgressFromStorage, saveProgressToStorage, saveSettingsToStorage, mergeRealtimeProgressDelta } from "../../utils/storage";
import { detectAndCacheDistrict } from "../../utils/analytics";
import type { GlobalAppConfig } from "../../utils/appConfigService";
import { UpdateCheckResult } from "../../utils/versionUtils";
import { fetchPremiumConfigFromCloud, fetchMonetizationConfigFromCloud } from "../../services/payment/premiumConfigService";
import {
  fetchFeatureRulesFromCloud,
  syncEntitlementSnapshotFromServer,
  isAdFreeEntitled,
} from "../../services/payment/featureAccessService";
import { flushStudentWriteBuffer, hasPendingStudentWrites, rehydrateStudentWriteBuffer } from "../../utils/studentWriteBuffer";
import { saveUserQuestionsStore } from "../../utils/questionsStorage";
import { usePremium } from "../usePremium";

export interface UseAppLifecycleSyncParams {
  activeTab: ActiveTab;
  activeSession: MCQSession | null;
  userProfile: UserProfile | null;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  isLoginOpen: boolean;
  isAdMobConfigReady: boolean;
  setIsAdMobConfigReady: React.Dispatch<React.SetStateAction<boolean>>;
  setAdMobConfigTick: React.Dispatch<React.SetStateAction<number>>;
  setConfigSyncTick: React.Dispatch<React.SetStateAction<number>>;
  setVipProgramOn: React.Dispatch<React.SetStateAction<boolean>>;
  appConfig: GlobalAppConfig;
  setAppConfig: React.Dispatch<React.SetStateAction<GlobalAppConfig>>;
  isUpdateModalOpen: boolean;
  updateInfo: UpdateCheckResult;
  isFeatureEnabled: (featureKey: FeatureKey) => boolean;
  premium: ReturnType<typeof usePremium>;
  settings: AppSettings;
  progressStore: Record<string, QuestionProgress>;
  updateProgress: (fn: (prev: Record<string, QuestionProgress>) => Record<string, QuestionProgress>) => void;
  questionsStore: UserQuestionsStore;
  setQuestionsStore: React.Dispatch<React.SetStateAction<UserQuestionsStore>>;
  appOpenBlockedRef: React.MutableRefObject<boolean>;
  isFullExamOpen: boolean;
  isCustomTestOpen: boolean;
  isLiveBattleOpen: boolean;
  isExamAnalyzerOpen: boolean;
  isAITutorOpen: boolean;
  syncAllNotifications: (options?: { force?: boolean }) => Promise<void>;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
}

export function useAppLifecycleSync(params: UseAppLifecycleSyncParams) {
  const {
    activeTab,
    userProfile,
    isAuthenticated,
    isAuthReady,
    isLoginOpen,
    isAdMobConfigReady,
    setIsAdMobConfigReady,
    premium,
    settings,
    progressStore,
    updateProgress,
    setQuestionsStore,
    appOpenBlockedRef,
    syncAllNotifications,
    addToast,
  } = params;

  // Global Cloud Config Sync (AdMob + Free/Premium Plans + Feature Rules) & Live Realtime Listener
  // Runs for BOTH authenticated students and Guest mode so admin AdMob Pause & config changes apply everywhere
  React.useEffect(() => {
    let isCancelled = false;
    let removeListener: (() => void) | null = null;

    let startupSyncTimer: ReturnType<typeof setTimeout> | null = null;
    let rafId: number | null = null;
    let idleId: number | null = null;

    const runStartupSync = () => {
      if (isCancelled) return;

      (async () => {
        // Google AdMob cloud config sync FIRST, then SDK initialization (prevents paused ads flashing at boot)
        try {
          const { initializeAdMob, fetchAdMobConfigFromCloud } = await import('../../utils/admobService');
          await fetchAdMobConfigFromCloud();
          const isPro = isAdFreeEntitled(userProfile);
          await initializeAdMob(isPro);
        } catch (err) {
          console.warn("[App] AdMob background init error:", err);
        } finally {
          if (!isCancelled) {
            setIsAdMobConfigReady(true);
          }
        }

        // Sync Admin-controlled Free Plan, Premium Plans & Feature Access Rules from Supabase Cloud
        // Note: syncEntitlementSnapshotFromServer already returns free_plan_config so we avoid double-fetching it at boot.
        try {
          await Promise.all([
            syncEntitlementSnapshotFromServer().catch(() => {}),
            import('../../services/payment/planManagementService')
              .then(({ fetchSubscriptionPlans }) => fetchSubscriptionPlans())
              .catch(() => {}),
            fetchFeatureRulesFromCloud().catch(() => {}),
            fetchPremiumConfigFromCloud().catch(() => {}),
            fetchMonetizationConfigFromCloud().catch(() => {}),
          ]);
        } catch (err) {
          console.warn("[App] Cloud feature rules sync note:", err);
        }
      })();

      // Zero-Realtime design (50k MAU): public config updates propagate via R2 config.json
      // (s-maxage=300) + client TTL caches instead of holding 1 persistent WebSocket per student
      // against Supabase Free's 200 concurrent Realtime connection cap.
      removeListener = () => {};
    };

    const scheduleAfterFirstPaintIdle = () => {
      if (isCancelled) return;
      const win = typeof window !== "undefined" ? (window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      }) : undefined;
      if (win?.requestIdleCallback) {
        idleId = win.requestIdleCallback(() => {
          idleId = null;
          runStartupSync();
        }, { timeout: 2500 });
      } else {
        startupSyncTimer = setTimeout(() => {
          startupSyncTimer = null;
          runStartupSync();
        }, 1500);
      }
    };

    // Defer heavy AdMob native SDK init + cloud sync past first paint & idle to prevent cold-start ANR on low-end / TalkBack devices
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        startupSyncTimer = setTimeout(() => {
          startupSyncTimer = null;
          scheduleAfterFirstPaintIdle();
        }, 1200);
      });
    } else {
      startupSyncTimer = setTimeout(() => {
        startupSyncTimer = null;
        runStartupSync();
      }, 1500);
    }

    return () => {
      isCancelled = true;
      if (rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafId);
      }
      if (idleId !== null && typeof window !== "undefined") {
        const win = window as Window & { cancelIdleCallback?: (id: number) => void };
        win.cancelIdleCallback?.(idleId);
      }
      if (startupSyncTimer !== null) {
        clearTimeout(startupSyncTimer);
      }
      if (removeListener) removeListener();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [userProfile?.id, userProfile?.isPremium]);


  // Periodic background heartbeat (3m fallback when Realtime is unavailable; skips when hidden)
  React.useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      syncAllNotifications();
      if (typeof navigator === "undefined" || navigator.onLine !== false) {
        import('../../utils/r2CurriculumLoader')
          .then(({ fetchR2ManifestCached }) => fetchR2ManifestCached().catch(() => {}))
          .catch(() => {});
        import('../../utils/admobService')
          .then(({ fetchAdMobConfigFromCloud }) => fetchAdMobConfigFromCloud().catch(() => {}))
          .catch(() => {});
        import('../../utils/featureControlService')
          .then(({ fetchAppFeaturesFromCloud }) => fetchAppFeaturesFromCloud().catch(() => {}))
          .catch(() => {});
        import('../../services/payment/entitlementEngine')
          .then(({ refreshUserEntitlements }) => refreshUserEntitlements().catch(() => {}))
          .catch(() => {});
      }
    }, 3 * 60_000);
    return () => clearInterval(timer);
  }, [syncAllNotifications]);

  // Re-sync on app foreground / focus resume (45s cooldown to prevent focus+visibilitychange double-fire lag).
  // App Open Ad only fires on true background->foreground visibility resume, never on native dialog window.focus returns.
  const lastForegroundSyncRef = React.useRef<number>(0);
  const wasBackgroundedRef = React.useRef<boolean>(false);
  const coldStartAppOpenAttemptedRef = React.useRef<boolean>(false);
  React.useEffect(() => {
    const handleForeground = async (event?: Event) => {
      if (document.visibilityState === "hidden") {
        wasBackgroundedRef.current = true;
        return;
      }
      if (document.visibilityState === "visible") {
        const isResumeFromBackground =
          event?.type === "visibilitychange" && wasBackgroundedRef.current;
        if (event?.type === "visibilitychange") {
          wasBackgroundedRef.current = false;
        }
        const now = Date.now();
        if (now - lastForegroundSyncRef.current < 45_000) return;
        lastForegroundSyncRef.current = now;
        syncAllNotifications();
        import('../../utils/questionsStorage')
          .then(({ recheckR2CurriculumIfStale }) => recheckR2CurriculumIfStale().catch(() => {}))
          .catch(() => {});
        import('../../utils/bannerStorage')
          .then(({ fetchActiveBanners }) => fetchActiveBanners().catch(() => {}))
          .catch(() => {});
        import('../../utils/liveTestStorage')
          .then(({ fetchLiveTests }) => fetchLiveTests().catch(() => {}))
          .catch(() => {});
        import('../../utils/pyqStorage')
          .then(({ fetchPYQPapers }) => fetchPYQPapers().catch(() => {}))
          .catch(() => {});
        import('../../utils/featureControlService')
          .then(({ fetchAppFeaturesFromCloud }) => fetchAppFeaturesFromCloud().catch(() => {}))
          .catch(() => {});
        import('../../services/payment/entitlementEngine')
          .then(({ refreshUserEntitlements }) => refreshUserEntitlements().catch(() => {}))
          .catch(() => {});
        const isPro = Boolean(premium.isPremium);
        const hasSessionAccess = Boolean(userProfile && isProfileAuthenticated(userProfile));
        if (isResumeFromBackground && isAuthReady && hasSessionAccess && !appOpenBlockedRef.current) {
          try {
            const { fetchAdMobConfigFromCloud, showAppOpenAd } = await import('../../utils/admobService');
            await fetchAdMobConfigFromCloud().catch(() => {});
            setIsAdMobConfigReady(true);
            await showAppOpenAd(isPro, { trigger: "resume", isBlockedContext: appOpenBlockedRef.current }).catch(() => {});
          } catch {}
        }
      }
    };
    document.addEventListener("visibilitychange", handleForeground);
    window.addEventListener("focus", handleForeground);
    return () => {
      document.removeEventListener("visibilitychange", handleForeground);
      window.removeEventListener("focus", handleForeground);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [syncAllNotifications, premium.isPremium, isAuthReady, userProfile?.id, userProfile?.isPremium, isLoginOpen]);

  // Keep AdMob cold-start registration-date context synced for authenticated users
  React.useEffect(() => {
    import('../../utils/admobService')
      .then(({ setAdMobUserContext }) => {
        setAdMobUserContext({ createdAt: userProfile?.createdAt || null });
      })
      .catch(() => {});
  }, [userProfile?.id, userProfile?.createdAt]);

  // Google AdMob App Open Ad on Cold Start (only after cloud AdMob config + login access are ready, once per launch)
  React.useEffect(() => {
    const hasSessionAccess = Boolean(userProfile && isProfileAuthenticated(userProfile));
    if (
      coldStartAppOpenAttemptedRef.current ||
      !isAuthReady ||
      !isAdMobConfigReady ||
      !hasSessionAccess ||
      isLoginOpen
    ) {
      return;
    }

    const timer = setTimeout(() => {
      if (coldStartAppOpenAttemptedRef.current) return;
      coldStartAppOpenAttemptedRef.current = true;
      if (appOpenBlockedRef.current) return;
      const isPro = Boolean(premium.isPremium);
      import('../../utils/admobService').then(
        async ({ recordAppLaunch, fetchAdMobConfigFromCloud, showAppOpenAd, setAdMobUserContext }) => {
          recordAppLaunch();
          await fetchAdMobConfigFromCloud().catch(() => {});
          const resolvedCreatedAt = userProfile?.createdAt || null;
          setAdMobUserContext({ createdAt: resolvedCreatedAt });
          await showAppOpenAd(isPro, {
            trigger: "cold_start",
            isBlockedContext: appOpenBlockedRef.current,
            userCreatedAt: resolvedCreatedAt,
            isBlockedNow: () => appOpenBlockedRef.current,
          }).catch(() => {});
        }
      );
    }, 3000);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [premium.isPremium, isAuthReady, isAdMobConfigReady, userProfile?.id, userProfile?.createdAt, userProfile?.isPremium, isLoginOpen]);

  // Real-Time Online Presence Tracking via Supabase + Last App Open timestamp
  React.useEffect(() => {
    let cleanup: (() => void) | undefined;
    const pingLastActive = () => {
      if (!isAuthenticated || !userProfile?.id) return;
      import('../../utils/supabaseSyncService')
        .then(({ recordUserLastActive }) => recordUserLastActive(userProfile.id))
        .catch(() => {});
    };

    pingLastActive();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        pingLastActive();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    (async () => {
      try {
        const { initStudentPresence } = await import('../../utils/presenceService');
        cleanup = initStudentPresence({
          page: activeTab,
          isLoggedIn: isAuthenticated,
          targetExam: userProfile?.targetExam,
          userName: userProfile?.name,
        });
      } catch (err) {
        console.warn("[App] Presence init note:", err);
      }
    })();
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (cleanup) cleanup();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [isAuthenticated, userProfile?.id, userProfile?.targetExam, userProfile?.name]);

  // Update presence active page on tab change
  React.useEffect(() => {
    import('../../utils/presenceService')
      .then(({ updateStudentPresencePage }) => {
        updateStudentPresencePage(activeTab);
      })
      .catch(() => {});
  }, [activeTab]);

  // Background district detection for regional Rajasthan analytics (deferred past cold start)
  React.useEffect(() => {
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      try {
        detectAndCacheDistrict();
      } catch {}
    };
    if (typeof idleWin.requestIdleCallback === "function") {
      idleId = idleWin.requestIdleCallback(run, { timeout: 3000 });
    } else {
      timerId = setTimeout(run, 2000);
    }
    return () => {
      if (idleId !== null && typeof idleWin.cancelIdleCallback === "function") {
        idleWin.cancelIdleCallback(idleId);
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, []);


  // Note: Core tab chunks are gently staggered by prefetchCoreRoutes() below
  // (respecting disha-low-end, saveData, and 2g networks) instead of eagerly loading
  // 7 heavy chunks in a single idle tick.

  // Initialize DishaPYQ Local-First Engine (Migration + Strict 24h Sync Coordinator)
  // Deferred past first paint & touch interaction so cold start stays smooth on low-RAM Android WebView.
  React.useEffect(() => {
    let cancelled = false;
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const uid = userProfile?.id || "guest";
    const run = () => {
      if (cancelled) return;
      Promise.all([
        import('../../utils/localDatabaseEngine').then(({ migrateLegacyLocalStorageToIndexedDB }) => {
          migrateLegacyLocalStorageToIndexedDB(uid).catch(() => {});
        }),
        import('../../utils/syncCoordinator').then(({ syncCoordinator }) => {
          syncCoordinator.initializeSync().catch(() => {});
        }),
        import('../../utils/questionBankCache').then(({ warmQuestionBankCache }) => {
          warmQuestionBankCache().catch(() => {});
        }),
      ]).catch(() => {});
    };
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof idleWin.requestIdleCallback === 'function') {
      idleId = idleWin.requestIdleCallback(run, { timeout: 3000 });
    } else {
      timerId = setTimeout(run, 1800);
    }
    return () => {
      cancelled = true;
      if (idleId !== null && typeof idleWin.cancelIdleCallback === 'function') {
        idleWin.cancelIdleCallback(idleId);
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [userProfile?.id]);

  // Mobile/Android background-to-foreground lifecycle persistence guard + crash-recovery flush
  const latestLifecycleStateRef = React.useRef({
    progressStore,
    settings,
    updateProgress,
    userProfile,
  });
  latestLifecycleStateRef.current = { progressStore, settings, updateProgress, userProfile };
  const lastFlushedProgressRef = React.useRef<Record<string, QuestionProgress> | null>(progressStore);
  const lastFlushedSettingsRef = React.useRef<AppSettings | null>(settings);

  React.useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const flushStateOnBackground = () => {
      try {
        const s = latestLifecycleStateRef.current;
        if (s.progressStore !== lastFlushedProgressRef.current) {
          saveProgressToStorage(s.progressStore);
          lastFlushedProgressRef.current = s.progressStore;
        }
        if (s.settings !== lastFlushedSettingsRef.current) {
          saveSettingsToStorage(s.settings);
          lastFlushedSettingsRef.current = s.settings;
        }
        if (hasPendingStudentWrites()) {
          flushStudentWriteBuffer({ trigger: 'background_hide', userProfile: s.userProfile }).catch(() => {});
        }
      } catch {}
    };

    const handleVisibilityChange = () => {
      const s = latestLifecycleStateRef.current;
      if (document.visibilityState === 'hidden') {
        flushStateOnBackground();
      } else if (document.visibilityState === 'visible') {
        try {
          const diskProgress = loadProgressFromStorage();
          s.updateProgress((prev) => {
            if (diskProgress === prev) return prev;
            const { merged, changedCount } = mergeRealtimeProgressDelta(prev, diskProgress);
            return changedCount > 0 ? merged : prev;
          });
          rehydrateStudentWriteBuffer()
            .then(async () => {
              if (hasPendingStudentWrites()) {
                await flushStudentWriteBuffer({ trigger: 'app_resume', userProfile: latestLifecycleStateRef.current.userProfile });
              }
            })
            .catch(() => {});
        } catch {}
      }
    };

    // Attempt recovery flush once on mount if previous session left pending buffered data
    rehydrateStudentWriteBuffer()
      .then(async () => {
        if (hasPendingStudentWrites()) {
          flushStudentWriteBuffer({ trigger: 'app_resume', userProfile: latestLifecycleStateRef.current.userProfile }).catch(() => {});
        }
      })
      .catch(() => {});

    let pushAdminInFlight = false;
    let lastPushAdminAt = 0;
    const PUSH_ADMIN_COOLDOWN_MS = 60_000;
    const pushPendingAdminData = () => {
      if (!isUserAdmin(latestLifecycleStateRef.current.userProfile)) return;
      if (pushAdminInFlight) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (now - lastPushAdminAt < PUSH_ADMIN_COOLDOWN_MS) return;

      pushAdminInFlight = true;
      lastPushAdminAt = now;
      import('../../utils/supabaseSyncService')
        .then(async ({ getPendingCloudSyncCount, executeSupabaseBulkSync }) => {
          const pending = await getPendingCloudSyncCount(undefined, { cacheTtlMs: 10_000 });
          if (pending > 0) {
            const res = await executeSupabaseBulkSync();
            if (res?.updatedStore) {
              setQuestionsStore(res.updatedStore);
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          pushAdminInFlight = false;
        });
    };

    const handleOnline = () => {
      import('../../utils/questionsStorage')
        .then(({ recheckR2CurriculumIfStale }) => recheckR2CurriculumIfStale({ force: false }).catch(() => {}))
        .catch(() => {});
      rehydrateStudentWriteBuffer()
        .then(async () => {
          if (hasPendingStudentWrites()) {
            await flushStudentWriteBuffer({ trigger: 'online_resume', userProfile: latestLifecycleStateRef.current.userProfile });
          }
          pushPendingAdminData();
        })
        .catch(() => {});
    };

    const handleCloudSyncCompleted = (ev: Event) => {
      const updatedStore = (ev as CustomEvent)?.detail?.updatedStore;
      if (updatedStore) {
        setQuestionsStore(updatedStore);
      }
    };

    const handleImportCloudSynced = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const syncedIds = new Set<string>(Array.isArray(detail?.questionIds) ? detail.questionIds : []);
      if (syncedIds.size === 0) return;
      setQuestionsStore((prev) => {
        const cacheMap = new Map<string, Question>();
        (prev.cloudCacheQuestions || []).forEach((q) => q?.id && cacheMap.set(q.id, q));
        (prev.customQuestions || []).forEach((q) => {
          if (q?.id && syncedIds.has(q.id)) {
            cacheMap.set(q.id, { ...q, syncStatus: "synced" });
          }
        });
        const existing = cacheMap;
        syncedIds.forEach((id) => {
          const cur = existing.get(id);
          if (cur) existing.set(id, { ...cur, syncStatus: "synced" });
        });
        const nextStore: UserQuestionsStore = {
          ...prev,
          cloudCacheQuestions: Array.from(cacheMap.values()),
          customQuestions: (prev.customQuestions || []).filter((q) => !syncedIds.has(q.id)),
        };
        saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
        return nextStore;
      });
      addToast('success', 'Cloud Sync Complete', `${detail?.count || syncedIds.size} question(s) synced to Supabase!`);
    };

    const handleImportCloudFailed = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const errMsg = detail?.error || 'Saved locally; check admin login / internet and run Cloud Sync.';
      addToast('error', 'Cloud Sync Pending', errMsg);
    };

    const handleVideoNotesJobEvent = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail?.title) return;
      addToast(
        detail.type === 'error' ? 'error' : 'success',
        String(detail.title),
        String(detail.message || '')
      );
    };

    // Defer startup admin pending sync past first paint & initial scrolling on Android WebView
    const startupSyncTimer = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        win.requestIdleCallback(pushPendingAdminData, { timeout: 5000 });
      } else {
        pushPendingAdminData();
      }
    }, 15_000);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushStateOnBackground);
    window.addEventListener('online', handleOnline);
    window.addEventListener('disha_cloud_sync_completed', handleCloudSyncCompleted);
    window.addEventListener('disha2020_import_cloud_synced', handleImportCloudSynced);
    window.addEventListener('disha2020_import_cloud_failed', handleImportCloudFailed);
    window.addEventListener('disha_video_notes_job_event', handleVideoNotesJobEvent);
    return () => {
      if (startupSyncTimer) clearTimeout(startupSyncTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushStateOnBackground);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('disha_cloud_sync_completed', handleCloudSyncCompleted);
      window.removeEventListener('disha2020_import_cloud_synced', handleImportCloudSynced);
      window.removeEventListener('disha2020_import_cloud_failed', handleImportCloudFailed);
      window.removeEventListener('disha_video_notes_job_event', handleVideoNotesJobEvent);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

  React.useEffect(() => {
    saveSettingsToStorage(settings);
  }, [settings]);

  React.useEffect(() => {
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    void syncNativeStatusBar(Boolean(settings.darkMode));
  }, [settings.darkMode]);


  // Idle background prefetcher for core application routes and heavy components
  React.useEffect(() => {
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const run = () => prefetchCoreRoutes();
    if (typeof idleWin.requestIdleCallback === "function") {
      idleId = idleWin.requestIdleCallback(run, { timeout: 3500 });
    } else {
      timerId = setTimeout(run, 2500);
    }
    return () => {
      if (idleId !== null && typeof idleWin.cancelIdleCallback === "function") {
        idleWin.cancelIdleCallback(idleId);
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, []);


  // Ensure every logged-in user immediately gets & syncs their 10-coin starter wallet
  // (works regardless of which tab they land on after login/signup/OAuth).
  React.useEffect(() => {
    const uid = userProfile?.id;
    if (!isAuthenticated || !uid) return;
    let cancelled = false;
    const toastKey = `disha_starter_coins_toast_${uid}`;
    const onStarterCredited = (e: Event) => {
      if (cancelled) return;
      const detail = (e as CustomEvent<{ userId?: string; amount?: number }>).detail;
      if (detail?.userId && detail.userId !== uid) return;
      try {
        if (localStorage.getItem(toastKey)) return;
        localStorage.setItem(toastKey, '1');
      } catch {}
      const creditedAmt = detail?.amount ?? 10;
      addToast(
        'success',
        `${creditedAmt} Coins Added`,
        `Welcome! Aapke wallet me ${creditedAmt} free coins credit ho gaye hain.`
      );
    };
    window.addEventListener('disha_starter_coins_credited', onStarterCredited);
    void import('../../features/aiVideoNotes/lib/coins')
      .then(({ syncCoinWalletFromCloud }) => syncCoinWalletFromCloud(uid))
      .catch(() => {});
    return () => {
      cancelled = true;
      window.removeEventListener('disha_starter_coins_credited', onStarterCredited);
    };
  }, [addToast, isAuthenticated, userProfile?.id]);

  // Compact 1-row cloud progress sync (`public.user_progress`):
  // - On login with empty local progress, restores bookmarks & wrong IDs from cloud.
  // - On local progress updates, queues a 10-min debounced single-row backup (flushed on hide/pagehide/logout).
  const restoredCompactUidRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const uid = userProfile?.id;
    if (!isAuthenticated || !uid || uid === 'guest') {
      restoredCompactUidRef.current = null;
      return;
    }
    let cancelled = false;
    if (restoredCompactUidRef.current !== uid) {
      restoredCompactUidRef.current = uid;
      void import('../../services/sync/userProgressService')
        .then(async ({ fetchCompactProgressFromCloud }) => {
          const remote = await fetchCompactProgressFromCloud(uid);
          if (cancelled || !remote) return;
          const bookmarkIds = Array.isArray(remote.bm) ? remote.bm : [];
          const wrongIds = Array.isArray(remote.wr) ? remote.wr : [];
          if (bookmarkIds.length === 0 && wrongIds.length === 0) return;
          latestLifecycleStateRef.current.updateProgress((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const qId of bookmarkIds) {
              if (!qId) continue;
              const existing = next[qId];
              if (!existing) {
                next[qId] = {
                  status: 'unattempted',
                  stage: 0,
                  nextReviewAt: '',
                  wrongCount: 0,
                  bookmarked: true,
                  lastAnsweredAt: null,
                };
                changed = true;
              } else if (!existing.bookmarked) {
                next[qId] = { ...existing, bookmarked: true };
                changed = true;
              }
            }
            for (const qId of wrongIds) {
              if (!qId) continue;
              const existing = next[qId];
              if (!existing) {
                next[qId] = {
                  status: 'wrong',
                  stage: 0,
                  nextReviewAt: '',
                  wrongCount: 1,
                  bookmarked: false,
                  lastAnsweredAt: null,
                };
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        })
        .catch(() => {});
    }

    const entries = Object.entries(progressStore || {});
    if (entries.length === 0) return;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const curEntries = Object.entries(latestLifecycleStateRef.current.progressStore || {});
      if (curEntries.length === 0) return;
      let attempted = 0;
      let correct = 0;
      const bookmarks: string[] = [];
      const wrongIds: string[] = [];
      for (const [qId, prog] of curEntries) {
        if (!prog) continue;
        if (prog.status && prog.status !== 'unattempted') attempted += 1;
        if (prog.status === 'correct') correct += 1;
        if (prog.bookmarked) bookmarks.push(qId);
        if (prog.status === 'wrong' || (prog.wrongCount || 0) > 0) wrongIds.push(qId);
      }
      void import('../../services/sync/userProgressService')
        .then(({ queueCompactProgressSync }) => {
          queueCompactProgressSync(uid, {
            xp: (userProfile as any)?.xp ?? correct * 10,
            streakDays: userProfile?.streakDays ?? userProfile?.streak ?? 0,
            lastActiveDay: new Date().toISOString().slice(0, 10),
            attempted,
            correct,
            timeSpentSec: 0,
            bookmarks,
            wrongIds,
          });
        })
        .catch(() => {});
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isAuthenticated, userProfile, progressStore]);

}
