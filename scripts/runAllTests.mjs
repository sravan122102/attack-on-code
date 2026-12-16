import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { checkDatabaseHealth, db } from '../db/index.js';
import {
  contestParticipants,
  contestRegistrations,
  contests,
  contestScores,
  evaluationAuditLogs,
  judgeReceipts,
  submissions,
  users,
} from '../db/schema.js';
import { ALL_DSA_TOPICS, stripProblemForClient } from '../data/catalog/catalogFactory.js';
import { getBuiltinProblemsOnly } from '../lib/server/problemsCatalogServer.js';
import {
  apiError,
  apiOk,
  mapSafeDbError,
  parsePagination,
  withApiTimeout,
} from '../lib/server/apiResponse.js';
import { validateEnvironment } from '../lib/server/envValidation.js';
import {
  hashPassword,
  requireRole,
  sha256Hex,
  verifyCsrf,
  verifyPassword,
} from '../lib/server/authSecurity.js';
import { getStudentAnalytics } from '../lib/server/analyticsService.js';
import { computeLearningIntelligence } from '../lib/server/learningEngine.js';
import {
  computeContestEloUpdates,
  computeContestProblemScore,
  finalizeContestAndRatings,
  getContestPhase,
  recordContestSubmissionTx,
} from '../lib/server/contestEngine.js';
import {
  evaluateSubmissionProgression,
  normalizeDailyMissions,
  normalizeWeeklyChallenge,
} from '../lib/server/gameEngine.js';
import { GAME_MODES } from '../lib/shared/gameDefinitions.js';

const testResults = [];

async function runTest(suite, name, fn) {
  try {
    await fn();
    testResults.push({ suite, name, pass: true });
    console.log(`[PASS] (${suite}) ${name}`);
  } catch (err) {
    testResults.push({ suite, name, pass: false, error: err?.message || String(err) });
    console.error(`[FAIL] (${suite}) ${name}:`, err?.message || err);
    throw err;
  }
}

