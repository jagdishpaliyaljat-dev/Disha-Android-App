import React, { createContext, useContext, useState, useCallback, useRef, useEffect, ReactNode } from "react";
import { BookmarkReasonTag, ProgressStore, QuestionProgress } from '../types';
import { loadProgressFromStorage, saveProgressToStorage } from '../utils/storage';

interface ProgressContextType {
  progressStore: ProgressStore;
  updateProgress: (updater: (prev: ProgressStore) => ProgressStore) => void;
  toggleBookmark: (questionId: string, tag?: BookmarkReasonTag | null) => void;
}

const ProgressContext = createContext<ProgressContextType | undefined>(undefined);

export const ProgressProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [progressStore, setProgressStore] = useState<ProgressStore>(() => loadProgressFromStorage());
  const progressStoreRef = useRef<ProgressStore>(progressStore);
  progressStoreRef.current = progressStore;
  const pendingPersistStoreRef = useRef<ProgressStore | null>(null);
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPendingPersist = useCallback(() => {
    if (persistTimerRef.current !== null) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (pendingPersistStoreRef.current !== null) {
      const storeToWrite = pendingPersistStoreRef.current;
      pendingPersistStoreRef.current = null;
      saveProgressToStorage(storeToWrite);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flushPendingPersist();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", flushPendingPersist);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", flushPendingPersist);
      flushPendingPersist();
    };
  }, [flushPendingPersist]);

  const updateProgress = useCallback((updater: (prev: ProgressStore) => ProgressStore) => {
    setProgressStore(prev => {
      const next = updater(prev);
      pendingPersistStoreRef.current = next;
      if (persistTimerRef.current === null) {
        // Coalesce rapid answers (flushed immediately on visibilitychange hidden / pagehide / unmount)
        // so serializing large progressStore never stalls back-to-back quiz taps (F15).
        persistTimerRef.current = setTimeout(flushPendingPersist, 250);
      }
      return next;
    });
  }, [flushPendingPersist]);

  const toggleBookmark = useCallback((questionId: string, tag?: BookmarkReasonTag | null) => {
    const defaultProgress: QuestionProgress = {
      status: "unattempted",
      stage: 0,
      nextReviewAt: "",
      wrongCount: 0,
      bookmarked: false,
      lastAnsweredAt: null,
    };
    const prevSnapshot = progressStoreRef.current[questionId] || defaultProgress;
    const computedStatus = tag !== undefined ? true : !prevSnapshot.bookmarked;
    const computedTag = tag === null
      ? undefined
      : tag !== undefined
      ? tag
      : computedStatus
      ? prevSnapshot.bookmarkTag
      : undefined;

    updateProgress((prev) => {
      const existing = prev[questionId] || defaultProgress;
      return {
        ...prev,
        [questionId]: {
          ...existing,
          bookmarked: computedStatus,
          bookmarkTag: computedTag,
          updatedAt: new Date().toISOString(),
        },
      };
    });

    // Persist outside React state updater so StrictMode double-invocations never duplicate writes
    import("../utils/localDatabaseEngine").then(({ setLocalBookmark }) => {
      import("../lib/supabase").then(({ supabase, isSupabaseConfigured }) => {
        if (isSupabaseConfigured()) {
          supabase.auth.getUser().then(({ data: { user } }) => {
            const uid = user?.id || "guest";
            setLocalBookmark(questionId, computedStatus, uid, computedTag).catch(() => {});
            if (user?.id) {
              import("../utils/supabaseSyncService").then(({ toggleBookmarkInSupabase }) => {
                toggleBookmarkInSupabase(questionId, computedStatus, user.id).catch(() => {});
              }).catch(() => {});
            }
          }).catch(() => {
            setLocalBookmark(questionId, computedStatus, "guest", computedTag).catch(() => {});
          });
        } else {
          setLocalBookmark(questionId, computedStatus, "guest", computedTag).catch(() => {});
        }
      }).catch(() => {});
    }).catch(() => {});
  }, [updateProgress]);

  const contextValue = React.useMemo(
    () => ({ progressStore, updateProgress, toggleBookmark }),
    [progressStore, updateProgress, toggleBookmark]
  );

  return (
    <ProgressContext.Provider value={contextValue}>
      {children}
    </ProgressContext.Provider>
  );
};

export const useProgress = () => {
  const context = useContext(ProgressContext);
  if (context === undefined) {
    throw new Error('useProgress must be used within a ProgressProvider');
  }
  return context;
};
