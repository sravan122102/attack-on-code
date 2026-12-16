import { NextResponse } from 'next/server';
import { and, desc, eq, gt } from 'drizzle-orm';
import { db } from '@/db/index.js';
import {
  activeGameSessions,
  batches,
  contestRegistrations,
  contests,
  gameRuns,
  submissions,
  users,
} from '@/db/schema.js';
import { requireAuth } from '@/lib/server/authSecurity.js';
import { getContestPhase } from '@/lib/server/contestEngine.js';
import { getAllServerProblems } from '@/lib/server/problemsCatalogServer.js';
import { stripProblemForClient } from '@/data/catalog/catalogFactory.js';
import { getDailyQuestProblem, getUtcDateKey } from '@/lib/shared/gameDefinitions.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_LANGUAGES = new Set(['python', 'cpp', 'cpp17', 'cpp20', 'cpp23', 'c', 'javascript', 'java']);

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const me = auth.user;
    const now = new Date();
    const allProblems = await getAllServerProblems();
    const totalProblems = allProblems.length;
    const problemMap = new Map(allProblems.map((p) => [p.id, p]));
    const dailyQuest = getDailyQuestProblem(allProblems, getUtcDateKey());
    const weeklyPool = allProblems.slice(0, 5).map((p) => p.id);

    const [lbUsers, mySubs, myRuns, dbContests, dbBatches, myRegs, activeSessionRows] =
      await Promise.all([
        db
          .select({
            id: users.id,
            userId: users.userId,
            fullName: users.fullName,
            role: users.role,
            batchName: users.batchName,
            rating: users.rating,
            xp: users.xp,
            streak: users.streak,
            solvedIds: users.solvedIds,
            livesEarned: users.livesEarned,
            totalScore: users.totalScore,
            avgRuntimeMs: users.avgRuntimeMs,
            preferredLanguage: users.preferredLanguage,
            comboStreak: users.comboStreak,
            bestCombo: users.bestCombo,
            survivalBest: users.survivalBest,
            timeAttackBest: users.timeAttackBest,
            bossesDefeated: users.bossesDefeated,
            achievements: users.achievements,
            currentStage: users.currentStage,
          })
          .from(users)
          .orderBy(desc(users.totalScore), desc(users.rating))
          .limit(100),
        db
          .select()
          .from(submissions)
          .where(eq(submissions.userDbId, me.id))
          .orderBy(desc(submissions.createdAt))
          .limit(60),
        db
          .select()
          .from(gameRuns)
          .where(eq(gameRuns.userDbId, me.id))
          .orderBy(desc(gameRuns.createdAt))
          .limit(35),
        db.select().from(contests).orderBy(desc(contests.createdAt)).limit(50),
        db.select().from(batches).orderBy(desc(batches.createdAt)).limit(50),
        db
          .select({ contestId: contestRegistrations.contestId })
          .from(contestRegistrations)
          .where(eq(contestRegistrations.userDbId, me.id)),
        db
          .select()
          .from(activeGameSessions)
          .where(
            and(
              eq(activeGameSessions.userDbId, me.id),
              eq(activeGameSessions.status, 'ACTIVE'),
              gt(activeGameSessions.expiresAt, now)
            )
          )
          .orderBy(desc(activeGameSessions.updatedAt))
          .limit(1),
      ]);

    const regSet = new Set(myRegs.map((r) => r.contestId));
    const activeSession = activeSessionRows[0] || null;

    const customProblemsClient = allProblems
      .filter((p) => p.id.startsWith('custom-') || p.isCustom)
      .map(stripProblemForClient);

    return NextResponse.json({
      totalProblems,
      dailyQuestProblemId: dailyQuest?.id || 'lc-1',
      weeklyChallengeProblemIds: weeklyPool,
      user: me,
      activeGameSession: activeSession
        ? {
            id: activeSession.id,
            mode: activeSession.mode,
            stageNumber: activeSession.stageNumber,
            problemId: activeSession.problemId,
            state: activeSession.stateJson,
            startedAt:
              activeSession.startedAt instanceof Date
                ? activeSession.startedAt.toISOString()
                : activeSession.startedAt,
          }
        : null,
      customProblems: customProblemsClient,
      leaderboard: lbUsers.map((u) => ({
        userId: u.userId,
        handle: u.userId,
        displayName: u.fullName,
        batchId: 'batch-scouts',
        batchName: u.batchName,
        rating: u.rating,
        xp: u.xp,
        streak: u.streak,
        solvedCount: Array.isArray(u.solvedIds) ? u.solvedIds.length : 0,
        solvedIds: Array.isArray(u.solvedIds) ? u.solvedIds : [],
        totalProblems,
        totalScore: u.totalScore,
        avgRuntimeMs: u.avgRuntimeMs,
        bestComplexity: 'O(n)',
        lastSubmissionMin: 1,
        primaryLanguage: VALID_LANGUAGES.has(u.preferredLanguage) ? u.preferredLanguage : 'python',
        rankDelta: 0,
        livesEarned: u.livesEarned,
        comboStreak: Number(u.comboStreak) || 0,
        bestCombo: Number(u.bestCombo) || 0,
        survivalBest: Number(u.survivalBest) || 0,
        timeAttackBest: Number(u.timeAttackBest) || 0,
        bossesDefeated: Number(u.bossesDefeated) || 0,
        achievementsCount: Array.isArray(u.achievements) ? u.achievements.length : 0,
        currentStage: Number(u.currentStage) || 1,
        isCurrentUser: u.id === me.id,
      })),
      submissions: mySubs.map((s) => ({
        id: s.id,
        userId: me.userId,
        contestId: s.contestId,
        problemId: s.problemId,
        problemCode: s.problemCode,
        problemTitle: s.problemTitle,
        language: s.language,
        verdict: s.verdict,
        passedCount: s.passedCount,
        totalCount: s.totalCount,
        runtimeMs: s.runtimeMs,
        memoryKb: Number(s.memoryKb) || 0,
        compileMs: Number(s.compileMs) || 0,
        compilerVersion: s.compilerVersion || '',
        judgeVersion: s.judgeVersion || '2.0.0',
        partialScore: s.partialScore,
        maxPartialScore: s.maxPartialScore,
        complexity: s.complexity,
        score: s.score,
        gameMode: s.gameMode || 'rescue',
        xpEarned: Number(s.xpEarned) || 0,
        stageNumber: Number(s.stageNumber) || 1,
        comboMultiplier: Number(s.comboMultiplier) || 1,
        submittedAt:
          s.createdAt instanceof Date
            ? s.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : String(s.createdAt || ''),
        code: s.code,
      })),
      gameRuns: myRuns.map((r) => {
        const p = problemMap.get(r.problemId);
        return {
          id: r.id,
          mode: r.mode,
          stageNumber: r.stageNumber,
          problemId: r.problemId,
          problemCode: p?.code || r.problemId,
          problemTitle: p?.title || r.problemId,
          verdict: r.verdict,
          score: r.score,
          xpEarned: r.xpEarned,
          comboPeak: r.comboPeak,
          survivalWave: r.survivalWave,
          durationSec: r.durationSec,
          createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt || ''),
        };
      }),
      contests: dbContests.map((c) => {
        const phase = getContestPhase(c, now);
        return {
          id: c.id,
          title: c.title,
          description: c.description,
          joinCode: c.joinCode,
          inviteUrl: `https://attackoncode.gg/join/${c.joinCode}`,
          status: phase.status,
          durationMinutes: c.durationMinutes,
          startTime: c.startTime instanceof Date ? c.startTime.toISOString() : c.startTime,
          endTime: c.endTime instanceof Date ? c.endTime.toISOString() : c.endTime,
          startsInSec: phase.startsInSec,
          remainingSec: phase.remainingSec,
          elapsedMinutes: Math.floor(phase.elapsedSec / 60),
          isSubmissionOpen: phase.isSubmissionOpen,
          ratingEnabled: Boolean(c.ratingEnabled),
          ratingFinalizedAt: c.ratingFinalizedAt,
          isRegistered: regSet.has(c.id),
          assignedBatchIds:
            Array.isArray(c.assignedBatchIds) && c.assignedBatchIds.length > 0
              ? c.assignedBatchIds
              : ['batch-scouts'],
          problemIds: Array.isArray(c.problemIds) ? c.problemIds : ['lc-1'],
          scoringWeights: {
            basePoints: 500,
            timeDecayPerMin: 2,
            runtimeBonusMax: 120,
            complexityBonusMax: 150,
          },
          participantCount: c.participantCount,
        };
      }),
      batches: dbBatches.map((b) => ({
        id: b.id,
        name: b.name,
        cohort: b.cohort,
        studentCount: b.studentCount,
        avgScore: b.avgScore,
        acceptanceRate: b.acceptanceRate,
        topLanguage: VALID_LANGUAGES.has(b.topLanguage) ? b.topLanguage : 'python',
      })),
    });
  } catch (err) {
    console.error('GET /api/app-state failed:', err);
    return NextResponse.json({ error: 'Unable to load arena data.' }, { status: 500 });
  }
}
