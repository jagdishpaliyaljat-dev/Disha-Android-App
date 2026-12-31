import * as React from "react";
import { ActiveTab, AppNotification, MCQSession, QuestionProgress, UserProfile } from "../../types";
import {
  isProfileAuthenticated,
  isSuperAdmin,
  isUserAdmin,
  loadUserProfile,
  updateDailyAppStreak,
} from "../../utils/userProfileStorage";
import {
  getSupabaseSessionIssuedAtMs,
  isAccountCurrentlyRestricted,
  isSessionRevoked,
  mergeRemoteEnforcementIntoProfile,
} from "../../utils/accountEnforcement";
import { migrateGuestDataToCloudOnAuth } from "../../utils/guestManager";
import { setSentryUser, clearSentryUser } from "../../utils/sentryInit";
import { identifyPostHogUser, resetPostHogUser, setPostHogAdminOptOut } from "../../utils/posthogInit";
import {
  isMobileBrowser,
  isNativePlatform,
  getAppDeepLinkFromSession,
  registerMobileDeepLinkListener,
  checkLaunchUrlForAuth,
  parseAuthTokensFromUrl,
} from "../../utils/mobileAuthService";
import { clearNotificationsStorage } from "../../utils/notificationsStorage";
import { loadProgressFromStorage, loadStudyHistoryFromStorage } from "../../utils/storage";
import { showAppToast, showAdminToast } from "../../utils/adminToast";
import { trackPageView } from "../../utils/analytics";
import {
  safeGetLocalStorageItem,
  safeGetSessionStorageItem,
  safeRemoveLocalStorageItem,
  safeRemoveSessionStorageItem,
} from "../../utils/safeStorage";
import { warmAdminChunks } from "../../components/app/lazyViews";

export interface UseAuthAndRoleSyncParams {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  isAuthReady: boolean;
  setIsAuthReady: React.Dispatch<React.SetStateAction<boolean>>;
  bootHasPendingCallbackRef: React.MutableRefObject<boolean | null>;
  loginReturnTabRef: React.MutableRefObject<ActiveTab>;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLoginInitialMode: React.Dispatch<React.SetStateAction<"signin" | "signup" | "reset" | "update-password">>;
  setActiveSession: (session: MCQSession | null) => void;
  setIsFullExamOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsCustomTestOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsExamAnalyzerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLiveBattleOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAITutorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsPremiumModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNotifications: React.Dispatch<React.SetStateAction<AppNotification[]>>;
  setDirectPopupShownIds: React.Dispatch<React.SetStateAction<string[]>>;
  updateProgress: (fn: (prev: Record<string, QuestionProgress>) => Record<string, QuestionProgress>) => void;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
  maybeShowPostLoginPlayStorePrompt: (profile: UserProfile) => void;
}

