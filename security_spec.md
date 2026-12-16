# Attack on Code 3.1 — Platform Security Specification

> **Architecture Status**: Attack on Code persists all application state, user accounts, submissions, judge receipts, game runs, and contests in **PostgreSQL (Cloud SQL)** via **Drizzle ORM** across 19 tables behind server-side Next.js App Router API routes. Direct client access to Cloud Firestore is disabled in `/firestore.rules` (`allow read, write: if false;`), and Firebase is used exclusively for Google Sign-In ID-token verification (`firebase` client + `firebase-admin` server). Legacy 150-problem Firestore collection invariants are retired and superseded by this specification.

---

## 1. Core Security Invariants

1. **Zero Client-Side Database Access (`firestore.rules`)**
   - Direct client reads/writes against Firestore are denied across `/{document=**}`.
   - All authenticated mutations pass through Next.js App Router Route Handlers (`/api/*`), enforcing `verifyCsrf(request)`, `requireAuth(request)`, and `requireRole(user, allowedRoles)`.

2. **Authentication, Session & Brute-Force Protection (`lib/server/authSecurity.js`)**
   - Passwords are hashed using Node `crypto.scryptSync` (`N=16384, r=8, p=1, keylen=64`) with unique 16-byte random salts and verified with `crypto.timingSafeEqual`. Unknown email lookups still execute a dummy `scryptSync` verification (`verifyDummyPassword`) to prevent account enumeration via timing.
   - Failed logins increment `failedLoginAttempts`; reaching `5` consecutive failures activates a 15-minute `lockedUntil` cooldown.
   - Session tokens are 256-bit cryptographically random tokens (`crypto.randomBytes(32)`) stored only as **SHA-256 hashes** (`sessions.tokenHash`) and rotated on sign-in (`createFreshSession`).
   - Session cookies use `HttpOnly; Secure; SameSite=None; Partitioned` over HTTPS (and `HttpOnly; SameSite=Lax` on local HTTP), paired with CSRF origin/host checks + `X-Requested-With: XMLHttpRequest`.
   - Google OAuth sign-in verifies Firebase ID tokens server-side (`lib/server/firebaseAdmin.js`) and binds accounts strictly to verified emails.

3. **Role-Based Access Control (RBAC) & PII Isolation**
   - Three roles exist: `student`, `organizer`, and `admin`. Self-registration always forces `role = 'student'`.
   - Organizer/Admin portals require explicit `requireRole(user, ['organizer', 'admin'])` on `/api/staff/*` routes and `['admin']` on role-management `/api/admin/*` routes.
   - Public leaderboards (`/api/leaderboard`) and contest standings (`/api/contests/[id]`) strip `email`, `passwordHash`, `failedLoginAttempts`, and private session data. Student-level analytics (`GET /api/staff/students`) are strictly gated to `organizer` and `admin`.

4. **Isolated Evaluation Sandbox (`lib/server/judge/sandbox.js`)**
   - Untrusted user code never executes inside the Next.js Node.js web process.
   - Compilers (`python3 -I`, `g++`, `gcc`) and JavaScript (`node --permission`) run in ephemeral temporary directories under `/tmp/aoc-judge-submissions` using minimal scrubbed environment variables (`PATH`, `HOME=/tmp`, `LANG=C.UTF-8`, `LC_ALL=C.UTF-8`), removing `SQL_*`, `ADMIN_BOOTSTRAP_SECRET`, `RESEND_API_KEY`, and `SMTP_*`.
   - Execution isolates filesystem/network (`unshare -n` where supported, unprivileged `nobody` UID `65534` when running as root, Node `--permission` read/write restrictions), enforces hard `SIGKILL` process-group cleanup (`kill(-pid, 'SIGKILL')`), output byte truncation (`OUTPUT_LIMIT_EXCEEDED`), memory limits (`MEMORY_LIMIT_EXCEEDED`), and strict CPU/wall timeouts (`TIME_LIMIT_EXCEEDED`).
   - Temporary workspaces and stale folders are pruned after every run and via `cleanupStaleWorkspaces()`.

