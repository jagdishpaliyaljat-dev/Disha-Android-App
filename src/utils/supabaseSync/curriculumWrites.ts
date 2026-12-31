import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { Subject, Chapter, Topic, SubTopic, Question } from "../../types";
import {
  openLocalDatabase,
  idbGet,
  idbPut,
  idbPutBatch,
  idbDelete,
  STORES,
} from "../localDatabaseEngine";
import { isUserDraftOrCustom } from "./shared";

export async function saveSubjectToSupabase(subject: Subject): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const isDraft = isUserDraftOrCustom(subject);

  if (isDraft) {
    try {
      await idbPut(STORES.SUBJECTS, subject);
    } catch (idbErr: unknown) {
      console.warn('[LocalDB] Failed to save subject locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('subjects').upsert({
        id: subject.id,
        name: subject.name,
        hindi_name: subject.hindiName || subject.name,
        description: subject.description || '',
        icon: subject.icon || 'book',
        color: subject.color || '#8B1E3F',
        order_index: subject.order || 0,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud save subject warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.SUBJECTS, { ...subject, isUserAdded: false, syncStatus: 'synced' });
    } catch {}
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return { 
      success: true, 
      cloudSynced: true,
      message: `Subject '${subject.name || subject.hindiName}' saved to Supabase & local storage!` 
    };
  }

  if (isDraft) {
    const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || cloudErrorMsg.toLowerCase().includes('jwt') || cloudErrorMsg.toLowerCase().includes('policy') || cloudErrorMsg.toLowerCase().includes('42501');
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr 
        ? `Subject '${subject.name || subject.hindiName}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync with Supabase cloud.`
        : `Subject '${subject.name || subject.hindiName}' saved locally! Changes will sync to cloud when connected.`
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to save subject' 
  };
}

