# Attack on Code 3.1

A gamified competitive programming and DSA learning ecosystem built with **Next.js 16 (App Router, JavaScript & JSX)**, **PostgreSQL + Drizzle ORM**, and an **isolated multi-language code evaluation engine**. Players conquer **330+ verified DSA challenges across 24 topics**, rescue their hanging stickman across **6 unlockable stages** and **6 distinct game modes**, track mastery through deterministic learning intelligence and submission analytics, and compete in ELO-rated contests.

---

## Core Capabilities

- **Hanging Stickman Rescue & 6 Game Modes** — Play `Rescue`, `Survival`, `Time Attack`, `Boss Rush`, `Daily Quest`, and `Practice` modes across 6 unlockable stages (`Wall Maria Outpost` → `Titan Throne Apex`), with server-persisted active sessions (`active_game_sessions`) for interrupted run recovery, daily/weekly mission rollovers, personal bests, and 12 achievements.
- **330+ Verified DSA Challenges (24 Canonical Topics)** — 105 Easy, 135 Medium, and 90 Hard challenges spanning Arrays, Graphs, Dynamic Programming, Tries, Segment Trees, Fenwick Trees, DSU, Number Theory, and Advanced Graph Algorithms. Hidden test cases and reference solutions remain strictly server-side.
- **Hardened Judge V2 Sandbox** — Compiles and runs Python 3 (`-I`), C++20/17/23 (`g++`), C17 (`gcc`), and JavaScript (`node --permission`) in ephemeral isolated workspaces with SHA-256 C++ binary caching, memory/output/CPU limits, atomic `judge_receipts` anti-replay nonces, orphaned job recovery, and `evaluation_audit_logs`.
- **Deterministic Learning Engine & Student Analytics** — Computes 0–100 mastery across all 24 DSA topics without external AI APIs, identifies plateaus, weak topics, repeated TLEs, and revision needs, renders explainable recommendations + curated learning paths, and visualizes 90-day submission calendars, weekly/monthly progression, and first-attempt accuracy.
- **ELO-Rated Competitive Contests** — Server-authoritative contest windows, explicit registration, live countdowns, ICPC penalty + speed-bonus contest scoring decoupled from arcade XP, per-problem solve analytics, and Codeforces-style pairwise ELO finalization.
- **Staff & Admin Intelligence Studio** — Staff problem authoring with `draft`/`published` workflow, reference-solution verification, immutable `problem_versions` history + rollback, bulk JSON validation import, 14-day/8-week platform telemetry, judge error rates, and paginated student analytics.

---

## Quick Start

### 1. Prerequisites
- **Node.js 20+** and `npm` (or `bun`)
- **PostgreSQL 15+** (or Cloud SQL instance; falls back to `.aoc-local-db.json` for local dev if `SQL_*` vars are omitted)
- Native compilers in `PATH` for full multi-language judge support: `python3`, `g++`, `gcc`, `node`

### 2. Configure Environment
```bash
cp .env.example .env
```
Populate PostgreSQL credentials (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`), `APP_URL`, and optional email / `ADMIN_BOOTSTRAP_SECRET` / Firebase client config variables.

### 3. Install Dependencies & Apply Schema
```bash
npm install
npx drizzle-kit push
```
(SQL migration files and reversible down migrations are also available in `/drizzle/`.)

### 4. Run & Verify
```bash
# Development server (port 3000)
npm run dev

# Validate all 330 problems, edge cases, starters & reference solutions
npm run validate:catalog

# Run Judge V2 security, sandbox & concurrency benchmark suite
npm run test:judge

# Run full platform reliability, learning, contest, game & security test suite
npm run test

# Lint & production build
npm run lint
npm run build
npm run start
```

---

## Key API Endpoints

| Area | Endpoints |
|---|---|
| **Health & Reliability** | `GET /api/health`, `GET /api/health/db`, `GET /api/health/judge` |
| **Catalog & State** | `GET /api/problems`, `GET /api/app-state`, `GET /api/leaderboard` |
| **Judge & Submissions** | `POST /api/judge`, `POST /api/judge/jobs`, `GET /api/judge/jobs/[id]`, `POST /api/submissions` |
| **Learning & Analytics** | `GET /api/analytics/student`, `GET /api/learning/recommendations` |
| **Game Progression** | `GET/POST/DELETE /api/game/session`, `POST /api/user/preferences` |
| **Competitive Contests** | `GET/POST /api/contests`, `POST /api/contests/register`, `GET /api/contests/[id]`, `POST /api/contests/[id]/finalize` |
| **Staff Intelligence** | `GET/POST /api/staff/problems`, `PATCH/DELETE /api/staff/problems/[id]`, `GET/POST /api/staff/problems/[id]/versions`, `POST /api/staff/problems/import`, `GET /api/staff/analytics`, `GET /api/staff/students` |

See `/ARCHITECTURE.md` and `/security_spec.md` for full architectural and defensive security documentation.
