-- Attack on Code: Next Stage Evolution Migration
-- Preserves all existing tables and columns while adding progression, game runs,
-- custom problem management, single-use judge receipts, and performance indexes.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS current_stage INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unlocked_stages JSONB NOT NULL DEFAULT '[1]'::jsonb,
  ADD COLUMN IF NOT EXISTS combo_streak INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS best_combo INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS survival_best INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS time_attack_best INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bosses_defeated INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS daily_quest_date TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS daily_missions JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS weekly_challenge JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS bookmarked_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS topic_progress JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS daily_activity JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS personal_bests JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS reduced_motion BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_active_date TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS users_score_rating_idx ON users (total_score, rating);
CREATE INDEX IF NOT EXISTS users_xp_idx ON users (xp);
CREATE INDEX IF NOT EXISTS users_batch_idx ON users (batch_name);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_db_id);

ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS game_mode TEXT NOT NULL DEFAULT 'rescue',
  ADD COLUMN IF NOT EXISTS xp_earned INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stage_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS combo_multiplier INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS submissions_user_created_idx ON submissions (user_db_id, created_at);
CREATE INDEX IF NOT EXISTS submissions_problem_idx ON submissions (problem_id);
CREATE INDEX IF NOT EXISTS submissions_contest_idx ON submissions (contest_id);

CREATE TABLE IF NOT EXISTS game_runs (
  id TEXT PRIMARY KEY,
  user_db_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'rescue',
  stage_number INTEGER NOT NULL DEFAULT 1,
  problem_id TEXT NOT NULL,
  verdict TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  combo_peak INTEGER NOT NULL DEFAULT 0,
  survival_wave INTEGER NOT NULL DEFAULT 0,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS game_runs_user_created_idx ON game_runs (user_db_id, created_at);

CREATE TABLE IF NOT EXISTS custom_problems (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  difficulty TEXT NOT NULL,
  statement TEXT NOT NULL,
  input_format TEXT NOT NULL,
  output_format TEXT NOT NULL,
  constraints JSONB NOT NULL DEFAULT '[]'::jsonb,
  examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  hint TEXT NOT NULL,
  method_name TEXT NOT NULL,
  params JSONB NOT NULL DEFAULT '[]'::jsonb,
  return_type TEXT NOT NULL DEFAULT 'int',
  compare_mode TEXT NOT NULL DEFAULT 'exact',
  time_complexity TEXT NOT NULL,
  space_complexity TEXT NOT NULL,
  time_limit_ms INTEGER NOT NULL DEFAULT 1000,
  memory_limit_mb INTEGER NOT NULL DEFAULT 256,
  starter_code JSONB NOT NULL,
  public_test_cases JSONB NOT NULL DEFAULT '[]'::jsonb,
  hidden_test_cases JSONB NOT NULL DEFAULT '[]'::jsonb,
  reference_solution TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS custom_problems_diff_subj_idx ON custom_problems (difficulty, subject);

CREATE TABLE IF NOT EXISTS judge_receipts (
  nonce TEXT PRIMARY KEY,
  user_db_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem_id TEXT NOT NULL,
  language TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  verdict TEXT NOT NULL,
  passed_count INTEGER NOT NULL,
  total_count INTEGER NOT NULL,
  runtime_ms INTEGER NOT NULL,
  complexity TEXT NOT NULL,
  used_at TIMESTAMP,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS judge_receipts_user_idx ON judge_receipts (user_db_id);
