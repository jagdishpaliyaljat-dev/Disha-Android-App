import React, { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { UserQuestionsStore } from '../types';
import { loadUserQuestionsStore, saveUserQuestionsStore } from '../utils/questionsStorage';

interface QuestionsContextType {
  questionsStore: UserQuestionsStore;
  setQuestionsStore: React.Dispatch<React.SetStateAction<UserQuestionsStore>>;
  updateStore: (updater: (prev: UserQuestionsStore) => UserQuestionsStore) => void;
}

const QuestionsContext = createContext<QuestionsContextType | undefined>(undefined);

export const QuestionsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [questionsStore, setQuestionsStore] = useState<UserQuestionsStore>(() =>
    loadUserQuestionsStore({ skipBackgroundHydration: true })
  );

  const storeRef = React.useRef<UserQuestionsStore>(questionsStore);
  storeRef.current = questionsStore;

  React.useEffect(() => {
    let lastEventStore: UserQuestionsStore | null = null;
    const handleStoreUpdate = (event: Event) => {
      const customEvent = event as CustomEvent<UserQuestionsStore>;
      const detail = customEvent.detail as any;
      const nextStore =
        detail &&
        typeof detail === "object" &&
        !("sourceTabId" in detail) &&
        (Array.isArray(detail.cloudCacheQuestions) ||
          Array.isArray(detail.customSubjects) ||
          Array.isArray(detail.customChapters) ||
          Array.isArray(detail.customQuestions))
          ? detail
          : loadUserQuestionsStore({ skipBackgroundHydration: true });
      if (nextStore === lastEventStore || nextStore === storeRef.current) {
        return;
      }
      lastEventStore = nextStore;
      storeRef.current = nextStore;
      React.startTransition(() => {
        setQuestionsStore((prev) => (prev === nextStore ? prev : nextStore));
      });
    };

    window.addEventListener("disha2020_store_updated", handleStoreUpdate);
    window.addEventListener("quizpro_store_updated", handleStoreUpdate);

    // Defer heavy IndexedDB / R2 hydration until after first paint so startup
    // UI stays responsive on low-RAM Android devices.
    let cancelled = false;
    let idleHandle: number | null = null;
    let timerHandle: ReturnType<typeof setTimeout> | null = null;
    const kickHydration = () => {
      if (cancelled) return;
      loadUserQuestionsStore({ skipBackgroundHydration: false });
    };
    type IdleWindow = Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const idleWin = window as IdleWindow;
    if (typeof idleWin.requestIdleCallback === "function") {
      idleHandle = idleWin.requestIdleCallback(kickHydration, { timeout: 600 });
    } else {
      timerHandle = setTimeout(kickHydration, 80);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== null && typeof idleWin.cancelIdleCallback === "function") {
        idleWin.cancelIdleCallback(idleHandle);
      }
      if (timerHandle !== null) {
        clearTimeout(timerHandle);
      }
      window.removeEventListener("disha2020_store_updated", handleStoreUpdate);
      window.removeEventListener("quizpro_store_updated", handleStoreUpdate);
    };
  }, []);

  const updateStore = useCallback((updater: (prev: UserQuestionsStore) => UserQuestionsStore) => {
    const next = updater(storeRef.current);
    if (next === storeRef.current) return;
    storeRef.current = next;
    saveUserQuestionsStore(next);
    setQuestionsStore(next);
  }, []);

  const contextValue = React.useMemo(
    () => ({ questionsStore, setQuestionsStore, updateStore }),
    [questionsStore, setQuestionsStore, updateStore]
  );

  return (
    <QuestionsContext.Provider value={contextValue}>
      {children}
    </QuestionsContext.Provider>
  );
};

export const useQuestions = () => {
  const context = useContext(QuestionsContext);
  if (context === undefined) {
    throw new Error('useQuestions must be used within a QuestionsProvider');
  }
  return context;
};
