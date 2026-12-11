import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { batches, contests, submissions, users } from '@/db/schema.js';
import { requireAuth } from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_LANGUAGES = new Set(['python', 'cpp', 'java', 'c']);

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const me = auth.user;

    const [lbUsers, mySubs, dbContests, dbBatches] = await Promise.all([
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
        })
        .from(users)
        .orderBy(desc(users.totalScore), desc(users.rating))
        .limit(100),
      db
        .select()
        .from(submissions)
        .where(eq(submissions.userDbId, me.id))
        .orderBy(desc(submissions.createdAt))
        .limit(50),
      db.select().from(contests).orderBy(desc(contests.createdAt)).limit(50),
      db.select().from(batches).orderBy(desc(batches.createdAt)).limit(50),
    ]);

    return NextResponse.json({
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
        totalProblems: 150,
        totalScore: u.totalScore,
        avgRuntimeMs: u.avgRuntimeMs,
        bestComplexity: 'O(n)',
        lastSubmissionMin: 1,
        primaryLanguage: VALID_LANGUAGES.has(u.preferredLanguage) ? u.preferredLanguage : 'python',
        rankDelta: 0,
        livesEarned: u.livesEarned,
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
        memoryKb: 4200,
        complexity: s.complexity,
        score: s.score,
        submittedAt: s.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        code: s.code,
      })),
      contests: dbContests.map((c) => ({
        id: c.id,
        title: c.title,
        joinCode: c.joinCode,
        inviteUrl: `https://attackoncode.gg/join/${c.joinCode}`,
        status: c.status,
        durationMinutes: c.durationMinutes,
        elapsedMinutes: 0,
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
      })),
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
