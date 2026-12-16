import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { checkDatabaseHealth, createPool, db } from '@/db/index.js';
import {
  batches,
  contestParticipants,
  contests,
  evaluationJobs,
  gameRuns,
  submissions,
  users,
} from '@/db/schema.js';
import { requireAuth, requireRole } from '@/lib/server/authSecurity.js';
import { getWorkerHealthSummary } from '@/lib/server/judge/queueWorker.js';
import { getAllServerProblems } from '@/lib/server/problemsCatalogServer.js';
import { ALL_DSA_TOPICS } from '@/data/catalog/catalogFactory.js';
import { ACHIEVEMENTS, GAME_MODES, getUtcDateKey } from '@/lib/shared/gameDefinitions.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalizeLang(lang) {
  if (lang === 'cpp17' || lang === 'cpp20' || lang === 'cpp23') return 'cpp';
  return lang || 'python';
}

function getIsoWeekLabel(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  try {
    const today = getUtcDateKey();
    const now = new Date();
    const sevenDaysAgoStr = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const pool = createPool();

    const [allProblems, dbHealth, workerHealth] = await Promise.all([
      getAllServerProblems(),
      checkDatabaseHealth(2500),
      getWorkerHealthSummary().catch(() => null),
    ]);
    const problemMap = new Map(allProblems.map((p) => [p.id, p]));

    // Fetch projected users, contests, batches, contest participation (never fetch passwordHash or raw submission code)
    const [allUsers, allContests, allBatches] = await Promise.all([
      db
        .select({
          id: users.id,
          userId: users.userId,
          fullName: users.fullName,
          role: users.role,
          batchName: users.batchName,
          xp: users.xp,
          rating: users.rating,
          totalScore: users.totalScore,
          solvedIds: users.solvedIds,
          comboStreak: users.comboStreak,
          bestCombo: users.bestCombo,
          currentStage: users.currentStage,
          achievements: users.achievements,
          lastActiveDate: users.lastActiveDate,
        })
        .from(users)
        .orderBy(desc(users.totalScore))
        .limit(1000),
      db.select().from(contests).orderBy(desc(contests.createdAt)).limit(100),
      db.select().from(batches).orderBy(desc(batches.createdAt)).limit(100),
    ]);

    let totalSubmissions = 0;
    let acceptedSubmissions = 0;
    const languageCounts = { python: 0, cpp: 0, java: 0, c: 0, javascript: 0 };
    const modeCounts = Object.fromEntries(GAME_MODES.map((m) => [m.id, 0]));
    let totalGameRuns = 0;
    let totalContestParticipants = 0;
    const problemAggMap = new Map();
    const dailyMap = new Map();
    const weeklyMap = new Map();
    const contestAggMap = new Map();
    let judgeStats = {
      totalJobs: 0,
      internalErrors: 0,
      failedJobs: 0,
      avgExecMs: 0,
      errorRatePct: 0,
    };

    // Build date buckets (14d) & week buckets (8w)
    const dailyKeys = [];
    for (let i = 13; i >= 0; i--) {
      const k = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
      dailyKeys.push(k);
      dailyMap.set(k, { date: k, total: 0, accepted: 0 });
    }
    const weeklyKeys = [];
    for (let w = 7; w >= 0; w--) {
      const wk = getIsoWeekLabel(new Date(now.getTime() - w * 7 * 86400000));
      if (!weeklyMap.has(wk)) {
        weeklyKeys.push(wk);
        weeklyMap.set(wk, { week: wk, total: 0, accepted: 0 });
      }
    }

    if (pool) {
      const [subAgg, langAgg, probAgg, dailyAgg, weeklyAgg, contestAgg, runAgg, partAgg, jobAgg] =
        await Promise.all([
          pool.query(
            `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE verdict = 'ACCEPTED')::int AS accepted FROM submissions`
          ),
          pool.query(`SELECT language, COUNT(*)::int AS cnt FROM submissions GROUP BY language`),
          pool.query(
            `SELECT problem_id, COUNT(*)::int AS attempts,
                    COUNT(*) FILTER (WHERE verdict = 'ACCEPTED')::int AS accepted,
                    COUNT(*) FILTER (WHERE verdict <> 'ACCEPTED')::int AS failures
             FROM submissions
             GROUP BY problem_id`
          ),
          pool.query(
            `SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE verdict = 'ACCEPTED')::int AS accepted
             FROM submissions
             WHERE created_at >= NOW() - INTERVAL '14 days'
             GROUP BY 1 ORDER BY 1`
          ),
          pool.query(
            `SELECT to_char(created_at AT TIME ZONE 'UTC', 'IYYY-"W"IW') AS wk,
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE verdict = 'ACCEPTED')::int AS accepted
             FROM submissions
             WHERE created_at >= NOW() - INTERVAL '56 days'
             GROUP BY 1 ORDER BY 1`
          ),
          pool.query(
            `SELECT contest_id,
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE verdict = 'ACCEPTED')::int AS accepted,
                    COALESCE(AVG(score) FILTER (WHERE verdict = 'ACCEPTED'), 0)::int AS avg_score
             FROM submissions
             GROUP BY contest_id`
          ),
          pool.query(`SELECT mode, COUNT(*)::int AS cnt FROM game_runs GROUP BY mode`),
          pool.query(`SELECT COUNT(*)::int AS cnt FROM contest_participants`),
          pool.query(
            `SELECT COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE verdict = 'INTERNAL_ERROR' OR error_category = 'INTERNAL')::int AS internal_errors,
                    COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed_jobs,
                    COALESCE(AVG(execution_time_ms), 0)::int AS avg_exec_ms
             FROM evaluation_jobs`
          ),
        ]);

      totalSubmissions = Number(subAgg.rows[0]?.total) || 0;
      acceptedSubmissions = Number(subAgg.rows[0]?.accepted) || 0;

      for (const r of langAgg.rows) {
        const l = normalizeLang(r.language);
        if (languageCounts[l] !== undefined) languageCounts[l] += Number(r.cnt) || 0;
      }
      for (const r of probAgg.rows) {
        problemAggMap.set(r.problem_id, {
          attempts: Number(r.attempts) || 0,
          accepted: Number(r.accepted) || 0,
          failures: Number(r.failures) || 0,
        });
      }
      for (const r of dailyAgg.rows) {
        if (dailyMap.has(r.day)) {
          dailyMap.set(r.day, {
            date: r.day,
            total: Number(r.total) || 0,
            accepted: Number(r.accepted) || 0,
          });
        }
      }
      for (const r of weeklyAgg.rows) {
        if (weeklyMap.has(r.wk)) {
          weeklyMap.set(r.wk, {
            week: r.wk,
            total: Number(r.total) || 0,
            accepted: Number(r.accepted) || 0,
          });
        }
      }
      for (const r of contestAgg.rows) {
        contestAggMap.set(r.contest_id, {
          submissionsCount: Number(r.total) || 0,
          acceptedCount: Number(r.accepted) || 0,
          avgScore: Number(r.avg_score) || 0,
        });
      }
      for (const r of runAgg.rows) {
        const cnt = Number(r.cnt) || 0;
        totalGameRuns += cnt;
        if (modeCounts[r.mode] !== undefined) modeCounts[r.mode] += cnt;
      }
      totalContestParticipants = Number(partAgg.rows[0]?.cnt) || 0;
      const jr = jobAgg.rows[0] || {};
      const totalJobs = Number(jr.total) || 0;
      const internalErrors = Number(jr.internal_errors) || 0;
      judgeStats = {
        totalJobs,
        internalErrors,
        failedJobs: Number(jr.failed_jobs) || 0,
        avgExecMs: Number(jr.avg_exec_ms) || 0,
        errorRatePct: totalJobs > 0 ? Math.round((internalErrors / totalJobs) * 1000) / 10 : 0,
      };
    } else {
      const [subRows, runRows, partRows, jobRows] = await Promise.all([
        db
          .select({
            problemId: submissions.problemId,
            contestId: submissions.contestId,
            language: submissions.language,
            verdict: submissions.verdict,
            score: submissions.score,
            createdAt: submissions.createdAt,
          })
          .from(submissions)
          .limit(5000),
        db.select({ mode: gameRuns.mode }).from(gameRuns).limit(3000),
        db.select({ id: contestParticipants.id }).from(contestParticipants).limit(1000),
        db
          .select({
            status: evaluationJobs.status,
            verdict: evaluationJobs.verdict,
            executionTimeMs: evaluationJobs.executionTimeMs,
          })
          .from(evaluationJobs)
          .limit(2000),
      ]);

      totalSubmissions = subRows.length;
      totalContestParticipants = partRows.length;
      for (const s of subRows) {
        const isAcc = s.verdict === 'ACCEPTED';
        if (isAcc) acceptedSubmissions += 1;
        const nl = normalizeLang(s.language);
        if (languageCounts[nl] !== undefined) languageCounts[nl] += 1;

        const pa = problemAggMap.get(s.problemId) || { attempts: 0, accepted: 0, failures: 0 };
        pa.attempts += 1;
        if (isAcc) pa.accepted += 1;
        else pa.failures += 1;
        problemAggMap.set(s.problemId, pa);

        const dObj = s.createdAt instanceof Date ? s.createdAt : new Date(s.createdAt);
        if (!Number.isNaN(dObj.getTime())) {
          const dk = dObj.toISOString().slice(0, 10);
          if (dailyMap.has(dk)) {
            const slot = dailyMap.get(dk);
            slot.total += 1;
            if (isAcc) slot.accepted += 1;
          }
          const wk = getIsoWeekLabel(dObj);
          if (weeklyMap.has(wk)) {
            const wSlot = weeklyMap.get(wk);
            wSlot.total += 1;
            if (isAcc) wSlot.accepted += 1;
          }
        }

        const ca = contestAggMap.get(s.contestId) || {
          submissionsCount: 0,
          acceptedCount: 0,
          scoreSum: 0,
        };
        ca.submissionsCount += 1;
        if (isAcc) {
          ca.acceptedCount += 1;
          ca.scoreSum += Number(s.score) || 0;
        }
        contestAggMap.set(s.contestId, ca);
      }
      for (const [cid, ca] of contestAggMap.entries()) {
        ca.avgScore = ca.acceptedCount > 0 ? Math.round(ca.scoreSum / ca.acceptedCount) : 0;
        contestAggMap.set(cid, ca);
      }

      totalGameRuns = runRows.length;
      for (const r of runRows) {
        if (modeCounts[r.mode] !== undefined) modeCounts[r.mode] += 1;
      }
      const totalJobs = jobRows.length;
      const internalErrors = jobRows.filter((j) => j.verdict === 'INTERNAL_ERROR').length;
      const execSum = jobRows.reduce((acc, j) => acc + (Number(j.executionTimeMs) || 0), 0);
      judgeStats = {
        totalJobs,
        internalErrors,
        failedJobs: jobRows.filter((j) => j.status === 'FAILED').length,
        avgExecMs: totalJobs > 0 ? Math.round(execSum / totalJobs) : 0,
        errorRatePct: totalJobs > 0 ? Math.round((internalErrors / totalJobs) * 1000) / 10 : 0,
      };
    }

    const students = allUsers.filter((u) => u.role === 'student');
    const activeTodayCount = allUsers.filter((u) => u.lastActiveDate === today).length;
    const activeWeekCount = allUsers.filter(
      (u) => u.lastActiveDate && u.lastActiveDate >= sevenDaysAgoStr
    ).length;

    const acceptanceRate =
      totalSubmissions > 0 ? Math.round((acceptedSubmissions / totalSubmissions) * 100) : 0;

    // Topic popularity & failure rates
    const topicPopMap = Object.fromEntries(
      ALL_DSA_TOPICS.map((t) => [t, { topic: t, submissions: 0, accepted: 0 }])
    );
    const problemFailureRates = [];
    for (const [pid, agg] of problemAggMap.entries()) {
      const prob = problemMap.get(pid);
      const topics = prob?.topics?.length ? prob.topics : prob?.subject ? [prob.subject] : [];
      for (const t of topics) {
        if (topicPopMap[t]) {
          topicPopMap[t].submissions += agg.attempts;
          topicPopMap[t].accepted += agg.accepted;
        }
      }
      problemFailureRates.push({
        problemId: pid,
        code: prob?.code || pid,
        title: prob?.title || pid,
        difficulty: prob?.difficulty || 'Medium',
        attempts: agg.attempts,
        failures: agg.failures,
        failureRatePct: agg.attempts > 0 ? Math.round((agg.failures / agg.attempts) * 100) : 0,
      });
    }
    problemFailureRates.sort(
      (a, b) => b.failureRatePct - a.failureRatePct || b.failures - a.failures
    );

    const topicPopularity = Object.values(topicPopMap)
      .map((t) => ({
        ...t,
        acceptanceRatePct: t.submissions > 0 ? Math.round((t.accepted / t.submissions) * 100) : null,
      }))
      .sort((a, b) => b.submissions - a.submissions || a.topic.localeCompare(b.topic));

    const achievementCounts = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 0]));
    for (const u of allUsers) {
      for (const a of Array.isArray(u.achievements) ? u.achievements : []) {
        if (achievementCounts[a] !== undefined) achievementCounts[a] += 1;
      }
    }

    const contestStats = allContests.map((c) => {
      const ca = contestAggMap.get(c.id) || {
        submissionsCount: 0,
        acceptedCount: 0,
        avgScore: 0,
      };
      return {
        id: c.id,
        title: c.title,
        joinCode: c.joinCode,
        status: c.status,
        submissionsCount: ca.submissionsCount,
        acceptedCount: ca.acceptedCount,
        avgScore: ca.avgScore,
        participantCount: c.participantCount,
      };
    });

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

    const catalogByDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
    for (const p of allProblems) {
      if (catalogByDifficulty[p.difficulty] !== undefined) catalogByDifficulty[p.difficulty] += 1;
    }

    return NextResponse.json({
      overview: {
        totalUsers: allUsers.length,
        totalStudents: students.length,
        activeTodayCount,
        activeWeekCount,
        totalSubmissions,
        acceptedSubmissions,
        acceptanceRate,
        totalGameRuns,
        totalCatalogProblems: allProblems.length,
        totalContests: allContests.length,
        totalContestParticipants,
        catalogByDifficulty,
      },
      platformHealth: {
        status: dbHealth.ok ? 'healthy' : 'degraded',
        database: {
          ok: dbHealth.ok,
          mode: dbHealth.mode,
          latencyMs: dbHealth.latencyMs,
          pool: dbHealth.pool,
        },
        judge: {
          ...judgeStats,
          workerStatus: workerHealth?.status || 'ACTIVE',
          activeJobs: workerHealth?.activeJobs || 0,
        },
      },
      dailyActivity: dailyKeys.map((k) => dailyMap.get(k)),
      weeklyActivity: weeklyKeys.map((wk) => weeklyMap.get(wk)),
      topicPopularity,
      problemFailureRates: problemFailureRates.slice(0, 12),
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