export async function deleteSubjectFromSupabase(subjectId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Subject>(STORES.SUBJECTS, subjectId);
  const isDraft = isUserDraftOrCustom(existing || { id: subjectId });

  if (isDraft) {
    try {
      await idbDelete(STORES.SUBJECTS, subjectId);
    } catch (idbErr: unknown) {
      console.warn('[LocalDB] Failed to delete subject locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('subjects').delete().eq('id', subjectId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud delete subject warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.SUBJECTS, subjectId);
    }
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return { 
      success: true, 
      cloudSynced: true,
      message: 'Subject deleted from Supabase & local storage!' 
    };
  }

  if (isDraft) {
    return { 
      success: true, 
      cloudSynced: false,
      message: 'Subject deleted locally! Sign in with Admin to sync deletion to cloud.' 
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete subject' 
  };
}

export async function saveChapterToSupabase(chapter: Chapter): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const isDraft = isUserDraftOrCustom(chapter);

  try {
    await idbPut(STORES.CHAPTERS, chapter);
  } catch (idbErr: unknown) {
    console.warn('[LocalDB] Failed to save chapter locally:', idbErr);
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      if (chapter.subjectId === 'sub_current_affairs') {
        const cachedCaSubject = await idbGet<Subject>(STORES.SUBJECTS, 'sub_current_affairs').catch(() => null);
        if ((cachedCaSubject as any)?.syncStatus !== 'synced') {
          const { CURRENT_AFFAIRS_SUBJECT } = await import("../questionsStorage");
          await supabase.from('subjects').upsert({
            id: CURRENT_AFFAIRS_SUBJECT.id,
            name: CURRENT_AFFAIRS_SUBJECT.name,
            hindi_name: CURRENT_AFFAIRS_SUBJECT.hindiName,
            description: CURRENT_AFFAIRS_SUBJECT.description || '',
            icon: CURRENT_AFFAIRS_SUBJECT.icon || 'newspaper',
            color: CURRENT_AFFAIRS_SUBJECT.color || '#D97706',
            order_index: CURRENT_AFFAIRS_SUBJECT.order || 99,
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' });
        }
      }
      const { error } = await supabase.from('chapters').upsert({
        id: chapter.id,
        subject_id: chapter.subjectId,
        name: chapter.title,
        hindi_name: chapter.hindiTitle || chapter.title,
        order_index: chapter.number || 0,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud save chapter warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.CHAPTERS, { ...chapter, isUserAdded: false, syncStatus: 'synced' });
    } catch {}
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return { 
      success: true, 
      cloudSynced: true,
      message: `Chapter '${chapter.title || chapter.hindiTitle}' saved to Supabase!` 
    };
  }

  if (isDraft) {
    const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || cloudErrorMsg.toLowerCase().includes('jwt') || cloudErrorMsg.toLowerCase().includes('policy') || cloudErrorMsg.toLowerCase().includes('42501');
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr
        ? `Chapter '${chapter.title || chapter.hindiTitle}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
        : `Chapter '${chapter.title || chapter.hindiTitle}' saved locally! Will sync when connected.`
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to save chapter' 
  };
}

export async function deleteChapterFromSupabase(chapterId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Chapter>(STORES.CHAPTERS, chapterId);
  const isDraft = isUserDraftOrCustom(existing || { id: chapterId });

  if (isDraft) {
    try {
      await idbDelete(STORES.CHAPTERS, chapterId);
    } catch (idbErr: unknown) {
      console.warn('[LocalDB] Failed to delete chapter locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('chapters').delete().eq('id', chapterId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud delete chapter warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.CHAPTERS, chapterId);
    }
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return { 
      success: true, 
      cloudSynced: true,
      message: 'Chapter deleted from Supabase & local storage!' 
    };
  }

  if (isDraft) {
    return { 
      success: true, 
      cloudSynced: false,
      message: 'Chapter deleted locally! Sign in with Admin to sync deletion to cloud.' 
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete chapter' 
  };
}

export async function saveTopicToSupabase(topic: Topic): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  let resolvedSubjectId = topic.subjectId;
  if (!resolvedSubjectId && topic.chapterId) {
    try {
      const localChap = await idbGet<Chapter>(STORES.CHAPTERS, topic.chapterId);
      if (localChap?.subjectId) {
        resolvedSubjectId = localChap.subjectId;
      }
    } catch {}
    if (!resolvedSubjectId) {
      try {
        const { loadUserQuestionsStore, getCombinedChapters } = await import("../questionsStorage");
        const store = loadUserQuestionsStore();
        const chaps = getCombinedChapters(store);
        const storeChap = chaps.find(c => c.id === topic.chapterId) || (store.customChapters || []).find(c => c.id === topic.chapterId);
        if (storeChap?.subjectId) {
          resolvedSubjectId = storeChap.subjectId;
        }
      } catch {}
    }
    if (!resolvedSubjectId && isSupabaseConfigured()) {
      try {
        const { data: dbChap } = await supabase
          .from('chapters')
          .select('subject_id')
          .eq('id', topic.chapterId)
          .maybeSingle();
        if (dbChap?.subject_id) {
          resolvedSubjectId = dbChap.subject_id;
        }
      } catch {}
    }
  }

  // Fallback: If still unresolved or invalid fallback like "economics" (not in Supabase), resolve from known subjects
  if (!resolvedSubjectId || resolvedSubjectId === "economics") {
    try {
      const { loadUserQuestionsStore, getCombinedSubjects } = await import("../questionsStorage");
      const store = loadUserQuestionsStore();
      const validSubjects = getCombinedSubjects(store);
      const matched = validSubjects.find(s => s.id !== "economics");
      if (matched?.id) {
        resolvedSubjectId = matched.id;
      }
    } catch {}
  }

  const enrichedTopic: Topic = {
    ...topic,
    subjectId: resolvedSubjectId || topic.subjectId || "",
    number: topic.number || 1,
    isUserAdded: true,
  };

  await openLocalDatabase();
  const isDraft = isUserDraftOrCustom(enrichedTopic);

  // Always save locally to IndexedDB immediately so local queries find it
  try {
    await idbPut(STORES.TOPICS, enrichedTopic);
  } catch (idbErr: unknown) {
    console.warn('[LocalDB] Failed to save topic locally:', idbErr);
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      if (!enrichedTopic.subjectId) {
        cloudErrorMsg = 'Parent subject could not be resolved for this topic.';
      } else {
        const { error } = await supabase.from('topics').upsert({
          id: enrichedTopic.id,
          chapter_id: enrichedTopic.chapterId,
          subject_id: enrichedTopic.subjectId,
          name: enrichedTopic.title,
          hindi_name: enrichedTopic.hindiTitle || enrichedTopic.title,
          order_index: enrichedTopic.number || 0,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' });

        if (error) {
          cloudErrorMsg = error.message;
          console.warn('[Supabase] Cloud save topic warning:', error);
        } else {
          cloudSynced = true;
        }
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.TOPICS, { ...enrichedTopic, isUserAdded: false, syncStatus: 'synced' });
    } catch {}
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return { 
      success: true, 
      cloudSynced: true,
      message: `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved to Supabase!` 
    };
  }

  // Cloud sync did not complete: record change in Pending Sync queue
  try {
    const { recordLocalChange } = await import("../syncStorage");
    recordLocalChange();
  } catch {}

  const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || 
                    cloudErrorMsg.toLowerCase().includes('jwt') || 
                    cloudErrorMsg.toLowerCase().includes('policy') || 
                    cloudErrorMsg.toLowerCase().includes('42501');

  if (isDraft || isAuthErr) {
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr
        ? `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
        : (cloudErrorMsg 
            ? `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved locally (pending cloud sync: ${cloudErrorMsg}).`
            : `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved locally! Will sync when connected.`)
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to save topic' 
  };
}

export async function deleteTopicFromSupabase(topicId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Topic>(STORES.TOPICS, topicId);
  const isDraft = isUserDraftOrCustom(existing || { id: topicId });

  if (isDraft) {
    try {
      await idbDelete(STORES.TOPICS, topicId);
    } catch (idbErr: unknown) {
      console.warn('[LocalDB] Failed to delete topic locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('topics').delete().eq('id', topicId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud delete topic warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.TOPICS, topicId);
    }
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return { 
      success: true, 
      cloudSynced: true,
      message: 'Topic deleted from Supabase & local storage!' 
    };
  }

  if (isDraft) {
    return { 
      success: true, 
      cloudSynced: false,
      message: 'Topic deleted locally! Sign in with Admin to sync deletion to cloud.' 
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete topic from Supabase' 
  };
}

export async function saveSubTopicToSupabase(subTopic: SubTopic): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  let resolvedChapterId = subTopic.chapterId;
  let resolvedSubjectId = subTopic.subjectId;

  if ((!resolvedChapterId || !resolvedSubjectId) && subTopic.topicId) {
    try {
      const localTop = await idbGet<Topic>(STORES.TOPICS, subTopic.topicId);
      if (localTop) {
        if (!resolvedChapterId && localTop.chapterId) resolvedChapterId = localTop.chapterId;
        if (!resolvedSubjectId && localTop.subjectId) resolvedSubjectId = localTop.subjectId;
      }
    } catch {}

    if (!resolvedChapterId || !resolvedSubjectId) {
      try {
        const { loadUserQuestionsStore, getCombinedChapters } = await import("../questionsStorage");
        const store = loadUserQuestionsStore();
        const chaps = getCombinedChapters(store);
        const allTops = [...(store.customTopics || []), ...chaps.flatMap(c => c.topics || [])];
        const storeTop = allTops.find(t => t.id === subTopic.topicId);
        if (storeTop) {
          if (!resolvedChapterId && storeTop.chapterId) resolvedChapterId = storeTop.chapterId;
          if (!resolvedSubjectId && storeTop.subjectId) resolvedSubjectId = storeTop.subjectId;
        }
        if (!resolvedSubjectId && resolvedChapterId) {
          const storeChap = chaps.find(c => c.id === resolvedChapterId);
          if (storeChap?.subjectId) resolvedSubjectId = storeChap.subjectId;
        }
      } catch {}
    }

    if ((!resolvedChapterId || !resolvedSubjectId) && isSupabaseConfigured()) {
      try {
        const { data: dbTop } = await supabase
          .from("topics")
          .select("chapter_id, subject_id")
          .eq("id", subTopic.topicId)
          .maybeSingle();
        if (dbTop) {
          if (!resolvedChapterId && dbTop.chapter_id) resolvedChapterId = dbTop.chapter_id;
          if (!resolvedSubjectId && dbTop.subject_id) resolvedSubjectId = dbTop.subject_id;
        }
      } catch {}
    }
  }

  const isDraft = isUserDraftOrCustom(subTopic);
  const enrichedSubTopic: SubTopic = {
    ...subTopic,
    chapterId: resolvedChapterId || subTopic.chapterId,
    subjectId: resolvedSubjectId || subTopic.subjectId || "",
    number: subTopic.number ?? 1,
    isUserAdded: subTopic.isUserAdded ?? isDraft,
    syncStatus: "pending",
  };

  await openLocalDatabase();

  try {
    await idbPut(STORES.SUBTOPICS, enrichedSubTopic);
  } catch (idbErr: unknown) {
    console.warn("[LocalDB] Failed to save sub-topic locally:", idbErr);
  }

  let cloudSynced = false;
  let cloudErrorMsg = "";
  if (isSupabaseConfigured()) {
    try {
      if (!enrichedSubTopic.subjectId) {
        cloudErrorMsg = "Parent subject could not be resolved for this sub-topic.";
      } else {
        const { error } = await supabase.from("subtopics").upsert({
          id: enrichedSubTopic.id,
          topic_id: enrichedSubTopic.topicId,
          chapter_id: enrichedSubTopic.chapterId,
          subject_id: enrichedSubTopic.subjectId,
          name: enrichedSubTopic.title,
          hindi_name: enrichedSubTopic.hindiTitle || enrichedSubTopic.title,
          order_index: enrichedSubTopic.number ?? 0,
          is_premium: enrichedSubTopic.isPremium === true,
          updated_at: new Date().toISOString(),
        }, { onConflict: "id" });

        if (error) {
          cloudErrorMsg = error.message;
          console.warn("[Supabase] Cloud save sub-topic warning:", error);
        } else {
          cloudSynced = true;
        }
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : "Network error";
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.SUBTOPICS, { ...enrichedSubTopic, isUserAdded: false, syncStatus: "synced" });
    } catch {}
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return {
      success: true,
      cloudSynced: true,
      message: `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved to Supabase!`,
    };
  }

  try {
    const { recordLocalChange } = await import("../syncStorage");
    recordLocalChange();
  } catch {}

  const isAuthErr =
    cloudErrorMsg.toLowerCase().includes("permission") ||
    cloudErrorMsg.toLowerCase().includes("jwt") ||
    cloudErrorMsg.toLowerCase().includes("policy") ||
    cloudErrorMsg.toLowerCase().includes("42501");

  if (isDraft || isAuthErr || !isSupabaseConfigured()) {
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr
        ? `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
        : (cloudErrorMsg
            ? `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved locally (pending cloud sync: ${cloudErrorMsg}).`
            : `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved locally! Will sync when connected.`),
    };
  }

  return {
    success: false,
    cloudSynced: false,
    message: cloudErrorMsg || "Failed to save sub-topic",
  };
}

export async function deleteSubTopicFromSupabase(subtopicId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<SubTopic>(STORES.SUBTOPICS, subtopicId);
  const isDraft = isUserDraftOrCustom(existing || { id: subtopicId });

  const detachLocalQuestions = async () => {
    try {
      const { getLocalMCQsBySubTopic } = await import("../localDatabaseEngine");
      const linkedMcqs = await getLocalMCQsBySubTopic(subtopicId);
      if (linkedMcqs.length > 0) {
        const detached = linkedMcqs.map((q) => {
          const copy: any = { ...q };
          delete copy.subtopicId;
          delete copy.subtopic_id;
          return copy as Question;
        });
        await idbPutBatch(STORES.MCQS, detached);
      }
    } catch {}
  };

  if (isDraft) {
    try {
      await idbDelete(STORES.SUBTOPICS, subtopicId);
      await detachLocalQuestions();
    } catch (idbErr: unknown) {
      console.warn("[LocalDB] Failed to delete sub-topic locally:", idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = "";
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("subtopics").delete().eq("id", subtopicId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn("[Supabase] Cloud delete sub-topic warning:", error);
      } else {
        cloudSynced = true;
      }
    } catch (err: unknown) {
      cloudErrorMsg = err instanceof Error ? err.message : "Network error";
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.SUBTOPICS, subtopicId);
      await detachLocalQuestions();
    }
    import("../r2CurriculumLoader").then(({ clearR2CurriculumCache }) => clearR2CurriculumCache()).catch(() => {});
    import("../r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
    return {
      success: true,
      cloudSynced: true,
      message: "Sub-topic deleted from Supabase & local storage!",
    };
  }

  if (isDraft) {
    return {
      success: true,
      cloudSynced: false,
      message: "Sub-topic deleted locally! Sign in with Admin to sync deletion to cloud.",
    };
  }

  return {
    success: false,
    cloudSynced: false,
    message: cloudErrorMsg || "Failed to delete sub-topic from Supabase",
  };
}

