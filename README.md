# Attack on Code

A colorful, gamified competitive programming arena built with **Next.js (App Router, JavaScript & JSX)** where students solve **150 curated coding challenges**, rescue their **hanging stickman** test case by test case, run code against a **real server-side compiler judge**, earn XP and rating tiers, and compete on live class leaderboards.

---

## Highlights

- **Hanging Stickman Rescue Stage** — Positioned at the top of the coding arena above a glowing plasma pit. Every passing test case hoists your stickman higher toward the Golden Victory Deck (`+1 HP` and combo multiplier); any Wrong Answer, TLE, Runtime Error, or Compile Error snaps the grapple cable and drops him into the pit.
- **150 Function-Oriented Challenges (900 Test Cases)** — Complete Top 150 problem catalog organized across 23 topics (`Array / String`, `Two Pointers`, `Sliding Window`, `Hashmap`, `Stack`, `Trees`, `Graphs`, `Dynamic Programming`, and more). Every problem opens with an empty function stub and includes public + hidden test cases, constraints, examples, and strategy hints.
- **Real Server-Side Multi-Language Judge** — Compiles and executes user functions inside isolated temporary sandboxes using **Python 3 (`python3 -I`)**, **C++ 20 (`g++`)**, **C 17 (`gcc`)**, and **Java 21** diagnostics, with exact line/column compiler errors, stdout capture, CPU timeout protection, and blocked-construct guards.
- **Separate Student & Staff/Admin Portals** — Dual authentication supporting **User ID + Password** (`scrypt` hashing, brute-force lockout, password change, forgot/reset password flow, and one-time Admin bootstrap) plus **Google Sign-In** (Firebase Auth popup verified server-side via `firebase-admin`).
- **PostgreSQL Persistence & Live Leaderboards** — Backed by **Cloud SQL (PostgreSQL)** and **Drizzle ORM** for user profiles, sessions, submissions, contests, student squads, and live Hall of Slayers rankings (`Recruit` → `Scout` → `Vanguard` → `Captain` → `Titan Slayer`).
- **Staff Contest Studio & Admin Role Management** — Organizers and Admins can create timed contests from the 150-problem bank, assign student squads, generate 8-character join codes, inspect squad analytics, provision staff accounts, and manage user roles.
- **Arcade Polish** — Synthesized Web Audio 8-bit sound effects (toggleable) and optional CRT scanline mode.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Server & Client Components) — **JavaScript & JSX only** (no TypeScript)
- **UI & Styling:** React 19, Tailwind CSS v4 (`@tailwindcss/postcss`), Lucide Icons
- **Database & ORM:** Cloud SQL (PostgreSQL), `pg`, Drizzle ORM (`drizzle-orm`)
- **Authentication:** `scrypt` password hashing + `HttpOnly; Secure; SameSite=None; Partitioned` server sessions + Firebase Google Sign-In (`firebase` & `firebase-admin`)
- **Code Execution:** Isolated server-side sandbox running `python3`, `g++`, `gcc`, and Java diagnostics
- **Audio:** Web Audio API procedural 8-bit sound engine

---

## Getting Started Locally

### Prerequisites

- Node.js 20+
- PostgreSQL (or Google Cloud SQL Auth Proxy)
- Local compilers for the server judge: `python3`, `g++`, `gcc`
- Optional: Firebase project with Google Sign-In enabled (`firebase-applet-config.json`)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and configure your environment values:

