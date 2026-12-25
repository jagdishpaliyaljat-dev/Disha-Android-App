-- Soft-delete the 10 remaining unrecoverable Match-the-Following
-- (सूची-I / सूची-II) questions whose List-I/List-II bodies are completely
-- missing or incomplete in public.questions and cannot be recovered from
-- existing data or repo history.
--
-- Safe, idempotent, and fully reversible:
--   Restore anytime with:
--   UPDATE public.questions SET deleted_at = NULL, updated_at = now()
--   WHERE id IN (...);
--
-- Guarded with `match_table IS NULL AND deleted_at IS NULL` so already
-- repaired or deleted rows are untouched.

BEGIN;

UPDATE public.questions
SET deleted_at = now(),
    updated_at = now()
WHERE id IN (
  'usr-q-custom-topic-1796770263019-rt0fe-f1678135',
  'usr-q-custom-topic-1797659616792-esgck-1f3082ae',
  'usr-q-custom-topic-1797659616792-esgck-b64bdfba',
  'usr-q-custom-topic-1797660927840-f3ci7-9f983439',
  'usr-q-custom-topic-1797660927840-f3ci7-f071ee90',
  'usr-q-custom-topic-1797667279188-5rgcn-a25fd550',
  'usr-q-custom-topic-1797679954755-i6gl7-bd798025',
  'usr-q-custom-topic-1797688081881-hfdtp-5335c292',
  'usr-q-custom-topic-1797688107681-o6sr4-af7431ab',
  'usr-q-custom-topic-1797704193039-gwcwl-33be2ece'
)
AND match_table IS NULL
AND deleted_at IS NULL;

COMMIT;
