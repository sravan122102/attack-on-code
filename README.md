# Attack on Code

A gamified competitive programming and DSA learning platform built with **Next.js (App Router, JavaScript & JSX)** where players solve **330+ verified coding challenges across 24 DSA topics**, rescue their **hanging stickman** test case by test case across **6 unlockable arena stages**, compete across **6 game modes**, earn achievements and daily/weekly missions, and climb server-verified Hall of Slayers leaderboards.

---

## Highlights

- **Hanging Stickman Rescue Stage (6 Unlockable Stages)** — Positioned at the top of the arena above a bubbling plasma pit. Passing each test case hoists your stickman higher toward the Golden Victory Deck (`+1 HP` and combo multiplier), while Wrong Answer, TLE, Runtime Error, or Compile Error snaps the grapple cable. Unlock themed stages (`Wall Maria Outpost` → `Titan Throne Apex`) as you earn XP.
- **6 Distinct Game Modes** — Play **Rescue Mode**, **Survival Mode** (wave streak with max 2 mistakes), **Time Attack** (8-minute countdown clock), **Boss Rush** (3-problem Easy → Medium → Hard gauntlet), **Daily Quest** (featured daily problem with 1.5x XP bonus), and **Practice Mode** (zero combo penalties).
- **330 Verified DSA Challenges (24 Topics)** — 105 Easy, 135 Medium, and 90 Hard original function-oriented problems covering all 24 core DSA topics (`Arrays and Strings`, `Hashing`, `Two Pointers`, `Sliding Window`, `Binary Search`, `Sorting`, `Recursion`, `Backtracking`, `Linked Lists`, `Stacks and Queues`, `Trees`, `Binary Search Trees`, `Heaps`, `Graphs`, `Dynamic Programming`, `Greedy Algorithms`, `Tries`, `Bit Manipulation`, `Disjoint Set Union`, `Segment Trees`, `Fenwick Trees`, `Number Theory`, `Mathematical Algorithms`, and `Advanced Graph Algorithms`). Hidden test cases and reference solutions remain strictly server-side.
- **Progression, Missions & Personal Bests** — Includes 12 unlockable achievement badges, 3 rotating daily missions, weekly challenge tracking, 24-topic mastery progress, personal best records, bookmarked problems, and full game-run history.
- **Hardened Server-Authoritative Judge & Anti-Cheat** — Executes user functions inside isolated temporary sandboxes using **Python 3 (`python3 -I`)**, **C++ 20 (`g++`)**, **C 17 (`gcc`)**, and **Java 21**, with exact line/column compiler diagnostics. Full submissions issue single-use cryptographic `judgeReceipts` atomically consumed by `POST /api/submissions` so scores, XP, and streaks cannot be forged or replayed.
- **Staff Problem Bank, Bulk Import & Telemetry Studio** — Organizers and Admins can publish custom problems (with server-side Python reference solution verification), bulk import JSON problem packs, manage contests & squads, inspect live platform telemetry, and manage staff/student RBAC roles.
- **Accessibility & Low-RAM Optimization** — Includes a persistent **Reduced Motion** toggle (`data-reduced-motion="true"`), 25-row paginated problem catalog, optional CRT scanlines, and toggleable Web Audio 8-bit SFX.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Server & Client Components) — JavaScript & JSX
- **UI & Styling:** React 19, Tailwind CSS v4 (`@tailwindcss/postcss`), Lucide Icons
- **Database & ORM:** Cloud SQL (PostgreSQL), `pg`, Drizzle ORM (`drizzle-orm`) with local fallback
- **Authentication:** `scrypt` password hashing + `HttpOnly; Secure; SameSite=None; Partitioned` sessions + Firebase Google Sign-In (`firebase` & `firebase-admin`)
- **Code Execution:** Isolated server-side sandbox running `python3`, `g++`, `gcc`, and Java diagnostics

---

## Verification & Catalog Validation

Validate all 330 built-in problems and their Python reference solutions:

```bash
node scripts/validateCatalog.mjs
```

Lint, build, and start production:

```bash
npm run lint
npm run build
npm run start
```

---

## Key Architecture & API Routes

- `GET /api/problems` — Paginated, filtered public problem catalog (no hidden expected outputs or reference solutions exposed)
- `POST /api/judge` — Compiles & runs user code; issues single-use `receiptNonce` on full submissions
- `POST /api/submissions` — Atomically consumes `judgeReceipts`, runs server-authoritative progression engine (`lib/server/gameEngine.js`), records `submissions` + `gameRuns`, and updates user XP/combo/stage/achievements
- `GET /api/leaderboard` — Multi-tab live rankings (`global`, `weekly`, `monthly`, `contest`, `xp`, `rating`)
- `POST /api/user/preferences` — Persists `reducedMotion`, equipped `currentStage`, `preferredLanguage`, and problem bookmarks
- `GET/POST /api/staff/problems`, `PATCH/DELETE /api/staff/problems/[id]`, `POST /api/staff/problems/import` — Organizer/Admin problem CRUD with reference-solution verification
- `GET /api/staff/analytics` — Platform telemetry, language/mode popularity, contest metrics, and top performers