function walkFiles(dir, exts = ['.js', '.jsx', '.mjs']) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue;
      out.push(...walkFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  const catalog = getBuiltinProblemsOnly();
  const sampleProblem = catalog.find((p) => p.id === 'lc-1') || catalog[0];
  const hardProblem = catalog.find((p) => p.difficulty === 'Hard') || catalog[0];

  // ------------------------------------------------------------------
  // 1. Reliability, Environment & API Contract Tests
  // ------------------------------------------------------------------
  await runTest('Reliability', 'validateEnvironment returns safe capability report', async () => {
    const report = validateEnvironment();
    assert.equal(typeof report.ok, 'boolean');
    assert.equal(typeof report.capabilities.postgresql, 'boolean');
    assert(!('SQL_PASSWORD' in report), 'Env report must never expose secret values');
  });

  await runTest('Reliability', 'apiOk, apiError, mapSafeDbError & parsePagination enforce safe contracts', async () => {
    const okRes = apiOk({ items: [1, 2] }, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.ok, true);
    assert.deepEqual(okBody.items, [1, 2]);

    const errRes = apiError('Forbidden test', 403, 'FORBIDDEN');
    const errBody = await errRes.json();
    assert.equal(errBody.ok, false);
    assert.equal(errBody.code, 'FORBIDDEN');
    assert.equal(errRes.status, 403);

    const mapped = mapSafeDbError({ code: '23505', detail: 'Key (email)=(secret) already exists' });
    assert.equal(mapped.status, 409);
    assert(!mapped.message.includes('secret'), 'Safe DB error must not leak row details');

    const pg = parsePagination(new URL('https://example.com?page=-5&limit=500').searchParams, {
      defaultLimit: 25,
      maxLimit: 100,
    });
    assert.equal(pg.page, 1);
    assert.equal(pg.limit, 100);
    assert.equal(pg.offset, 0);

    await assert.rejects(
      () => withApiTimeout(new Promise((resolve) => setTimeout(resolve, 200)), 25, 'unit_test'),
      /timed out/i
    );
  });

  await runTest('Database', 'checkDatabaseHealth returns healthy connectivity status without credentials', async () => {
    const health = await checkDatabaseHealth(3000);
    assert.equal(health.ok, true, `Database health failed: ${health.error || 'unknown'}`);
    assert(!JSON.stringify(health).includes('SQL_PASSWORD'));
  });

  // ------------------------------------------------------------------
  // 2. Catalog Security & 24-Topic Coverage Tests
  // ------------------------------------------------------------------
  await runTest('Catalog', '330+ built-in problems strip hidden cases & reference solutions cleanly', async () => {
    assert(catalog.length >= 330, `Expected >= 330 built-in problems, got ${catalog.length}`);
    assert.equal(ALL_DSA_TOPICS.length, 24);
    for (const p of catalog) {
      const stripped = stripProblemForClient(p);
      assert(!('referenceSolution' in stripped), `Leaked referenceSolution in ${p.id}`);
      assert(!('hiddenTestCases' in stripped), `Leaked hiddenTestCases in ${p.id}`);
      for (const tc of stripped.testCases) {
        if (tc.isHidden) {
          assert.equal(tc.expectedOutput, '[Hidden]');
          assert.equal(tc.input, '[Hidden Boss Case]');
        }
      }
    }
  });

  // ------------------------------------------------------------------
  // 3. Deterministic Learning Engine Tests
  // ------------------------------------------------------------------
  await runTest('LearningEngine', 'Zero-activity user yields null accuracies and explainable recommendations', async () => {
    const intel = computeLearningIntelligence({
      userRow: { solvedIds: [] },
      submissionFacts: [],
      catalogProblems: catalog,
    });
    assert.equal(intel.topicMastery.length, 24);
    for (const m of intel.topicMastery) {
      assert.equal(m.masteryScore, 0);
      assert.equal(m.overallAccuracyPct, null);
      assert.equal(m.recentAccuracyPct, null);
    }
    assert(intel.recommendations.nextBestProblem, 'Should recommend nextBestProblem');
    assert(intel.recommendations.nextBestProblem.reasons.length > 0, 'Must include explanation reasons');
    assert.equal(intel.recommendations.learningPaths.length, 3);
  });

  await runTest('LearningEngine', 'Detects repeated failures, TLEs, difficulty plateaus & weak topics', async () => {
    const now = new Date();
    const arrayProblems = catalog.filter((p) => p.subject === 'Arrays and Strings');
    const easyA1 = arrayProblems.find((p) => p.difficulty === 'Easy') || arrayProblems[0];
    const easyA2 = arrayProblems.filter((p) => p.difficulty === 'Easy')[1] || arrayProblems[0];
    const graphProb = catalog.find((p) => p.subject === 'Graphs') || catalog[1];

    const intel = computeLearningIntelligence({
      userRow: { solvedIds: [easyA1.id, easyA2.id] },
      submissionFacts: [
        { problemId: easyA1.id, verdict: 'ACCEPTED', language: 'python', createdAt: now.toISOString() },
        { problemId: easyA2.id, verdict: 'ACCEPTED', language: 'python', createdAt: now.toISOString() },
        { problemId: graphProb.id, verdict: 'TIME_LIMIT_EXCEEDED', language: 'python', createdAt: now.toISOString() },
        { problemId: graphProb.id, verdict: 'TIME_LIMIT_EXCEEDED', language: 'python', createdAt: now.toISOString() },
      ],
      catalogProblems: catalog,
      now,
    });

    assert(intel.weaknessDetection.repeatedTleProblems.some((t) => t.problemId === graphProb.id));
    assert(intel.weaknessDetection.frequentlyFailedProblems.some((f) => f.problemId === graphProb.id));
    assert(
      intel.weaknessDetection.difficultyPlateaus.some((p) => p.topic === 'Arrays and Strings' && p.nextTier === 'Medium'),
      'Should detect Easy -> Medium plateau'
    );
    assert(intel.recommendations.revisionChallenges.some((r) => r.problemId === graphProb.id));
  });

  // ------------------------------------------------------------------
  // 4. Contest Scoring & ELO Rating Tests
  // ------------------------------------------------------------------
  await runTest('Contests', 'Phase computation, scoring decay & pairwise ELO ranking invariants hold', async () => {
    const now = new Date();
    const upcoming = getContestPhase({
      status: 'Upcoming',
      startTime: new Date(now.getTime() + 600000),
      endTime: new Date(now.getTime() + 3600000),
      durationMinutes: 50,
    }, now);
    assert.equal(upcoming.status, 'Upcoming');
    assert.equal(upcoming.isSubmissionOpen, false);

    const ended = getContestPhase({
      status: 'Live',
      startTime: new Date(now.getTime() - 7200000),
      endTime: new Date(now.getTime() - 1000),
      durationMinutes: 60,
    }, now);
    assert.equal(ended.status, 'Ended');
    assert.equal(ended.isSubmissionOpen, false);

    const fastScore = computeContestProblemScore({
      problemDifficulty: 'Medium',
      elapsedContestSec: 120,
      wrongAttemptsBeforeAc: 0,
      runtimeMs: 10,
      timeLimitMs: 1000,
    });
    const penalizedScore = computeContestProblemScore({
      problemDifficulty: 'Medium',
      elapsedContestSec: 1800,
      wrongAttemptsBeforeAc: 2,
      runtimeMs: 900,
      timeLimitMs: 1000,
    });
    assert(fastScore > penalizedScore, 'Fast clean solve must outscore late penalized solve');

    const eloOut = computeContestEloUpdates([
      { userDbId: 10, solvedCount: 3, totalScore: 1800, penaltySec: 900, ratingBefore: 1200 },
      { userDbId: 11, solvedCount: 1, totalScore: 400, penaltySec: 2100, ratingBefore: 1400 },
    ]);
    assert.equal(eloOut[0].rank, 1);
    assert(eloOut[0].ratingDelta > 0, 'First place upset should gain rating');
    assert(eloOut[1].ratingDelta < 0, 'Last place higher-rated player should lose rating');
  });

  // ------------------------------------------------------------------
  // 5. Game Engine Rollover, Modes & Achievement Idempotency
  // ------------------------------------------------------------------
  await runTest('GameEngine', 'Preserves 6 modes, rollovers, and achievement/XP idempotency', async () => {
    assert.equal(GAME_MODES.length, 6);
    const rolloverDaily = normalizeDailyMissions({ date: '1999-01-01', solvesToday: 9, claimedIds: ['dm_solve_2'] }, '2026-12-16');
    assert.equal(rolloverDaily.solvesToday, 0);
    assert.deepEqual(rolloverDaily.claimedIds, []);

    const rolloverWeekly = normalizeWeeklyChallenge({ week: '1999-W01', solvedProblemIds: ['lc-1'], completed: true }, '2026-W51');
    assert.deepEqual(rolloverWeekly.solvedProblemIds, []);
    assert.equal(rolloverWeekly.completed, false);

    const baseUser = {
      id: 99999,
      userId: 'unit_player',
      xp: 0,
      rating: 1200,
      streak: 1,
      totalScore: 0,
      solvedIds: [],
      achievements: [],
      unlockedStages: [1],
      currentStage: 1,
      comboStreak: 0,
      bestCombo: 0,
      survivalBest: 0,
      timeAttackBest: 0,
      bossesDefeated: 0,
      dailyMissions: {},
      weeklyChallenge: {},
      topicProgress: {},
      dailyActivity: {},
      personalBests: {},
      lastActiveDate: '',
    };

    const run1 = evaluateSubmissionProgression({
      userRow: baseUser,
      problem: hardProblem,
      verdict: 'ACCEPTED',
      passedCount: 6,
      runtimeMs: 10,
      complexity: hardProblem.targetComplexity,
      language: 'python',
      gameMode: 'boss',
      elapsedSec: 45,
      bossCleared: true,
      allCatalogProblems: catalog,
    });
    assert(run1.newlyUnlockedAchievements.some((a) => a.id === 'first_blood'));
    assert(run1.newlyUnlockedAchievements.some((a) => a.id === 'boss_hunter'));

    // Re-evaluating with updated user row must NOT grant duplicate achievements
    const updatedUser = { ...baseUser, ...run1.userPatch };
    const run2 = evaluateSubmissionProgression({
      userRow: updatedUser,
      problem: hardProblem,
      verdict: 'ACCEPTED',
      passedCount: 6,
      runtimeMs: 10,
      complexity: hardProblem.targetComplexity,
      language: 'python',
      gameMode: 'boss',
      elapsedSec: 45,
      bossCleared: true,
      allCatalogProblems: catalog,
    });
    assert.equal(
      run2.newlyUnlockedAchievements.filter((a) => a.id === 'first_blood' || a.id === 'boss_hunter').length,
      0,
      'Duplicate achievements must never be awarded twice'
    );
  });

  // ------------------------------------------------------------------
  // 6. Security, Auth, RBAC, CSRF & Static XSS Regression Tests
  // ------------------------------------------------------------------
  await runTest('Security', 'scrypt hashing, RBAC requireRole, CSRF verification & zero XSS sinks', async () => {
    const pwHash = hashPassword('StrongTitan#2026');
    assert.equal(verifyPassword('StrongTitan#2026', pwHash), true);
    assert.equal(verifyPassword('WrongTitan#2026', pwHash), false);

    assert.equal(requireRole(null, ['admin']).status, 401);
    assert.equal(requireRole({ role: 'student' }, ['organizer', 'admin']).status, 403);
    assert.equal(requireRole({ role: 'organizer' }, ['organizer', 'admin']), null);

    const noHeaderReq = new Request('http://localhost:3000/api/staff/problems', {
      method: 'POST',
      headers: { host: 'localhost:3000' },
    });
    assert.equal(verifyCsrf(noHeaderReq).status, 403);

    const evilOriginReq = new Request('http://localhost:3000/api/staff/problems', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'https://evil-attacker.example',
        'x-requested-with': 'XMLHttpRequest',
      },
    });
    assert.equal(verifyCsrf(evilOriginReq).status, 403);

    const uiFiles = [...walkFiles(path.resolve('app')), ...walkFiles(path.resolve('components'))];
    for (const file of uiFiles) {
      const content = fs.readFileSync(file, 'utf8');
      assert(!content.includes('dangerouslySetInnerHTML'), `Unsafe HTML sink found in ${file}`);
      assert(!/\binnerHTML\s*=/.test(content), `Direct innerHTML assignment found in ${file}`);
    }
  });

  // ------------------------------------------------------------------
  // 7. Transactional DB Integration Tests (Isolated test_aoc_ records)
  // ------------------------------------------------------------------
  const tag = `test_aoc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const [u1, u2] = await db
    .insert(users)
    .values([
      {
        userId: `${tag}_u1`,
        fullName: 'Test Slayer Alpha',
        email: `${tag}_u1@test.local`,
        passwordHash: 'test-only-no-login',
        role: 'student',
        rating: 1200,
      },
      {
        userId: `${tag}_u2`,
        fullName: 'Test Slayer Beta',
        email: `${tag}_u2@test.local`,
        passwordHash: 'test-only-no-login',
        role: 'student',
        rating: 1250,
      },
    ])
    .returning();

  const contestId = `${tag}_contest`;
  const receiptNonce = `${tag}_nonce`;

  try {
    await runTest('IntegrationDB', 'Zero-submission user analytics returns null percentages without fabrication', async () => {
      const analytics = await getStudentAnalytics(u1.id, catalog);
      assert.equal(analytics.summary.hasSufficientActivity, false);
      assert.equal(analytics.summary.totalSubmissions, 0);
      assert.equal(analytics.summary.acceptanceRate, null);
      assert.equal(analytics.summary.firstAttemptAcceptanceRate, null);
      assert.equal(analytics.summary.avgAttemptsPerAccepted, null);
      assert.equal(analytics.weeklyActivity.length, 8);
      assert.equal(analytics.monthlyImprovement.length, 6);
      assert.equal(analytics.submissionCalendar.length, 90);
    });

    await runTest('IntegrationDB', 'Populated submission analytics computes exact metrics', async () => {
      await db.insert(submissions).values([
        {
          id: `${tag}_sub1`,
          userDbId: u1.id,
          contestId: 'global-practice',
          problemId: sampleProblem.id,
          problemCode: sampleProblem.code,
          problemTitle: sampleProblem.title,
          language: 'python',
          verdict: 'WRONG_ANSWER',
          passedCount: 1,
          totalCount: 6,
          runtimeMs: 12,
          complexity: 'O(n)',
          score: 0,
          code: '# attempt 1',
          createdAt: new Date(Date.now() - 2000),
        },
        {
          id: `${tag}_sub2`,
          userDbId: u1.id,
          contestId: 'global-practice',
          problemId: sampleProblem.id,
          problemCode: sampleProblem.code,
          problemTitle: sampleProblem.title,
          language: 'python',
          verdict: 'ACCEPTED',
          passedCount: 6,
          totalCount: 6,
          runtimeMs: 18,
          complexity: 'O(n)',
          score: 420,
          code: '# attempt 2',
          createdAt: new Date(Date.now() - 1000),
        },
      ]);

      const analytics = await getStudentAnalytics(u1.id, catalog);
      assert.equal(analytics.summary.hasSufficientActivity, true);
      assert.equal(analytics.summary.totalSubmissions, 2);
      assert.equal(analytics.summary.acceptedSubmissions, 1);
      assert.equal(analytics.summary.acceptanceRate, 50);
      assert.equal(analytics.summary.firstAttemptAcceptanceRate, 0);
      assert.equal(analytics.summary.avgAttemptsPerAccepted, 2);
      assert.equal(analytics.summary.avgSolvingTimeMs, 18);
    });

    await runTest('IntegrationDB', 'Contest registration, duplicate score guard & ELO finalization', async () => {
      const now = new Date();
      await db.insert(contests).values({
        id: contestId,
        title: 'Synthetic Arena Cup',
        joinCode: tag.slice(-6).toUpperCase(),
        status: 'Live',
        durationMinutes: 60,
        startTime: new Date(now.getTime() - 300000),
        endTime: new Date(now.getTime() + 3300000),
        scoringMode: 'icpc_time',
        ratingEnabled: true,
        problemIds: [sampleProblem.id],
      });

      // Unregistered submission rejected
      const unregRes = await db.transaction((tx) =>
        recordContestSubmissionTx(tx, {
          contestRow: {
            id: contestId,
            status: 'Live',
            durationMinutes: 60,
            startTime: new Date(now.getTime() - 300000),
            endTime: new Date(now.getTime() + 3300000),
            problemIds: [sampleProblem.id],
          },
          userRow: u1,
          problem: sampleProblem,
          verdict: 'ACCEPTED',
          runtimeMs: 12,
        })
      );
      assert.equal(unregRes.errorStatus, 403);

      // Register both users & submit
      await db.insert(contestRegistrations).values([
        { contestId, userDbId: u1.id },
        { contestId, userDbId: u2.id },
      ]);
      await db.insert(contestParticipants).values([
        { contestId, userDbId: u1.id, ratingBefore: u1.rating, ratingAfter: u1.rating },
        { contestId, userDbId: u2.id, ratingBefore: u2.rating, ratingAfter: u2.rating },
      ]);

      const contestObj = {
        id: contestId,
        status: 'Live',
        durationMinutes: 60,
        startTime: new Date(now.getTime() - 300000),
        endTime: new Date(now.getTime() + 3300000),
        problemIds: [sampleProblem.id],
      };

      const ac1 = await db.transaction((tx) =>
        recordContestSubmissionTx(tx, {
          contestRow: contestObj,
          userRow: u1,
          problem: sampleProblem,
          verdict: 'ACCEPTED',
          runtimeMs: 15,
        })
      );
      const firstScore = ac1.contestStanding.totalScore;

      // Second AC on same problem must NOT duplicate contest score
      const ac2 = await db.transaction((tx) =>
        recordContestSubmissionTx(tx, {
          contestRow: contestObj,
          userRow: u1,
          problem: sampleProblem,
          verdict: 'ACCEPTED',
          runtimeMs: 10,
        })
      );
      assert.equal(ac2.contestStanding.totalScore, firstScore, 'Duplicate solve must not double contest score');

      const fin = await finalizeContestAndRatings(contestId);
      assert.equal(fin.ok, true);
      assert.equal(fin.participantsUpdated, 2);

      // Re-finalizing must be blocked
      const fin2 = await finalizeContestAndRatings(contestId);
      assert.equal(fin2.errorStatus, 409);
    });

    await runTest('IntegrationDB', 'Judge receipt single-use atomic consumption blocks replay & cross-user theft', async () => {
      const sampleCode = 'class Solution:\n  def twoSum(self, nums, target):\n    return [0, 1]';
      const codeHash = sha256Hex(sampleCode);
      const expiresAt = new Date(Date.now() + 300000);

      await db.insert(judgeReceipts).values({
        nonce: receiptNonce,
        userDbId: u1.id,
        problemId: sampleProblem.id,
        language: 'python',
        codeHash,
        verdict: 'ACCEPTED',
        passedCount: 6,
        totalCount: 6,
        runtimeMs: 14,
        complexity: 'O(n)',
        expiresAt,
      });

      const now = new Date();
      // Attempt theft by u2 must match 0 rows
      const stolenRows = await db
        .update(judgeReceipts)
        .set({ usedAt: now })
        .where(
          and(
            eq(judgeReceipts.nonce, receiptNonce),
            eq(judgeReceipts.userDbId, u2.id),
            eq(judgeReceipts.codeHash, codeHash),
            isNull(judgeReceipts.usedAt),
            gt(judgeReceipts.expiresAt, now)
          )
        )
        .returning();
      assert.equal(stolenRows.length, 0, 'Cross-user receipt theft must be rejected');

      // Attempt tampered codeHash by owner u1 must match 0 rows
      const tamperedRows = await db
        .update(judgeReceipts)
        .set({ usedAt: now })
        .where(
          and(
            eq(judgeReceipts.nonce, receiptNonce),
            eq(judgeReceipts.userDbId, u1.id),
            eq(judgeReceipts.codeHash, sha256Hex('tampered')),
            isNull(judgeReceipts.usedAt),
            gt(judgeReceipts.expiresAt, now)
          )
        )
        .returning();
      assert.equal(tamperedRows.length, 0, 'Code tamper must invalidate receipt match');

      // Valid consumption by owner u1 succeeds once
      const consumedRows = await db
        .update(judgeReceipts)
        .set({ usedAt: now })
        .where(
          and(
            eq(judgeReceipts.nonce, receiptNonce),
            eq(judgeReceipts.userDbId, u1.id),
            eq(judgeReceipts.codeHash, codeHash),
            isNull(judgeReceipts.usedAt),
            gt(judgeReceipts.expiresAt, now)
          )
        )
        .returning();
      assert.equal(consumedRows.length, 1, 'Valid owner consumption must succeed once');

      // Replay attempt by owner u1 must match 0 rows
      const replayRows = await db
        .update(judgeReceipts)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(judgeReceipts.nonce, receiptNonce),
            eq(judgeReceipts.userDbId, u1.id),
            eq(judgeReceipts.codeHash, codeHash),
            isNull(judgeReceipts.usedAt),
            gt(judgeReceipts.expiresAt, new Date())
          )
        )
        .returning();
      assert.equal(replayRows.length, 0, 'Replay consumption must be rejected');
    });
  } finally {
    // Cleanup ALL synthetic test records cleanly
    await db.delete(judgeReceipts).where(eq(judgeReceipts.nonce, receiptNonce)).catch(() => {});
    await db.delete(evaluationAuditLogs).where(eq(evaluationAuditLogs.userDbId, u1.id)).catch(() => {});
    await db.delete(contestScores).where(eq(contestScores.contestId, contestId)).catch(() => {});
    await db.delete(contestParticipants).where(eq(contestParticipants.contestId, contestId)).catch(() => {});
    await db.delete(contestRegistrations).where(eq(contestRegistrations.contestId, contestId)).catch(() => {});
    await db.delete(contests).where(eq(contests.id, contestId)).catch(() => {});
    await db.delete(submissions).where(eq(submissions.userDbId, u1.id)).catch(() => {});
    await db.delete(users).where(eq(users.id, u1.id)).catch(() => {});
    await db.delete(users).where(eq(users.id, u2.id)).catch(() => {});
  }

  console.log(`\nALL ${testResults.filter((t) => t.pass).length}/${testResults.length} PLATFORM TESTS PASSED!`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('RUN ALL TESTS FAILED:', err);
    process.exit(1);
  });