5. **Hidden Test-Case & Reference Solution Confidentiality**
   - `stripProblemForClient()` strips `referenceSolution`, `hiddenTestCases` payloads, and replaces hidden test inputs/expected outputs with `[Hidden Boss Case]` and `[Hidden]` before returning `/api/problems`, `/api/app-state`, or `/api/judge` responses to students.
   - Only authenticated `organizer`/`admin` staff can inspect reference solutions or unpublished `draft` problems via `/api/staff/problems`.

6. **Cryptographic Single-Use Judge Receipts & Anti-Replay**
   - Full submissions (`isFullSubmit: true`) generate a single-use `judgeReceipts` row keyed by a random nonce, bound strictly to `(userDbId, problemId, language, codeHash)`, and expiring after 15 minutes.
   - `POST /api/submissions` atomically claims both `evaluationJobs` (`consumedAt IS NULL`) and `judgeReceipts` (`usedAt IS NULL AND expiresAt > now()`) inside a single PostgreSQL `db.transaction` (`TxAbortError` triggers automatic rollback if downstream checks fail).
   - Forged nonces, cross-user receipts, mismatched code hashes, expired receipts, or duplicate replays are rejected with HTTP `403`, and every consumption event is logged in `evaluationAuditLogs`.

7. **Server-Authoritative Game & Contest Scoring**
   - `POST /api/submissions` ignores client-supplied `score`, `xp`, `rating`, `survivalWave`, `bossCleared`, or `elapsedSec` claims; all progression rewards are computed server-side in `lib/server/gameEngine.js` using persisted `activeGameSessions` and `users` records.
   - Competitive contest scoring (`lib/server/contestEngine.js`) verifies live window timing (`getContestPhase`), problem membership, and explicit `contestRegistrations` before recording `contestScores`. Re-submitting an already accepted contest problem never awards duplicate contest points, and Codeforces-style ELO rating updates occur only once per contest upon finalization (`ratingFinalizedAt`).

8. **SQL Injection, XSS, & Error-Leak Prevention**
   - All PostgreSQL queries use Drizzle ORM parameterized bindings or `$1, $2` positional parameters via `pg` `pool.query`.
   - React JSX escapes rendered user/problem strings by default; no `dangerouslySetInnerHTML` or unsafe `eval` sinks are used in client components.
   - `mapSafeDbError()` and health endpoints (`/api/health`, `/api/health/db`, `/api/health/judge`) never expose stack traces, connection strings, passwords, or raw SQL errors.

---

## 2. Automated Security Regression Coverage (`scripts/runAllTests.mjs` & `scripts/testJudgeV2.mjs`)

| Threat Vector | Verification Mechanism | Status |
|---|---|---|
| Sandbox Secret & File Exfiltration | Executes Python `os.environ` & file read + Node `/etc/passwd` without static filter | Blocked & Verified |
| Sandbox Network & Fork Bombs | Executes `socket.connect` (`unshare -n`) and `subprocess.Popen` cleanup checks | Blocked & Verified |
| Hidden Test / Reference Solution Leak | Validates `stripProblemForClient()` across all 330 built-in problems | Verified (0 leaks) |
| Receipt Replay & Cross-User Theft | Tests double-consume, cross-user nonce, and `codeHash` mismatch inside `POST /api/submissions` transaction | Rejected (403) |
| Contest Late/Unregistered/Duplicate Score | Validates upcoming/ended window checks, registration check, and non-duplicating `contestScores` | Enforced & Verified |
| Game Mode Reward Tampering | Tests `activeGameSessions` server-authoritative elapsed time, survival wave, and achievement idempotency | Enforced & Verified |
| CSRF & Unauthenticated Staff Access | Tests `verifyCsrf` missing header / bad origin rejection and student `requireRole` denial | Rejected (403 / 401) |
| DOM XSS Sinks | Static scan across `app/` and `components/` ensuring zero `dangerouslySetInnerHTML` / `innerHTML` usage | Clean & Verified |
