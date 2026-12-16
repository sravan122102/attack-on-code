import { desc, eq } from 'drizzle-orm';
import { db, createPool } from '../../db/index.js';
import { gameRuns, submissions } from '../../db/schema.js';
import { ALL_DSA_TOPICS, normalizeCanonicalTopic } from '../../data/catalog/catalogFactory.js';

function toUtcDateKey(val) {
  if (!val) return '';
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function toUtcMonthKey(val) {
  const k = toUtcDateKey(val);
  return k ? k.slice(0, 7) : '';
}

function getIsoWeekLabel(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function normalizeLang(lang) {
  if (lang === 'cpp17' || lang === 'cpp20' || lang === 'cpp23') return 'cpp';
  return lang || 'python';
}

export async function fetchUserSubmissionFacts(userDbId) {
  // Select only compact analytical metadata (never fetch raw source code column)
  const pool = createPool();
  if (pool) {
    const [subRes, runRes] = await Promise.all([
      pool.query(
        `SELECT problem_id, language, verdict, runtime_ms, score, xp_earned, game_mode, created_at
         FROM submissions
         WHERE user_db_id = $1
         ORDER BY created_at ASC`,
        [userDbId]
      ),
      pool.query(
        `SELECT problem_id, mode, verdict, duration_sec, xp_earned, created_at
         FROM game_runs
         WHERE user_db_id = $1
         ORDER BY created_at ASC`,
        [userDbId]
      ),
    ]);
    return {
      subs: subRes.rows.map((r) => ({
        problemId: r.problem_id,
        language: r.language,
        verdict: r.verdict,
        runtimeMs: Number(r.runtime_ms) || 0,
        score: Number(r.score) || 0,
        xpEarned: Number(r.xp_earned) || 0,
        gameMode: r.game_mode || 'rescue',
        createdAt: r.created_at,
      })),
      runs: runRes.rows.map((r) => ({
        problemId: r.problem_id,
        mode: r.mode,
        verdict: r.verdict,
        durationSec: Number(r.duration_sec) || 0,
        xpEarned: Number(r.xp_earned) || 0,
        createdAt: r.created_at,
      })),
    };
  }

  const [subRows, runRows] = await Promise.all([
    db
      .select({
        problemId: submissions.problemId,
        language: submissions.language,
        verdict: submissions.verdict,
        runtimeMs: submissions.runtimeMs,
        score: submissions.score,
        xpEarned: submissions.xpEarned,
        gameMode: submissions.gameMode,
        createdAt: submissions.createdAt,
      })
      .from(submissions)
      .where(eq(submissions.userDbId, userDbId))
      .orderBy(desc(submissions.createdAt)),
    db
      .select({
        problemId: gameRuns.problemId,
        mode: gameRuns.mode,
        verdict: gameRuns.verdict,
        durationSec: gameRuns.durationSec,
        xpEarned: gameRuns.xpEarned,
        createdAt: gameRuns.createdAt,
      })
      .from(gameRuns)
      .where(eq(gameRuns.userDbId, userDbId))
      .orderBy(desc(gameRuns.createdAt)),
  ]);

  return {
    subs: [...subRows].reverse(),
    runs: [...runRows].reverse(),
  };
}

export async function getStudentAnalytics(userDbId, catalogProblems = []) {
  const { subs, runs } = await fetchUserSubmissionFacts(userDbId);
  const problemMap = new Map(catalogProblems.map((p) => [p.id, p]));

  const totalSubmissions = subs.length;
  const acceptedSubs = subs.filter((s) => s.verdict === 'ACCEPTED');
  const acceptedSubmissions = acceptedSubs.length;
  const hasSufficientActivity = totalSubmissions > 0;

  // Null-guarded percentages so 0 submissions never renders misleading 0% or 100%
  const acceptanceRate =
    totalSubmissions > 0 ? Math.round((acceptedSubmissions / totalSubmissions) * 1000) / 10 : null;

  // Chronological per-problem stats for first-attempt AC & avg attempts to solve
  const sortedSubs = [...subs].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const perProblemChron = new Map();
  for (const s of sortedSubs) {
    if (!perProblemChron.has(s.problemId)) {
      perProblemChron.set(s.problemId, {
        firstVerdict: s.verdict,
        attemptsBeforeAc: 0,
        solved: false,
      });
    }
    const rec = perProblemChron.get(s.problemId);
    if (!rec.solved) {
      rec.attemptsBeforeAc += 1;
      if (s.verdict === 'ACCEPTED') {
        rec.solved = true;
      }
    }
  }

  let attemptedProblemsCount = 0;
  let firstAttemptAcceptedCount = 0;
  let solvedProblemsCount = 0;
  let totalAttemptsOnSolved = 0;

  for (const rec of perProblemChron.values()) {
    attemptedProblemsCount += 1;
    if (rec.firstVerdict === 'ACCEPTED') firstAttemptAcceptedCount += 1;
    if (rec.solved) {
      solvedProblemsCount += 1;
      totalAttemptsOnSolved += rec.attemptsBeforeAc;
    }
  }

  const firstAttemptAcceptanceRate =
    attemptedProblemsCount > 0
      ? Math.round((firstAttemptAcceptedCount / attemptedProblemsCount) * 1000) / 10
      : null;

  const avgAttemptsPerAccepted =
    solvedProblemsCount > 0
      ? Math.round((totalAttemptsOnSolved / solvedProblemsCount) * 100) / 100
      : null;

  const avgSolvingTimeMs =
    acceptedSubs.length > 0
      ? Math.round(
          acceptedSubs.reduce((sum, s) => sum + (Number(s.runtimeMs) || 0), 0) / acceptedSubs.length
        )
      : null;

  const solvedRunsWithDuration = runs.filter(
    (r) => r.verdict === 'ACCEPTED' && Number(r.durationSec) > 0
  );
  const avgSolvingDurationSec =
    solvedRunsWithDuration.length > 0
      ? Math.round(
          solvedRunsWithDuration.reduce((sum, r) => sum + Number(r.durationSec), 0) /
            solvedRunsWithDuration.length
        )
      : null;

  // Difficulty performance
  const difficultyMap = {
    Easy: { difficulty: 'Easy', totalProblems: 0, solvedSet: new Set(), submissions: 0, accepted: 0 },
    Medium: { difficulty: 'Medium', totalProblems: 0, solvedSet: new Set(), submissions: 0, accepted: 0 },
    Hard: { difficulty: 'Hard', totalProblems: 0, solvedSet: new Set(), submissions: 0, accepted: 0 },
  };
  for (const p of catalogProblems) {
    if (difficultyMap[p.difficulty]) difficultyMap[p.difficulty].totalProblems += 1;
  }
  for (const s of sortedSubs) {
    const p = problemMap.get(s.problemId);
    const bucket = p?.difficulty && difficultyMap[p.difficulty] ? difficultyMap[p.difficulty] : null;
    if (!bucket) continue;
    bucket.submissions += 1;
    if (s.verdict === 'ACCEPTED') {
      bucket.accepted += 1;
      bucket.solvedSet.add(s.problemId);
    }
  }
  const difficultyPerformance = Object.values(difficultyMap).map((d) => ({
    difficulty: d.difficulty,
    totalProblems: d.totalProblems,
    solvedCount: d.solvedSet.size,
    submissions: d.submissions,
    accepted: d.accepted,
    acceptanceRate:
      d.submissions > 0 ? Math.round((d.accepted / d.submissions) * 1000) / 10 : null,
  }));

  // Language statistics
  const langBuckets = new Map();
  for (const s of sortedSubs) {
    const lang = normalizeLang(s.language);
    if (!langBuckets.has(lang)) {
      langBuckets.set(lang, {
        language: lang,
        submissions: 0,
        accepted: 0,
        runtimeSum: 0,
      });
    }
    const b = langBuckets.get(lang);
    b.submissions += 1;
    if (s.verdict === 'ACCEPTED') {
      b.accepted += 1;
      b.runtimeSum += Number(s.runtimeMs) || 0;
    }
  }
  const languageStats = Array.from(langBuckets.values())
    .map((l) => ({
      language: l.language,
      submissions: l.submissions,
      accepted: l.accepted,
      acceptanceRate:
        l.submissions > 0 ? Math.round((l.accepted / l.submissions) * 1000) / 10 : null,
      avgRuntimeMs: l.accepted > 0 ? Math.round(l.runtimeSum / l.accepted) : null,
    }))
    .sort((a, b) => b.submissions - a.submissions);

  // Topic-wise accuracy across all 24 canonical topics
  const topicBuckets = new Map(
    ALL_DSA_TOPICS.map((t) => [
      t,
      { topic: t, totalProblems: 0, solvedSet: new Set(), submissions: 0, accepted: 0 },
    ])
  );
  for (const p of catalogProblems) {
    const primary = normalizeCanonicalTopic(p.subject);
    const list =
      Array.isArray(p.topics) && p.topics.length > 0
        ? p.topics.map((t) => normalizeCanonicalTopic(t))
        : [primary];
    const seen = new Set(list);
    for (const t of seen) {
      if (topicBuckets.has(t)) topicBuckets.get(t).totalProblems += 1;
    }
  }
  for (const s of sortedSubs) {
    const p = problemMap.get(s.problemId);
    if (!p) continue;
    const primary = normalizeCanonicalTopic(p.subject);
    const list =
      Array.isArray(p.topics) && p.topics.length > 0
        ? p.topics.map((t) => normalizeCanonicalTopic(t))
        : [primary];
    for (const t of new Set(list)) {
      const tb = topicBuckets.get(t);
      if (!tb) continue;
      tb.submissions += 1;
      if (s.verdict === 'ACCEPTED') {
        tb.accepted += 1;
        tb.solvedSet.add(s.problemId);
      }
    }
  }
  const topicAccuracy = ALL_DSA_TOPICS.map((t) => {
    const tb = topicBuckets.get(t);
    return {
      topic: t,
      totalProblems: tb.totalProblems,
      solvedCount: tb.solvedSet.size,
      submissions: tb.submissions,
      accepted: tb.accepted,
      acceptanceRate:
        tb.submissions > 0 ? Math.round((tb.accepted / tb.submissions) * 1000) / 10 : null,
    };
  });

  // 90-day submission calendar + Weekly (8 weeks) + Monthly (6 months)
  const now = new Date();
  const calendarCounts = new Map();
  for (const s of sortedSubs) {
    const key = toUtcDateKey(s.createdAt);
    if (!key) continue;
    if (!calendarCounts.has(key)) calendarCounts.set(key, { count: 0, acceptedCount: 0 });
    const entry = calendarCounts.get(key);
    entry.count += 1;
    if (s.verdict === 'ACCEPTED') entry.acceptedCount += 1;
  }

  const submissionCalendar = [];
  let activeDaysLast90 = 0;
  for (let i = 89; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const dateKey = d.toISOString().slice(0, 10);
    const rec = calendarCounts.get(dateKey) || { count: 0, acceptedCount: 0 };
    if (rec.count > 0) activeDaysLast90 += 1;
    const level =
      rec.count === 0 ? 0 : rec.count === 1 ? 1 : rec.count <= 3 ? 2 : rec.count <= 6 ? 3 : 4;
    submissionCalendar.push({
      date: dateKey,
      count: rec.count,
      acceptedCount: rec.acceptedCount,
      level,
    });
  }

  // Last 8 weeks
  const weeklyMap = new Map();
  const weekOrder = [];
  for (let w = 7; w >= 0; w--) {
    const d = new Date(now.getTime() - w * 7 * 86400000);
    const label = getIsoWeekLabel(d);
    if (!weeklyMap.has(label)) {
      weeklyMap.set(label, { week: label, submissions: 0, accepted: 0, xpEarned: 0 });
      weekOrder.push(label);
    }
  }
  for (const s of sortedSubs) {
    const dt = new Date(s.createdAt);
    if (Number.isNaN(dt.getTime())) continue;
    const wLabel = getIsoWeekLabel(dt);
    const bucket = weeklyMap.get(wLabel);
    if (bucket) {
      bucket.submissions += 1;
      if (s.verdict === 'ACCEPTED') bucket.accepted += 1;
      bucket.xpEarned += Number(s.xpEarned) || 0;
    }
  }
  const weeklyActivity = weekOrder.map((w) => {
    const row = weeklyMap.get(w);
    return {
      ...row,
      acceptanceRate:
        row.submissions > 0 ? Math.round((row.accepted / row.submissions) * 1000) / 10 : null,
    };
  });

  // Last 6 months
  const monthlyMap = new Map();
  const monthOrder = [];
  for (let m = 5; m >= 0; m--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1));
    const key = d.toISOString().slice(0, 7);
    monthlyMap.set(key, {
      month: key,
      submissions: 0,
      accepted: 0,
      solvedSet: new Set(),
    });
    monthOrder.push(key);
  }
  for (const s of sortedSubs) {
    const mKey = toUtcMonthKey(s.createdAt);
    const bucket = monthlyMap.get(mKey);
    if (bucket) {
      bucket.submissions += 1;
      if (s.verdict === 'ACCEPTED') {
        bucket.accepted += 1;
        bucket.solvedSet.add(s.problemId);
      }
    }
  }
  const monthlyImprovement = monthOrder.map((m, idx) => {
    const row = monthlyMap.get(m);
    const accRate =
      row.submissions > 0 ? Math.round((row.accepted / row.submissions) * 1000) / 10 : null;
    const prevKey = idx > 0 ? monthOrder[idx - 1] : null;
    const prevRow = prevKey ? monthlyMap.get(prevKey) : null;
    const prevAcc =
      prevRow && prevRow.submissions > 0
        ? Math.round((prevRow.accepted / prevRow.submissions) * 1000) / 10
        : null;
    const deltaPct =
      accRate !== null && prevAcc !== null ? Math.round((accRate - prevAcc) * 10) / 10 : null;
    return {
      month: row.month,
      submissions: row.submissions,
      accepted: row.accepted,
      uniqueSolved: row.solvedSet.size,
      acceptanceRate: accRate,
      deltaPct,
    };
  });

  return {
    summary: {
      hasSufficientActivity,
      totalSubmissions,
      acceptedSubmissions,
      attemptedProblemsCount,
      solvedProblemsCount,
      acceptanceRate,
      firstAttemptAcceptanceRate,
      avgAttemptsPerAccepted,
      avgSolvingTimeMs,
      avgSolvingDurationSec,
      activeDaysLast90,
      totalGameRuns: runs.length,
    },
    difficultyPerformance,
    languageStats,
    topicAccuracy,
    weeklyActivity,
    monthlyImprovement,
    submissionCalendar,
  };
}
