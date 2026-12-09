-- Optional one-time cleanup: purge legacy empty {correct:0, wrong:0, skipped:0} rows
-- created by the pre-fix cloud-restore loop (all dashboards already ignore them).
DELETE FROM public.attempts
WHERE COALESCE(score, 0) = 0
  AND answers ? 'correct'
  AND answers->>'correct' = '0'
  AND answers->>'wrong' = '0'
  AND answers->>'skipped' = '0'
  AND NOT EXISTS (
    SELECT 1
    FROM jsonb_object_keys(COALESCE(answers, '{}'::jsonb)) AS k
    WHERE k NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
  );
