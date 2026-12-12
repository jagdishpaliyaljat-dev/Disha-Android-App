-- =====================================================================
-- DISHA: Permanent cleanup of 97 mis-mapped "Science 10th" questions
-- Date: 2026-12-12
-- Background:
--   These 97 questions carry subject_id = 'subj-1797061268394-128qq'
--   (Science 10th) but their topic_id points to topics of OTHER subjects:
--     * 85 rows -> topic 'salvage_custom-ch-1796526916525-q13jz_general'
--                  (Current Affairs > CURRENT Practice)
--     * 12 rows -> topic 'custom-topic-1796565071545-vos4b'
--                  (Rajasthan History > puratatvik srot)
--   Verified on 2026-12-12: these are the ONLY subject-mismatch orphan
--   questions in the whole database (2776 other questions are consistent).
--   A full JSON backup was exported before cleanup:
--     science-orphan-97-backup-2026-12-12.json (sha256 81d8f91795130a02...)
--   Dependents: bookmarks/tests referencing questions use ON DELETE
--   CASCADE / SET NULL (see supabase/schema.sql), so hard delete is safe.
--
-- HOW TO RUN: Supabase Dashboard -> SQL Editor -> paste whole file -> Run.
-- Expected: the safety SELECT returns 97; DELETE reports "DELETE 97";
-- the final SELECTs return science_orphans=0, science_total=81.
-- After running, re-publish students' snapshot: pnpm sync:r2
-- (or wait for the scheduled sync-r2 GitHub workflow).
-- =====================================================================

-- 1) Safety count (must be exactly 97 before proceeding)
SELECT count(*) AS safety_expected_97
FROM public.questions
WHERE subject_id = 'subj-1797061268394-128qq'
  AND topic_id IN (
        'salvage_custom-ch-1796526916525-q13jz_general',
        'custom-topic-1796565071545-vos4b'
      )
  AND deleted_at IS NULL;

-- 2) Permanent delete (run only if step 1 returned 97)
BEGIN;
DELETE FROM public.questions
WHERE subject_id = 'subj-1797061268394-128qq'
  AND topic_id IN (
        'salvage_custom-ch-1796526916525-q13jz_general',
        'custom-topic-1796565071545-vos4b'
      )
  AND deleted_at IS NULL;
COMMIT;

-- 3) Verify
SELECT
  (SELECT count(*) FROM public.questions
   WHERE subject_id = 'subj-1797061268394-128qq'
     AND topic_id IN ('salvage_custom-ch-1796526916525-q13jz_general',
                      'custom-topic-1796565071545-vos4b')
     AND deleted_at IS NULL) AS science_orphans_must_be_0,
  (SELECT count(*) FROM public.questions
   WHERE subject_id = 'subj-1797061268394-128qq'
     AND deleted_at IS NULL) AS science_total_must_be_81,
  (SELECT count(*) FROM public.questions
   WHERE deleted_at IS NULL) AS total_questions_must_be_2776;
