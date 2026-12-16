import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { batches, contests, gameRuns, submissions, users } from '@/db/schema.js';
import { requireAuth, requireRole } from '@/lib/server/authSecurity.js';
import { getAllServerProblems } from '@/lib/server/problemsCatalogServer.js';
import { ACHIEVEMENTS, GAME_MODES, getUtcDateKey } from '@/lib/shared/gameDefinitions.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  try {
    const today = getUtcDateKey();
    const [allUsers, allSubs, allRuns, allContests, allBatches, allProblems] = await Promise.all([
      db.select().from(users).orderBy(desc(users.totalScore)).limit(500),
      db.select().from(submissions).orderBy(desc(submissions.createdAt)).limit(2000),
      db.select().from(gameRuns).orderBy(desc(gameRuns.createdAt)).limit(1000),
      db.select().from(contests).orderBy(desc(contests.createdAt)).limit(100),
      db.select().from(batches).orderBy(desc(batches.createdAt)).limit(100),
      getAllServerProblems(),
    ]);

    const students = allUsers.filter((u) => u.role === 'student');
    const activeTodayCount = allUsers.filter((u) => u.lastActiveDate === today).length;
    const acceptedSubs = allSubs.filter((s) => s.verdict === 'ACCEPTED');
    const acceptanceRate =
      allSubs.length > 0 ? Math.round((acceptedSubs.length / allSubs.length) * 100) : 0;

    // Language breakdown
    const languageCounts = { python: 0, cpp: 0, java: 0, c: 0, javascript: 0 };
    for (const s of allSubs) {
      const normalizedLang =
        s.language === 'cpp17' || s.language === 'cpp20' || s.language === 'cpp23'
          ? 'cpp'
          : s.language;
      if (languageCounts[normalizedLang] !== undefined) languageCounts[normalizedLang] += 1;
    }

    // Mode popularity
    const modeCounts = Object.fromEntries(GAME_MODES.map((m) => [m.id, 0]));
    for (const r of allRuns) {
      if (modeCounts[r.mode] !== undefined) modeCounts[r.mode] += 1;
    }

    // Achievement unlock frequency
    const achievementCounts = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 0]));
    for (const u of allUsers) {
      for (const a of Array.isArray(u.achievements) ? u.achievements : []) {
        if (achievementCounts[a] !== undefined) achievementCounts[a] += 1;
      }
    }

    // Contest stats
    const contestStats = allContests.map((c) => {
      const cSubs = allSubs.filter((s) => s.contestId === c.id);
      const cAccepted = cSubs.filter((s) => s.verdict === 'ACCEPTED');
      const avgScore =
        cAccepted.length > 0
          ? Math.round(cAccepted.reduce((acc, s) => acc + (Number(s.score) || 0), 0) / cAccepted.length)
          : 0;
      return {
        id: c.id,
        title: c.title,
        joinCode: c.joinCode,
        status: c.status,
        submissionsCount: cSubs.length,
        acceptedCount: cAccepted.length,
        avgScore,
        participantCount: c.participantCount,
      };
    });

    // Squad/Batch summary
    const batchStats = allBatches.map((b) => {
      const members = allUsers.filter((u) => u.batchName === b.name);
      const memberAvgXp =
        members.length > 0
          ? Math.round(members.reduce((acc, u) => acc + (Number(u.xp) || 0), 0) / members.length)
          : 0;
      return {
        id: b.id,
        name: b.name,
        cohort: b.cohort,
        registeredStudents: members.length,
        avgXp: memberAvgXp,
        topLanguage: b.topLanguage,
      };
    });

    // Problem difficulty breakdown
    const catalogByDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
    for (const p of allProblems) {
      if (catalogByDifficulty[p.difficulty] !== undefined) catalogByDifficulty[p.difficulty] += 1;
    }

    return NextResponse.json({
      overview: {
        totalUsers: allUsers.length,
        totalStudents: students.length,
        activeTodayCount,
        totalSubmissions: allSubs.length,
        acceptedSubmissions: acceptedSubs.length,
        acceptanceRate,
        totalGameRuns: allRuns.length,
        totalCatalogProblems: allProblems.length,
        catalogByDifficulty,
      },
      languageCounts,
      modeCounts,
      achievementStats: ACHIEVEMENTS.map((a) => ({
        id: a.id,
        title: a.title,
        tier: a.tier,
        unlocks: achievementCounts[a.id] || 0,
      })),
      contestStats,
      batchStats,
      topStudents: allUsers.slice(0, 10).map((u) => ({
        userId: u.userId,
        fullName: u.fullName,
        batchName: u.batchName,
        xp: u.xp,
        rating: u.rating,
        totalScore: u.totalScore,
        solvedCount: Array.isArray(u.solvedIds) ? u.solvedIds.length : 0,
        comboStreak: u.comboStreak,
        bestCombo: u.bestCombo,
        currentStage: u.currentStage,
      })),
    });
  } catch (err) {
    console.error('GET /api/staff/analytics failed:', err);
    return NextResponse.json({ error: 'Failed to load staff analytics.' }, { status: 500 });
  }
}
