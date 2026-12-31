import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { Subject, Chapter, Topic, SubTopic, Question } from "../../types";
import { embedStructuredTablesInText } from "../tableUtils";
import {
  openLocalDatabase,
  idbGet,
  idbPut,
  idbPutBatch,
  idbDelete,
  idbDeleteBatch,
  STORES,
} from "../localDatabaseEngine";
import {
  saveSubjectToSupabase,
  saveChapterToSupabase,
  saveTopicToSupabase,
  saveSubTopicToSupabase,
} from "./curriculumWrites";
import {
  CORE_QUESTION_SELECT,
  buildStructuredDbFields,
  getQuestionSelectCols,
  isMissingColumnError,
  isStructuredColumnsUnavailable,
  isUserDraftOrCustom,
  mapSupabaseQuestionRow,
  markStructuredColumnsUnavailable,
} from "./shared";

export async function upsertQuestionsToSupabase(
  questions: Question[],
  options?: { skipInitialLocalWrite?: boolean }
): Promise<{
  success: boolean;
  count: number;
  cloudSynced: boolean;
  message: string;
  cloudErrorCode?: string;
  cloudErrorMessage?: string;
  syncedIds?: string[];
  pendingCount?: number;
}> {
  if (!questions || questions.length === 0) {
    return { success: true, count: 0, cloudSynced: true, message: 'No questions to save', syncedIds: [], pendingCount: 0 };
  }

  // Deduplicate by ID (last wins) so PostgreSQL ON CONFLICT (id) DO UPDATE never receives duplicate IDs in one batch
  const dedupedById = new Map<string, Question>();
  for (const q of questions) {
    if (q && q.id) {
      dedupedById.set(q.id, q);
    }
  }
  const uniqueQuestions = Array.from(dedupedById.values());

  await openLocalDatabase();

  // Always save locally to IndexedDB immediately unless caller already persisted the pending batch
  if (!options?.skipInitialLocalWrite) {
    try {
      await idbPutBatch(STORES.MCQS, uniqueQuestions.map(q => ({ ...q, isUserAdded: true, syncStatus: q.syncStatus || 'pending' })));
    } catch (idbErr) {
      console.warn('[LocalDB] Failed to save questions locally:', idbErr);
    }
  }

  try {
    const { invalidateTopicCache } = await import("../questionBankCache");
    const affectedTopics = new Set<string>();
    for (const q of uniqueQuestions) {
      if (q.topicId) affectedTopics.add(q.topicId);
    }
    if (affectedTopics.size > 0) {
      await Promise.all(Array.from(affectedTopics).map((tid) => invalidateTopicCache(tid).catch(() => {})));
    }
  } catch {}

  const normalizeFkId = (val?: string | null): string | null => {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (!trimmed || trimmed === 'gen') return null;
    return trimmed;
  };

  const clampCorrectIndex = (val: unknown): number => {
    const n = typeof val === 'number' ? val : parseInt(String(val ?? '0'), 10);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(10, Math.trunc(n)));
  };

  const ensureParentsSyncedForChunk = async (chunk: Question[]) => {
    try {
      const { loadUserQuestionsStore, getCombinedSubjects, getCombinedChapters } = await import("../questionsStorage");
      const store = loadUserQuestionsStore();
      const allSubs = getCombinedSubjects(store);
      const allChaps = getCombinedChapters(store);
      const allTops = [...(store.customTopics || []), ...allChaps.flatMap(c => c.topics || [])];
      const allSubTops = [...(store.customSubTopics || []), ...allTops.flatMap(t => t.subTopics || [])];

      const subIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.subjectId)).filter((x): x is string => Boolean(x))));
      const chapIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.chapterId)).filter((x): x is string => Boolean(x))));
      const topIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.topicId)).filter((x): x is string => Boolean(x))));
      const subTopIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.subtopicId ?? (q as any).subtopic_id)).filter((x): x is string => Boolean(x))));

      await Promise.all(
        subIds.map(async (sId) => {
          const sub = allSubs.find(s => s.id === sId) || await idbGet<Subject>(STORES.SUBJECTS, sId);
          if (sub) await saveSubjectToSupabase(sub);
        })
      );
      await Promise.all(
        chapIds.map(async (cId) => {
          const chap = allChaps.find(c => c.id === cId) || await idbGet<Chapter>(STORES.CHAPTERS, cId);
          if (chap) await saveChapterToSupabase(chap);
        })
      );
      await Promise.all(
        topIds.map(async (tId) => {
          const top = allTops.find(t => t.id === tId) || await idbGet<Topic>(STORES.TOPICS, tId);
          if (top) await saveTopicToSupabase(top);
        })
      );
      await Promise.all(
        subTopIds.map(async (stId) => {
          const subTop = allSubTops.find(st => st.id === stId) || await idbGet<SubTopic>(STORES.SUBTOPICS, stId);
          if (subTop) await saveSubTopicToSupabase(subTop);
        })
      );
    } catch (parentSyncErr) {
      console.warn('[Supabase] Parent curriculum auto-sync notice:', parentSyncErr);
    }
  };

  let cloudSynced = false;
  let cloudErrorMsg = '';
  let cloudErrorCode = '';
  let uploadedCount = 0;
  const syncedIdSet = new Set<string>();
  const failedQuestions: Question[] = [];

  if (isSupabaseConfigured()) {
    const BATCH_SIZE = 200;
    const SUB_BATCH_SIZE = 50;
    const CONCURRENCY = 6;
    const RETRY_DELAYS_MS = [400, 1000, 2200];

    const isTransientSyncError = (err: any): boolean => {
      const msg = String(err?.message || err || '').toLowerCase();
      return /timed?\s*out|abort|network|failed to fetch|load failed|fetch|connection|502|503|504|429/.test(msg);
    };

    const isHardOrAuthError = (err: any): boolean => {
      const code = String(err?.code || err?.status || '');
      const msg = String(err?.message || err || '').toLowerCase();
      return (
        code === '42501' ||
        code === '23503' ||
        code === '23514' ||
        code === '23502' ||
        code === '22P02' ||
        code === '21000' ||
        /permission|violates row-level security|policy|jwt|foreign key constraint|check constraint/.test(msg)
      );
    };

    const buildRows = (chunk: Question[], includeExtended: boolean, includeStructured: boolean) =>
      chunk.map(q => {
        const safeText = includeStructured ? q.text : embedStructuredTablesInText(q, q.text);
        const base: Record<string, any> = {
          id: q.id,
          subject_id: normalizeFkId(q.subjectId),
          chapter_id: normalizeFkId(q.chapterId),
          topic_id: normalizeFkId(q.topicId),
          subtopic_id: normalizeFkId(q.subtopicId ?? (q as any).subtopic_id),
          question: safeText,
          options: Array.isArray(q.options) ? q.options : [],
          correct_answer: clampCorrectIndex(q.correctIndex),
          explanation: q.explanation || '',
          exam: q.exam && String(q.exam).trim() ? String(q.exam).trim() : null,
          year: q.year !== undefined && q.year !== null && String(q.year).trim() !== '' ? String(q.year).trim() : null,
          level: q.difficulty || 'medium',
          verified: true,
          updated_at: new Date().toISOString(),
        };
        const withStructured = includeStructured ? { ...base, ...buildStructuredDbFields(q) } : base;
        if (!includeExtended) return withStructured;
        return {
          ...withStructured,
          approval_status: q.approvalStatus || (q as any).approval_status || 'published',
          submitted_by: q.submittedBy || (q as any).submitted_by || null,
          submitted_at: q.submittedAt || (q as any).submitted_at || null,
          reviewed_by: q.reviewedBy || (q as any).reviewed_by || null,
          reviewed_at: q.reviewedAt || (q as any).reviewed_at || null,
          review_notes: q.reviewNotes || (q as any).review_notes || null,
          deleted_at: q.deleted_at || q.deletedAt || null,
        };
      });

    const upsertChunkOnce = async (chunk: Question[], useExtended: boolean) => {
      let useStructured = !isStructuredColumnsUnavailable();
      let { error } = await supabase.from('questions').upsert(buildRows(chunk, useExtended, useStructured), { onConflict: 'id' });
      if (error && isMissingColumnError(error)) {
        if (useStructured) {
          // Retry first with extended approval cols intact but structured cols embedded inline into question text
          useStructured = false;
          markStructuredColumnsUnavailable();
          console.warn('[Supabase] Structured columns missing; embedding match/table inline into question text on retry:', error.message);
          const structRetry = await supabase.from('questions').upsert(buildRows(chunk, useExtended, false), { onConflict: 'id' });
          error = structRetry.error;
        }
        if (error && isMissingColumnError(error) && useExtended) {
          useExtended = false;
          console.warn('[Supabase] Retrying questions upsert with core schema fields (and inline table fallback):', error.message);
          const retryRes = await supabase.from('questions').upsert(buildRows(chunk, false, false), { onConflict: 'id' });
          error = retryRes.error;
        }
      }
      // Auto-recover if parent subject/chapter/topic was only local and not yet on Supabase (FK 23503)
      if (error && (String((error as any).code || '') === '23503' || /foreign key constraint/i.test(error.message || ''))) {
        await ensureParentsSyncedForChunk(chunk);
        const fkRetryRes = await supabase.from('questions').upsert(buildRows(chunk, useExtended, useStructured), { onConflict: 'id' });
        error = fkRetryRes.error;
      }
      if (error) {
        throw error;
      }
    };

    const uploadChunkResilient = async (chunk: Question[]): Promise<void> => {
      let lastErr: any = null;
      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        try {
          await upsertChunkOnce(chunk, true);
          chunk.forEach((q) => q?.id && syncedIdSet.add(q.id));
          return;
        } catch (err: any) {
          lastErr = err;
          if (!isTransientSyncError(err) || isHardOrAuthError(err)) {
            throw err;
          }
          if (attempt < RETRY_DELAYS_MS.length) {
            await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
          }
        }
      }

      // Final adaptive fallback on weak internet: split into smaller sub-batches (50 rows each)
      if (chunk.length > SUB_BATCH_SIZE) {
        let subErr: any = null;
        for (let s = 0; s < chunk.length; s += SUB_BATCH_SIZE) {
          const sub = chunk.slice(s, s + SUB_BATCH_SIZE);
          try {
            await upsertChunkOnce(sub, true);
            sub.forEach((q) => q?.id && syncedIdSet.add(q.id));
          } catch (err: any) {
            subErr = err;
            failedQuestions.push(...sub);
            if (isHardOrAuthError(err)) {
              const rest = chunk.slice(s + SUB_BATCH_SIZE);
              if (rest.length > 0) failedQuestions.push(...rest);
              throw err;
            }
          }
        }
        if (subErr && !cloudErrorMsg) {
          cloudErrorMsg = subErr?.message || 'Cloud sync error';
          cloudErrorCode = String(subErr?.code || subErr?.status || '');
        }
        return;
      }

      throw lastErr;
    };

    // Build all chunks upfront; each chunk runs with bounded parallelism & partial-success tracking.
    const chunks: Question[][] = [];
    for (let i = 0; i < uniqueQuestions.length; i += BATCH_SIZE) {
      chunks.push(uniqueQuestions.slice(i, i + BATCH_SIZE));
    }

    let abortAll = false;
    for (let i = 0; i < chunks.length && !abortAll; i += CONCURRENCY) {
      const group = chunks.slice(i, i + CONCURRENCY);
      const groupResults = await Promise.allSettled(
        group.map(async (chunk) => {
          try {
            await uploadChunkResilient(chunk);
          } catch (err: any) {
            failedQuestions.push(...chunk);
            if (!cloudErrorMsg) {
              cloudErrorMsg = err?.message || 'Cloud sync error';
              cloudErrorCode = String(err?.code || err?.status || '');
            }
            console.warn('[Supabase] Chunk sync deferred (saved locally):', err);
            if (!abortAll && isHardOrAuthError(err)) {
              abortAll = true;
              // Mark remaining unattempted chunks as pending locally
              const nextGroupStart = i + CONCURRENCY;
              for (let r = nextGroupStart; r < chunks.length; r++) {
                failedQuestions.push(...chunks[r]);
              }
            }
          }
        })
      );
      void groupResults;
    }

    uploadedCount = syncedIdSet.size;
    cloudSynced = failedQuestions.length === 0 && uploadedCount === uniqueQuestions.length;
  } else {
    uploadedCount = uniqueQuestions.length;
  }

  // Update local IDB syncStatus accurately per question so already-synced chunks are never re-uploaded
  try {
    await idbPutBatch(
      STORES.MCQS,
      uniqueQuestions.map(q => {
        const isRowSynced = cloudSynced || syncedIdSet.has(q.id);
        return {
          ...q,
          isUserAdded: isRowSynced ? Boolean(q.isUserAdded) : true,
          syncStatus: isRowSynced ? 'synced' : 'pending',
        };
      })
    );
  } catch {}

  const syncedIds = Array.from(syncedIdSet);
  const pendingCount = failedQuestions.length;

  if (uploadedCount > 0) {
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
  }

  if (cloudSynced) {
    return {
      success: true,
      count: uploadedCount,
      cloudSynced: true,
      syncedIds,
      pendingCount: 0,
      message: `${uploadedCount} question(s) saved to Supabase!`
    };
  }

  // Offline / weak-network partial fallback: succeeded rows are synced, remaining rows stay safely pending in IndexedDB
  const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || cloudErrorMsg.toLowerCase().includes('jwt') || cloudErrorMsg.toLowerCase().includes('policy') || cloudErrorMsg.toLowerCase().includes('42501') || cloudErrorCode === '42501';
  return {
    success: true,
    count: uploadedCount > 0 ? uploadedCount : uniqueQuestions.length,
    cloudSynced: false,
    cloudErrorCode: cloudErrorCode || undefined,
    cloudErrorMessage: cloudErrorMsg || undefined,
    syncedIds,
    pendingCount,
    message: isAuthErr
      ? `${uniqueQuestions.length} question(s) saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
      : uploadedCount > 0
      ? `${uploadedCount} synced, ${pendingCount} saved locally (auto-retrying in background).`
      : (cloudErrorMsg
          ? `${uniqueQuestions.length} question(s) saved locally (cloud sync pending: ${cloudErrorMsg}).`
          : `${uniqueQuestions.length} question(s) saved locally! Will sync when connected.`)
  };
}

export async function deleteQuestionFromSupabase(questionId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Question>(STORES.MCQS, questionId);
  const isDraft = isUserDraftOrCustom(existing || { id: questionId });

  // Pure local drafts can be removed from active store immediately; server-backed MCQs await cloud confirmation first
  if (isDraft) {
    try {
      await idbDelete(STORES.MCQS, questionId);
      const { removeQuestionsFromCache } = await import("../questionBankCache");
      await removeQuestionsFromCache([questionId]);
    } catch {}
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('questions')
        .update({ deleted_at: nowIso, updated_at: nowIso })
        .eq('id', questionId);

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Failed to soft-delete question from cloud:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud deletion error';
    }
  }

  if (cloudSynced) {
    try {
      await idbDelete(STORES.MCQS, questionId);
      const { removeQuestionsFromCache } = await import("../questionBankCache");
      await removeQuestionsFromCache([questionId]);
    } catch {}
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return {
      success: true,
      cloudSynced: true,
      message: 'Question moved to Recycle Bin (Supabase & local cache)!',
    };
  }

  if (isDraft || !isSupabaseConfigured()) {
    try {
      await idbDelete(STORES.MCQS, questionId);
      const { removeQuestionsFromCache } = await import("../questionBankCache");
      await removeQuestionsFromCache([questionId]);
    } catch {}
    return {
      success: true,
      cloudSynced: false,
      message: 'Question moved to Recycle Bin locally! Sign in with Admin to sync deletion to cloud.',
    };
  }

  return {
    success: false,
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete question from Supabase',
  };
}

export const softDeleteQuestionInSupabase = deleteQuestionFromSupabase;

export async function deleteQuestionsBulkFromSupabase(questionIds: string[]): Promise<{ success: boolean; count: number; cloudSynced: boolean; message?: string }> {
  if (!questionIds || questionIds.length === 0) {
    return { success: true, count: 0, cloudSynced: true };
  }

  await openLocalDatabase();
  const nowIso = new Date().toISOString();

  // Check whether all targeted questions are local-only drafts
  const existingItems = await Promise.all(
    questionIds.map((id) => idbGet<Question>(STORES.MCQS, id).catch(() => null))
  );
  const allDrafts = questionIds.every((id, idx) =>
    isUserDraftOrCustom(existingItems[idx] || { id })
  );

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const BATCH_SIZE = 100;
      for (let i = 0; i < questionIds.length; i += BATCH_SIZE) {
        const chunk = questionIds.slice(i, i + BATCH_SIZE);
        const { error } = await supabase
          .from('questions')
          .update({ deleted_at: nowIso, updated_at: nowIso })
          .in('id', chunk);
        if (error) throw error;
      }
      cloudSynced = true;
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud bulk delete error';
    }
  }

  if (cloudSynced || !isSupabaseConfigured() || allDrafts) {
    try {
      await idbDeleteBatch(STORES.MCQS, questionIds);
      const { removeQuestionsFromCache } = await import("../questionBankCache");
      await removeQuestionsFromCache(questionIds);
    } catch {}

    if (cloudSynced) {
      import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    }

    return {
      success: true,
      count: questionIds.length,
      cloudSynced,
      message: cloudSynced
        ? `${questionIds.length} question(s) moved to Recycle Bin in Supabase!`
        : `${questionIds.length} question(s) soft-deleted locally!`,
    };
  }

  return {
    success: false,
    count: 0,
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to bulk delete questions from Supabase',
  };
}

export const softDeleteQuestionsBulkFromSupabase = deleteQuestionsBulkFromSupabase;

/**
 * Restores a soft-deleted question from the Supabase Recycle Bin
 */
export async function restoreQuestionFromSupabase(questionId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string; question?: Question }> {
  await openLocalDatabase();
  let cloudSynced = false;
  let cloudErrorMsg = '';
  let restoredQuestion: Question | undefined = undefined;

  if (isSupabaseConfigured()) {
    try {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('questions')
        .update({ deleted_at: null, updated_at: nowIso })
        .eq('id', questionId)
        .select()
        .single();

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Failed to restore question from cloud:', error);
      } else {
        cloudSynced = true;
        if (data) {
          restoredQuestion = mapSupabaseQuestionRow(data, { updatedAt: data.updated_at || data.created_at });
          await idbPut(STORES.MCQS, restoredQuestion);
        }
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud restore error';
    }
  }

  // Restore locally in IndexedDB only when cloud succeeded or Supabase is disabled
  const existing = await idbGet<Question>(STORES.MCQS, questionId);
  const canApplyLocal = cloudSynced || !isSupabaseConfigured();
  if (existing && canApplyLocal) {
    const clean: Question = {
      ...existing,
      deletedAt: undefined,
      deleted_at: undefined,
      isDeleted: false,
      is_deleted: false,
    };
    delete (clean as any).deletedAt;
    delete (clean as any).deleted_at;
    delete (clean as any).isDeleted;
    delete (clean as any).is_deleted;
    await idbPut(STORES.MCQS, clean);
    if (!restoredQuestion) restoredQuestion = clean;
  }

  if (cloudSynced) {
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    try {
      const { invalidateTopicCache } = await import("../questionBankCache");
      const { clearEmptyTopicCache } = await import("./curriculumCache");
      const tid = restoredQuestion?.topicId;
      if (tid) {
        clearEmptyTopicCache(tid);
        await invalidateTopicCache(tid).catch(() => {});
      }
    } catch {}
  }

  return {
    success: cloudSynced || (!isSupabaseConfigured() && Boolean(existing)),
    cloudSynced,
    message: cloudSynced
      ? 'Question restored from Recycle Bin in Supabase!'
      : (isSupabaseConfigured()
          ? (cloudErrorMsg || 'Failed to restore question in Supabase')
          : (existing ? 'Question restored locally!' : 'Failed to restore question')),
    question: restoredQuestion,
  };
}

export const restoreQuestionInSupabase = restoreQuestionFromSupabase;
export const restoreQuestion = restoreQuestionFromSupabase;

/**
 * Restores multiple soft-deleted questions from the Supabase Recycle Bin
 */
export async function restoreQuestionsBulkFromSupabase(questionIds: string[]): Promise<{ success: boolean; count: number; cloudSynced: boolean; message?: string }> {
  if (!questionIds || questionIds.length === 0) {
    return { success: true, count: 0, cloudSynced: true };
  }

  await openLocalDatabase();
  let cloudSynced = false;
  let cloudErrorMsg = '';
  const affectedTopicIds = new Set<string>();

  if (isSupabaseConfigured()) {
    try {
      const nowIso = new Date().toISOString();
      const BATCH_SIZE = 100;
      for (let i = 0; i < questionIds.length; i += BATCH_SIZE) {
        const chunk = questionIds.slice(i, i + BATCH_SIZE);
        const { data, error } = await supabase
          .from('questions')
          .update({ deleted_at: null, updated_at: nowIso })
          .in('id', chunk)
          .select();

        if (error) throw error;
        if (data && Array.isArray(data)) {
          for (const row of data) {
            if (row.topic_id) affectedTopicIds.add(String(row.topic_id));
            const restoredQ: Question = {
              id: row.id,
              text: row.question,
              options: Array.isArray(row.options) ? row.options : [],
              correctIndex: row.correct_answer ?? 0,
              explanation: row.explanation || '',
              subjectId: row.subject_id,
              chapterId: row.chapter_id,
              topicId: row.topic_id,
              ...(row.subtopic_id ? { subtopicId: row.subtopic_id } : {}),
              exam: row.exam,
              year: row.year,
              difficulty: row.level || 'medium',
              isUserAdded: false,
              updatedAt: row.updated_at || row.created_at,
            };
            await idbPut(STORES.MCQS, restoredQ);
          }
        }
      }
      cloudSynced = true;
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud bulk restore error';
    }
  }

  // Restore local IndexedDB records only when cloud succeeded or Supabase is disabled
  if (cloudSynced || !isSupabaseConfigured()) {
    for (const id of questionIds) {
      const existing = await idbGet<Question>(STORES.MCQS, id);
      if (existing) {
        if (existing.topicId) affectedTopicIds.add(String(existing.topicId));
        const clean: Question = {
          ...existing,
          deletedAt: undefined,
          deleted_at: undefined,
          isDeleted: false,
          is_deleted: false,
        };
        delete (clean as any).deletedAt;
        delete (clean as any).deleted_at;
        delete (clean as any).isDeleted;
        delete (clean as any).is_deleted;
        await idbPut(STORES.MCQS, clean);
      }
    }
  }

  if (cloudSynced) {
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    try {
      const { invalidateTopicCache } = await import("../questionBankCache");
      const { clearEmptyTopicCache } = await import("./curriculumCache");
      for (const tid of affectedTopicIds) {
        clearEmptyTopicCache(tid);
        await invalidateTopicCache(tid).catch(() => {});
      }
    } catch {}
  }

  const bulkSuccess = cloudSynced || !isSupabaseConfigured();
  return {
    success: bulkSuccess,
    count: bulkSuccess ? questionIds.length : 0,
    cloudSynced,
    message: cloudSynced
      ? `${questionIds.length} question(s) restored from Supabase Recycle Bin!`
      : isSupabaseConfigured()
      ? (cloudErrorMsg ? `Cloud bulk restore failed: ${cloudErrorMsg}` : 'Cloud bulk restore failed.')
      : `${questionIds.length} question(s) restored locally!`,
  };
}

export const restoreQuestionsBulkInSupabase = restoreQuestionsBulkFromSupabase;

/**
 * Permanently deletes a single question from Supabase (hard deletion)
 */
export async function permanentDeleteQuestionFromSupabase(questionId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('questions').delete().eq('id', questionId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Failed to permanently delete question from cloud:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud permanent deletion error';
    }
  }

  const deletedOk = cloudSynced || !isSupabaseConfigured();
  if (deletedOk) {
    try {
      await idbDelete(STORES.MCQS, questionId);
      const { removeQuestionsFromCache } = await import("../questionBankCache");
      await removeQuestionsFromCache([questionId]);
    } catch {}
  }

  if (cloudSynced) {
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
  }

  return {
    success: deletedOk,
    cloudSynced,
    message: cloudSynced
      ? 'Question permanently deleted from Supabase & local storage!'
      : isSupabaseConfigured()
      ? (cloudErrorMsg ? `Cloud delete failed: ${cloudErrorMsg}` : 'Failed to permanently delete question from Supabase')
      : 'Question permanently deleted locally!',
  };
}

export const permanentDeleteQuestion = permanentDeleteQuestionFromSupabase;
export const permanentDeleteQuestionInSupabase = permanentDeleteQuestionFromSupabase;

/**
 * Permanently deletes multiple questions from Supabase in bulk (hard deletion)
 */
export async function permanentDeleteQuestionsBulkFromSupabase(questionIds: string[]): Promise<{ success: boolean; count: number; cloudSynced: boolean; message?: string }> {
  if (!questionIds || questionIds.length === 0) {
    return { success: true, count: 0, cloudSynced: true };
  }

  await openLocalDatabase();
  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const BATCH_SIZE = 100;
      for (let i = 0; i < questionIds.length; i += BATCH_SIZE) {
        const chunk = questionIds.slice(i, i + BATCH_SIZE);
        const { error } = await supabase.from('questions').delete().in('id', chunk);
        if (error) throw error;
      }
      cloudSynced = true;
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud bulk permanent delete error';
    }
  }

  const bulkDeletedOk = cloudSynced || !isSupabaseConfigured();
  if (bulkDeletedOk) {
    try {
      await idbDeleteBatch(STORES.MCQS, questionIds);
      const { removeQuestionsFromCache } = await import("../questionBankCache");
      await removeQuestionsFromCache(questionIds);
    } catch {}
  }

  if (cloudSynced) {
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
  }

  return {
    success: bulkDeletedOk,
    count: bulkDeletedOk ? questionIds.length : 0,
    cloudSynced,
    message: cloudSynced
      ? `${questionIds.length} question(s) permanently deleted from Supabase!`
      : isSupabaseConfigured()
      ? (cloudErrorMsg ? `Cloud bulk delete failed: ${cloudErrorMsg}` : 'Failed to permanently delete questions from Supabase')
      : `${questionIds.length} question(s) permanently deleted locally!`,
  };
}

export const permanentDeleteQuestionsBulkInSupabase = permanentDeleteQuestionsBulkFromSupabase;

/**
 * Fetches soft-deleted questions from the Supabase Recycle Bin
 */
export async function fetchRecycleBinQuestionsFromSupabase(): Promise<Question[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const run = (cols: string) =>
      supabase
        .from('questions')
        .select(`${cols}, deleted_at`)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(500);

    let { data, error } = await run(getQuestionSelectCols());
    if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
      markStructuredColumnsUnavailable();
      ({ data, error } = await run(CORE_QUESTION_SELECT));
    }

    if (error) {
      console.warn('[supabaseSyncService] fetchRecycleBinQuestionsFromSupabase error:', error);
      return [];
    }

    if (data && Array.isArray(data)) {
      return (data as any[]).map((q) =>
        mapSupabaseQuestionRow(q, {
          updatedAt: q.created_at,
          deletedAt: q.deleted_at,
          deleted_at: q.deleted_at,
          isDeleted: true,
          is_deleted: true,
        })
      );
    }
    return [];
  } catch (err) {
    console.warn('[supabaseSyncService] fetchRecycleBinQuestionsFromSupabase exception:', err);
    return [];
  }
}

export interface MoveQuestionsResult {
  success: boolean;
  movedCount: number;
  totalRequested: number;
  message: string;
}

export async function moveQuestionsInSupabase(
  questionIds: string[],
  targetChapterId: string,
  targetTopicId: string,
  targetSubjectId?: string,
  questionsMap?: Record<string, any>,
  targetSubtopicId?: string | null
): Promise<MoveQuestionsResult> {
  const uniqueIds = Array.from(new Set(questionIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      success: true,
      movedCount: 0,
      totalRequested: 0,
      message: "No questions selected to move.",
    };
  }

  const resolvedSubtopicId = targetSubtopicId ? String(targetSubtopicId).trim() || null : null;
  const affectedTopicIds = new Set<string>([targetTopicId]);

  try {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from("questions")
        .update({
          topic_id: targetTopicId,
          chapter_id: targetChapterId,
          subtopic_id: resolvedSubtopicId,
          ...(targetSubjectId ? { subject_id: targetSubjectId } : {}),
          updated_at: new Date().toISOString(),
        })
        .in("id", uniqueIds);

      if (error) {
        console.error("[Supabase] Failed to move questions:", error);
        return {
          success: false,
          movedCount: 0,
          totalRequested: uniqueIds.length,
          message: error.message || "Failed to move questions in Supabase",
        };
      }
    }

    // Update local database engine cache as well
    try {
      await openLocalDatabase();
      for (const id of uniqueIds) {
        const localQ = (await idbGet<Question>(STORES.MCQS, id)) || questionsMap?.[id];
        if (localQ) {
          if (localQ.topicId) affectedTopicIds.add(String(localQ.topicId));
          const updated: Question = {
            ...localQ,
            topicId: targetTopicId,
            chapterId: targetChapterId,
            ...(targetSubjectId ? { subjectId: targetSubjectId } : {}),
            updatedAt: new Date().toISOString(),
          };
          if (resolvedSubtopicId) {
            updated.subtopicId = resolvedSubtopicId;
          } else {
            delete updated.subtopicId;
          }
          await idbPut(STORES.MCQS, updated);
        }
      }
      const { invalidateTopicCache } = await import("../questionBankCache");
      const { clearEmptyTopicCache } = await import("./curriculumCache");
      for (const tid of affectedTopicIds) {
        clearEmptyTopicCache(tid);
        await invalidateTopicCache(tid).catch(() => {});
      }
    } catch (localErr) {
      console.warn("[Supabase] Local cache update error after move:", localErr);
    }

    if (isSupabaseConfigured()) {
      import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    }

    return {
      success: true,
      movedCount: uniqueIds.length,
      totalRequested: uniqueIds.length,
      message: `Successfully moved ${uniqueIds.length} question(s).`,
    };
  } catch (err: any) {
    console.error("[Supabase] Unexpected error moving questions:", err);
    return {
      success: false,
      movedCount: 0,
      totalRequested: uniqueIds.length,
      message: err.message || "Unexpected error moving questions",
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ATTEMPTS, BOOKMARKS & USER PROGRESS SYNC
// ─────────────────────────────────────────────────────────────────────────────

