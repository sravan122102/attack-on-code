-- Attack on Code 3.1: Platform Intelligence, Contest Integrity, Game Sessions & Editorial Versioning
-- Purely additive, idempotent migration preserving all existing accounts, problems, and submissions.

ALTER TABLE contests
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT 'Competitive DSA arena contest.',
  ADD COLUMN IF NOT EXISTS start_time TIMESTAMP,
  ADD COLUMN IF NOT EXISTS end_time TIMESTAMP,
  ADD COLUMN IF NOT EXISTS scoring_mode TEXT NOT NULL DEFAULT 'icpc_time',
  ADD COLUMN IF NOT EXISTS rating_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS rating_finalized_at TIMESTAMP;

CREATE TABLE IF NOT EXISTS contest_registrations (
  id SERIAL PRIMARY KEY,
  contest_id TEXT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  user_db_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registered_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS contest_reg_unique_idx ON contest_registrations (contest_id, user_db_id);
CREATE INDEX IF NOT EXISTS contest_reg_contest_idx ON contest_registrations (contest_id);

CREATE TABLE IF NOT EXISTS contest_scores (
  id SERIAL PRIMARY KEY,
  contest_id TEXT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  user_db_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem_id TEXT NOT NULL,
  best_score INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  wrong_attempts INTEGER NOT NULL DEFAULT 0,
  accepted BOOLEAN NOT NULL DEFAULT false,
  first_accepted_at TIMESTAMP,
  penalty_sec INTEGER NOT NULL DEFAULT 0,
  best_runtime_ms INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS contest_scores_unique_idx ON contest_scores (contest_id, user_db_id, problem_id);
CREATE INDEX IF NOT EXISTS contest_scores_contest_user_idx ON contest_scores (contest_id, user_db_id);

CREATE TABLE IF NOT EXISTS contest_participants (
  id SERIAL PRIMARY KEY,
  contest_id TEXT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  user_db_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_score INTEGER NOT NULL DEFAULT 0,
  solved_count INTEGER NOT NULL DEFAULT 0,
  penalty_sec INTEGER NOT NULL DEFAULT 0,
  rating_before INTEGER NOT NULL DEFAULT 1200,
  rating_after INTEGER NOT NULL DEFAULT 1200,
  rating_delta INTEGER NOT NULL DEFAULT 0,
  rank INTEGER NOT NULL DEFAULT 0,
  finalized_at TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS contest_part_unique_idx ON contest_participants (contest_id, user_db_id);
CREATE INDEX IF NOT EXISTS contest_part_standing_idx ON contest_participants (contest_id, total_score, penalty_sec);

ALTER TABLE custom_problems
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS quality_status TEXT NOT NULL DEFAULT 'verified',
  ADD COLUMN IF NOT EXISTS quality_notes TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS custom_problems_status_idx ON custom_problems (status, is_published);

CREATE TABLE IF NOT EXISTS problem_versions (
  id SERIAL PRIMARY KEY,
  problem_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  quality_status TEXT NOT NULL DEFAULT 'verified',
  change_summary TEXT NOT NULL DEFAULT 'Initial snapshot',
  snapshot_json JSONB NOT NULL,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS problem_versions_prob_ver_idx ON problem_versions (problem_id, version);

CREATE TABLE IF NOT EXISTS active_game_sessions (
  id TEXT PRIMARY KEY,
  user_db_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'rescue',
  stage_number INTEGER NOT NULL DEFAULT 1,
  problem_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMP,
  expires_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS active_game_sessions_user_status_idx ON active_game_sessions (user_db_id, status);

CREATE TABLE IF NOT EXISTS evaluation_audit_logs (
  id SERIAL PRIMARY KEY,
  job_id TEXT,
  receipt_nonce TEXT,
  user_db_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  verdict TEXT,
  error_category TEXT,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS eval_audit_created_idx ON evaluation_audit_logs (created_at);
CREATE INDEX IF NOT EXISTS eval_audit_job_idx ON evaluation_audit_logs (job_id);

-- Performance indexes on existing hot tables
CREATE INDEX IF NOT EXISTS users_last_active_idx ON users (last_active_date);
CREATE INDEX IF NOT EXISTS submissions_user_prob_verdict_idx ON submissions (user_db_id, problem_id, verdict);
CREATE INDEX IF NOT EXISTS submissions_lang_idx ON submissions (language);
CREATE INDEX IF NOT EXISTS eval_jobs_created_idx ON evaluation_jobs (created_at);
CREATE INDEX IF NOT EXISTS judge_receipts_expires_idx ON judge_receipts (expires_at);
