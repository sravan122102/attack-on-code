import { NextResponse } from 'next/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '@/db/index.js';
import {
  contests,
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
import { evaluateSubmissionProgression } from '@/lib/server/gameEngine.js';
import { JUDGE_VERSION, resolveLanguageSpec } from '@/lib/server/judge/languages.js';
import {
  getAllServerProblems,
  getServerProblemById,
} from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

  const elapsedSec = Math.min(86400, Math.max(0, Math.round(Number(body.elapsedSec) || 0)));
  const survivalWave = Math.min(500, Math.max(0, Math.round(Number(body.survivalWave) || 0)));
  const bossCleared = Boolean(body.bossCleared);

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
          return {
            errorStatus: 403,
            errorMessage: 'Invalid, incomplete, non-submit, or already-consumed evaluation job.',
          };
        }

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
        // Atomically consume single-use receipt bound to user + problem + language + code hash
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
          return { errorStatus: 403, errorMessage: 'Invalid, expired, or already-used judge receipt.' };
        }

        // Prevent replay via linked evaluationJobs row if one exists
        const linkedJobs = await tx
          .update(evaluationJobs)
          .set({ consumedAt: now, updatedAt: now })
          .where(and(eq(evaluationJobs.receiptNonce, receiptNonce), isNull(evaluationJobs.consumedAt)))
          .returning();
        consumedJobId = linkedJobs[0]?.id || null;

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
        return { errorStatus: 404, errorMessage: 'User account not found.' };
      }

      const [contestRow] = await tx
        .select()
        .from(contests)
        .where(eq(contests.id, contestId))
        .limit(1);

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
        gameMode: body.gameMode,
        elapsedSec,
        survivalWave,
        bossCleared,
        distinctAcceptedLanguagesCount: acceptedLangSet.size,
        allCatalogProblems,
        partialScore: verifiedPartialScore,
        maxPartialScore: verifiedMaxPartialScore,
        partialScoringEnabled: Boolean(evalConfigRow?.partialScoringEnabled),
      });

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
        Number(evalOutcome.userPatch.comboStreak) || 0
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
        survivalWave,
        durationSec: elapsedSec,
      });

      const updatedUserRows = await tx
        .update(users)
        .set(evalOutcome.userPatch)
        .where(eq(users.id, me.id))
        .returning();

      const safeUser = updatedUserRows[0] ? toSafeUser(updatedUserRows[0]) : me;

      return {
        ok: true,
        id: subId,
        user: safeUser,
        scoreBreakdown: evalOutcome.scoreBreakdown,
        newlyUnlockedAchievements: evalOutcome.newlyUnlockedAchievements,
        newlyUnlockedStages: evalOutcome.newlyUnlockedStages,
        comboMultiplier: evalOutcome.comboMultiplier,
        gameMode: evalOutcome.gameMode,
        stageNumber: evalOutcome.stageNumber,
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
          survivalWave,
          durationSec: elapsedSec,
          createdAt: now.toISOString(),
        },
      };
    });

    if (result.errorStatus) {
      return NextResponse.json({ error: result.errorMessage }, { status: result.errorStatus });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('POST /api/submissions failed:', err);
    return NextResponse.json({ error: 'Failed to save submission.' }, { status: 500 });
  }
}