export function useAuthAndRoleSync(params: UseAuthAndRoleSyncParams) {
  const {
    activeTab,
    setActiveTab,
    userProfile,
    setUserProfile,
    setIsAuthReady,
    setIsLoginOpen,
    setLoginInitialMode,
    setActiveSession,
    setIsFullExamOpen,
    setIsCustomTestOpen,
    setIsExamAnalyzerOpen,
    setIsLiveBattleOpen,
    setIsAITutorOpen,
    setIsPremiumModalOpen,
    setNotifications,
    setDirectPopupShownIds,
    updateProgress,
    addToast,
  } = params;

  const [isAuthenticated, setIsAuthenticated] = React.useState<boolean>(() => isProfileAuthenticated(userProfile));
  // Audit P1-5: the Admin panel must not open on the basis of the locally
  // stored profile alone (localStorage is forgeable). serverVerifiedAdmin
  // becomes true only after a LIVE Supabase session whose uid matches the
  // profile AND whose server-side profile/metadata confirms a staff role.
  const verifiedAdminSessionRef = React.useRef<{ userId: string; verifiedAt: number } | null>(null);
  const [serverVerifiedAdmin, setServerVerifiedAdmin] = React.useState<boolean>(false);
  const [adminVerifyTimedOut, setAdminVerifyTimedOut] = React.useState<boolean>(false);
  React.useEffect(() => {
    let cancelled = false;
    const profileClaimsAdmin = Boolean(userProfile && isUserAdmin(userProfile));
    if (!profileClaimsAdmin || !userProfile?.id) {
      setServerVerifiedAdmin(false);
      setAdminVerifyTimedOut(false);
      return;
    }
    warmAdminChunks();
    (async () => {
      try {
        const { supabase, isSupabaseConfigured } = await import('../../lib/supabase');
        if (!isSupabaseConfigured()) {
          if (!cancelled) setServerVerifiedAdmin(false);
          return;
        }
        // Fast path: if the live local Supabase session already matches this uid
        // and carries a signed admin JWT claim, super-admin identity, or a
        // recently-verified remote profile, open the admin UI immediately while
        // still validating session integrity in the background.
        const { data: { session } } = await supabase.auth.getSession();
        const sessionUser: any = session?.user;
        if (sessionUser && sessionUser.id === userProfile.id) {
          const sessionMetaAdmin =
            sessionUser.app_metadata?.role === 'admin' || sessionUser.app_metadata?.role === 'super_admin';
          const sessionSuperAdmin =
            isSuperAdmin(sessionUser.email) || isSuperAdmin(sessionUser.id);
          const verifiedAdmin = verifiedAdminSessionRef.current;
          const recentlyVerifiedRemote =
            verifiedAdmin !== null &&
            verifiedAdmin.userId === sessionUser.id &&
            Date.now() - verifiedAdmin.verifiedAt < 60_000;

          if (sessionMetaAdmin || sessionSuperAdmin || recentlyVerifiedRemote) {
            if (!cancelled) {
              setAdminVerifyTimedOut(false);
              setServerVerifiedAdmin(true);
            }
            // Non-blocking background check to revoke UI if server session was invalidated
            void supabase.auth.getUser().then(({ data, error }) => {
              if (!cancelled && !error && (!data?.user || data.user.id !== userProfile.id)) {
                setServerVerifiedAdmin(false);
              }
            }).catch(() => {});
            return;
          }
        }

        // Parallel verification for staff roles stored only in profiles table:
        // bound total wait to 4s so slow networks never trap admins.
        const verifyWithServer = (async () => {
          const { fetchUserProfileFromSupabase } = await import('../../utils/supabaseSyncService');
          const prefetchedProfile = fetchUserProfileFromSupabase(userProfile.id).catch(() => null);
          const { data: { user } } = await supabase.auth.getUser();
          if (!user || user.id !== userProfile.id) return false;
          const remote: any = await (user.id === userProfile.id
            ? prefetchedProfile
            : fetchUserProfileFromSupabase(user.id).catch(() => null));
          const metaIsAdmin =
            user.app_metadata?.role === 'admin' || user.app_metadata?.role === 'super_admin';
          const isVerified = Boolean(
            (remote && isUserAdmin(remote)) ||
            metaIsAdmin ||
            isSuperAdmin(user.email) ||
            isSuperAdmin(user.id)
          );
          if (isVerified) {
            verifiedAdminSessionRef.current = { userId: user.id, verifiedAt: Date.now() };
          }
          return isVerified;
        })();
        const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 4000));
        const result = await Promise.race([verifyWithServer.then((v) => (v ? 'ok' as const : 'no' as const)), timeout]);
        if (cancelled) return;
        if (result === 'timeout') {
          setAdminVerifyTimedOut(true);
          if (sessionUser && sessionUser.id === userProfile.id) {
            const localMetaAdmin =
              sessionUser.app_metadata?.role === 'admin' || sessionUser.app_metadata?.role === 'super_admin';
            if (localMetaAdmin || isSuperAdmin(sessionUser.email) || isSuperAdmin(sessionUser.id)) {
              setServerVerifiedAdmin(true);
            }
          }
          return;
        }
        setAdminVerifyTimedOut(false);
        setServerVerifiedAdmin(result === 'ok');
      } catch {
        if (!cancelled) setServerVerifiedAdmin(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [userProfile?.id, userProfile?.role, userProfile?.staffRole]);

  // 🛡️ GUARANTEED SPLASH SCREEN SAFETY TIMEOUT:
  // Never allow boot splash to hang indefinitely.
  // If an authenticated local user session is already saved (without pending OAuth/payment return), unlock after a
  // 250ms minimum display; otherwise 1.2s max.
  React.useEffect(() => {
    const isLocalUserReady = Boolean(userProfile && isProfileAuthenticated(userProfile));
    const hasPendingCallback =
      typeof window !== 'undefined' &&
      (window.location.search.includes('order_id=') ||
        window.location.search.includes('subscription_id=') ||
        window.location.search.includes('code=') ||
        window.location.hash.includes('access_token='));
    const delay = isLocalUserReady && !hasPendingCallback ? 250 : 800;
    const safetyTimer = setTimeout(() => {
      setIsAuthReady(true);
    }, delay);

    return () => clearTimeout(safetyTimer);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [userProfile]);

  // Supabase Auth & Session Lifecycle Listener
  React.useEffect(() => {
    let unsub = () => {};
    import('../../lib/supabase').then(({ supabase, isSupabaseConfigured }) => {
      if (!isSupabaseConfigured()) {
        setIsAuthReady(true);
        return;
      }

      let lastProcessedSessionKey = '';
      const processSession = async (session: any, preserveLoginModal = false) => {
        setIsAuthReady(true);
        if (session?.user) {
          const u = session.user;
          const sessionKey = `${u.id}:${session.access_token ? session.access_token.slice(-16) : ''}`;
          if (sessionKey === lastProcessedSessionKey) {
            return;
          }
          lastProcessedSessionKey = sessionKey;

          const emailLower = (u.email || "").trim().toLowerCase();
          const [
            { isSuperAdmin, saveUserProfile: saveProfile, loadUserProfile: loadLocalProfile, KNOWN_STAFF_ROLES },
            { fetchUserProfileFromSupabase }
          ] = await Promise.all([
            import('../../utils/userProfileStorage'),
            import('../../utils/supabaseSyncService'),
          ]);

          // 1. Check if user is Super Admin or has JWT admin metadata
          const isSuper = isSuperAdmin(emailLower) || isSuperAdmin(u.id);
          const localCached = loadLocalProfile();
          const hasFastAdminRole = Boolean(
            isSuper ||
            u.app_metadata?.role === "admin" ||
            u.app_metadata?.role === "super_admin"
          );

          // Establish UI session immediately without blocking on remote profile fetch
          const localCachedStreak = localCached?.id === u.id ? (localCached?.streakDays ?? localCached?.streak ?? 0) : 0;
          const fastStreak = updateDailyAppStreak({
            userId: u.id,
            currentStreakDays: localCachedStreak,
            studyHistory: loadStudyHistoryFromStorage(),
          });
          const fastProfile: UserProfile = {
            id: u.id,
            name: (localCached?.id === u.id && localCached?.name && localCached.name !== "Guest Aspirant" ? localCached.name : "") || u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split("@")[0] || "Student",
            email: u.email || "",
            photoURL: (localCached?.id === u.id ? localCached?.photoURL : "") || u.user_metadata?.avatar_url || u.user_metadata?.picture || "",
            role: hasFastAdminRole ? "admin" : "student",
            status: "active",
            targetExam: localCached?.id === u.id ? localCached?.targetExam : undefined,
            streakDays: fastStreak,
            streak: fastStreak,
            totalScore: localCached?.id === u.id ? localCached?.totalScore : undefined,
            createdAt: u.created_at || new Date().toISOString(),
          };
          setUserProfile(fastProfile);
          setIsAuthenticated(true);
          saveProfile(fastProfile);
          setSentryUser(fastProfile.id);
          if (fastProfile.role === 'admin' || fastProfile.role === 'super_admin') {
            setPostHogAdminOptOut(true);
          } else {
            setPostHogAdminOptOut(false);
            identifyPostHogUser(fastProfile.id, { role: fastProfile.role });
          }
          if (!preserveLoginModal) {
            setIsLoginOpen(false);
          }

          const preferStudentView = safeGetSessionStorageItem("disha_admin_view_mode") === "student";
          // Never hijack an explicit deep link (e.g. /pyq-vault, /wrong):
          // auto-promotion to the admin tab only applies on the root/admin paths.
          const onRootOrAdminPath =
            typeof window === "undefined" ||
            window.location.pathname === "/" ||
            window.location.pathname === "/admin";
          if (hasFastAdminRole) {
            warmAdminChunks();
            if (!preferStudentView && onRootOrAdminPath) {
              setActiveTab("admin");
            }
          }

          // 2. Fetch remote profile from Supabase in background to merge persistent database role & fields
          let remoteProfile: any = null;
          try {
            remoteProfile = await fetchUserProfileFromSupabase(u.id);
          } catch (fetchErr) {
            console.warn("Could not fetch remote profile on session restore:", fetchErr);
          }

          if (remoteProfile && isUserAdmin(remoteProfile)) {
            verifiedAdminSessionRef.current = { userId: u.id, verifiedAt: Date.now() };
            warmAdminChunks();
          }

          const rawRemoteRole = String(remoteProfile?.staffRole || remoteProfile?.role || "");
          const resolvedRemoteRole: UserProfile["role"] = isSuper
            ? "super_admin"
            : KNOWN_STAFF_ROLES.includes(rawRemoteRole)
            ? (rawRemoteRole as UserProfile["role"])
            : hasFastAdminRole
            ? ((u.app_metadata?.role as UserProfile["role"]) || "admin")
            : "student";
          const hasAdminRole = Boolean(
            hasFastAdminRole || KNOWN_STAFF_ROLES.includes(resolvedRemoteRole)
          );

          const resolvedStreak = updateDailyAppStreak({
            userId: u.id,
            currentStreakDays: Math.max(
              typeof remoteProfile?.streakDays === "number" ? remoteProfile.streakDays : 0,
              typeof remoteProfile?.streak === "number" ? remoteProfile.streak : 0,
              fastStreak
            ),
            studyHistory: loadStudyHistoryFromStorage(),
          });
          const profile: UserProfile = {
            id: u.id,
            name: remoteProfile?.name || remoteProfile?.displayName || fastProfile.name,
            email: u.email || "",
            photoURL: remoteProfile?.photoURL || fastProfile.photoURL,
            role: resolvedRemoteRole,
            staffRole: remoteProfile?.staffRole ?? (KNOWN_STAFF_ROLES.includes(resolvedRemoteRole) ? (resolvedRemoteRole as UserProfile["staffRole"]) : undefined),
            staffStatus: remoteProfile?.staffStatus,
            staffPermissions: remoteProfile?.staffPermissions,
            assignedSubjects: remoteProfile?.assignedSubjects,
            status: remoteProfile?.status || "active",
            blocked: remoteProfile?.blocked,
            accountRestrictedUntil: remoteProfile?.accountRestrictedUntil ?? null,
            restrictionReason: remoteProfile?.restrictionReason ?? null,
            sessionRevokedAt: remoteProfile?.sessionRevokedAt ?? null,
            deletionStatus: remoteProfile?.deletionStatus,
            isPremium: remoteProfile?.isPremium,
            premiumPlan: remoteProfile?.premiumPlan,
            premiumUntil: remoteProfile?.premiumUntil,
            targetExam: remoteProfile?.targetExam || fastProfile.targetExam,
            streakDays: resolvedStreak,
            streak: resolvedStreak,
            totalScore: typeof remoteProfile?.totalScore === "number" ? remoteProfile.totalScore : fastProfile.totalScore,
            createdAt: remoteProfile?.createdAt || fastProfile.createdAt,
          };
          if (remoteProfile) {
            setUserProfile(profile);
            saveProfile(profile);
            if (hasAdminRole && !preferStudentView && onRootOrAdminPath) {
              setActiveTab("admin");
            }
          }

          // Immediate background sync to Supabase database & user directory on login
          try {
            const [{ syncUserProfileToSupabase }, { registerUserToDirectory }] = await Promise.all([
              import('../../utils/supabaseSyncService'),
              import('../../utils/userManagementStorage'),
            ]);
            syncUserProfileToSupabase(profile).catch(() => {});
            registerUserToDirectory(profile, { skipCloudWrite: true }).catch(() => {});
          } catch (syncErr) {
            console.warn("Immediate profile sync note:", syncErr);
          }

          // Migrate any legacy guest attempts/progress into this account.
          // Fire-and-forget: migration failure must never block login.
          // (Audit P0-3: this engine existed but was never called, and its
          // progress block deleted data without writing it anywhere.)
          try {
            const guestMigration = await migrateGuestDataToCloudOnAuth(u.id).catch(() => null);
            if (guestMigration && guestMigration.migratedProgress > 0) {
              // Pull the merged guest progress into the in-memory store.
              // In-memory (newer, current-session) entries win per question.
              updateProgress((prev) => ({ ...loadProgressFromStorage(), ...prev }));
            }
          } catch (guestMigErr) {
            console.warn("Guest data migration note:", guestMigErr);
          }

          // Restore and merge bookmarks + test attempts from Supabase PostgreSQL
          try {
            const [
              { fetchUserBookmarksFromSupabase, fetchUserAttemptsFromSupabase },
              { loadSmartTestHistory, saveSmartTestRecord },
            ] = await Promise.all([
              import('../../utils/supabaseSyncService'),
              import('../../utils/performanceStorage'),
            ]);

            const [bookmarkedIds, cloudAttempts] = await Promise.all([
              fetchUserBookmarksFromSupabase(u.id),
              fetchUserAttemptsFromSupabase(u.id),
            ]);

            if (bookmarkedIds.length > 0) {
              updateProgress((prev) => {
                const merged = { ...prev };
                bookmarkedIds.forEach((qId) => {
                  merged[qId] = {
                    ...(merged[qId] || {
                      status: "unattempted",
                      stage: 0,
                      nextReviewAt: "",
                      wrongCount: 0,
                      bookmarked: true,
                      lastAnsweredAt: null,
                    }),
                    bookmarked: true,
                  };
                });
                return merged;
              });
            }

            if (Array.isArray(cloudAttempts) && cloudAttempts.length > 0) {
              const existingIds = new Set(loadSmartTestHistory().map((t) => t.testId));
              cloudAttempts
                .slice()
                .reverse()
                .forEach((att: any) => {
                  if (!att?.id || existingIds.has(att.id)) return;
                  const totalQ = Number(att.total_questions || 0);
                  const score = Number(att.score || 0);
                  const acc = totalQ > 0 ? Math.max(0, Math.min(100, Math.round((score / totalQ) * 100))) : 0;
                  saveSmartTestRecord({
                    testId: att.id,
                    userId: u.id,
                    type: att.topic_id ? "topic" : "custom_smart",
                    subjectId: att.subject_id || undefined,
                    topicId: att.topic_id || undefined,
                    questionCount: totalQ,
                    totalQuestions: totalQ,
                    smartPriorityEnabled: false,
                    createdAt: att.created_at || new Date().toISOString(),
                    completedAt: att.created_at || new Date().toISOString(),
                    status: "completed",
                    score,
                    accuracy: acc,
                    averageTimeSeconds: totalQ > 0 && att.time_spent_seconds ? Math.round(Number(att.time_spent_seconds) / totalQ) : 0,
                    timeSpentSeconds: Number(att.time_spent_seconds || 0),
                  }, { skipCloud: true });
                });
            }
          } catch {}

          // If running in mobile browser and this was an OAuth redirect with established session:
          try {
            const wasOAuthRedirect =
              safeGetSessionStorageItem("disha_oauth_redirect_pending") === "true" ||
              (typeof window !== "undefined" && (
                window.location.hash.includes("access_token=") ||
                window.location.search.includes("code=") ||
                window.location.pathname.includes("auth-callback")
              ));

            if (!isNativePlatform() && isMobileBrowser() && session?.access_token && session?.refresh_token && safeGetSessionStorageItem("disha_oauth_redirect_pending") === "true") {
              safeRemoveSessionStorageItem("disha_oauth_redirect_pending");
              const deepLink = getAppDeepLinkFromSession(session.access_token, session.refresh_token);
              // Automatic handover to the installed Disha PYQ native app only when initiated by native app
              console.info("[App] Handing over session to native app via deep link:", deepLink.split("#")[0]);
              window.location.href = deepLink;
            }
          } catch {}
        } else {
          // Restore local cached profile if user was previously in guest/offline mode
          const currentProfile = loadUserProfile();
          if (currentProfile && isProfileAuthenticated(currentProfile)) {
            setUserProfile(currentProfile);
            setIsAuthenticated(true);
            setSentryUser(currentProfile.id);
            if (currentProfile.role === 'admin' || currentProfile.role === 'super_admin') {
              setPostHogAdminOptOut(true);
            } else {
              setPostHogAdminOptOut(false);
              identifyPostHogUser(currentProfile.id, { role: currentProfile.role });
            }
          } else {
            setUserProfile(currentProfile);
            setIsAuthenticated(false);
            clearSentryUser();
            resetPostHogUser();
          }
        }
      };

      // Native Capacitor Deep Link Listener & Cold-Start check
      let cleanupDeepLink = () => {};
      try {
        const cap = typeof window !== "undefined" ? (window as any)?.Capacitor : undefined;
        const canUseAppPlugin =
          Boolean(cap?.isNativePlatform?.()) &&
          (typeof cap?.isPluginAvailable !== "function" || Boolean(cap.isPluginAvailable("App")));
        if (canUseAppPlugin) {
          cleanupDeepLink = registerMobileDeepLinkListener((session) => {
            processSession(session).catch(() => {});
          });
          checkLaunchUrlForAuth((session) => {
            processSession(session).catch(() => {});
          });
        }
      } catch {}

      const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
      const hasOAuthCallbackParams = Boolean(
        currentUrl &&
        (currentUrl.includes('code=') ||
          currentUrl.includes('access_token=') ||
          currentUrl.includes('error_description='))
      );

      if (hasOAuthCallbackParams && currentUrl.includes('error_description=')) {
        const parsedErr = parseAuthTokensFromUrl(currentUrl);
        if (parsedErr.errorDescription) {
          addToast('error', 'Sign-In Failed', parsedErr.errorDescription);
          setIsLoginOpen(true);
        }
      }

      const sessionTimeout = new Promise<{ data: { session: null } }>((resolve) =>
        setTimeout(() => resolve({ data: { session: null } }), hasOAuthCallbackParams ? 8000 : 1200)
      );

      Promise.race([supabase.auth.getSession(), sessionTimeout])
        .then(async ({ data: { session } }: any) => {
          let resolvedSession = session;
          if (!resolvedSession && hasOAuthCallbackParams && currentUrl) {
            try {
              const parsed = parseAuthTokensFromUrl(currentUrl);
              if (parsed.code) {
                const { data: exData, error: exErr } = await supabase.auth.exchangeCodeForSession(parsed.code);
                if (exErr) addToast('error', 'Sign-In Failed', exErr.message);
                else if (exData?.session) resolvedSession = exData.session;
              } else if (parsed.accessToken && parsed.refreshToken) {
                const { data: setData, error: setErr } = await supabase.auth.setSession({
                  access_token: parsed.accessToken,
                  refresh_token: parsed.refreshToken,
                });
                if (setErr) addToast('error', 'Sign-In Failed', setErr.message);
                else if (setData?.session) resolvedSession = setData.session;
              }
            } catch {}
          }
          await processSession(resolvedSession).catch(() => {});
          if (resolvedSession?.user && hasOAuthCallbackParams && typeof window !== 'undefined') {
            try {
              const cleanUrl = new URL(window.location.href);
              cleanUrl.searchParams.delete('code');
              cleanUrl.searchParams.delete('state');
              cleanUrl.searchParams.delete('error');
              cleanUrl.searchParams.delete('error_description');
              window.history.replaceState(
                window.history.state,
                document.title,
                cleanUrl.pathname + (cleanUrl.search ? cleanUrl.search : '')
              );
            } catch {}
          }
        })
        .catch(() => {
          setIsAuthReady(true);
        })
        .finally(() => {
          setIsAuthReady(true);
        });

      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY' && session?.user) {
          setLoginInitialMode('update-password');
          setIsLoginOpen(true);
          processSession(session, true).catch(() => {});
          return;
        }
        processSession(session).catch(() => {});
      });

      unsub = () => {
        try { cleanupDeepLink(); } catch {}
        subscription?.unsubscribe();
      };
    }).catch(() => {
      setIsAuthReady(true);
    });

    return () => {
      try {
        unsub();
      } catch {}
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [updateProgress]);


  // Real-time listener for user profile role updates (e.g., Super Admin promotes user)
  React.useEffect(() => {
    if (!isAuthenticated || !userProfile?.id) return;
    const currentUserId = userProfile.id;
    let channel: any = null;
    let isDisposed = false;
    let cleanupInner: (() => void) | null = null;
    let lastKnownRole = userProfile?.role;
    let promotionToastShown = lastKnownRole === "admin";
    let forcedLogoutTriggered = false;

    import('../../lib/supabase').then(({ supabase, isSupabaseConfigured }) => {
      if (isDisposed || !isSupabaseConfigured() || !supabase) return;

      const refreshCurrentProfile = async () => {
        try {
          const { fetchUserProfileFromSupabase } = await import('../../utils/supabaseSyncService');
          const [remote, sessionRes] = await Promise.all([
            fetchUserProfileFromSupabase(currentUserId),
            supabase.auth.getSession().catch(() => ({ data: { session: null } })),
          ]);
          if (isDisposed) return;
          if (!remote) {
            // Distinguish "profile deleted by admin" from a transient fetch failure:
            // fetchUserProfileFromSupabase returns null in both cases, so probe the row
            // directly — only a confirmed missing row (no error) forces logout.
            try {
              const { data: probe, error: probeError } = await supabase
                .from("profiles")
                .select("id")
                .eq("id", currentUserId)
                .maybeSingle();
              if (isDisposed || probeError || probe) return;
            } catch {
              return;
            }
            if (!forcedLogoutTriggered) {
              forcedLogoutTriggered = true;
              showAppToast("Your account was deleted by an administrator.", "error");
              handleLogout();
            }
            return;
          }

          const activeSessionObj = sessionRes?.data?.session || null;
          const sessionIssuedMs = getSupabaseSessionIssuedAtMs(activeSessionObj);
          if (!forcedLogoutTriggered && isSessionRevoked(remote.sessionRevokedAt, sessionIssuedMs)) {
            forcedLogoutTriggered = true;
            showAppToast("Your session was revoked by an administrator. Please sign in again.", "error");
            handleLogout();
            return;
          }

          const { isSuperAdmin, saveUserProfile: saveProfile, KNOWN_STAFF_ROLES } = await import('../../utils/userProfileStorage');
          const isSuper = isSuperAdmin(remote.email) || isSuperAdmin(remote.id);
          const remoteStaffRole = String(remote.staffRole || remote.role || "");
          const authoritativeRole: UserProfile["role"] = isSuper
            ? "super_admin"
            : KNOWN_STAFF_ROLES.includes(remoteStaffRole)
            ? (remoteStaffRole as UserProfile["role"])
            : "student";

          const wasAdmin = KNOWN_STAFF_ROLES.includes(lastKnownRole || "");
          lastKnownRole = authoritativeRole;

          setUserProfile((prev) => {
            if (!prev) return null;
            const { changed, next } = mergeRemoteEnforcementIntoProfile(prev, remote, authoritativeRole);
            if (!changed) return prev;
            saveProfile(next);
            return next;
          });

          if (KNOWN_STAFF_ROLES.includes(authoritativeRole) && !wasAdmin && !promotionToastShown) {
            promotionToastShown = true;
            try {
              showAdminToast("Congratulations! You have been granted Admin privileges. Admin Panel is now active.", "success");
            } catch {}
          }
        } catch (e) {
          console.warn("[ProfileSync] Auto-refresh check note:", e);
        }
      };

      // 1. Zero-Realtime design for normal students (Supabase Free 200-socket cap).
      // Only admins keep a live profiles Realtime channel; students sync on boot + 5m focus/resume.
      if (lastKnownRole === "admin") {
        try {
          channel = supabase
            .channel(`user-profile-sync-${currentUserId}`)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'profiles',
                filter: `id=eq.${currentUserId}`,
              },
              () => {
                refreshCurrentProfile();
              }
            )
            .on(
              'postgres_changes',
              {
                event: 'DELETE',
                schema: 'public',
                table: 'profiles',
              },
              (payload) => {
                const deletedId = (payload?.old as any)?.id;
                if (deletedId && deletedId !== currentUserId) return;
                refreshCurrentProfile();
              }
            )
            .subscribe();
        } catch (subErr) {
          console.warn("[Supabase Realtime] Profile subscription error:", subErr);
        }
      }

      // 2. Also refresh on window focus / app return (visible only, 5m cooldown to avoid focus storms)
      let lastProfileFocusCheckTs = 0;
      const handleAppFocus = () => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        const now = Date.now();
        if (now - lastProfileFocusCheckTs < 5 * 60_000) return;
        lastProfileFocusCheckTs = now;
        refreshCurrentProfile();
      };
      window.addEventListener("focus", handleAppFocus);
      document.addEventListener("visibilitychange", handleAppFocus);

      // 3. Initial check right now in case promotion or restriction happened just before
      refreshCurrentProfile();

      cleanupInner = () => {
        window.removeEventListener("focus", handleAppFocus);
        document.removeEventListener("visibilitychange", handleAppFocus);
        if (channel && supabase) {
          try { supabase.removeChannel(channel); } catch {}
        }
      };
    }).catch(() => {});

    return () => {
      isDisposed = true;
      if (cleanupInner) cleanupInner();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [isAuthenticated, userProfile?.id]);


  const isAdmin = userProfile ? isUserAdmin(userProfile) : false;
  const isUserBlocked = isAccountCurrentlyRestricted(userProfile);

  // Immediately close any open study/exam/AI/battle overlays if account becomes restricted
  React.useEffect(() => {
    if (!isUserBlocked) return;
    setActiveSession(null);
    setIsFullExamOpen(false);
    setIsCustomTestOpen(false);
    setIsExamAnalyzerOpen(false);
    setIsLiveBattleOpen(false);
    setIsAITutorOpen(false);
    setIsPremiumModalOpen(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [isUserBlocked]);

  // Track page views dynamically on activeTab navigation
  React.useEffect(() => {
    const path = activeTab === 'home' ? '/' : `/${activeTab}`;
    const title = `Disha PYQ — ${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`;
    trackPageView(path, title, { isUserAdmin: isAdmin, isLoggedIn: isAuthenticated }).catch(() => {});
    if (!isAdmin && isAuthenticated) {
      import('../../utils/userActivityTracker')
        .then(({ trackUserActivity }) => {
          const screenMap: Record<string, string> = {
            home: 'Home',
            topics: 'Subjects',
            pyq_vault: 'PYQ (Exam Wise)',
            test_series: 'Test Series',
            live_tests: 'Live Tests',
            profile: 'Profile',
            wrong: 'Wrong Questions',
            bookmarks: 'Bookmarks',
            news: 'News & Updates',
            analyzer: 'Exam Paper Analyzer',
          };
          trackUserActivity(screenMap[activeTab] || activeTab, 'Opened screen').catch(() => {});
        })
        .catch(() => {});
    }
  }, [activeTab, isAdmin, isAuthenticated]);

  // Sync profile to Supabase ONLY when meaningful profile fields change (not every new object reference)
  const lastProfileSyncSigRef = React.useRef<string>("");
  React.useEffect(() => {
    if (isAuthenticated && userProfile && userProfile.id && isProfileAuthenticated(userProfile)) {
      const sig = JSON.stringify({
        id: userProfile.id,
        name: userProfile.name,
        email: userProfile.email,
        phone: userProfile.phone,
        photoURL: userProfile.photoURL,
        targetExam: userProfile.targetExam,
        streakDays: userProfile.streakDays ?? userProfile.streak,
        isPremium: Boolean(userProfile.isPremium),
        premiumPlan: userProfile.premiumPlan,
        premiumUntil: userProfile.premiumUntil,
      });
      if (lastProfileSyncSigRef.current === sig) return;
      Promise.all([
        import('../../utils/supabaseSyncService'),
        import('../../utils/userManagementStorage'),
      ]).then(([{ syncUserProfileToSupabase }, { registerUserToDirectory }]) => {
        syncUserProfileToSupabase(userProfile)
          .then((ok) => {
            if (ok) {
              lastProfileSyncSigRef.current = sig;
            }
          })
          .catch(err => {
            console.warn("Background profile sync note:", err?.message || err);
          });
        registerUserToDirectory(userProfile, { skipCloudWrite: true }).catch(() => {});
      }).catch(() => {});
    }
  }, [userProfile, isAuthenticated]);


  const handleLogout = async () => {
    // Best-effort bounded flush so pending offline progress/attempts sync before signOut clears auth
    try {
      await Promise.race([
        (async () => {
          const { flushStudentWriteBuffer, hasPendingStudentWrites } = await import('../../utils/studentWriteBuffer');
          if (hasPendingStudentWrites()) {
            await flushStudentWriteBuffer({ trigger: 'explicit_sync', userProfile });
          }
          const { flushCompactProgressNow } = await import('../../services/sync/userProgressService');
          await flushCompactProgressNow();
          const { syncCoordinator } = await import('../../utils/syncCoordinator');
          await syncCoordinator.startSyncSession();
        })(),
        new Promise<void>((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {}
    try {
      const { supabase } = await import('../../lib/supabase');
      await supabase.auth.signOut();
    } catch {}
    const { clearUserProfile } = await import('../../utils/userProfileStorage');
    clearUserProfile();
    safeRemoveSessionStorageItem("disha_admin_view_mode");
    safeRemoveLocalStorageItem("disha_user_progress_v2");
    safeRemoveLocalStorageItem("disha2020_progress");
    safeRemoveLocalStorageItem("economic_survey_progress_v2");
    safeRemoveLocalStorageItem("economic_survey_study_history_v2");
    safeRemoveLocalStorageItem("disha2020_student_buffer_v1");
    safeRemoveLocalStorageItem("disha2020_student_outbox_v1");
    safeRemoveLocalStorageItem("disha2020_user_bookmarks_v1");
    safeRemoveLocalStorageItem("disha2020_student_reported_qids_v1");
    // BUG-06: Clear per-user test data to prevent leakage to next user on same device
    safeRemoveLocalStorageItem("remix_rajprep_live_submissions_v1");
    safeRemoveLocalStorageItem("remix_rajprep_pyq_attempts_v2");
    safeRemoveLocalStorageItem("economic_survey_test_history_v1");
    safeRemoveLocalStorageItem("economic_survey_smart_tests_v1");
    safeRemoveLocalStorageItem("economic_survey_question_perf_v1");
    safeRemoveLocalStorageItem("disha2020_smart_test_records_v1");
    updateProgress(() => ({}));
    clearNotificationsStorage();
    setNotifications([]);
    setDirectPopupShownIds([]);
    setUserProfile(null);
    setIsAuthenticated(false);
    clearSentryUser();
    resetPostHogUser();
    setActiveTab('home');
  };

  return {
    isAuthenticated,
    setIsAuthenticated,
    serverVerifiedAdmin,
    adminVerifyTimedOut,
    isAdmin,
    isUserBlocked,
    handleLogout,
  };
}
