# Attack on Code

A colorful, gamified competitive programming arena where students solve **150 curated coding challenges**, rescue their **hanging stickman** test case by test case, earn XP and rating tiers, and compete on live class leaderboards.

---

## Highlights

- **Hanging Stickman Rescue Stage** — Positioned at the top of the coding arena above a glowing plasma pit. Every passing test case hoists your stickman higher toward the Golden Victory Deck (`+1 HP` and combo multiplier); any Wrong Answer, TLE, Runtime Error, or Compile Error snaps the grapple cable and drops him into the pit.
- **150 Function-Oriented Challenges** — Complete Top 150 problem catalog organized across 23 topics (`Array / String`, `Two Pointers`, `Sliding Window`, `Hashmap`, `Stack`, `Trees`, `Graphs`, `Dynamic Programming`, and more). Each problem opens with an empty LeetCode-style function stub so participants write their own solution from scratch.
- **Multi-Language Arena** — Supports **Python 3**, **C++ 20**, **Java 21**, and **C 17** with interactive public test cases, custom test-case creation, runtime/complexity feedback, and strategy hints.
- **User-Specific Accounts & Live Sync** — Powered by Firebase Google Sign-In and Cloud Firestore. Each student has persistent solved-problem tracking, submission history, battle streaks, XP, and Codeforces-inspired rating tiers (`Recruit` → `Scout` → `Vanguard` → `Captain` → `Titan Slayer`).
- **Contests & Staff Studio** — Organizers can create timed contests from the 150-problem bank, assign student squads, generate 8-character join codes and invite links, and review squad performance analytics.
- **Arcade Polish** — Synthesized Web Audio 8-bit sound effects (toggleable) and optional CRT scanline mode, with zero full-page reloads.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Auth & Persistence:** Firebase Authentication (Google Sign-In) & Cloud Firestore with hardened security rules (`firestore.rules`)
- **Audio:** Web Audio API procedural 8-bit sound engine

---

## Getting Started Locally

### Prerequisites

- Node.js 20+
- A Firebase project with **Google Sign-In** and **Cloud Firestore** enabled

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Firebase

Ensure `firebase-applet-config.json` in the project root contains your Firebase web app config and Firestore database ID:

```json
{
  "projectId": "your-project-id",
  "appId": "your-app-id",
  "apiKey": "your-api-key",
  "authDomain": "your-project-id.firebaseapp.com",
  "firestoreDatabaseId": "your-database-id"
}
```

### 3. Run the development server

```bash
npm run dev
```

The app runs on `http://localhost:3000`.

### 4. Type-check & Production Build

```bash
npm run lint
npm run build
```

---

## Project Structure

```text
├── firebase-blueprint.json   # Firestore entity & collection schema blueprint
├── firestore.rules           # Production Firestore security rules
├── index.html                # HTML entry point & fonts
├── src/
│   ├── App.tsx               # Main SPA shell, Firebase Auth & Firestore sync
│   ├── firebase.ts           # Firebase SDK init & structured error handler
│   ├── types.ts              # Shared TypeScript models
│   ├── components/
│   │   ├── LoginGate.tsx         # Google Sign-In landing screen
│   │   ├── ProblemsListView.tsx  # 150-problem mission directory & filters
│   │   ├── ArenaView.tsx         # Split-pane function editor & test cases
│   │   ├── StickmanStage.tsx     # Animated hanging stickman rescue stage
│   │   ├── LeaderboardView.tsx   # Hall of Slayers podium & live rankings
│   │   ├── StudentDashboard.tsx  # Contests join flow & submission log
│   │   ├── StaffStudioView.tsx   # Contest builder & squad analytics
│   │   └── ErrorBoundary.tsx     # Runtime error fallback boundary
│   ├── data/
│   │   ├── top150Catalog.ts      # 150 function-oriented problems & test cases
│   │   └── platformData.ts       # Seeded contests, squads, and rating tiers
│   └── utils/
│       ├── judgeEngine.ts        # Function-oriented code validation & scoring
│       └── soundEngine.ts        # Web Audio API 8-bit sound effects
```

---

## Firestore Security Rules

Security rules are defined in `firestore.rules` with PII isolation (`/users/{uid}` is owner/admin-only while `/leaderboard/{uid}` stores only public gaming stats) and strict payload validation. Review and deploy them to your Firebase project before public rollout.
