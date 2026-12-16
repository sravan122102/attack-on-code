import { NextResponse } from 'next/server';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { db } from '@/db/index.js';
import {
  activeGameSessions,
  contests,
  evaluationAuditLogs,
  evaluationJobs,
  gameRuns,
  judgeReceipts,
  problemEvaluationConfigs,
  submissions,
  users,
} from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  sha256Hex,
  toSafeUser,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { recordContestSubmissionTx } from '@/lib/server/contestEngine.js';
import { evaluateSubmissionProgression, normalizeGameMode } from '@/lib/server/gameEngine.js';
import { JUDGE_VERSION, resolveLanguageSpec } from '@/lib/server/judge/languages.js';
import {
  getAllServerProblems,
  getServerProblemById,
} from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

class TxAbortError extends Error {
  constructor(status, message) {
    super(message);
    this.httpStatus = status;
  }
}

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const me = auth.user;
  const body = await parseJsonBody(request);

  const contestId =
    typeof body.contestId === 'string' && body.contestId.trim()
      ? body.contestId.trim().slice(0, 128)
      : 'contest-titan-14';
  const problemId = typeof body.problemId === 'string' ? body.problemId.trim().slice(0, 64) : '';
  const { normalized: language, spec } = resolveLanguageSpec(body.language);
  const code = typeof body.code === 'string' ? body.code.slice(0, 30000) : '';
  const receiptNonce = typeof body.receiptNonce === 'string' ? body.receiptNonce.trim().slice(0, 128) : '';
  const jobId = typeof body.jobId === 'string' ? body.jobId.trim().slice(0, 128) : '';
  const gameMode = normalizeGameMode(body.gameMode);

  if (!problemId || !spec || !code || (!receiptNonce && !jobId)) {
    return NextResponse.json(
      {
        error:
          'Submission requires problemId, a verified runtime language, code, and either jobId or receiptNonce.',
      },
      { status: 400 }
    );
  }

  const problem = await getServerProblemById(problemId);
  if (!problem) {
    return NextResponse.json({ error: 'Challenge not found.' }, { status: 404 });
  }

  const allCatalogProblems = await getAllServerProblems();
  const codeHash = sha256Hex(code);
  const now = new Date();
  const subId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    const result = await db.transaction(async (tx) => {
      let verifiedVerdict = null;
      let verifiedPassedCount = 0;
      let verifiedTotalCount = 1;
      let verifiedRuntimeMs = 1;
      let verifiedMemoryKb = 0;
      let verifiedCompileMs = 0;
      let verifiedCompilerVersion = spec.version;
      let verifiedPartialScore = 0;
      let verifiedMaxPartialScore = 100;
      let verifiedComplexity = problem.targetComplexity || 'O(n)';
      let consumedJobId = null;
      let consumedReceiptNonce = receiptNonce || null;
      let jobStartedAt = null;

      if (jobId) {
        const consumedJobs = await tx
          .update(evaluationJobs)
          .set({ consumedAt: now, updatedAt: now })
          .where(
            and(
              eq(evaluationJobs.id, jobId),
              eq(evaluationJobs.userDbId, me.id),
              eq(evaluationJobs.problemId, problem.id),
              eq(evaluationJobs.language, language),
              eq(evaluationJobs.codeHash, codeHash),
              eq(evaluationJobs.status, 'COMPLETED'),
              eq(evaluationJobs.isFullSubmit, true),
              isNull(evaluationJobs.consumedAt)
            )
          )
          .returning();

        const jobRow = consumedJobs[0];
        if (!jobRow) {
          throw new TxAbortError(
            403,
            'Invalid, incomplete, non-submit, or already-consumed evaluation job.'
          );
        }

        consumedReceiptNonce = jobRow.receiptNonce || consumedReceiptNonce;
        if (jobRow.receiptNonce) {
          const consumedReceipt = await tx
            .update(judgeReceipts)
            .set({ usedAt: now })
            .where(and(eq(judgeReceipts.nonce, jobRow.receiptNonce), isNull(judgeReceipts.usedAt)))
            .returning();
          if (consumedReceipt[0]) {
            verifiedComplexity = consumedReceipt[0].complexity || verifiedComplexity;
            verifiedRuntimeMs = Math.max(1, Number(consumedReceipt[0].runtimeMs) || 1);
          }
        }

        consumedJobId = jobRow.id;
        jobStartedAt = jobRow.startedAt || jobRow.createdAt || null;
        verifiedVerdict = jobRow.verdict;
        verifiedPassedCount = Number(jobRow.passedCount) || 0;
        verifiedTotalCount = Math.max(1, Number(jobRow.totalCount) || 1);
        verifiedRuntimeMs = Math.max(1, Number(jobRow.executionTimeMs) || verifiedRuntimeMs);
        verifiedMemoryKb = Math.max(0, Number(jobRow.peakMemoryKb) || 0);
        verifiedCompileMs = Math.max(0, Number(jobRow.compileTimeMs) || 0);
        verifiedCompilerVersion = jobRow.compilerVersion || spec.version;
        verifiedPartialScore = Number(jobRow.partialScore) || 0;
        verifiedMaxPartialScore = Math.max(1, Number(jobRow.maxPartialScore) || 100);
      } else {
        const consumedRows = await tx
          .update(judgeReceipts)
          .set({ usedAt: now })
          .where(
            and(
              eq(judgeReceipts.nonce, receiptNonce),
              eq(judgeReceipts.userDbId, me.id),
              eq(judgeReceipts.problemId, problem.id),
              eq(judgeReceipts.language, language),
              eq(judgeReceipts.codeHash, codeHash),
              isNull(judgeReceipts.usedAt),
              gt(judgeReceipts.expiresAt, now)
            )
          )
          .returning();

        const receipt = consumedRows[0];
        if (!receipt) {
          throw new TxAbortError(403, 'Invalid, expired, or already-used judge receipt.');
        }

        const linkedJobs = await tx
          .update(evaluationJobs)
          .set({ consumedAt: now, updatedAt: now })
          .where(and(eq(evaluationJobs.receiptNonce, receiptNonce), isNull(evaluationJobs.consumedAt)))
          .returning();
        consumedJobId = linkedJobs[0]?.id || null;
        jobStartedAt = linkedJobs[0]?.startedAt || receipt.createdAt || null;

        verifiedVerdict = receipt.verdict;
        verifiedPassedCount = Number(receipt.passedCount) || 0;
        verifiedTotalCount = Math.max(1, Number(receipt.totalCount) || 1);
        verifiedRuntimeMs = Math.max(1, Number(receipt.runtimeMs) || 1);
        verifiedMemoryKb = Math.max(0, Number(receipt.memoryKb) || 0);
        verifiedCompileMs = Math.max(0, Number(receipt.compileMs) || 0);
        verifiedCompilerVersion = receipt.compilerVersion || spec.version;
        verifiedPartialScore =
          receipt.partialScore !== null && receipt.partialScore !== undefined
            ? Number(receipt.partialScore)
            : receipt.verdict === 'ACCEPTED'
            ? 100
            : 0;
        verifiedMaxPartialScore =
          receipt.maxPartialScore !== null && receipt.maxPartialScore !== undefined
            ? Math.max(1, Number(receipt.maxPartialScore))
            : 100;
        verifiedComplexity = receipt.complexity || verifiedComplexity;
      }

      const [freshUserRow] = await tx
        .select()
        .from(users)
        .where(eq(users.id, me.id))
        .limit(1);

      if (!freshUserRow) {
        throw new TxAbortError(404, 'User account not found.');
      }

      const [contestRow] = await tx
        .select()
        .from(contests)
        .where(eq(contests.id, contestId))
        .limit(1);

      let contestStanding = null;
      if (contestRow) {
        const contestOutcome = await recordContestSubmissionTx(tx, {
          contestRow,
          userRow: freshUserRow,
          problem,
          verdict: verifiedVerdict,
          runtimeMs: verifiedRuntimeMs,
          now,
        });
        if (contestOutcome.errorStatus) {
          throw new TxAbortError(contestOutcome.errorStatus, contestOutcome.errorMessage);
        }
        contestStanding = contestOutcome.contestStanding;
      }

      // Server-authoritative active game session verification (prevents survivalWave / bossCleared / elapsedSec spoofing)
      const activeSessions = await tx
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
        .limit(1);

      const gameSession = activeSessions[0] || null;
      const sessionState =
        gameSession?.stateJson && typeof gameSession.stateJson === 'object'
          ? { ...gameSession.stateJson }
          : {};

      const sessionStartMs =
        Number(sessionState.timeAttackStartedMs) ||
        (gameSession?.startedAt instanceof Date ? gameSession.startedAt.getTime() : 0) ||
        (jobStartedAt instanceof Date ? jobStartedAt.getTime() : now.getTime() - 15000);

      const verifiedElapsedSec = Math.min(
        86400,
        Math.max(5, Math.round((now.getTime() - sessionStartMs) / 1000))
      );

      let verifiedSurvivalWave = 0;
      let verifiedBossCleared = false;

      if (gameMode === 'survival') {
        const currentWave = Math.max(1, Number(sessionState.survivalWave) || 1);
        const currentMistakes = Math.max(0, Number(sessionState.survivalMistakes) || 0);
        if (verifiedVerdict === 'ACCEPTED') {
          verifiedSurvivalWave = currentWave;
          if (gameSession && gameSession.mode === 'survival') {
            await tx
              .update(activeGameSessions)
              .set({
                stateJson: {
                  ...sessionState,
                  survivalWave: currentWave + 1,
                  timeAttackStartedMs: now.getTime(),
                },
                updatedAt: now,
              })
              .where(eq(activeGameSessions.id, gameSession.id));
          }
        } else {
          const nextMistakes = currentMistakes + 1;
          const resetToWave1 = nextMistakes > 2;
          verifiedSurvivalWave = currentWave;
          if (gameSession && gameSession.mode === 'survival') {
            await tx
              .update(activeGameSessions)
              .set({
                stateJson: {
                  ...sessionState,
                  survivalWave: resetToWave1 ? 1 : currentWave,
                  survivalMistakes: resetToWave1 ? 0 : nextMistakes,
                },
                updatedAt: now,
              })
              .where(eq(activeGameSessions.id, gameSession.id));
          }
        }
      } else if (gameMode === 'boss') {
        const bossQueue = Array.isArray(sessionState.bossProblemIds)
          ? sessionState.bossProblemIds
          : [];
        const bossStep = Math.max(0, Number(sessionState.bossStep) || 0);
        if (verifiedVerdict === 'ACCEPTED' && gameSession && gameSession.mode === 'boss') {
          if (bossQueue.length > 0 && bossStep >= bossQueue.length - 1 && bossQueue[bossStep] === problem.id) {
            verifiedBossCleared = true;
            await tx
              .update(activeGameSessions)
              .set({
                status: 'COMPLETED',
                completedAt: now,
                stateJson: { ...sessionState, bossStep, cleared: true },
                updatedAt: now,
              })
              .where(eq(activeGameSessions.id, gameSession.id));
          } else if (bossQueue.length > 0 && bossQueue[bossStep] === problem.id) {
            const nextStep = Math.min(bossQueue.length - 1, bossStep + 1);
            await tx
              .update(activeGameSessions)
              .set({
                problemId: bossQueue[nextStep] || problem.id,
                stateJson: { ...sessionState, bossStep: nextStep, timeAttackStartedMs: now.getTime() },
                updatedAt: now,
              })
              .where(eq(activeGameSessions.id, gameSession.id));
          }
        } else if (!gameSession && verifiedVerdict === 'ACCEPTED' && problem.difficulty === 'Hard') {
          verifiedBossCleared = true;
        }
      } else if (gameSession && verifiedVerdict === 'ACCEPTED' && gameSession.problemId === problem.id) {
        await tx
          .update(activeGameSessions)
          .set({ status: 'COMPLETED', completedAt: now, updatedAt: now })
          .where(eq(activeGameSessions.id, gameSession.id));
      }

      const [evalConfigRow] = await tx
        .select()
        .from(problemEvaluationConfigs)
        .where(eq(problemEvaluationConfigs.problemId, problem.id))
        .limit(1);

      const priorAcceptedSubs = await tx
        .select({ language: submissions.language })
        .from(submissions)
        .where(and(eq(submissions.userDbId, me.id), eq(submissions.verdict, 'ACCEPTED')));

      const acceptedLangSet = new Set(priorAcceptedSubs.map((s) => s.language));
      if (verifiedVerdict === 'ACCEPTED') {
        acceptedLangSet.add(language);
      }

      const evalOutcome = evaluateSubmissionProgression({
        userRow: freshUserRow,
        problem,
        contest: contestRow || null,
        verdict: verifiedVerdict,
        passedCount: verifiedPassedCount,
        runtimeMs: verifiedRuntimeMs,
        complexity: verifiedComplexity,
        language,
        gameMode,
        elapsedSec: verifiedElapsedSec,
        survivalWave: verifiedSurvivalWave,
        bossCleared: verifiedBossCleared,
        distinctAcceptedLanguagesCount: acceptedLangSet.size,
        allCatalogProblems,
        partialScore: verifiedPartialScore,
        maxPartialScore: verifiedMaxPartialScore,
        partialScoringEnabled: Boolean(evalConfigRow?.partialScoringEnabled),
      });

      // Keep competitive contest ELO decoupled from live arcade submission updates;
      // contest ratings update via documented ELO algorithm upon contest finalization.
      const userPatch = { ...evalOutcome.userPatch };
      if (contestRow) {
        userPatch.rating = freshUserRow.rating;
        evalOutcome.scoreBreakdown.ratingDelta = 0;
      }

      const subScore = evalOutcome.scoreBreakdown.totalScore;
      const subXp = evalOutcome.scoreBreakdown.xpEarned;

      await tx.insert(submissions).values({
        id: subId,
        userDbId: me.id,
        contestId,
        problemId: problem.id,
        problemCode: problem.code,
        problemTitle: problem.title,
        language,
        verdict: verifiedVerdict,
        passedCount: verifiedPassedCount,
        totalCount: verifiedTotalCount,
        runtimeMs: verifiedRuntimeMs,
        complexity: verifiedComplexity,
        score: subScore,
        gameMode: evalOutcome.gameMode,
        xpEarned: subXp,
        stageNumber: evalOutcome.stageNumber,
        comboMultiplier: evalOutcome.comboMultiplier,
        memoryKb: verifiedMemoryKb,
        compileMs: verifiedCompileMs,
        compilerVersion: verifiedCompilerVersion,
        judgeVersion: JUDGE_VERSION,
        jobId: consumedJobId,
        partialScore: verifiedPartialScore,
        maxPartialScore: verifiedMaxPartialScore,
        code,
      });

      const comboPeak = Math.max(
        Number(freshUserRow.bestCombo) || 0,
        Number(userPatch.comboStreak) || 0
      );

      await tx.insert(gameRuns).values({
        id: runId,
        userDbId: me.id,
        mode: evalOutcome.gameMode,
        stageNumber: evalOutcome.stageNumber,
        problemId: problem.id,
        verdict: verifiedVerdict,
        score: subScore,
        xpEarned: subXp,
        comboPeak,
        survivalWave: verifiedSurvivalWave,
        durationSec: verifiedElapsedSec,
      });

      await tx.insert(evaluationAuditLogs).values({
        jobId: consumedJobId,
        receiptNonce: consumedReceiptNonce,
        userDbId: me.id,
        action: 'RECEIPT_CONSUMED',
        verdict: verifiedVerdict,
        metadataJson: {
          submissionId: subId,
          problemId: problem.id,
          contestId,
          gameMode: evalOutcome.gameMode,
          verifiedSurvivalWave,
          verifiedBossCleared,
        },
      });

      const updatedUserRows = await tx
        .update(users)
        .set(userPatch)
        .where(eq(users.id, me.id))
        .returning();

      const safeUser = updatedUserRows[0] ? toSafeUser(updatedUserRows[0]) : me;

      return {
        ok: true,
        id: subId,
        user: safeUser,
        scoreBreakdown: evalOutcome.scoreBreakdown,
        contestStanding,
        newlyUnlockedAchievements: evalOutcome.newlyUnlockedAchievements,
        newlyUnlockedStages: evalOutcome.newlyUnlockedStages,
        comboMultiplier: evalOutcome.comboMultiplier,
        gameMode: evalOutcome.gameMode,
        stageNumber: evalOutcome.stageNumber,
        verifiedTelemetry: {
          elapsedSec: verifiedElapsedSec,
          survivalWave: verifiedSurvivalWave,
          bossCleared: verifiedBossCleared,
        },
        submission: {
          id: subId,
          userId: safeUser.userId,
          contestId,
          problemId: problem.id,
          problemCode: problem.code,
          problemTitle: problem.title,
          language,
          verdict: verifiedVerdict,
          passedCount: verifiedPassedCount,
          totalCount: verifiedTotalCount,
          runtimeMs: verifiedRuntimeMs,
          memoryKb: verifiedMemoryKb,
          compileMs: verifiedCompileMs,
          compilerVersion: verifiedCompilerVersion,
          judgeVersion: JUDGE_VERSION,
          jobId: consumedJobId,
          partialScore: verifiedPartialScore,
          maxPartialScore: verifiedMaxPartialScore,
          complexity: verifiedComplexity,
          score: subScore,
          xpEarned: subXp,
          gameMode: evalOutcome.gameMode,
          stageNumber: evalOutcome.stageNumber,
          comboMultiplier: evalOutcome.comboMultiplier,
          submittedAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          code,
        },
        gameRun: {
          id: runId,
          mode: evalOutcome.gameMode,
          stageNumber: evalOutcome.stageNumber,
          problemId: problem.id,
          problemCode: problem.code,
          problemTitle: problem.title,
          verdict: verifiedVerdict,
          score: subScore,
          xpEarned: subXp,
          comboPeak,
          survivalWave: verifiedSurvivalWave,
          durationSec: verifiedElapsedSec,
          createdAt: now.toISOString(),
        },
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof TxAbortError) {
      return NextResponse.json({ error: err.message }, { status: err.httpStatus });
    }
    console.error('POST /api/submissions failed:', err);
    return NextResponse.json({ error: 'Failed to save submission.' }, { status: 500 });
  }
}
