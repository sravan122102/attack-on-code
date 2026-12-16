-- Attack on Code: Evaluation Engine V2.0 Migration
-- Non-destructive extension adding async evaluation jobs, results, per-problem configs,
-- worker health telemetry, and detailed submission performance columns.

ALTER TABLE submissions
  ADD COLUMN IF NOT EXISTS memory_kb INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS compile_ms INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS compiler_version TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS judge_version TEXT NOT NULL DEFAULT '2.0.0',
  ADD COLUMN IF NOT EXISTS job_id TEXT,
  ADD COLUMN IF NOT EXISTS partial_score INTEGER,
  ADD COLUMN IF NOT EXISTS max_partial_score INTEGER;

ALTER TABLE judge_receipts
  ADD COLUMN IF NOT EXISTS memory_kb INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS compile_ms INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS compiler_version TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS partial_score INTEGER,
  ADD COLUMN IF NOT EXISTS max_partial_score INTEGER;

CREATE TABLE IF NOT EXISTS evaluation_jobs (
  id TEXT PRIMARY KEY,
  user_db_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem_id TEXT NOT NULL,
  contest_id TEXT NOT NULL DEFAULT 'contest-titan-14',
  language TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  is_full_submit BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'PENDING',
  verdict TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 2,
  queue_time_ms INTEGER NOT NULL DEFAULT 0,
  compile_time_ms INTEGER NOT NULL DEFAULT 0,
  execution_time_ms INTEGER NOT NULL DEFAULT 0,
  peak_memory_kb INTEGER NOT NULL DEFAULT 0,
  passed_count INTEGER NOT NULL DEFAULT 0,
  total_count INTEGER NOT NULL DEFAULT 0,
  partial_score INTEGER NOT NULL DEFAULT 0,
  max_partial_score INTEGER NOT NULL DEFAULT 0,
  compiler_version TEXT NOT NULL DEFAULT '',
  judge_version TEXT NOT NULL DEFAULT '2.0.0',
  error_category TEXT,
  error_message TEXT,
  worker_id TEXT,
  receipt_nonce TEXT,
  consumed_at TIMESTAMP,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS eval_jobs_user_created_idx ON evaluation_jobs (user_db_id, created_at);
CREATE INDEX IF NOT EXISTS eval_jobs_status_idx ON evaluation_jobs (status);

CREATE TABLE IF NOT EXISTS evaluation_results (
  job_id TEXT PRIMARY KEY REFERENCES evaluation_jobs(id) ON DELETE CASCADE,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS problem_evaluation_configs (
  problem_id TEXT PRIMARY KEY,
  time_limit_ms INTEGER NOT NULL DEFAULT 1000,
  memory_limit_mb INTEGER NOT NULL DEFAULT 256,
  output_limit_kb INTEGER NOT NULL DEFAULT 256,
  checker_type TEXT NOT NULL DEFAULT 'exact',
  checker_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  partial_scoring_enabled BOOLEAN NOT NULL DEFAULT false,
  test_case_groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS worker_health (
  worker_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  concurrency_limit INTEGER NOT NULL DEFAULT 4,
  active_jobs INTEGER NOT NULL DEFAULT 0,
  processed_count INTEGER NOT NULL DEFAULT 0,
  internal_error_count INTEGER NOT NULL DEFAULT 0,
  last_heartbeat_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
