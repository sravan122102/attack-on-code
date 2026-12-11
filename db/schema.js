import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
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
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userDbId: integer('user_db_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  portal: text('portal').notNull().default('student'),
  rememberMe: boolean('remember_me').notNull().default(false),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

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
  joinCode: text('join_code').notNull().unique(),
  status: text('status').notNull().default('Live'),
  durationMinutes: integer('duration_minutes').notNull().default(90),
  problemIds: jsonb('problem_ids').notNull(),
  assignedBatchIds: jsonb('assigned_batch_ids').notNull().default([]),
  participantCount: integer('participant_count').notNull().default(1),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const submissions = pgTable('submissions', {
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
  code: text('code').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  passwordResetTokens: many(passwordResetTokens),
  submissions: many(submissions),
  contests: many(contests),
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
