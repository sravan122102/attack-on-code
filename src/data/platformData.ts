import { Batch, Contest, LeaderboardEntry, Problem, SubmissionRecord } from '../types';
import { buildTop150Problems } from './top150Catalog';

export const INITIAL_BATCHES: Batch[] = [
  {
    id: 'batch-scouts',
    name: 'SCOUT-2026',
    cohort: 'Fall Algorithms Regiment',
    studentCount: 48,
    avgScore: 2240,
    acceptanceRate: 76,
    topLanguage: 'python',
  },
  {
    id: 'batch-vanguard',
    name: 'VANGUARD-PRO',
    cohort: 'ICPC Varsity Squad',
    studentCount: 24,
    avgScore: 2810,
    acceptanceRate: 88,
    topLanguage: 'cpp',
  },
  {
    id: 'batch-garrison',
    name: 'GARRISON-JAVA',
    cohort: 'Data Structures Track',
    studentCount: 56,
    avgScore: 1920,
    acceptanceRate: 70,
    topLanguage: 'java',
  },
  {
    id: 'batch-systems',
    name: 'TITAN-C',
    cohort: 'Systems & Compilers',
    studentCount: 32,
    avgScore: 2390,
    acceptanceRate: 81,
    topLanguage: 'c',
  },
];

// Complete 150-problem bank from user's uploaded SQLite database (function-oriented empty stubs)
export const INITIAL_PROBLEMS: Problem[] = buildTop150Problems();

export const INITIAL_CONTESTS: Contest[] = [
  {
    id: 'contest-titan-14',
    title: 'Wall Maria Blitz #14',
    joinCode: 'TITAN14',
    inviteUrl: 'https://attackoncode.gg/join/TITAN14',
    status: 'Live',
    durationMinutes: 120,
    elapsedMinutes: 32,
    assignedBatchIds: ['batch-scouts', 'batch-vanguard', 'batch-garrison', 'batch-systems'],
    problemIds: ['lc-1', 'lc-20', 'lc-42', 'lc-53', 'lc-121', 'lc-200'],
    scoringWeights: {
      basePoints: 500,
      timeDecayPerMin: 2,
      runtimeBonusMax: 120,
      complexityBonusMax: 150,
    },
    participantCount: 154,
  },
  {
    id: 'contest-scout-99',
    title: 'Dynamic Programming Siege Cup',
    joinCode: 'SCOUT99',
    inviteUrl: 'https://attackoncode.gg/join/SCOUT99',
    status: 'Upcoming',
    durationMinutes: 90,
    elapsedMinutes: 0,
    assignedBatchIds: ['batch-vanguard', 'batch-scouts'],
    problemIds: ['lc-70', 'lc-198', 'lc-322', 'lc-300', 'lc-72'],
    scoringWeights: {
      basePoints: 600,
      timeDecayPerMin: 3,
      runtimeBonusMax: 150,
      complexityBonusMax: 180,
    },
    participantCount: 74,
  },
];

export const INITIAL_LEADERBOARD: LeaderboardEntry[] = [
  {
    userId: 'seed-1',
    handle: 'levi_ackerman',
    displayName: 'Kenji Tanaka',
    batchId: 'batch-vanguard',
    batchName: 'VANGUARD-PRO',
    rating: 2240,
    xp: 9850,
    streak: 19,
    solvedCount: 42,
    solvedIds: ['lc-1', 'lc-20', 'lc-42', 'lc-53', 'lc-200'],
    totalProblems: 150,
    totalScore: 3680,
    avgRuntimeMs: 14,
    bestComplexity: 'O(n)',
    lastSubmissionMin: 24,
    primaryLanguage: 'cpp',
    rankDelta: 0,
    livesEarned: 144,
  },
  {
    userId: 'seed-2',
    handle: 'mikasa_py',
    displayName: 'Priya Nair',
    batchId: 'batch-scouts',
    batchName: 'SCOUT-2026',
    rating: 1960,
    xp: 7420,
    streak: 14,
    solvedCount: 35,
    solvedIds: ['lc-1', 'lc-20', 'lc-53', 'lc-121'],
    totalProblems: 150,
    totalScore: 3120,
    avgRuntimeMs: 22,
    bestComplexity: 'O(n)',
    lastSubmissionMin: 29,
    primaryLanguage: 'python',
    rankDelta: 1,
    livesEarned: 118,
  },
  {
    userId: 'seed-3',
    handle: 'armin_dp',
    displayName: 'Mateo Kovacs',
    batchId: 'batch-systems',
    batchName: 'TITAN-C',
    rating: 1825,
    xp: 6310,
    streak: 9,
    solvedCount: 28,
    solvedIds: ['lc-1', 'lc-20', 'lc-42'],
    totalProblems: 150,
    totalScore: 2790,
    avgRuntimeMs: 16,
    bestComplexity: 'O(n)',
    lastSubmissionMin: 31,
    primaryLanguage: 'c',
    rankDelta: -1,
    livesEarned: 96,
  },
  {
    userId: 'seed-4',
    handle: 'hange_bits',
    displayName: 'Elena Vance',
    batchId: 'batch-garrison',
    batchName: 'GARRISON-JAVA',
    rating: 1640,
    xp: 5180,
    streak: 7,
    solvedCount: 21,
    solvedIds: ['lc-1', 'lc-53'],
    totalProblems: 150,
    totalScore: 2310,
    avgRuntimeMs: 29,
    bestComplexity: 'O(n log n)',
    lastSubmissionMin: 35,
    primaryLanguage: 'java',
    rankDelta: 2,
    livesEarned: 72,
  },
  {
    userId: 'seed-5',
    handle: 'erwin_graph',
    displayName: 'Rohan Mehta',
    batchId: 'batch-scouts',
    batchName: 'SCOUT-2026',
    rating: 1490,
    xp: 4120,
    streak: 5,
    solvedCount: 16,
    solvedIds: ['lc-1', 'lc-20'],
    totalProblems: 150,
    totalScore: 1890,
    avgRuntimeMs: 31,
    bestComplexity: 'O(n)',
    lastSubmissionMin: 40,
    primaryLanguage: 'python',
    rankDelta: 0,
    livesEarned: 54,
  },
];

export const INITIAL_SUBMISSIONS: SubmissionRecord[] = [];

export function getRatingTier(rating: number): {
  name: string;
  color: string;
  bg: string;
} {
  if (rating >= 2100) {
    return { name: 'Titan Slayer', color: 'text-[#F43F8E]', bg: 'bg-[#F43F8E]/15' };
  }
  if (rating >= 1800) {
    return { name: 'Captain', color: 'text-[#FACC15]', bg: 'bg-[#FACC15]/15' };
  }
  if (rating >= 1500) {
    return { name: 'Vanguard', color: 'text-[#A855F7]', bg: 'bg-[#A855F7]/15' };
  }
  if (rating >= 1200) {
    return { name: 'Scout', color: 'text-[#22D3EE]', bg: 'bg-[#22D3EE]/15' };
  }
  return { name: 'Recruit', color: 'text-[#34D399]', bg: 'bg-[#34D399]/15' };
}
