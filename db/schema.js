import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('student'),
    batchName: text('batch_name').notNull().default('SCOUT-2026'),
    preferredLanguage: text('preferred_language').notNull().default('python'),
    rating: integer('rating').notNull().default(1200),
    xp: integer('xp').notNull().default(0),
    streak: integer('streak').notNull().default(1),
    solvedIds: jsonb('solved_ids').notNull().default([]),
    livesEarned: integer('lives_earned').notNull().default(0),
    totalScore: integer('total_score').notNull().default(0),
    avgRuntimeMs: integer('avg_runtime_ms').notNull().default(0),

    // Next-stage evolution progression & user activity columns
    currentStage: integer('current_stage').notNull().default(1),
    unlockedStages: jsonb('unlocked_stages').notNull().default([1]),
    comboStreak: integer('combo_streak').notNull().default(0),
    bestCombo: integer('best_combo').notNull().default(0),
    survivalBest: integer('survival_best').notNull().default(0),
    timeAttackBest: integer('time_attack_best').notNull().default(0),
    bossesDefeated: integer('bosses_defeated').notNull().default(0),
    achievements: jsonb('achievements').notNull().default([]),
    dailyQuestDate: text('daily_quest_date').notNull().default(''),
    dailyMissions: jsonb('daily_missions').notNull().default({}),
    weeklyChallenge: jsonb('weekly_challenge').notNull().default({}),
    bookmarkedIds: jsonb('bookmarked_ids').notNull().default([]),
    topicProgress: jsonb('topic_progress').notNull().default({}),
    dailyActivity: jsonb('daily_activity').notNull().default({}),
    personalBests: jsonb('personal_bests').notNull().default({}),
    reducedMotion: boolean('reduced_motion').notNull().default(false),
    lastActiveDate: text('last_active_date').notNull().default(''),

    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_score_rating_idx').on(table.totalScore, table.rating),
    index('users_xp_idx').on(table.xp),
    index('users_batch_idx').on(table.batchName),
    index('users_last_active_idx').on(table.lastActiveDate),
  ]
);

