import * as React from "react";
import { ActiveTab, AppNotification, UserProfile } from "../../types";
import { FeatureKey } from "../../utils/featureControlService";
import { loadUserProfile, isProfileAuthenticated, isUserAdmin } from "../../utils/userProfileStorage";
import {
  loadNotifications,
  saveNotifications,
  loadDirectPopupShownIds,
  markDirectPopupShown,
} from "../../utils/notificationsStorage";
import { getNotificationDestination } from "../../utils/notificationDestinations";
import { safeGetLocalStorageItem, safeSetLocalStorageItem } from "../../utils/safeStorage";
import { classifyExternalUrl, openExternalUrl } from "../../utils/externalLink";
import { canAccess } from "../../services/payment/featureAccessService";

export interface UseAppNotificationsParams {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  userProfile: UserProfile | null;
  isAuthenticated: boolean;
  isLoginOpen: boolean;
  isFeatureEnabled: (featureKey: FeatureKey) => boolean;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
  setPremiumFeatureTrigger: React.Dispatch<
    React.SetStateAction<
      "ai_tutor" | "mock_tests" | "profile" | "general" | "pdf_export" | "live_battle" | "mistake_bank" | "state_merit_rank"
    >
  >;
  setIsSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPDFOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsFullExamOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCustomTestOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsExamAnalyzerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLiveBattleOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setBattleInitialRoomCode: React.Dispatch<React.SetStateAction<string>>;
  setIsAITutorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLeaderboardOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPremiumModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsGlobalSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsStudentDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useAppNotifications(params: UseAppNotificationsParams) {
  const {
    activeTab,
    setActiveTab,
    userProfile,
    isAuthenticated,
    isLoginOpen,
    isFeatureEnabled,
    addToast,
    setPremiumFeatureTrigger,
    setIsSettingsOpen,
    setIsPDFOpen,
    setIsFullExamOpen,
    setIsCustomTestOpen,
    setIsExamAnalyzerOpen,
    setIsLiveBattleOpen,
    setBattleInitialRoomCode,
    setIsAITutorOpen,
    setIsLeaderboardOpen,
    setIsPremiumModalOpen,
    setIsGlobalSearchOpen,
  } = params;

  const [notifications, setNotifications] = React.useState<AppNotification[]>(() =>
    isProfileAuthenticated(loadUserProfile()) ? loadNotifications() : []
  );
  const unreadNotificationsCount = React.useMemo(() => {
    return isAuthenticated ? notifications.filter((n) => !n.read).length : 0;
  }, [notifications, isAuthenticated]);

  const handleUpdateNotifications = React.useCallback((next: AppNotification[]) => {
    setNotifications(next);
    saveNotifications(next);
  }, []);

  // Direct alert popup policy: only a FRESH direct notification (created after
  // this app session started) pops up, and each one pops at most once per
  // device per user (persisted shown-ids). Older unread directs stay in the
  // Notifications list only, instead of re-popping on every app open.
  const directSessionStartRef = React.useRef<number>(Date.now());
  const [directPopupShownIds, setDirectPopupShownIds] = React.useState<string[]>([]);
  const latestUnreadDirectNotification = React.useMemo(() => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest" || isLoginOpen) {
      return null;
    }
    return (
      notifications.find((n) => {
        if (!n.id.startsWith("direct_") || n.read) return false;
        if (directPopupShownIds.includes(n.id)) return false;
        const ts = Date.parse(n.timestamp || "");
        return Number.isFinite(ts) && ts >= directSessionStartRef.current;
      }) || null
    );
  }, [notifications, directPopupShownIds, isAuthenticated, userProfile?.id, isLoginOpen]);

  const handleDismissDirectAlert = React.useCallback(() => {
    if (!latestUnreadDirectNotification || !userProfile?.id) return;
    setDirectPopupShownIds(markDirectPopupShown(userProfile.id, latestUnreadDirectNotification.id));
  }, [latestUnreadDirectNotification, userProfile?.id]);

  // Clear notifications from view when user is not logged in; reload when logged in
  React.useEffect(() => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
      setNotifications([]);
      setDirectPopupShownIds([]);
    } else {
      directSessionStartRef.current = Date.now();
      setNotifications(loadNotifications());
      setDirectPopupShownIds(loadDirectPopupShownIds(userProfile.id));
    }
    import('../../utils/nativePushService')
      .then(({ syncFcmTokenUser }) => syncFcmTokenUser(isAuthenticated && userProfile?.id && userProfile.id !== "guest" ? userProfile.id : null))
      .catch(() => {});
    import('../../utils/webPushService')
      .then(({ syncWebPushSubscription }) => syncWebPushSubscription(isAuthenticated && userProfile?.id && userProfile.id !== "guest" ? userProfile.id : null))
      .catch(() => {});
  }, [isAuthenticated, userProfile?.id]);

  // Ref allows the once-on-boot FCM listener to call the latest destination handler without TDZ or re-subscribing
  const handleNotificationDestinationRef = React.useRef<(target?: string | null) => void>(() => {
    setActiveTab("notifications");
  });

  // Register Android FCM background push notifications once on native boot (deferred past first paint to avoid TalkBack/WebView ANR)
  React.useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    const pushInitTimer = setTimeout(() => {
      if (cancelled) return;
      import('../../utils/nativePushService')
        .then(({ initNativePushNotifications }) =>
          initNativePushNotifications({
            userId: isAuthenticated && userProfile?.id && userProfile.id !== "guest" ? userProfile.id : null,
            onForegroundNotification: () => {
              syncAllNotifications({ force: true }).catch(() => {});
            },
            onNotificationTap: (target?: string) => {
              if (target) {
                handleNotificationDestinationRef.current(target);
              } else {
                setActiveTab("notifications");
              }
            },
          })
        )
        .then((fn) => {
          if (cancelled) {
            fn?.();
          } else {
            cleanup = fn;
          }
        })
        .catch(() => {});
    }, 1400);
    return () => {
      cancelled = true;
      clearTimeout(pushInitTimer);
      cleanup?.();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

  // React to live notifications from student objection resolutions & broadcasts
  React.useEffect(() => {
    const handleNotificationsUpdate = () => {
      if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
        setNotifications([]);
        return;
      }
      setNotifications(loadNotifications());
    };
    window.addEventListener("disha_notifications_updated", handleNotificationsUpdate);
    window.addEventListener("storage", handleNotificationsUpdate);
    return () => {
      window.removeEventListener("disha_notifications_updated", handleNotificationsUpdate);
      window.removeEventListener("storage", handleNotificationsUpdate);
    };
  }, [isAuthenticated, userProfile?.id]);

  // Fetch active Supabase broadcast announcements and direct user notifications
  const syncAllNotifications = React.useCallback(async (options?: { force?: boolean }) => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
      return;
    }
    try {
      const [
        { fetchActiveBroadcasts, mergeBroadcastsIntoUserNotifications },
        { fetchUserDirectNotifications, mergeDirectNotificationsIntoUserNotifications }
      ] = await Promise.all([
        import('../../utils/broadcastNotificationService'),
        import('../../utils/directNotificationService')
      ]);

      const [cloudBroadcasts, directNotifs] = await Promise.all([
        fetchActiveBroadcasts(options?.force ? { force: true } : undefined),
        userProfile?.id ? fetchUserDirectNotifications(userProfile.id) : Promise.resolve([])
      ]);

      setNotifications((prev) => {
        let current = prev;
        let changed = false;

        if (Array.isArray(cloudBroadcasts)) {
          const res = mergeBroadcastsIntoUserNotifications(
            current,
            cloudBroadcasts,
            userProfile?.targetExam,
            userProfile?.createdAt,
            { pruneInactive: true }
          );
          if (res.newCount > 0 || res.changed || res.updatedNotifications.length !== current.length) {
            current = res.updatedNotifications;
            changed = true;
          }
        }

        if (directNotifs && directNotifs.length > 0) {
          const res = mergeDirectNotificationsIntoUserNotifications(current, directNotifs);
          if (res.newCount > 0 || res.changed || res.updatedNotifications.length !== current.length) {
            current = res.updatedNotifications;
            changed = true;
          }
        }

        if (changed) {
          saveNotifications(current);
          return current;
        }
        return prev;
      });
    } catch (err) {
      console.warn("[App] Notification sync note:", err);
    }
  }, [isAuthenticated, userProfile?.id, userProfile?.targetExam, userProfile?.createdAt]);

  // Initial sync & Real-Time Supabase broadcast & direct notification listeners
  React.useEffect(() => {
    if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest") {
      return;
    }
    syncAllNotifications();

    let cancelled = false;
    let unsubscribeBroadcast: (() => void) | undefined;
    let unsubscribeDirect: (() => void) | undefined;

    (async () => {
      try {
        const { subscribeToBroadcastAnnouncements, mergeBroadcastsIntoUserNotifications } = await import('../../utils/broadcastNotificationService');
        if (cancelled) return;
        const unsub = subscribeToBroadcastAnnouncements(
          (newBroadcast) => {
            setNotifications((prev) => {
              const { updatedNotifications, newCount } = mergeBroadcastsIntoUserNotifications(
                prev,
                [newBroadcast],
                userProfile?.targetExam,
                userProfile?.createdAt
              );
              if (newCount > 0) {
                saveNotifications(updatedNotifications);
                import('../../utils/webPushService').then(({ triggerLocalNotification }) => {
                  triggerLocalNotification({
                    title: newBroadcast.title || newBroadcast.hindiTitle,
                    body: newBroadcast.message || newBroadcast.hindiMessage,
                    url: newBroadcast.actionUrl || "/",
                    tag: newBroadcast.id,
                  }).catch(() => {});
                });
                return updatedNotifications;
              }
              return prev;
            });
          },
          (deletedId) => {
            setNotifications((prev) => {
              const filtered = prev.filter((n) => n.id !== deletedId);
              if (filtered.length !== prev.length) {
                saveNotifications(filtered);
                return filtered;
              }
              return prev;
            });
          }
        );
        if (cancelled) {
          unsub();
        } else {
          unsubscribeBroadcast = unsub;
        }
      } catch (err) {
        console.warn("[App] Realtime broadcast setup error:", err);
      }

      // Direct notifications listener for this specific user
      if (!cancelled && userProfile?.id) {
        try {
          const { subscribeToUserDirectNotifications, mergeDirectNotificationsIntoUserNotifications } = await import('../../utils/directNotificationService');
          if (cancelled) return;
          const unsubDirect = subscribeToUserDirectNotifications(userProfile.id, (newDirectNotif) => {
            setNotifications((prev) => {
              const { updatedNotifications, newCount } = mergeDirectNotificationsIntoUserNotifications(prev, [newDirectNotif]);
              if (newCount > 0) {
                saveNotifications(updatedNotifications);
                import('../../utils/webPushService').then(({ triggerLocalNotification }) => {
                  triggerLocalNotification({
                    title: newDirectNotif.title,
                    body: newDirectNotif.message,
                    url: newDirectNotif.actionData?.url || "/",
                    tag: newDirectNotif.id,
                  }).catch(() => {});
                });
                return updatedNotifications;
              }
              return prev;
            });
          });
          if (cancelled) {
            unsubDirect();
          } else {
            unsubscribeDirect = unsubDirect;
          }
        } catch (err) {
          console.warn("[App] Realtime direct notif setup error:", err);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribeBroadcast) unsubscribeBroadcast();
      if (unsubscribeDirect) unsubscribeDirect();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [isAuthenticated, syncAllNotifications, userProfile?.id, userProfile?.targetExam]);


  // Re-sync notifications whenever user opens the Notifications tab. Direct
  // notifications are marked read ONLY on card tap/Acknowledge (NotificationsPage
  // handleMarkAsRead + alert modal), never merely for opening the list — so the
  // admin "Seen" state always means the student actually tapped the card.
  React.useEffect(() => {
    if (activeTab === "notifications") {
      syncAllNotifications({ force: true });
    }
  }, [activeTab, syncAllNotifications]);

  // Allow mobile Pull-to-Refresh on HomeTab to force-refresh broadcasts & notifications.
  React.useEffect(() => {
    const onRefreshRequested = () => {
      syncAllNotifications({ force: true });
    };
    window.addEventListener("disha_broadcast_refresh_requested", onRefreshRequested);
    return () => window.removeEventListener("disha_broadcast_refresh_requested", onRefreshRequested);
  }, [syncAllNotifications]);


  // First-time app open notification permission request
  React.useEffect(() => {
    try {
      const prompted = safeGetLocalStorageItem("disha2020_notification_prompted") || safeGetLocalStorageItem("quizpro_notification_prompted");
      if (!prompted && typeof window !== "undefined" && "Notification" in window) {
        safeSetLocalStorageItem("disha2020_notification_prompted", "true");
        const timer = setTimeout(async () => {
          try {
            if (Notification.permission === "default") {
              const perm = await Notification.requestPermission();
              if (perm === "granted") {
                new Notification("Disha PYQ — Welcome!", {
                  body: "You will now receive important exam updates, daily study reminders, and live test alerts.",
                  icon: "/pwa-192x192.png"
                });
              }
            }
          } catch (e) {
            console.warn("Notification permission request error:", e);
          }
        }, 2500);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, []);

  // Offline-first local notifications persistence
  React.useEffect(() => {
    // Loaded from loadNotifications(), synced locally via saveNotifications()
  }, []);

  const handleNotificationDestination = React.useCallback((rawTarget?: string | null) => {
    if (typeof rawTarget === 'string') {
      const battleCodeMatch = rawTarget.trim().match(/^live_battle:([A-Za-z0-9]{4,8})$/i);
      if (battleCodeMatch) {
        if (!isFeatureEnabled('live_battle')) {
          addToast('info', 'Feature Unavailable', 'Live Battle अभी उपलब्ध नहीं है।');
          return;
        }
        setBattleInitialRoomCode(battleCodeMatch[1].toUpperCase());
        setIsLiveBattleOpen(true);
        return;
      }
    }
    const external = typeof rawTarget === 'string' ? classifyExternalUrl(rawTarget) : null;
    if (external) {
      void openExternalUrl(external.url);
      return;
    }
    const spec = getNotificationDestination(rawTarget);
    if (!spec) {
      React.startTransition(() => setActiveTab('notifications'));
      return;
    }

    if (spec.featureKey && !isFeatureEnabled(spec.featureKey as any)) {
      addToast('info', 'Feature Unavailable', `${spec.label} अभी उपलब्ध नहीं है।`);
      React.startTransition(() => setActiveTab('home'));
      return;
    }

    if (spec.kind === 'tab' && spec.tab) {
      if (spec.tab === 'analyzer') {
        const access = canAccess('omr_scanner', userProfile);
        if (!access.allowed) {
          window.dispatchEvent(new CustomEvent('disha_open_premium_modal', { detail: { trigger: 'omr_scanner', message: access.message } }));
          return;
        }
        setIsExamAnalyzerOpen(true);
        return;
      }
      React.startTransition(() => setActiveTab(spec.tab!));
      return;
    }

    switch (spec.modal) {
      case 'full_exam':
        setIsFullExamOpen(true);
        break;
      case 'custom_test':
        setIsCustomTestOpen(true);
        break;
      case 'live_battle': {
        const access = canAccess('live_battle', userProfile);
        if (!access.allowed) {
          setPremiumFeatureTrigger('live_battle');
          setIsPremiumModalOpen(true);
          return;
        }
        setBattleInitialRoomCode('');
        setIsLiveBattleOpen(true);
        break;
      }
      case 'leaderboard':
        setIsLeaderboardOpen(true);
        break;
      case 'ai_tutor':
        setIsAITutorOpen(true);
        break;
      case 'search':
        setIsGlobalSearchOpen(true);
        break;
      case 'pdf_export': {
        const access = canAccess('pdf_export', userProfile);
        if (!access.allowed && !(userProfile && isUserAdmin(userProfile))) {
          setPremiumFeatureTrigger('pdf_export');
          setIsPremiumModalOpen(true);
          return;
        }
        setIsPDFOpen(true);
        break;
      }
      case 'settings':
        setIsSettingsOpen(true);
        break;
      case 'premium_modal':
        setPremiumFeatureTrigger('general');
        setIsPremiumModalOpen(true);
        break;
      default:
        React.startTransition(() => setActiveTab('home'));
    }
  }, [addToast, isFeatureEnabled, setActiveTab, setBattleInitialRoomCode, setIsAITutorOpen, setIsCustomTestOpen, setIsExamAnalyzerOpen, setIsFullExamOpen, setIsGlobalSearchOpen, setIsLeaderboardOpen, setIsLiveBattleOpen, setIsPDFOpen, setIsPremiumModalOpen, setIsSettingsOpen, setPremiumFeatureTrigger, userProfile]);

  React.useEffect(() => {
    handleNotificationDestinationRef.current = handleNotificationDestination;
  }, [handleNotificationDestination]);


  return {
    notifications,
    setNotifications,
    directPopupShownIds,
    setDirectPopupShownIds,
    unreadNotificationsCount,
    latestUnreadDirectNotification,
    handleUpdateNotifications,
    handleDismissDirectAlert,
    syncAllNotifications,
    handleNotificationDestination,
    handleNotificationDestinationRef,
  };
}