- `DATABASE_URL` (or `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) — PostgreSQL connection settings
- `APP_URL` — Public application URL used when generating password reset links
- `RESEND_API_KEY` + `MAIL_FROM` (or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) — Optional email delivery for password reset links
- `ADMIN_BOOTSTRAP_SECRET` — Optional passcode required for the one-time initial Admin setup

### 3. Run the development server

```bash
npm run dev
```

The application runs on `http://localhost:3000`.

### 4. Lint, Build & Start Production

```bash
npm run lint
npm run build
npm run start
```

---

## Project Structure

```text
├── app/
│   ├── layout.jsx                    # Root Server Component layout & Google Fonts
│   ├── page.jsx                      # Server Component entry (resolves initial session)
│   ├── globals.css                   # Tailwind CSS v4 & arcade animations
│   └── api/                          # Next.js App Router Route Handlers (Node runtime)
│       ├── health/route.js           # Server & compiler availability health check
│       ├── app-state/route.js        # Authenticated leaderboard, contests, squads & submissions
│       ├── judge/route.js            # Real multi-language compiler & test runner endpoint
│       ├── submissions/route.js      # Persist verdicts, XP & rating updates
│       ├── contests/route.js         # Create contests (Organizer / Admin)
│       ├── batches/route.js          # Create student squads (Organizer / Admin)
│       ├── auth/
│       │   ├── me/route.js           # Current session & portal bootstrap status
│       │   ├── register/route.js     # Student account registration
│       │   ├── login/route.js        # Portal-enforced User ID + Password sign-in
│       │   ├── google/route.js       # Server-verified Google Sign-In
│       │   ├── logout/route.js       # Session revocation & cookie clearing
│       │   ├── setup-admin/route.js  # One-time initial Admin bootstrap
│       │   ├── change-password/route.js
│       │   ├── forgot-password/route.js
│       │   └── reset-password/route.js
│       └── admin/
│           ├── users/route.js        # Admin user directory
│           ├── users/[id]/role/route.js  # Role assignment (Admin only)
│           └── create-staff/route.js # Provision Organizer/Admin accounts
├── components/
│   ├── AttackOnCodeApp.jsx           # Main interactive application shell
│   ├── LoginGate.jsx                 # Separate Student & Staff/Admin login portals
│   ├── AccountSecurityModal.jsx      # Password rotation modal
│   ├── ProblemsListView.jsx          # 150-problem directory, topic & difficulty filters
│   ├── ArenaView.jsx                 # Split-pane editor, compiler diagnostics & test console
│   ├── StickmanStage.jsx             # Animated hanging stickman rescue stage
│   ├── LeaderboardView.jsx           # Hall of Slayers podium & live rankings
│   ├── StudentDashboard.jsx          # Join contests by code/link & submission history
│   ├── StaffStudioView.jsx           # Contest builder, squad analytics & Admin role panel
│   └── ErrorBoundary.jsx             # Client runtime error fallback
├── data/
│   ├── top150Catalog.js              # 150 function-oriented challenges & 900 test cases
│   └── platformData.js               # Default contests, squads, and rating tiers
├── db/
│   ├── schema.js                     # Drizzle PostgreSQL schema (6 tables)
│   ├── index.js                      # PostgreSQL connection pool & Drizzle instance
│   └── drizzle.config.js             # Drizzle Kit configuration
├── lib/
│   ├── server/
│   │   ├── authSecurity.js           # Sessions, scrypt, CSRF, rate limiting & RBAC guards
│   │   ├── judgeService.js           # Isolated Python, C++, C & Java judge engine
│   │   ├── firebaseAdmin.js          # Server-side Google ID token verification
│   │   └── emailService.js           # Password reset email transport (Resend / SMTP)
│   └── client/
│       ├── apiClient.js              # Fetch helper with CSRF header & password strength check
│       ├── googleAuth.js             # Client Google Sign-In popup helper
│       ├── judgeEngine.js            # Arena scoring & `/api/judge` client bridge
│       └── soundEngine.js            # Procedural Web Audio 8-bit SFX engine
├── public/images/                    # Arena hero banners & pixel trophy artwork
├── scripts/dev.js                    # Next.js development server launcher
├── next.config.mjs                   # Next.js standalone & security header configuration
└── jsconfig.json                     # `@/*` import path alias configuration
```

---

## Security & Architecture Notes

- **Session Security:** Auth tokens are hashed with SHA-256 before storage in PostgreSQL and delivered via `HttpOnly; Secure; SameSite=None; Partitioned` cookies, revoked immediately on logout or password reset.
- **CSRF & Rate Limiting:** All mutating API routes verify `X-Requested-With: XMLHttpRequest` and matching `Origin` headers, with sliding-window rate limits on authentication and judge routes.
- **Strict Server-Side RBAC:** Student, Organizer, and Admin boundaries are enforced on every server Route Handler; self-registration always assigns the `student` role, and portal separation prevents cross-portal logins.
- **Isolated Code Execution:** User code is checked against blocked OS/process constructs and executed inside ephemeral temporary directories with strict memory and CPU timeouts.
