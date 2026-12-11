export type Language = 'python' | 'cpp' | 'java' | 'c';

export type Verdict =
  | 'IDLE'
  | 'COMPILING'
  | 'RUNNING'
  | 'ACCEPTED'
  | 'WRONG_ANSWER'
  | 'TIME_LIMIT_EXCEEDED'
  | 'RUNTIME_ERROR'
  | 'COMPILE_ERROR';

export type NavView = 'problems' | 'arena' | 'leaderboard' | 'contests' | 'staff';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  handle: string;
  role: 'student' | 'staff';
  batchName: string;
  preferredLanguage: Language;
  photoURL?: string;
}

export interface TestCase {
  id: string;
  label: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  weightMs: number;
}

export interface CodeDiagnostic {
  severity: 'error' | 'warning';
  line: number;
  column?: number;
  message: string;
  codeLine?: string;
  caret?: string;
  errorType?: string;
}

export interface TestCaseResult {
  testCaseId: string;
  label: string;
  input: string;
  status: 'PENDING' | 'RUNNING' | 'PASSED' | 'FAILED' | 'TLE' | 'RE';
  runtimeMs?: number;
  memoryKb?: number;
  actualOutput?: string;
  expectedOutput?: string;
  stdout?: string;
  isHidden: boolean;
}

export interface Problem {
  id: string;
  code: string;
  lcNumber: number;
  index: number;
  title: string;
  subject: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  maxPoints: number;
  xpReward: number;
  acceptanceRate: number;
  timeLimitMs: number;
  memoryLimitMb: number;
  targetComplexity: string;
  methodName: string;
  tags: string[];
  statement: string;
  hint: string;
  constraints: string[];
  examples: { input: string; output: string; explanation: string }[];
  testCases: TestCase[];
  starterCode: Record<Language, string>;
}

export interface Batch {
  id: string;
  name: string;
  cohort: string;
  studentCount: number;
  avgScore: number;
  acceptanceRate: number;
  topLanguage: Language;
}

export interface Contest {
  id: string;
  title: string;
  joinCode: string;
  inviteUrl: string;
  status: 'Live' | 'Upcoming' | 'Ended';
  durationMinutes: number;
  elapsedMinutes: number;
  assignedBatchIds: string[];
  problemIds: string[];
  scoringWeights: {
    basePoints: number;
    timeDecayPerMin: number;
    runtimeBonusMax: number;
    complexityBonusMax: number;
  };
  participantCount: number;
  createdBy?: string;
}

export interface ScoreBreakdown {
  basePoints: number;
  timePenalty: number;
  runtimeBonus: number;
  complexityBonus: number;
  totalScore: number;
  xpEarned: number;
  ratingDelta: number;
  detectedComplexity: string;
}

export interface SubmissionRecord {
  id: string;
  userId?: string;
  contestId: string;
  problemId: string;
  problemCode: string;
  problemTitle: string;
  language: Language;
  verdict: Exclude<Verdict, 'IDLE' | 'COMPILING' | 'RUNNING'>;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  memoryKb: number;
  complexity: string;
  score: number;
  submittedAt: string;
  code: string;
}

export interface LeaderboardEntry {
  userId: string;
  handle: string;
  displayName: string;
  batchId: string;
  batchName: string;
  rating: number;
  xp: number;
  streak: number;
  solvedCount: number;
  solvedIds: string[];
  totalProblems: number;
  totalScore: number;
  avgRuntimeMs: number;
  bestComplexity: string;
  lastSubmissionMin: number;
  primaryLanguage: Language;
  rankDelta: number;
  livesEarned: number;
  isCurrentUser?: boolean;
  justUpdated?: boolean;
}