export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portal: text('portal').notNull().default('student'),
    rememberMe: boolean('remember_me').notNull().default(false),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('sessions_user_idx').on(table.userDbId)]
);

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userDbId: integer('user_db_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const batches = pgTable('batches', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  cohort: text('cohort').notNull(),
  studentCount: integer('student_count').notNull().default(30),
  avgScore: integer('avg_score').notNull().default(1400),
  acceptanceRate: integer('acceptance_rate').notNull().default(70),
  topLanguage: text('top_language').notNull().default('python'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contests = pgTable('contests', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default('Competitive DSA arena contest.'),
  joinCode: text('join_code').notNull().unique(),
  status: text('status').notNull().default('Live'),
  durationMinutes: integer('duration_minutes').notNull().default(90),
  startTime: timestamp('start_time'),
  endTime: timestamp('end_time'),
  scoringMode: text('scoring_mode').notNull().default('icpc_time'),
  ratingEnabled: boolean('rating_enabled').notNull().default(true),
  ratingFinalizedAt: timestamp('rating_finalized_at'),
  problemIds: jsonb('problem_ids').notNull(),
  assignedBatchIds: jsonb('assigned_batch_ids').notNull().default([]),
  participantCount: integer('participant_count').notNull().default(1),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const contestRegistrations = pgTable(
  'contest_registrations',
  {
    id: serial('id').primaryKey(),
    contestId: text('contest_id')
      .references(() => contests.id, { onDelete: 'cascade' })
      .notNull(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    registeredAt: timestamp('registered_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('contest_reg_unique_idx').on(table.contestId, table.userDbId),
    index('contest_reg_contest_idx').on(table.contestId),
  ]
);

export const contestScores = pgTable(
  'contest_scores',
  {
    id: serial('id').primaryKey(),
    contestId: text('contest_id')
      .references(() => contests.id, { onDelete: 'cascade' })
      .notNull(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    problemId: text('problem_id').notNull(),
    bestScore: integer('best_score').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    wrongAttempts: integer('wrong_attempts').notNull().default(0),
    accepted: boolean('accepted').notNull().default(false),
    firstAcceptedAt: timestamp('first_accepted_at'),
    penaltySec: integer('penalty_sec').notNull().default(0),
    bestRuntimeMs: integer('best_runtime_ms').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('contest_scores_unique_idx').on(table.contestId, table.userDbId, table.problemId),
    index('contest_scores_contest_user_idx').on(table.contestId, table.userDbId),
  ]
);

export const contestParticipants = pgTable(
  'contest_participants',
  {
    id: serial('id').primaryKey(),
    contestId: text('contest_id')
      .references(() => contests.id, { onDelete: 'cascade' })
      .notNull(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    totalScore: integer('total_score').notNull().default(0),
    solvedCount: integer('solved_count').notNull().default(0),
    penaltySec: integer('penalty_sec').notNull().default(0),
    ratingBefore: integer('rating_before').notNull().default(1200),
    ratingAfter: integer('rating_after').notNull().default(1200),
    ratingDelta: integer('rating_delta').notNull().default(0),
    rank: integer('rank').notNull().default(0),
    finalizedAt: timestamp('finalized_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('contest_part_unique_idx').on(table.contestId, table.userDbId),
    index('contest_part_standing_idx').on(table.contestId, table.totalScore, table.penaltySec),
  ]
);

export const submissions = pgTable(
  'submissions',
  {
    id: text('id').primaryKey(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    contestId: text('contest_id').notNull(),
    problemId: text('problem_id').notNull(),
    problemCode: text('problem_code').notNull(),
    problemTitle: text('problem_title').notNull(),
    language: text('language').notNull(),
    verdict: text('verdict').notNull(),
    passedCount: integer('passed_count').notNull(),
    totalCount: integer('total_count').notNull(),
    runtimeMs: integer('runtime_ms').notNull(),
    complexity: text('complexity').notNull(),
    score: integer('score').notNull(),
    gameMode: text('game_mode').notNull().default('rescue'),
    xpEarned: integer('xp_earned').notNull().default(0),
    stageNumber: integer('stage_number').notNull().default(1),
    comboMultiplier: integer('combo_multiplier').notNull().default(1),
    memoryKb: integer('memory_kb').notNull().default(0),
    compileMs: integer('compile_ms').notNull().default(0),
    compilerVersion: text('compiler_version').notNull().default(''),
    judgeVersion: text('judge_version').notNull().default('2.0.0'),
    jobId: text('job_id'),
    partialScore: integer('partial_score'),
    maxPartialScore: integer('max_partial_score'),
    code: text('code').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('submissions_user_created_idx').on(table.userDbId, table.createdAt),
    index('submissions_user_prob_verdict_idx').on(table.userDbId, table.problemId, table.verdict),
    index('submissions_problem_idx').on(table.problemId),
    index('submissions_contest_idx').on(table.contestId),
    index('submissions_lang_idx').on(table.language),
  ]
);

export const gameRuns = pgTable(
  'game_runs',
  {
    id: text('id').primaryKey(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mode: text('mode').notNull().default('rescue'),
    stageNumber: integer('stage_number').notNull().default(1),
    problemId: text('problem_id').notNull(),
    verdict: text('verdict').notNull(),
    score: integer('score').notNull().default(0),
    xpEarned: integer('xp_earned').notNull().default(0),
    comboPeak: integer('combo_peak').notNull().default(0),
    survivalWave: integer('survival_wave').notNull().default(0),
    durationSec: integer('duration_sec').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('game_runs_user_created_idx').on(table.userDbId, table.createdAt)]
);

export const customProblems = pgTable(
  'custom_problems',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    title: text('title').notNull(),
    subject: text('subject').notNull(),
    topics: jsonb('topics').notNull().default([]),
    difficulty: text('difficulty').notNull(),
    statement: text('statement').notNull(),
    inputFormat: text('input_format').notNull(),
    outputFormat: text('output_format').notNull(),
    constraints: jsonb('constraints').notNull().default([]),
    examples: jsonb('examples').notNull().default([]),
    hint: text('hint').notNull(),
    methodName: text('method_name').notNull(),
    params: jsonb('params').notNull().default([]),
    returnType: text('return_type').notNull().default('int'),
    compareMode: text('compare_mode').notNull().default('exact'),
    timeComplexity: text('time_complexity').notNull(),
    spaceComplexity: text('space_complexity').notNull(),
    timeLimitMs: integer('time_limit_ms').notNull().default(1000),
    memoryLimitMb: integer('memory_limit_mb').notNull().default(256),
    starterCode: jsonb('starter_code').notNull(),
    publicTestCases: jsonb('public_test_cases').notNull().default([]),
    hiddenTestCases: jsonb('hidden_test_cases').notNull().default([]),
    referenceSolution: text('reference_solution').notNull(),
    version: integer('version').notNull().default(1),
    status: text('status').notNull().default('published'),
    qualityStatus: text('quality_status').notNull().default('verified'),
    qualityNotes: text('quality_notes').notNull().default(''),
    isPublished: boolean('is_published').notNull().default(true),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('custom_problems_diff_subj_idx').on(table.difficulty, table.subject),
    index('custom_problems_status_idx').on(table.status, table.isPublished),
  ]
);

export const problemVersions = pgTable(
  'problem_versions',
  {
    id: serial('id').primaryKey(),
    problemId: text('problem_id').notNull(),
    version: integer('version').notNull(),
    status: text('status').notNull().default('published'),
    qualityStatus: text('quality_status').notNull().default('verified'),
    changeSummary: text('change_summary').notNull().default('Initial snapshot'),
    snapshotJson: jsonb('snapshot_json').notNull(),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('problem_versions_prob_ver_idx').on(table.problemId, table.version)]
);

export const activeGameSessions = pgTable(
  'active_game_sessions',
  {
    id: text('id').primaryKey(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mode: text('mode').notNull().default('rescue'),
    stageNumber: integer('stage_number').notNull().default(1),
    problemId: text('problem_id').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    stateJson: jsonb('state_json').notNull().default({}),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
    expiresAt: timestamp('expires_at').notNull(),
  },
  (table) => [index('active_game_sessions_user_status_idx').on(table.userDbId, table.status)]
);

export const judgeReceipts = pgTable(
  'judge_receipts',
  {
    nonce: text('nonce').primaryKey(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    problemId: text('problem_id').notNull(),
    language: text('language').notNull(),
    codeHash: text('code_hash').notNull(),
    verdict: text('verdict').notNull(),
    passedCount: integer('passed_count').notNull(),
    totalCount: integer('total_count').notNull(),
    runtimeMs: integer('runtime_ms').notNull(),
    memoryKb: integer('memory_kb').notNull().default(0),
    compileMs: integer('compile_ms').notNull().default(0),
    compilerVersion: text('compiler_version').notNull().default(''),
    partialScore: integer('partial_score'),
    maxPartialScore: integer('max_partial_score'),
    complexity: text('complexity').notNull(),
    usedAt: timestamp('used_at'),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('judge_receipts_user_idx').on(table.userDbId),
    index('judge_receipts_expires_idx').on(table.expiresAt),
  ]
);

export const evaluationJobs = pgTable(
  'evaluation_jobs',
  {
    id: text('id').primaryKey(),
    userDbId: integer('user_db_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    problemId: text('problem_id').notNull(),
    contestId: text('contest_id').notNull().default('contest-titan-14'),
    language: text('language').notNull(),
    codeHash: text('code_hash').notNull(),
    isFullSubmit: boolean('is_full_submit').notNull().default(true),
    status: text('status').notNull().default('PENDING'),
    verdict: text('verdict'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(2),
    queueTimeMs: integer('queue_time_ms').notNull().default(0),
    compileTimeMs: integer('compile_time_ms').notNull().default(0),
    executionTimeMs: integer('execution_time_ms').notNull().default(0),
    peakMemoryKb: integer('peak_memory_kb').notNull().default(0),
    passedCount: integer('passed_count').notNull().default(0),
    totalCount: integer('total_count').notNull().default(0),
    partialScore: integer('partial_score').notNull().default(0),
    maxPartialScore: integer('max_partial_score').notNull().default(0),
    compilerVersion: text('compiler_version').notNull().default(''),
    judgeVersion: text('judge_version').notNull().default('2.0.0'),
    errorCategory: text('error_category'),
    errorMessage: text('error_message'),
    workerId: text('worker_id'),
    receiptNonce: text('receipt_nonce'),
    consumedAt: timestamp('consumed_at'),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('eval_jobs_user_created_idx').on(table.userDbId, table.createdAt),
    index('eval_jobs_status_idx').on(table.status),
    index('eval_jobs_created_idx').on(table.createdAt),
  ]
);

export const evaluationResults = pgTable('evaluation_results', {
  jobId: text('job_id')
    .primaryKey()
    .references(() => evaluationJobs.id, { onDelete: 'cascade' }),
  payloadJson: jsonb('payload_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const evaluationAuditLogs = pgTable(
  'evaluation_audit_logs',
  {
    id: serial('id').primaryKey(),
    jobId: text('job_id'),
    receiptNonce: text('receipt_nonce'),
    userDbId: integer('user_db_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    verdict: text('verdict'),
    errorCategory: text('error_category'),
    metadataJson: jsonb('metadata_json').notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('eval_audit_created_idx').on(table.createdAt),
    index('eval_audit_job_idx').on(table.jobId),
  ]
);

export const problemEvaluationConfigs = pgTable('problem_evaluation_configs', {
  problemId: text('problem_id').primaryKey(),
  timeLimitMs: integer('time_limit_ms').notNull().default(1000),
  memoryLimitMb: integer('memory_limit_mb').notNull().default(256),
  outputLimitKb: integer('output_limit_kb').notNull().default(256),
  checkerType: text('checker_type').notNull().default('exact'),
  checkerConfig: jsonb('checker_config').notNull().default({}),
  partialScoringEnabled: boolean('partial_scoring_enabled').notNull().default(false),
  testCaseGroups: jsonb('test_case_groups').notNull().default([]),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const workerHealth = pgTable('worker_health', {
  workerId: text('worker_id').primaryKey(),
  status: text('status').notNull().default('ACTIVE'),
  concurrencyLimit: integer('concurrency_limit').notNull().default(4),
  activeJobs: integer('active_jobs').notNull().default(0),
  processedCount: integer('processed_count').notNull().default(0),
  internalErrorCount: integer('internal_error_count').notNull().default(0),
  lastHeartbeatAt: timestamp('last_heartbeat_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  passwordResetTokens: many(passwordResetTokens),
  submissions: many(submissions),
  contests: many(contests),
  contestRegistrations: many(contestRegistrations),
  contestParticipants: many(contestParticipants),
  gameRuns: many(gameRuns),
  activeGameSessions: many(activeGameSessions),
  evaluationJobs: many(evaluationJobs),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userDbId],
    references: [users.id],
  }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, {
    fields: [passwordResetTokens.userDbId],
    references: [users.id],
  }),
}));

export const submissionsRelations = relations(submissions, ({ one }) => ({
  user: one(users, {
    fields: [submissions.userDbId],
    references: [users.id],
  }),
}));

export const gameRunsRelations = relations(gameRuns, ({ one }) => ({
  user: one(users, {
    fields: [gameRuns.userDbId],
    references: [users.id],
  }),
}));

export const evaluationJobsRelations = relations(evaluationJobs, ({ one }) => ({
  user: one(users, {
    fields: [evaluationJobs.userDbId],
    references: [users.id],
  }),
}));

export const contestParticipantsRelations = relations(contestParticipants, ({ one }) => ({
  user: one(users, {
    fields: [contestParticipants.userDbId],
    references: [users.id],
  }),
  contest: one(contests, {
    fields: [contestParticipants.contestId],
    references: [contests.id],
  }),
}));
