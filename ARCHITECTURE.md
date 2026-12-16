# Attack on Code 3.1 — System Architecture

## 1. High-Level Topology

Attack on Code 3.1 is a modular monolith built on **Next.js 16 App Router (JavaScript & JSX)** backed by **PostgreSQL (Cloud SQL)** via **Drizzle ORM**, with isolated native OS compiler sandboxing for competitive code evaluation.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Browser Client (React 19, Tailwind CSS v4, Web Audio, Canvas/SVG)   │
│  ├─ Student Arena (Hanging Stickman, 6 Stages, 6 Modes, Code Lab)   │
│  ├─ Intelligence & Analytics (24-Topic Mastery, Calendar, Recs)     │
│  ├─ Competitive Contests (Registration, Countdowns, Live ELO Table) │
│  └─ Staff & Admin Studio (Problem Versioning, Bulk Import, Metrics) │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ HTTPS + HttpOnly Session Cookie + CSRF Headers
┌───────────────────────────────▼──────────────────────────────────────┐
│ Next.js 16 App Router API Layer (/app/api/*)                         │
│  ├─ Reliability Layer: apiResponse.js, envValidation.js, /api/health│
│  ├─ Auth & RBAC: scrypt + SHA-256 Sessions + Firebase ID Token Auth │
│  ├─ Judge V2 Queue: queueWorker.js → sandbox.js → evaluator.js      │
│  ├─ Domain Engines: gameEngine.js, contestEngine.js,                │
│  │                  learningEngine.js, analyticsService.js          │
│  └─ Persistence: Drizzle ORM + pg Pool (19 PostgreSQL tables)       │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ Subprocess Isolation (tmpfs, nobody, unshare)
┌───────────────────────────────▼──────────────────────────────────────┐
│ Ephemeral Judge Sandboxes (/tmp/aoc-judge-submissions)               │
│  └─ Python 3 (-I), C++ 20/17/23 (g++), C 17 (gcc), Node (--perm)    │
└──────────────────────────────────────────────────────────────────────┘
```

## 2. Database Schema (19 PostgreSQL Tables — `db/schema.js`)

- **Identity & Access**: `users`, `sessions`, `passwordResetTokens`
- **Problem Catalog & Quality**: `customProblems`, `problemVersions`, `problemEvaluationConfigs`
- **Judge V2 & Audit**: `evaluationJobs`, `evaluationResults`, `judgeReceipts`, `evaluationAuditLogs`, `workerHealth`
- **Submissions & Gamification**: `submissions`, `gameRuns`, `activeGameSessions`
- **Contests & Squads**: `batches`, `contests`, `contestRegistrations`, `contestScores`, `contestParticipants`

Migrations reside in `/drizzle/` (`0001_*`, `0002_*`, `0003_platform_intelligence.sql` + `.down.sql` rollback). `db/index.js` manages a pooled `pg` connection (`max: 15`, `statement_timeout: 25000ms`), `checkDatabaseHealth()`, and local fallback store compatibility for offline/CI runs.

## 3. Core Subsystems

### A. Judge V2 Pipeline (`lib/server/judge/*`)
1. `POST /api/judge` (or `POST /api/judge/submit`) validates problem access, rate limits, and language runtime.
2. `queueWorker.js` enqueues `evaluationJobs` and dispatches execution under bounded concurrency, updating `workerHealth` heartbeats and recovering stale/orphaned jobs (`recoverOrphanedEvaluationJobs`).
3. `sandbox.js` + `compiler.js` + `evaluator.js` compile C/C++ with SHA-256 binary caching, execute tests in isolated temp workspaces, enforce CPU/wall/memory/output caps, strip hidden test details, and emit a cryptographic single-use `judgeReceipts` nonce plus an `evaluationAuditLogs` entry.
4. `POST /api/submissions` atomically consumes the receipt/job, updates `activeGameSessions`, executes `gameEngine` and `contestEngine` inside a single `db.transaction`, and returns updated player progression.

### B. Deterministic Learning & Analytics Engines (`lib/server/learningEngine.js`, `lib/server/analyticsService.js`)
- Zero external LLM API calls; 100% deterministic, explainable scoring.
- Computes 24-topic mastery (`0–100`) from difficulty-weighted solved coverage, submission accuracy, Medium/Hard depth, practice consistency/recency, and unresolved failure penalties.
- Detects weak topics, frequently failed problems, difficulty plateaus, inactive topics, repeated TLE problems, and spaced-repetition revision candidates.
- Aggregates submission calendar (90 days), 8-week velocity, 6-month accuracy improvement, language stats, first-attempt AC rate, and average solving attempts/time directly from indexed PostgreSQL columns (never reading raw `submissions.code`).

### C. Competitive Contests & ELO (`lib/server/contestEngine.js`)
- Enforces server-authoritative `startTime`/`endTime` phases (`Upcoming`, `Live`, `Ended`), explicit contest registration (`contestRegistrations`), and per-problem solve deduplication (`contestScores`).
- Uses time-decay + runtime-efficiency + wrong-attempt penalty scoring independent of arcade XP.
- Applies pairwise logistic Codeforces-style ELO rating updates upon organizer/admin contest finalization (`POST /api/contests/[id]/finalize`).

### D. Hanging Stickman Rescue & Game Modes (`lib/shared/gameDefinitions.js`, `lib/server/gameEngine.js`)
- Preserves all 6 stages (`Wall Maria Outpost` → `Titan Throne Apex`) and 6 modes (`rescue`, `survival`, `time_attack`, `boss`, `daily_quest`, `practice`).
- Persists active runs in `activeGameSessions` for interrupted-session recovery, and evaluates daily mission rollovers, weekly challenges, stage unlocks, and 12 achievements strictly on the server.
