/**
 * Barrel re-export for Supabase sync services.
 * Implementation is split into focused DAG modules under `src/utils/supabaseSync/`.
 * All existing imports from `./supabaseSyncService` continue to work unchanged.
 */

export {
  CORE_QUESTION_SELECT,
  STRUCTURED_QUESTION_SELECT,
  isMissingColumnError,
  mapSupabaseQuestionRow,
  buildStructuredDbFields,
  type CurriculumSyncResult,
} from "./supabaseSync/shared";

export { clearEmptyTopicCache } from "./supabaseSync/curriculumCache";

export {
  fetchAllCurriculumRows,
  fetchAllServerQuestions,
  syncCurriculumMetadataOnly,
  fetchCurriculumMetadataFromCacheOrCloud,
  syncCurriculumAuthoritative,
  fetchFullAuthoritativeCurriculum,
} from "./supabaseSync/curriculumSync";

export {
  fetchSubjects,
  fetchChapters,
  fetchTopics,
  fetchSubTopicsFromSupabase,
  fetchQuestionsByTopic,
  fetchQuestionsBySubTopic,
  fetchQuestionsByChapter,
} from "./supabaseSync/curriculumReads";

export {
  saveSubjectToSupabase,
  deleteSubjectFromSupabase,
  saveChapterToSupabase,
  deleteChapterFromSupabase,
  saveTopicToSupabase,
  deleteTopicFromSupabase,
  saveSubTopicToSupabase,
  deleteSubTopicFromSupabase,
} from "./supabaseSync/curriculumWrites";

export {
  upsertQuestionsToSupabase,
  deleteQuestionFromSupabase,
  softDeleteQuestionInSupabase,
  deleteQuestionsBulkFromSupabase,
  softDeleteQuestionsBulkFromSupabase,
  restoreQuestionFromSupabase,
  restoreQuestionInSupabase,
  restoreQuestion,
  restoreQuestionsBulkFromSupabase,
  restoreQuestionsBulkInSupabase,
  permanentDeleteQuestionFromSupabase,
  permanentDeleteQuestion,
  permanentDeleteQuestionInSupabase,
  permanentDeleteQuestionsBulkFromSupabase,
  permanentDeleteQuestionsBulkInSupabase,
  fetchRecycleBinQuestionsFromSupabase,
  type MoveQuestionsResult,
  moveQuestionsInSupabase,
} from "./supabaseSync/questionWrites";

export {
  recordStudentAttempt,
  fetchUserAttemptsFromSupabase,
  fetchUserBookmarksFromSupabase,
  toggleBookmarkInSupabase,
  invalidateUserProfileCache,
  fetchUserProfileFromSupabase,
  syncUserProfileToSupabase,
  recordUserLastActive,
} from "./supabaseSync/studentSync";

export {
  fetchPYQQuestionsFromSupabase,
  fetchMockTestQuestions,
  fetchPaginatedQuestions,
  type CursorPaginationParams,
  type CursorPaginationResult,
  fetchQuestionsCursorPaginated,
  fetchExamQuestionsSanitized,
  type TestAttemptValidationParams,
  type ValidatedAttemptResult,
  validateAndSubmitTestAttempt,
  detectDuplicateMCQs,
} from "./supabaseSync/questionQueries";

export {
  getSupabaseTableCounts,
  checkSupabaseHealth,
  getPendingCloudSyncCount,
  executeSupabaseBulkSync,
} from "./supabaseSync/bulkAndHealth";
