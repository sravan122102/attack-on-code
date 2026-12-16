-- Reversible rollback script for 0003_platform_intelligence.sql
-- Only run intentionally when rolling back Attack on Code 3.1 schema extensions.

DROP INDEX IF EXISTS judge_receipts_expires_idx;
DROP INDEX IF EXISTS eval_jobs_created_idx;
DROP INDEX IF EXISTS submissions_lang_idx;
DROP INDEX IF EXISTS submissions_user_prob_verdict_idx;
DROP INDEX IF EXISTS users_last_active_idx;

DROP TABLE IF EXISTS evaluation_audit_logs;
DROP TABLE IF EXISTS active_game_sessions;
DROP TABLE IF EXISTS problem_versions;
DROP TABLE IF EXISTS contest_participants;
DROP TABLE IF EXISTS contest_scores;
DROP TABLE IF EXISTS contest_registrations;

ALTER TABLE custom_problems
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS quality_status,
  DROP COLUMN IF EXISTS quality_notes;

ALTER TABLE contests
  DROP COLUMN IF EXISTS description,
  DROP COLUMN IF EXISTS start_time,
  DROP COLUMN IF EXISTS end_time,
  DROP COLUMN IF EXISTS scoring_mode,
  DROP COLUMN IF EXISTS rating_enabled,
  DROP COLUMN IF EXISTS rating_finalized_at;
