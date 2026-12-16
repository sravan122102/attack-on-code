import { NextResponse } from 'next/server';
import { asc, desc, eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { contestParticipants, submissions, users } from '@/db/schema.js';
import { requireAuth } from '@/lib/server/authSecurity.js';
import { getAllServerProblems } from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_TABS = new Set(['global', 'weekly', 'monthly', 'contest', 'xp', 'rating']);
const VALID_LANGUAGES = new Set(['python', 'cpp', 'cpp17', 'cpp20', 'cpp23', 'c', 'javascript', 'java']);

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const me = auth.user;
    const url = new URL(request.url);
    const rawTab = url.searchParams.get('tab') || 'global';
    const tab = VALID_TABS.has(rawTab) ? rawTab : 'global';
    const batch = url.searchParams.get('batch') || 'ALL';
    const language = url.searchParams.get('language') || 'ALL';
    const contestId = url.searchParams.get('contestId') || '';
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50)));

    const allProblems = await getAllServerProblems();
    const totalProblems = allProblems.length;

    const [allUsers, recentSubs, contestPartRows] = await Promise.all([
      db
        .select({
          id: users.id,
          userId: users.userId,
          fullName: users.fullName,
          batchName: users.batchName,
          rating: users.rating,
          xp: users.xp,
          streak: users.streak,
          comboStreak: users.comboStreak,
          bestCombo: users.bestCombo,
          survivalBest: users.survivalBest,
          bossesDefeated: users.bossesDefeated,
          achievements: users.achievements,
          currentStage: users.currentStage,
          solvedIds: users.solvedIds,
          totalScore: users.totalScore,
          avgRuntimeMs: users.avgRuntimeMs,
          preferredLanguage: users.preferredLanguage,
          livesEarned: users.livesEarned,
        })
        .from(users)
        .orderBy(desc(users.totalScore), desc(users.rating))
        .limit(250),
      db
        .select({
          userDbId: submissions.userDbId,
          contestId: submissions.contestId,
          problemId: submissions.problemId,
          verdict: submissions.verdict,
          score: submissions.score,
          xpEarned: submissions.xpEarned,
          runtimeMs: submissions.runtimeMs,
          createdAt: submissions.createdAt,
        })
        .from(submissions)
        .orderBy(desc(submissions.createdAt))
        .limit(2000),
      tab === 'contest' && contestId
        ? db
            .select()
            .from(contestParticipants)
            .where(eq(contestParticipants.contestId, contestId))
            .orderBy(
              desc(contestParticipants.solvedCount),
              desc(contestParticipants.totalScore),
              asc(contestParticipants.penaltySec)
            )
        : Promise.resolve([]),
    ]);

    const contestPartMap = new Map(contestPartRows.map((p) => [p.userDbId, p]));

    const nowMs = Date.now();
    const weekCutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
    const monthCutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;

    // Aggregate per-user period metrics from verified submissions
    const periodMap = new Map();
    for (const s of recentSubs) {
      const createdMs = s.createdAt instanceof Date ? s.createdAt.getTime() : Date.parse(s.createdAt || '') || nowMs;
      if (tab === 'weekly' && createdMs < weekCutoffMs) continue;
      if (tab === 'monthly' && createdMs < monthCutoffMs) continue;
      if (tab === 'contest' && contestId && s.contestId !== contestId) continue;

      if (!periodMap.has(s.userDbId)) {
        periodMap.set(s.userDbId, {
          score: 0,
          xp: 0,
          acceptedSet: new Set(),
          totalRuntime: 0,
          acceptedCount: 0,
        });
      }
      const stat = periodMap.get(s.userDbId);
      if (s.verdict === 'ACCEPTED') {
        stat.score += Number(s.score) || 0;
        stat.xp += Number(s.xpEarned) || 0;
        stat.acceptedSet.add(s.problemId);
        stat.totalRuntime += Number(s.runtimeMs) || 0;
        stat.acceptedCount += 1;
      }
    }

    let entries = allUsers.map((u) => {
      const pStat = periodMap.get(u.id);
      const cp = contestPartMap.get(u.id);
      const solvedIds = Array.isArray(u.solvedIds) ? u.solvedIds : [];
      const primaryLanguage = VALID_LANGUAGES.has(u.preferredLanguage) ? u.preferredLanguage : 'python';

      const displayScore =
        tab === 'contest' && cp
          ? Number(cp.totalScore) || 0
          : tab === 'weekly' || tab === 'monthly' || tab === 'contest'
          ? pStat?.score || 0
          : Number(u.totalScore) || 0;

      const displaySolvedCount =
        tab === 'contest' && cp
          ? Number(cp.solvedCount) || 0
          : tab === 'weekly' || tab === 'monthly' || tab === 'contest'
          ? pStat?.acceptedSet.size || 0
          : solvedIds.length;

      return {
        userId: u.userId,
        handle: u.userId,
        displayName: u.fullName,
        batchId: 'batch-scouts',
        batchName: u.batchName,
        rating: Number(u.rating) || 1200,
        xp: tab === 'weekly' || tab === 'monthly' ? pStat?.xp || 0 : Number(u.xp) || 0,
        totalXp: Number(u.xp) || 0,
        streak: Number(u.streak) || 1,
        comboStreak: Number(u.comboStreak) || 0,
        bestCombo: Number(u.bestCombo) || 0,
        survivalBest: Number(u.survivalBest) || 0,
        bossesDefeated: Number(u.bossesDefeated) || 0,
        achievementsCount: Array.isArray(u.achievements) ? u.achievements.length : 0,
        currentStage: Number(u.currentStage) || 1,
        solvedCount: displaySolvedCount,
        solvedIds,
        totalProblems,
        totalScore: displayScore,
        avgRuntimeMs:
          pStat && pStat.acceptedCount > 0
            ? Math.round(pStat.totalRuntime / pStat.acceptedCount)
            : Number(u.avgRuntimeMs) || 0,
        bestComplexity: 'O(n)',
        primaryLanguage,
        livesEarned: Number(u.livesEarned) || 0,
        isCurrentUser: u.id === me.id,
      };
    });

    if (batch !== 'ALL') {
      entries = entries.filter((e) => e.batchName === batch);
    }
    if (language !== 'ALL') {
      entries = entries.filter((e) => e.primaryLanguage === language);
    }
    if (search) {
      entries = entries.filter(
        (e) =>
          e.displayName.toLowerCase().includes(search) ||
          e.handle.toLowerCase().includes(search) ||
          e.batchName.toLowerCase().includes(search)
      );
    }

    entries.sort((a, b) => {
      if (tab === 'xp') return b.totalXp - a.totalXp || b.rating - a.rating;
      if (tab === 'rating') return b.rating - a.rating || b.totalScore - a.totalScore;
      return b.totalScore - a.totalScore || b.rating - a.rating || b.totalXp - a.totalXp;
    });

    const ranked = entries.map((e, idx) => ({ ...e, rank: idx + 1 }));
    const totalCount = ranked.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    const safePage = Math.min(totalPages, page);
    const start = (safePage - 1) * limit;

    return NextResponse.json({
      tab,
      page: safePage,
      limit,
      totalCount,
      totalPages,
      totalProblems,
      entries: ranked.slice(start, start + limit),
    });
  } catch (err) {
    console.error('GET /api/leaderboard failed:', err);
    return NextResponse.json({ error: 'Failed to load leaderboard.' }, { status: 500 });
  }
}
