import * as React from "react";
import { Chapter, Question, QuestionProgress, SubTopic, UserProfile, UserQuestionsStore } from "../../types";
import { isUserAdmin, loadUserProfile } from "../../utils/userProfileStorage";
import {
  addSubTopic,
  bulkDeleteQuestions,
  bulkMoveQuestions,
  deleteSubTopic,
  editSubTopic,
  getCombinedChapters,
  getCombinedChaptersMap,
  getCombinedQuestions,
  getCombinedQuestionsMap,
  getCombinedSubjects,
  saveUserQuestionsStore,
} from "../../utils/questionsStorage";
import { triggerAdminToast, triggerDatabaseSavedToast } from "../../utils/adminToast";

export interface UseCurriculumCloudSyncParams {
  userProfile: UserProfile | null;
  questionsStore: UserQuestionsStore;
  setQuestionsStore: React.Dispatch<React.SetStateAction<UserQuestionsStore>>;
  progressStore: Record<string, QuestionProgress>;
  isStudentDrawerOpen: boolean;
  setIsStudentDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
}

export function useCurriculumCloudSync(params: UseCurriculumCloudSyncParams) {
  const {
    questionsStore,
    setQuestionsStore,
    progressStore,
    isStudentDrawerOpen,
    setIsStudentDrawerOpen,
    addToast,
  } = params;

  // Background fetch of curriculum from Supabase on startup (non-destructive merge, single run)
  // Admins keep live Supabase sync. Students/guests load curriculum from local cache +
  // Cloudflare R2 (via questionsStorage hydration) — no full-bank Supabase pull on startup.
  React.useEffect(() => {
    let isSubscribed = true;
    let syncThrottleTimeout: any = null;

    if (!isUserAdmin(loadUserProfile())) {
      return () => {
        isSubscribed = false;
      };
    }

    const syncFromSupabase = async (force: boolean = false) => {
      try {
        const { fetchCurriculumMetadataFromCacheOrCloud } = await import('../../utils/supabaseSyncService');
        const { subjects: subs, chapters: chaps, topics: tops, subTopics: subTops } = await fetchCurriculumMetadataFromCacheOrCloud({ force });
        const mcqs: Question[] = [];
        if (!isSubscribed) return;
        if (subs && subs.length > 0) {
          setQuestionsStore((prev) => {
            const prevSubCount = new Map((prev.customSubjects || []).map((s) => [s.id, s.questionCount || 0]));
            const prevChapCount = new Map((prev.customChapters || []).map((c) => [c.id, c.questionCount || 0]));
            const prevTopCount = new Map((prev.customTopics || []).map((t) => [t.id, t.questionCount || 0]));
            const prevSubTopCount = new Map((prev.customSubTopics || []).map((st) => [st.id, st.questionCount || 0]));

            // 1. Non-destructive merge: preserve local user-added subjects not yet on server
            const existingUserSubs = (prev.customSubjects || []).filter(
              (s) => (s.isUserAdded || String(s.id).startsWith("subj-")) && !subs.some((sub) => sub.id === s.id)
            );
            const mergedSubs = [
              ...subs.map((s) => ({ ...s, questionCount: s.questionCount || prevSubCount.get(s.id) || 0 })),
              ...existingUserSubs,
            ];

            // 2. Non-destructive merge for chapters
            const existingUserChaps = (prev.customChapters || []).filter(
              (c) => (c.isUserAdded || String(c.id).startsWith("custom-ch-")) && !chaps.some((ch) => ch.id === c.id)
            );
            const mergedChaps = [
              ...(chaps && chaps.length > 0
                ? chaps.map((c) => ({ ...c, questionCount: c.questionCount || prevChapCount.get(c.id) || 0 }))
                : prev.customChapters || []),
              ...existingUserChaps,
            ];

            // 3. Non-destructive merge for topics
            const existingUserTops = (prev.customTopics || []).filter(
              (t) => (t.isUserAdded || String(t.id).startsWith("custom-topic-")) && !tops.some((top) => top.id === t.id)
            );
            const mergedTops = [
              ...(tops && tops.length > 0
                ? tops.map((t) => ({ ...t, questionCount: t.questionCount || prevTopCount.get(t.id) || 0 }))
                : prev.customTopics || []),
              ...existingUserTops,
            ];

            // 3b. Non-destructive merge for sub-topics (preserving deletedSubTopicIds & pending local drafts)
            const deletedSubTopSet = new Set(prev.deletedSubTopicIds || []);
            const serverSubTops = (subTops || [])
              .filter((st) => st && st.id && !deletedSubTopSet.has(st.id))
              .map((st) => ({ ...st, questionCount: st.questionCount || prevSubTopCount.get(st.id) || 0 }));
            const existingUserSubTops = (prev.customSubTopics || []).filter(
              (st) =>
                st &&
                st.id &&
                !deletedSubTopSet.has(st.id) &&
                (st.isUserAdded || st.syncStatus === "pending" || String(st.id).startsWith("subtopic-")) &&
                !serverSubTops.some((sst) => sst.id === st.id)
            );
            const mergedSubTops = [
              ...(serverSubTops.length > 0 ? serverSubTops : (prev.customSubTopics || []).filter((st) => st && !deletedSubTopSet.has(st.id))),
              ...existingUserSubTops,
            ];

            // 4. Server questions take authoritative place in cloudCacheQuestions, respecting local deletions
            const deletedSet = new Set(prev.deletedQuestionIds || []);
            const serverMcqsMap = new Map<string, Question>();
            const pendingCustomMap = new Map<string, Question>();
            (mcqs || []).forEach(q => {
              if (!q || !q.id || deletedSet.has(q.id)) return;
              if (q.isUserAdded || q.syncStatus === "pending") {
                pendingCustomMap.set(q.id, q);
              } else {
                serverMcqsMap.set(q.id, q);
              }
            });
            (prev.customQuestions || []).forEach(q => {
              if (q && q.id && !deletedSet.has(q.id) && !serverMcqsMap.has(q.id)) {
                pendingCustomMap.set(q.id, q);
              }
            });
            (prev.cloudCacheQuestions || []).forEach(q => {
              if (q && q.id && !deletedSet.has(q.id) && !serverMcqsMap.has(q.id)) {
                if (q.syncStatus === "pending" || q.isUserAdded) {
                  pendingCustomMap.set(q.id, { ...q, isUserAdded: true, syncStatus: q.syncStatus || "pending" });
                } else {
                  serverMcqsMap.set(q.id, q);
                }
              }
            });
            const mergedMcqs = Array.from(serverMcqsMap.values());
            const mergedCustomQs = Array.from(pendingCustomMap.values());

            // 5. Full-array O(N) hash signature comparison so edits/additions anywhere in the list are never missed
            const arrSig = (arr: any[], pick: (x: any) => string) => {
              let h = 2166136261;
              for (let i = 0; i < arr.length; i++) {
                const s = pick(arr[i]);
                for (let j = 0; j < s.length; j++) {
                  h ^= s.charCodeAt(j);
                  h = Math.imul(h, 16777619);
                }
                h ^= 124; // '|'
                h = Math.imul(h, 16777619);
              }
              return `${arr.length}:${h >>> 0}`;
            };
            const subsEqual =
              arrSig(mergedSubs, (s) => `${s.id}:${s.name}:${s.hindiName || ""}:${s.order}:${s.questionCount || 0}:${s.isPremium ? 1 : 0}`) ===
              arrSig(prev.customSubjects || [], (s) => `${s.id}:${s.name}:${s.hindiName || ""}:${s.order}:${s.questionCount || 0}:${s.isPremium ? 1 : 0}`);
            const chapsEqual =
              arrSig(mergedChaps, (c) => `${c.id}:${c.title}:${c.hindiTitle || ""}:${c.number}:${c.subjectId || ""}:${c.questionCount || 0}:${c.isPremium ? 1 : 0}`) ===
              arrSig(prev.customChapters || [], (c) => `${c.id}:${c.title}:${c.hindiTitle || ""}:${c.number}:${c.subjectId || ""}:${c.questionCount || 0}:${c.isPremium ? 1 : 0}`);
            const topsEqual =
              arrSig(mergedTops, (t) => `${t.id}:${t.title}:${t.hindiTitle || ""}:${t.number}:${t.chapterId || ""}:${t.subjectId || ""}:${t.questionCount || 0}:${t.isPremium ? 1 : 0}`) ===
              arrSig(prev.customTopics || [], (t) => `${t.id}:${t.title}:${t.hindiTitle || ""}:${t.number}:${t.chapterId || ""}:${t.subjectId || ""}:${t.questionCount || 0}:${t.isPremium ? 1 : 0}`);
            const subTopsEqual =
              arrSig(mergedSubTops, (st) => `${st.id}:${st.title}:${st.hindiTitle || ""}:${st.number || 0}:${st.topicId || ""}:${st.questionCount || 0}:${st.isPremium ? 1 : 0}`) ===
              arrSig(prev.customSubTopics || [], (st) => `${st.id}:${st.title}:${st.hindiTitle || ""}:${st.number || 0}:${st.topicId || ""}:${st.questionCount || 0}:${st.isPremium ? 1 : 0}`);
            const mcqsEqual =
              arrSig(mergedMcqs, (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`) ===
              arrSig(prev.cloudCacheQuestions || [], (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`);
            const customQsEqual =
              arrSig(mergedCustomQs, (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`) ===
              arrSig(prev.customQuestions || [], (q) => `${q.id}:${q.text?.slice(0, 24)}:${q.correctIndex}:${q.topicId || ""}:${q.subtopicId || ""}`);

            if (subsEqual && chapsEqual && topsEqual && subTopsEqual && mcqsEqual && customQsEqual) {
              return prev; // No state change -> prevents re-render cascade
            }

            const next = {
              ...prev,
              customSubjects: mergedSubs,
              customChapters: mergedChaps,
              customTopics: mergedTops,
              customSubTopics: mergedSubTops,
              customQuestions: mergedCustomQs,
              cloudCacheQuestions: mergedMcqs,
            };
            queueMicrotask(() => saveUserQuestionsStore(next));
            return next;
          });
        }
      } catch (syncErr) {
        console.warn("[App] Background Supabase sync notice:", syncErr);
      }
    };

    // Initial startup fetch (uses delta cursor + 6h cooldown instead of forcing a 25MB full dump)
    syncFromSupabase(false);

    // Guarded metadata-only event handler (NEVER triggers a full 15k-question download)
    let lastHandledSync = 0;
    const handleCurriculumSynced = () => {
      const now = Date.now();
      if (now - lastHandledSync < 30000) return; // 30s cooldown
      lastHandledSync = now;
      clearTimeout(syncThrottleTimeout);
      syncThrottleTimeout = setTimeout(() => {
        if (!isSubscribed) return;
        import('../../utils/supabaseSyncService')
          .then(({ syncCurriculumMetadataOnly }) => syncCurriculumMetadataOnly())
          .catch(() => {});
      }, 1500);
    };

    const handleTopicCacheUpdated = () => {
      if (!isSubscribed) return;
      void syncFromSupabase(false);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("disha2020_curriculum_synced", handleCurriculumSynced);
      window.addEventListener("disha2020_topic_cache_updated", handleTopicCacheUpdated);
    }

    // Static curriculum tables (subjects/chapters/topics) no longer hold open a
    // Realtime WebSocket channel per student (saves WAL CPU & Supabase Log Ingestion).
    // Curriculum updates sync via R2 manifest hash + foreground/cooldown refresh.
    return () => {
      isSubscribed = false;
      clearTimeout(syncThrottleTimeout);
      if (typeof window !== "undefined") {
        window.removeEventListener("disha2020_curriculum_synced", handleCurriculumSynced);
        window.removeEventListener("disha2020_topic_cache_updated", handleTopicCacheUpdated);
      }
    };
  }, [setQuestionsStore]);


  const combinedSubjects = React.useMemo(() => {
    try {
      return getCombinedSubjects(questionsStore);
    } catch (e) {
      console.error("[Curriculum] Failed to derive combinedSubjects:", e);
      return [];
    }
  }, [questionsStore]);

  const combinedChapters = React.useMemo(() => {
    try {
      return getCombinedChapters(questionsStore);
    } catch (e) {
      console.error("[Curriculum] Failed to derive combinedChapters:", e);
      return [];
    }
  }, [questionsStore]);


  const deferredQuestionsStore = React.useDeferredValue(questionsStore);
  const deferredCombinedChapters = React.useDeferredValue(combinedChapters);

  const combinedQuestions = React.useMemo(() => {
    try {
      return getCombinedQuestions(deferredCombinedChapters, deferredQuestionsStore);
    } catch (e) {
      console.error("[Curriculum] Failed to derive combinedQuestions:", e);
      return [];
    }
  }, [deferredCombinedChapters, deferredQuestionsStore]);


  const chaptersMap = React.useMemo(() => {
    try {
      return getCombinedChaptersMap(combinedChapters);
    } catch (e) {
      console.error("[Curriculum] Failed to derive chaptersMap:", e);
      return {} as Record<string, Chapter>;
    }
  }, [combinedChapters]);

  const questionsMap = React.useMemo(() => {
    try {
      return getCombinedQuestionsMap(combinedQuestions);
    } catch (e) {
      console.error("[Curriculum] Failed to derive questionsMap:", e);
      return {} as Record<string, Question>;
    }
  }, [combinedQuestions]);

  React.useEffect(() => {
    const openDrawer = () => setIsStudentDrawerOpen(true);
    window.addEventListener("disha_open_student_drawer", openDrawer);
    return () => window.removeEventListener("disha_open_student_drawer", openDrawer);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

  const drawerStats = React.useMemo(() => {
    if (!isStudentDrawerOpen) {
      return { attemptedCount: 0, correctCount: 0, accuracy: 0 };
    }
    let attempted = 0;
    let correct = 0;
    for (let i = 0; i < combinedQuestions.length; i++) {
      const q = combinedQuestions[i];
      if (!q?.id) continue;
      const p = progressStore?.[q.id];
      if (p && p.status !== "unattempted") {
        attempted++;
        if (p.status === "correct") correct++;
      }
    }
    return {
      attemptedCount: attempted,
      correctCount: correct,
      accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
    };
  }, [isStudentDrawerOpen, combinedQuestions, progressStore]);

  // Curriculum handlers are now managed by useCurriculumManager

  const handleAddSubTopic = React.useCallback(async (topicId: string, newSubTopic: SubTopic) => {
    const subTopicToSave: SubTopic = {
      ...newSubTopic,
      topicId: topicId || newSubTopic.topicId,
      isUserAdded: true,
    };
    addToast('info', 'Saving...', 'Saving sub-topic...');
    const { saveSubTopicToSupabase } = await import('../../utils/supabaseSyncService');
    const res = await saveSubTopicToSupabase(subTopicToSave);
    if (res.success) {
      setQuestionsStore((prev) => {
        const nextStore = addSubTopic(prev, subTopicToSave, topicId);
        saveUserQuestionsStore(nextStore);
        return nextStore;
      });
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', res.message);
        triggerDatabaseSavedToast({
          title: 'Sub-Topic Saved!',
          message: `Sub-Topic "${subTopicToSave.title || subTopicToSave.hindiTitle}" saved to Supabase and live!`,
          itemName: subTopicToSave.title,
        });
      } else {
        addToast('info', 'Saved Locally', res.message);
      }
    } else {
      addToast('error', 'Save Error', res.message);
      throw new Error(res.message);
    }
  }, [setQuestionsStore, addToast]);

  const handleEditSubTopic = React.useCallback(async (updatedSubTopic: SubTopic) => {
    const subTopicToSave: SubTopic = {
      ...updatedSubTopic,
      isUserAdded: true,
    };
    addToast('info', 'Saving...', 'Saving sub-topic...');
    const { saveSubTopicToSupabase } = await import('../../utils/supabaseSyncService');
    const res = await saveSubTopicToSupabase(subTopicToSave);
    if (res.success) {
      setQuestionsStore((prev) => {
        const nextStore = editSubTopic(prev, subTopicToSave);
        saveUserQuestionsStore(nextStore);
        return nextStore;
      });
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', res.message);
        triggerDatabaseSavedToast({
          title: 'Sub-Topic Updated!',
          message: `Sub-Topic "${subTopicToSave.title || subTopicToSave.hindiTitle}" updated in Supabase!`,
          itemName: subTopicToSave.title,
        });
      } else {
        addToast('info', 'Saved Locally', res.message);
      }
    } else {
      addToast('error', 'Save Error', res.message);
    }
  }, [setQuestionsStore, addToast]);

  const handleDeleteSubTopic = React.useCallback(async (subTopicId: string) => {
    addToast('info', 'Deleting...', 'Deleting sub-topic...');
    const { deleteSubTopicFromSupabase } = await import('../../utils/supabaseSyncService');
    const res = await deleteSubTopicFromSupabase(subTopicId);
    if (res.success) {
      setQuestionsStore((prev) => {
        const nextStore = deleteSubTopic(prev, subTopicId);
        saveUserQuestionsStore(nextStore);
        return nextStore;
      });
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', res.message);
        triggerAdminToast(
          'delete',
          'Sub-Topic Removed',
          'The sub-topic was removed and its MCQs remain safely in the parent Topic.'
        );
      } else {
        addToast('info', 'Deleted Locally', res.message);
      }
    } else {
      addToast('error', 'Delete Error', res.message);
    }
  }, [setQuestionsStore, addToast]);

  const handleImportQuestions = async (newQuestions: Question[], alreadyCommitted: boolean = false, cloudSynced?: boolean) => {
    const isConfirmedCloudSynced =
      alreadyCommitted &&
      cloudSynced !== false &&
      newQuestions.every((q) => q.syncStatus !== "pending");

    if (isConfirmedCloudSynced) {
      // Confirmed in Supabase: place in cloudCacheQuestions and remove from customQuestions
      setQuestionsStore((prev) => {
        const currentCache = prev.cloudCacheQuestions || [];
        const cacheMap = new Map<string, Question>();
        currentCache.forEach((q) => cacheMap.set(q.id, q));
        newQuestions.forEach((q) => cacheMap.set(q.id, { ...q, syncStatus: "synced" }));
        const dedupedCache = Array.from(cacheMap.values());

        const newIds = new Set(newQuestions.map((q) => q.id));
        const updatedCustom = (prev.customQuestions || []).filter((q) => !newIds.has(q.id));

        const nextStore = {
          ...prev,
          cloudCacheQuestions: dedupedCache,
          customQuestions: updatedCustom,
        };
        saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
        return nextStore;
      });
      addToast('success', 'Import Success', `${newQuestions.length} question(s) added and synced!`);
      triggerDatabaseSavedToast({
        type: "add",
        title: "Questions Live in Supabase!",
        message: `${newQuestions.length} new question(s) saved to Supabase and live in the app.`,
        count: newQuestions.length,
      });
      return;
    }

    if (alreadyCommitted) {
      // Committed locally FIRST (background cloud sync may be in flight): keep safely in customQuestions
      const pendingQuestions: Question[] = newQuestions.map((q) => ({
        ...q,
        isUserAdded: true,
        syncStatus: "pending",
      }));
      setQuestionsStore((prev) => {
        const customMap = new Map<string, Question>();
        (prev.customQuestions || []).forEach((q) => q?.id && customMap.set(q.id, q));
        pendingQuestions.forEach((q) => q?.id && customMap.set(q.id, q));
        const nextStore = {
          ...prev,
          customQuestions: Array.from(customMap.values()),
        };
        saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
        return nextStore;
      });
      addToast(
        'info',
        'Saved Locally (Syncing...)',
        `${newQuestions.length} question(s) saved locally. Cloud sync is running in the background.`
      );
      return;
    }

    const pendingDrafts: Question[] = newQuestions.map((q) => ({
      ...q,
      isUserAdded: true,
      syncStatus: "pending",
    }));
    setQuestionsStore((prev) => {
      const customMap = new Map<string, Question>();
      (prev.customQuestions || []).forEach((q) => q?.id && customMap.set(q.id, q));
      pendingDrafts.forEach((q) => q?.id && customMap.set(q.id, q));
      const nextStore = {
        ...prev,
        customQuestions: Array.from(customMap.values()),
      };
      saveUserQuestionsStore(nextStore, { changedQuestions: pendingDrafts });
      return nextStore;
    });

    import('../../utils/supabaseSyncService').then(async ({ upsertQuestionsToSupabase }) => {
      const commitRes = await upsertQuestionsToSupabase(pendingDrafts);
      const syncedIdSet = new Set<string>(
        commitRes.cloudSynced
          ? pendingDrafts.map((q) => q.id)
          : Array.isArray(commitRes.syncedIds)
          ? commitRes.syncedIds
          : []
      );
      if (syncedIdSet.size > 0) {
        setQuestionsStore((prev) => {
          const cacheMap = new Map<string, Question>();
          (prev.cloudCacheQuestions || []).forEach((q) => q?.id && cacheMap.set(q.id, q));
          pendingDrafts.forEach((q) => {
            if (q?.id && syncedIdSet.has(q.id)) {
              cacheMap.set(q.id, { ...q, syncStatus: "synced" });
            }
          });
          const nextStore = {
            ...prev,
            cloudCacheQuestions: Array.from(cacheMap.values()),
            customQuestions: (prev.customQuestions || []).filter((q) => !syncedIdSet.has(q.id)),
          };
          saveUserQuestionsStore(nextStore, { skipQuestionBankCacheMirror: true });
          return nextStore;
        });
      }
      if (commitRes.success && commitRes.cloudSynced) {
        addToast('success', 'Backend Sync Success', commitRes.message);
        triggerDatabaseSavedToast({
          type: "add",
          title: "Questions Live in Supabase!",
          message: `${newQuestions.length} new question(s) saved to Supabase and live in the app.`,
          count: newQuestions.length,
        });
      } else if (commitRes.success) {
        addToast('info', 'Saved Locally (Auto-Syncing...)', commitRes.message || 'Saved locally; background sync will retry automatically.');
      } else {
        addToast('error', 'Save Notice', commitRes.message || 'Failed to save questions');
      }
    }).catch((saveErr: any) => {
      addToast('error', 'Save Error', saveErr?.message || 'Error saving questions to cloud');
    });
  };

  const handleEditQuestion = async (updatedQuestion: Question) => {
    const { editQuestionInStore } = await import('../../utils/questionsStorage');
    const nextStore = editQuestionInStore(questionsStore, updatedQuestion);
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);
    const { upsertQuestionsToSupabase } = await import('../../utils/supabaseSyncService');
    const res = await upsertQuestionsToSupabase([updatedQuestion]);
    if (res.success) {
      if (res.cloudSynced) {
        addToast('success', 'Backend Sync Success', 'Question updated in Supabase!');
        triggerDatabaseSavedToast({
          type: "update",
          title: "Question Updated in Supabase!",
          message: "Question details have been updated live in Supabase.",
        });
      } else {
        addToast('info', 'Saved Locally', res.message);
      }
    } else {
      addToast('error', 'Save Error', res.message);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    const nextStore = bulkDeleteQuestions(questionsStore, [questionId]);
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);

    const { deleteQuestionFromSupabase } = await import('../../utils/supabaseSyncService');
    const res = await deleteQuestionFromSupabase(questionId);
    if (res.success) {
      if (res.cloudSynced) {
        addToast('success', 'Moved to Recycle Bin', 'Question moved to Recycle Bin (Supabase synced)!');
        triggerAdminToast(
          "delete",
          "Question Moved to Recycle Bin",
          "The question has been safely moved to Question Recycle Bin for recovery.",
        );
      } else {
        addToast('info', 'Moved to Recycle Bin Locally', res.message);
      }
    } else {
      addToast('error', 'Delete Error', res.message);
    }
  };

  const handleBulkDeleteQuestions = async (questionIds: string[]) => {
    if (!questionIds || questionIds.length === 0) return;

    const nextStore = bulkDeleteQuestions(questionsStore, questionIds);
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);

    const { deleteQuestionsBulkFromSupabase } = await import('../../utils/supabaseSyncService');
    const res = await deleteQuestionsBulkFromSupabase(questionIds);
    if (res.success) {
      if (res.cloudSynced) {
        addToast('success', 'Moved to Recycle Bin', `${questionIds.length} question(s) moved to Recycle Bin!`);
        triggerAdminToast(
          "delete",
          "Questions Moved to Recycle Bin",
          `${questionIds.length} question(s) moved to Recycle Bin. You can restore them anytime.`,
          { count: questionIds.length }
        );
      } else {
        addToast('info', 'Moved to Recycle Bin Locally', res.message || `${questionIds.length} question(s) moved to Recycle Bin.`);
      }
    } else {
      addToast('error', 'Delete Error', res.message || 'Failed to delete questions');
    }
  };

  const handleBulkMoveQuestions = async (
    questionIds: string[],
    targetChapterId: string,
    targetTopicId: string,
    targetSubTopicId?: string
  ) => {
    const targetChapter = combinedChapters.find(c => c.id === targetChapterId);
    const targetSubjectId = targetChapter?.subjectId;
    const normalizedSubTopicId = targetSubTopicId || null;

    // 1. Move questions in Supabase using authoritative update
    const { moveQuestionsInSupabase } = await import('../../utils/supabaseSyncService');
    const cloudRes = await moveQuestionsInSupabase(
      questionIds,
      targetChapterId,
      targetTopicId,
      targetSubjectId,
      questionsMap,
      normalizedSubTopicId
    );

    // 2. Synchronize store locally only after cloud execution
    const nextStore = bulkMoveQuestions(
      questionsStore,
      questionIds,
      targetChapterId,
      targetTopicId,
      questionsMap,
      targetSubjectId,
      normalizedSubTopicId
    );
    setQuestionsStore(nextStore);
    saveUserQuestionsStore(nextStore);

    if (cloudRes.success) {
      addToast(
        'success',
        'Supabase Move',
        `${cloudRes.movedCount} question(s) moved to "${targetChapter?.title || "selected chapter"}" successfully!`
      );
    } else {
      addToast('error', 'Move Error', cloudRes.message);
    }
  };


  return {
    combinedSubjects,
    combinedChapters,
    combinedQuestions,
    chaptersMap,
    questionsMap,
    drawerStats,
    handleAddSubTopic,
    handleEditSubTopic,
    handleDeleteSubTopic,
    handleImportQuestions,
    handleEditQuestion,
    handleDeleteQuestion,
    handleBulkDeleteQuestions,
    handleBulkMoveQuestions,
  };
}
