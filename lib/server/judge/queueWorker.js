import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { and, desc, eq, inArray, isNull, lt } from 'drizzle-orm';
import { db } from '../../../db/index.js';
import {
  evaluationAuditLogs,
  evaluationJobs,
  evaluationResults,
  judgeReceipts,
  problemEvaluationConfigs,
  workerHealth,
} from '../../../db/schema.js';
import { getServerProblemById } from '../problemsCatalogServer.js';

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}
import { compareTestOutput, evaluateSubtasks } from './checkers.js';
import { parseJsDiagnostics, parsePythonDiagnostics } from './compiler.js';
import { CASE_SEP } from './drivers.js';
import {
  checkRestrictedConstructs,
  estimateComplexity,
  maskTestCaseOutcome,
  prepareSubmissionExecution,
  resolveCasesToRun,
} from './evaluator.js';
import { JUDGE_VERSION, resolveLanguageSpec, VERDICTS } from './languages.js';
import {
  cleanupStaleWorkspaces,
  createIsolatedWorkspace,
  runSandboxedProcessAsync,
} from './sandbox.js';

const DEFAULT_WORKER_ID = 'worker-primary-1';
const DEFAULT_CONCURRENCY = 4;

const g = globalThis;
if (!g._aocJudgeQueueState) {
  g._aocJudgeQueueState = {
    emitter: new EventEmitter(),
    pendingQueue: [],
    payloadCache: new Map(), // transient code store for queued & retryable jobs
    activeCount: 0,
    concurrencyLimit: DEFAULT_CONCURRENCY,
    paused: false,
    recoveryDone: false,
    orphanedRecovered: 0,
    lastMaintenanceAt: 0,
  };
  g._aocJudgeQueueState.emitter.setMaxListeners(200);
}

const state = g._aocJudgeQueueState;

export async function recordAuditLog({
  jobId = null,
  receiptNonce = null,
  userDbId = null,
  action,
  verdict = null,
  errorCategory = null,
  metadata = {},
}) {
  try {
    await db.insert(evaluationAuditLogs).values({
      jobId,
      receiptNonce,
      userDbId,
      action,
      verdict,
      errorCategory,
      metadataJson: metadata,
    });
  } catch {
    // non-fatal audit log failure
  }
}

export async function recoverOrphanedEvaluationJobs() {
  if (state.recoveryDone) return state.orphanedRecovered;
  state.recoveryDone = true;
  let recovered = 0;
  try {
    cleanupStaleWorkspaces(10 * 60 * 1000);
    const stuckRows = await db
      .select()
      .from(evaluationJobs)
      .where(inArray(evaluationJobs.status, ['PENDING', 'COMPILING', 'RUNNING']))
      .limit(100);

    const now = new Date();
    for (const job of stuckRows) {
      if (state.payloadCache.has(job.id)) continue;
      await db
        .update(evaluationJobs)
        .set({
          status: 'FAILED',
          verdict: VERDICTS.INTERNAL_ERROR,
          errorCategory: 'SERVER_RESTART_ORPHAN',
          errorMessage: 'Worker restarted before job completed. Please re-run your submission.',
          completedAt: now,
          updatedAt: now,
        })
        .where(eq(evaluationJobs.id, job.id));
      await recordAuditLog({
        jobId: job.id,
        userDbId: job.userDbId,
        action: 'ORPHAN_RECOVERED',
        verdict: VERDICTS.INTERNAL_ERROR,
        errorCategory: 'SERVER_RESTART_ORPHAN',
        metadata: { previousStatus: job.status, problemId: job.problemId },
      });
      recovered += 1;
    }
    state.orphanedRecovered = recovered;
  } catch {
    // non-fatal recovery skip
  }
  return recovered;
}

export async function cleanupExpiredReceipts() {
  try {
    const now = Date.now();
    if (now - state.lastMaintenanceAt < 5 * 60 * 1000) return 0;
    state.lastMaintenanceAt = now;
    cleanupStaleWorkspaces(15 * 60 * 1000);
    const cutoff = new Date(now - 60 * 60 * 1000);
    const deleted = await db
      .delete(judgeReceipts)
      .where(and(isNull(judgeReceipts.usedAt), lt(judgeReceipts.expiresAt, cutoff)))
      .returning();
    return deleted.length;
  } catch {
    return 0;
  }
}

export function subscribeToJobEvents(jobId, listener) {
  const channel = `job:${jobId}`;
  state.emitter.on(channel, listener);
  return () => {
    state.emitter.off(channel, listener);
  };
}

function emitJobEvent(jobId, payload) {
  state.emitter.emit(`job:${jobId}`, {
    jobId,
    timestamp: new Date().toISOString(),
    ...payload,
  });
}

async function syncWorkerHealth(patch = {}) {
  const now = new Date();
  try {
    const existing = await db
      .select()
      .from(workerHealth)
      .where(eq(workerHealth.workerId, DEFAULT_WORKER_ID))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(workerHealth).values({
        workerId: DEFAULT_WORKER_ID,
        status: state.paused ? 'DISABLED' : 'ACTIVE',
        concurrencyLimit: state.concurrencyLimit,
        activeJobs: state.activeCount,
        processedCount: 0,
        internalErrorCount: 0,
        lastHeartbeatAt: now,
        updatedAt: now,
        ...patch,
      });
      return;
    }

    const row = existing[0];
    await db
      .update(workerHealth)
      .set({
        status: patch.status ?? (state.paused ? 'DISABLED' : row.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE'),
        activeJobs: state.activeCount,
        concurrencyLimit: state.concurrencyLimit,
        lastHeartbeatAt: now,
        updatedAt: now,
        ...patch,
      })
      .where(eq(workerHealth.workerId, DEFAULT_WORKER_ID));
  } catch {
    // non-fatal telemetry sync failure
  }
}

export async function getWorkerStatus() {
  await recoverOrphanedEvaluationJobs();
  await syncWorkerHealth();
  const rows = await db
    .select()
    .from(workerHealth)
    .where(eq(workerHealth.workerId, DEFAULT_WORKER_ID))
    .limit(1);
  return (
    rows[0] || {
      workerId: DEFAULT_WORKER_ID,
      status: state.paused ? 'DISABLED' : 'ACTIVE',
      concurrencyLimit: state.concurrencyLimit,
      activeJobs: state.activeCount,
      processedCount: 0,
      internalErrorCount: 0,
    }
  );
}

export async function getWorkerHealthSummary() {
  const worker = await getWorkerStatus();
  return {
    worker,
    queueDepth: state.pendingQueue.length,
    orphanedRecovered: state.orphanedRecovered,
  };
}

export async function setWorkerEnabled(enabled, adminUserId = null) {
  state.paused = !enabled;
  const nextStatus = enabled ? 'ACTIVE' : 'DISABLED';
  await syncWorkerHealth({ status: nextStatus });
  await recordAuditLog({
    userDbId: adminUserId,
    action: 'WORKER_TOGGLED',
    metadata: { enabled, status: nextStatus },
  });
  if (enabled) {
    pumpWorkerQueue();
  }
  return getWorkerStatus();
}

export async function loadProblemEvalConfig(problemId) {
  try {
    const rows = await db
      .select()
      .from(problemEvaluationConfigs)
      .where(eq(problemEvaluationConfigs.problemId, problemId))
      .limit(1);
    return rows[0] || null;
  } catch {
    return null;
  }
}

async function runAsyncPipelineForJob(job, jobPayload) {
  const { problem, code, customTestCases } = jobPayload;
  const evalConfig = await loadProblemEvalConfig(problem.id);
  const { normalized: language, spec: langSpec } = resolveLanguageSpec(job.language);

  if (!langSpec) {
    return {
      finalVerdict: VERDICTS.COMPILE_ERROR,
      compilerName: 'Toolchain Resolver',
      compilerVersion: 'Unavailable',
      judgeVersion: JUDGE_VERSION,
      compileTimeMs: 0,
      executionTimeMs: 0,
      totalRuntimeMs: 0,
      peakMemoryKb: 0,
      diagnostics: [
        {
          severity: 'error',
          line: 1,
          errorType: 'Unsupported Language',
          message: `Runtime for "${job.language}" is not installed on this judge worker.`,
        },
      ],
      rawCompilerOutput: `Unsupported language: ${job.language}`,
      detectedComplexity: 'N/A',
      testOutcomes: [],
    };
  }

  const timeLimitMs = Math.min(
    5000,
    Math.max(300, Math.round(Number(evalConfig?.timeLimitMs ?? problem.timeLimitMs) || 1000))
  );
  const memoryLimitMb = Math.min(
    512,
    Math.max(64, Math.round(Number(evalConfig?.memoryLimitMb ?? problem.memoryLimitMb) || 256))
  );
  const outputLimitKb = Math.min(
    1024,
    Math.max(32, Math.round(Number(evalConfig?.outputLimitKb) || 256))
  );

  const casesToRun = resolveCasesToRun(problem, customTestCases, job.isFullSubmit);

  const blocked = checkRestrictedConstructs(code, language);
  if (blocked) {
    return {
      finalVerdict: VERDICTS.RESTRICTED_OPERATION,
      compilerName: `${langSpec.label} (${langSpec.version})`,
      compilerVersion: langSpec.version,
      judgeVersion: JUDGE_VERSION,
      compileTimeMs: 0,
      executionTimeMs: 0,
      totalRuntimeMs: 0,
      peakMemoryKb: 0,
      diagnostics: [blocked],
      rawCompilerOutput: `Line ${blocked.line}: ${blocked.message}`,
      detectedComplexity: 'N/A',
      testOutcomes: casesToRun.map((tc) =>
        maskTestCaseOutcome(tc, {
          testCaseId: tc.id,
          label: tc.label,
          input: tc.input,
          status: 'RESTRICTED',
          runtimeMs: 0,
          memoryKb: 0,
          actualOutput: blocked.message,
          expectedOutput: tc.expectedOutput,
          isHidden: Boolean(tc.isHidden),
        })
      ),
      partialScoring: evaluateSubtasks({ cases: casesToRun, outcomes: [], evalConfig }),
    };
  }

  // Transition to COMPILING
  await db
    .update(evaluationJobs)
    .set({ status: 'COMPILING', compilerVersion: langSpec.version, updatedAt: new Date() })
    .where(eq(evaluationJobs.id, job.id));
  emitJobEvent(job.id, {
    type: 'status',
    status: 'COMPILING',
    totalCases: casesToRun.length,
    compilerName: `${langSpec.label} (${langSpec.version})`,
  });

  const workspace = createIsolatedWorkspace();
  const { workDir } = workspace;

  try {
    const {
      isStdinMode,
      compileRes,
      execCommand,
      execBaseArgs,
      headerOffset,
      applyAsLimit,
      extraEnv,
      nprocLimit,
    } = prepareSubmissionExecution({
      problem,
      language,
      langSpec,
      code,
      casesToRun,
      workDir,
      memoryLimitMb,
    });

    const compileTimeMs = compileRes?.compileTimeMs || 0;
    const compilerLabel = `${langSpec.label} (${langSpec.version})`;

    if (!compileRes.ok) {
      if (compileRes.infraError) {
        return {
          finalVerdict: VERDICTS.INTERNAL_ERROR,
          compilerName: compilerLabel,
          compilerVersion: langSpec.version,
          judgeVersion: JUDGE_VERSION,
          compileTimeMs,
          executionTimeMs: 0,
          totalRuntimeMs: 0,
          peakMemoryKb: 0,
          diagnostics: [
            { severity: 'error', line: 1, errorType: 'Internal Error', message: compileRes.infraError },
          ],
          rawCompilerOutput: compileRes.infraError,
          detectedComplexity: 'N/A',
          testOutcomes: [],
        };
      }
      return {
        finalVerdict: VERDICTS.COMPILE_ERROR,
        compilerName: compilerLabel,
        compilerVersion: langSpec.version,
        judgeVersion: JUDGE_VERSION,
        compileTimeMs,
        compileCacheHit: Boolean(compileRes.cacheHit),
        executionTimeMs: 0,
        totalRuntimeMs: 0,
        peakMemoryKb: 0,
        diagnostics: compileRes.diagnostics || [],
        rawCompilerOutput: compileRes.rawCompilerOutput || '',
        detectedComplexity: 'N/A',
        testOutcomes: casesToRun.map((tc) =>
          maskTestCaseOutcome(tc, {
            testCaseId: tc.id,
            label: tc.label,
            input: tc.input,
            status: 'FAILED',
            runtimeMs: 0,
            memoryKb: 0,
            actualOutput: compileRes.diagnostics?.[0]?.message || 'Compile Error',
            expectedOutput: tc.expectedOutput,
            isHidden: Boolean(tc.isHidden),
          })
        ),
        partialScoring: evaluateSubtasks({ cases: casesToRun, outcomes: [], evalConfig }),
      };
    }

    // Transition to RUNNING
    await db
      .update(evaluationJobs)
      .set({ status: 'RUNNING', compileTimeMs, updatedAt: new Date() })
      .where(eq(evaluationJobs.id, job.id));
    emitJobEvent(job.id, {
      type: 'status',
      status: 'RUNNING',
      compileTimeMs,
      compileCacheHit: Boolean(compileRes.cacheHit),
      totalCases: casesToRun.length,
    });

    const partialEnabled = Boolean(evalConfig?.partialScoringEnabled);
    const checkerType = evalConfig?.checkerType || problem.compareMode || 'exact';
    const checkerConfig = evalConfig?.checkerConfig || {};

    const outcomes = [];
    let finalVerdict = VERDICTS.ACCEPTED;
    let peakMs = 0;
    let peakMemoryKb = 0;
    let totalExecMs = 0;
    let firstFailureDiagnostics = [];
    let firstFailureRaw = undefined;

    for (let i = 0; i < casesToRun.length; i++) {
      const tc = casesToRun[i];
      emitJobEvent(job.id, {
        type: 'case_start',
        index: i,
        totalCases: casesToRun.length,
        label: tc.label,
      });

      const runRes = await runSandboxedProcessAsync({
        workDir,
        command: execCommand,
        args: isStdinMode ? execBaseArgs : [...execBaseArgs, String(i)],
        stdinData: typeof tc.stdin === 'string' ? tc.stdin : isStdinMode && typeof tc.input === 'string' ? tc.input : '',
        timeLimitMs,
        memoryLimitMb,
        outputLimitKb,
        applyAsLimit,
        nprocLimit,
        extraEnv,
      });

      const memLimitKb = memoryLimitMb * 1024;
      const rssExceeded = runRes.maxRssKb > 0 && runRes.maxRssKb > memLimitKb;
      const hasExecutionError =
        !runRes.ok || runRes.timedOut || runRes.outputExceeded || rssExceeded || runRes.exitCode !== 0 || runRes.signal !== 0;

      if (hasExecutionError) {
        const combinedErr = String(runRes.stderr || '');
        let verdict = VERDICTS.RUNTIME_ERROR;
        let statusBadge = 'RE';
        let message = combinedErr.trim() || `Exited with status ${runRes.exitCode}`;

        if (runRes.infraError) {
          verdict = VERDICTS.INTERNAL_ERROR;
          statusBadge = 'ERR';
          message = 'Sandbox evaluation worker experienced an internal failure.';
        } else if (runRes.outputExceeded) {
          verdict = VERDICTS.OUTPUT_LIMIT_EXCEEDED;
          statusBadge = 'OLE';
          message = 'Program output exceeded sandbox buffer limit.';
        } else if (
          rssExceeded ||
          /MemoryError|std::bad_alloc|Allocation failed|heap out of memory|Cannot allocate memory/i.test(combinedErr)
        ) {
          verdict = VERDICTS.MEMORY_LIMIT_EXCEEDED;
          statusBadge = 'MLE';
          message = `Memory usage (${Math.round(runRes.maxRssKb / 1024)}MB) exceeded ${memoryLimitMb}MB limit.`;
        } else if (runRes.timedOut) {
          verdict = VERDICTS.TIME_LIMIT_EXCEEDED;
          statusBadge = 'TLE';
          message = `Execution exceeded ${timeLimitMs}ms time limit.`;
        } else if (
          runRes.signal === 31 ||
          /ERR_ACCESS_DENIED|AccessDenied|PermissionError|Operation not permitted|Network is unreachable|ENETUNREACH|EPERM|EACCES/i.test(
            combinedErr
          )
        ) {
          verdict = VERDICTS.RESTRICTED_OPERATION;
          statusBadge = 'RESTRICTED';
          message = 'Sandbox blocked restricted filesystem, network, or privilege operation.';
        }

        let caseDiags = [{ severity: 'error', line: 1, errorType: verdict, message: message.slice(0, 300) }];
        let cleanedRaw = (runRes.infraError || combinedErr || message).slice(0, 800);
        if (verdict === VERDICTS.RUNTIME_ERROR && language === 'python') {
          const parsed = parsePythonDiagnostics(combinedErr, code, headerOffset);
          caseDiags = parsed.diagnostics;
          cleanedRaw = parsed.cleanedRaw;
          message = parsed.diagnostics[0]?.message || message;
        } else if (verdict === VERDICTS.RUNTIME_ERROR && language === 'javascript') {
          const parsed = parseJsDiagnostics(combinedErr, code, headerOffset);
          caseDiags = parsed.diagnostics;
          cleanedRaw = parsed.cleanedRaw;
          message = parsed.diagnostics[0]?.message || message;
        }

        const caseMs = Math.max(1, Number(runRes.wallMs) || timeLimitMs);
        const caseMemKb = Math.max(0, Number(runRes.maxRssKb) || 0);
        peakMs = Math.max(peakMs, caseMs);
        peakMemoryKb = Math.max(peakMemoryKb, caseMemKb);
        totalExecMs += caseMs;

        const masked = maskTestCaseOutcome(tc, {
          testCaseId: tc.id,
          label: tc.label,
          input: tc.input,
          status: statusBadge,
          runtimeMs: caseMs,
          memoryKb: caseMemKb,
          actualOutput: message.slice(0, 300),
          expectedOutput: tc.expectedOutput,
          isHidden: Boolean(tc.isHidden),
        });
        outcomes.push(masked);
        emitJobEvent(job.id, { type: 'case_done', index: i, totalCases: casesToRun.length, outcome: masked });

        if (finalVerdict === VERDICTS.ACCEPTED) {
          finalVerdict = verdict;
          firstFailureDiagnostics = caseDiags;
          firstFailureRaw = cleanedRaw;
        }
        if (!partialEnabled) break;
        continue;
      }

      let parsedLine = null;
      let actualVal;
      let cmp;

      if (isStdinMode) {
        actualVal = String(runRes.stdout || '');
        const expectedVal = tc.expected !== undefined ? tc.expected : tc.expectedOutput ?? '';
        cmp = compareTestOutput({
          actualVal,
          expectedVal,
          compareMode: problem.compareMode,
          checkerType,
          checkerConfig,
          inputArgs: tc.stdin ?? tc.input ?? '',
        });
      } else {
        parsedLine = (runRes.stdout || '')
          .split('\n')
          .filter((l) => l.startsWith(CASE_SEP))
          .map((l) => {
            try {
              return JSON.parse(l.slice(CASE_SEP.length));
            } catch {
              return null;
            }
          })
          .find((r) => r && r.idx === i);

        actualVal = parsedLine ? parsedLine.val : null;
        cmp = parsedLine
          ? compareTestOutput({
              actualVal,
              expectedVal: tc.expected,
              compareMode: problem.compareMode,
              checkerType,
              checkerConfig,
              inputArgs: tc.args || [],
            })
          : { passed: false, message: 'No output emitted by candidate.' };
      }

      if (cmp.infraError) {
        return {
          finalVerdict: VERDICTS.INTERNAL_ERROR,
          compilerName: compilerLabel,
          compilerVersion: langSpec.version,
          judgeVersion: JUDGE_VERSION,
          compileTimeMs,
          executionTimeMs: totalExecMs,
          totalRuntimeMs: peakMs,
          peakMemoryKb,
          diagnostics: [{ severity: 'error', line: 1, errorType: 'Checker Internal Error', message: cmp.infraError }],
          rawCompilerOutput: cmp.infraError,
          detectedComplexity: 'N/A',
          testOutcomes: outcomes,
        };
      }

      const caseMs = Math.max(1, Number(parsedLine?.ms) || runRes.wallMs || 1);
      const caseMemKb = Math.max(0, Number(runRes.maxRssKb) || 0);
      peakMs = Math.max(peakMs, caseMs);
      peakMemoryKb = Math.max(peakMemoryKb, caseMemKb);
      totalExecMs += caseMs;

      const masked = maskTestCaseOutcome(tc, {
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        status: cmp.passed ? 'PASSED' : 'FAILED',
        runtimeMs: caseMs,
        memoryKb: caseMemKb,
        actualOutput: isStdinMode
          ? actualVal.trimEnd()
          : actualVal === undefined
          ? 'null'
          : JSON.stringify(actualVal),
        expectedOutput: tc.expectedOutput,
        stdout: parsedLine?.stdout || undefined,
        checkerNote: cmp.passed ? undefined : cmp.message,
        isHidden: Boolean(tc.isHidden),
      });
      outcomes.push(masked);
      emitJobEvent(job.id, { type: 'case_done', index: i, totalCases: casesToRun.length, outcome: masked });

      if (!cmp.passed) {
        if (finalVerdict === VERDICTS.ACCEPTED) finalVerdict = VERDICTS.WRONG_ANSWER;
        if (!partialEnabled) break;
      }
    }

    const partialScoring = evaluateSubtasks({ cases: casesToRun, outcomes, evalConfig });

    return {
      finalVerdict,
      compilerName: compilerLabel,
      compilerVersion: langSpec.version,
      judgeVersion: JUDGE_VERSION,
      compileTimeMs,
      compileCacheHit: Boolean(compileRes.cacheHit),
      executionTimeMs: totalExecMs,
      totalRuntimeMs: peakMs,
      peakMemoryKb,
      diagnostics: firstFailureDiagnostics,
      rawCompilerOutput: firstFailureRaw,
      detectedComplexity: estimateComplexity(code, problem.targetComplexity),
      testOutcomes: outcomes,
      partialScoring,
    };
  } finally {
    workspace.cleanup();
  }
}

async function processSingleJob(jobId) {
  const payload = state.payloadCache.get(jobId);
  const startedAt = new Date();
  const rows = await db.select().from(evaluationJobs).where(eq(evaluationJobs.id, jobId)).limit(1);
  const job = rows[0];
  if (!job || !payload) {
    if (job) {
      await db
        .update(evaluationJobs)
        .set({
          status: 'FAILED',
          verdict: VERDICTS.INTERNAL_ERROR,
          errorCategory: 'MISSING_PAYLOAD',
          errorMessage: 'Job code buffer expired before worker pickup.',
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(evaluationJobs.id, jobId));
      emitJobEvent(jobId, { type: 'completed', status: 'FAILED', verdict: VERDICTS.INTERNAL_ERROR });
    }
    return;
  }

  const createdMs = job.createdAt instanceof Date ? job.createdAt.getTime() : Date.now();
  const queueTimeMs = Math.max(0, startedAt.getTime() - createdMs);
  const attempts = (Number(job.attempts) || 0) + 1;

  await db
    .update(evaluationJobs)
    .set({
      attempts,
      queueTimeMs,
      workerId: DEFAULT_WORKER_ID,
      startedAt,
      updatedAt: startedAt,
    })
    .where(eq(evaluationJobs.id, jobId));

  try {
    let result = await runAsyncPipelineForJob(job, payload);

    // Automatic single retry ONLY if an internal infrastructure error occurred
    if (result.finalVerdict === VERDICTS.INTERNAL_ERROR && attempts < (Number(job.maxAttempts) || 2)) {
      await db
        .update(evaluationJobs)
        .set({
          attempts: attempts + 1,
          errorCategory: 'TRANSIENT_INTERNAL_RETRY',
          updatedAt: new Date(),
        })
        .where(eq(evaluationJobs.id, jobId));
      result = await runAsyncPipelineForJob({ ...job, attempts: attempts + 1 }, payload);
    }

    const totalCount = Math.max(
      1,
      payload.problem.publicTestCases.length +
        (job.isFullSubmit ? payload.problem.hiddenTestCases.length : 0)
    );
    const passedCount = (result.testOutcomes || []).filter((o) => o.status === 'PASSED').length;
    const partialScore = result.partialScoring?.partialScore ?? (result.finalVerdict === VERDICTS.ACCEPTED ? 100 : 0);
    const maxPartialScore = result.partialScoring?.maxPartialScore ?? 100;

    let receiptNonce = null;
    if (job.isFullSubmit && result.finalVerdict !== VERDICTS.INTERNAL_ERROR) {
      receiptNonce = crypto.randomUUID();
      await db.insert(judgeReceipts).values({
        nonce: receiptNonce,
        userDbId: job.userDbId,
        problemId: job.problemId,
        language: job.language,
        codeHash: job.codeHash,
        verdict: result.finalVerdict,
        passedCount,
        totalCount,
        runtimeMs: Math.max(1, Math.round(Number(result.totalRuntimeMs) || 1)),
        memoryKb: Math.max(0, Math.round(Number(result.peakMemoryKb) || 0)),
        compileMs: Math.max(0, Math.round(Number(result.compileTimeMs) || 0)),
        compilerVersion: String(result.compilerVersion || '').slice(0, 80),
        partialScore,
        maxPartialScore,
        complexity: String(result.detectedComplexity || 'O(n)').slice(0, 32),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
    }

    const fullPayload = {
      ...result,
      jobId,
      receiptNonce,
      passedCount,
      totalCount,
      queueTimeMs,
      partialScore,
      maxPartialScore,
    };

    const completedAt = new Date();
    const isInfraFail = result.finalVerdict === VERDICTS.INTERNAL_ERROR;

    const existingRes = await db
      .select()
      .from(evaluationResults)
      .where(eq(evaluationResults.jobId, jobId))
      .limit(1);
    if (existingRes.length === 0) {
      await db.insert(evaluationResults).values({ jobId, payloadJson: fullPayload });
    } else {
      await db
        .update(evaluationResults)
        .set({ payloadJson: fullPayload })
        .where(eq(evaluationResults.jobId, jobId));
    }

    await db
      .update(evaluationJobs)
      .set({
        status: isInfraFail ? 'FAILED' : 'COMPLETED',
        verdict: result.finalVerdict,
        compileTimeMs: Math.round(Number(result.compileTimeMs) || 0),
        executionTimeMs: Math.round(Number(result.executionTimeMs) || 0),
        peakMemoryKb: Math.round(Number(result.peakMemoryKb) || 0),
        passedCount,
        totalCount,
        partialScore,
        maxPartialScore,
        receiptNonce,
        errorCategory: isInfraFail ? 'INTERNAL_SANDBOX_ERROR' : null,
        errorMessage: isInfraFail ? result.rawCompilerOutput || 'Sandbox internal failure' : null,
        completedAt,
        updatedAt: completedAt,
      })
      .where(eq(evaluationJobs.id, jobId));

    const wRows = await db
      .select()
      .from(workerHealth)
      .where(eq(workerHealth.workerId, DEFAULT_WORKER_ID))
      .limit(1);
    const w = wRows[0];
    await syncWorkerHealth({
      processedCount: (Number(w?.processedCount) || 0) + 1,
      internalErrorCount: (Number(w?.internalErrorCount) || 0) + (isInfraFail ? 1 : 0),
    });

    await recordAuditLog({
      jobId,
      receiptNonce,
      userDbId: job.userDbId,
      action: isInfraFail ? 'FAILED' : 'COMPLETED',
      verdict: result.finalVerdict,
      errorCategory: isInfraFail ? 'INTERNAL_SANDBOX_ERROR' : null,
      metadata: {
        problemId: job.problemId,
        language: job.language,
        isFullSubmit: job.isFullSubmit,
        passedCount,
        totalCount,
        runtimeMs: result.totalRuntimeMs,
      },
    });

    emitJobEvent(jobId, {
      type: 'completed',
      status: isInfraFail ? 'FAILED' : 'COMPLETED',
      result: fullPayload,
    });
  } catch (err) {
    await db
      .update(evaluationJobs)
      .set({
        status: 'FAILED',
        verdict: VERDICTS.INTERNAL_ERROR,
        errorCategory: 'WORKER_EXCEPTION',
        errorMessage: String(err?.message || err).slice(0, 400),
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(evaluationJobs.id, jobId));
    await recordAuditLog({
      jobId,
      userDbId: job.userDbId,
      action: 'FAILED',
      verdict: VERDICTS.INTERNAL_ERROR,
      errorCategory: 'WORKER_EXCEPTION',
      metadata: { problemId: job.problemId, language: job.language },
    });
    emitJobEvent(jobId, {
      type: 'completed',
      status: 'FAILED',
      result: {
        jobId,
        finalVerdict: VERDICTS.INTERNAL_ERROR,
        error: 'Evaluation worker encountered an unexpected failure.',
        testOutcomes: [],
      },
    });
  } finally {
    setTimeout(() => state.payloadCache.delete(jobId), 5 * 60 * 1000);
    cleanupExpiredReceipts();
  }
}

export function pumpWorkerQueue() {
  if (state.paused) return;
  while (state.activeCount < state.concurrencyLimit && state.pendingQueue.length > 0) {
    const jobId = state.pendingQueue.shift();
    state.activeCount += 1;
    syncWorkerHealth();
    processSingleJob(jobId).finally(() => {
      state.activeCount = Math.max(0, state.activeCount - 1);
      syncWorkerHealth();
      setImmediate(pumpWorkerQueue);
    });
  }
}

export async function enqueueEvaluationJob({
  userDbId,
  problem,
  contestId = 'contest-titan-14',
  language,
  code,
  isFullSubmit = true,
  customTestCases = null,
}) {
  await recoverOrphanedEvaluationJobs();
  const jobId = `job_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
  const codeHash = sha256Hex(code);
  const totalCount = isFullSubmit
    ? (problem.publicTestCases?.length || 0) + (problem.hiddenTestCases?.length || 0)
    : customTestCases?.length || problem.publicTestCases?.length || 0;

  await db.insert(evaluationJobs).values({
    id: jobId,
    userDbId,
    problemId: problem.id,
    contestId,
    language,
    codeHash,
    isFullSubmit: Boolean(isFullSubmit),
    status: 'PENDING',
    totalCount: Math.max(1, totalCount),
    judgeVersion: JUDGE_VERSION,
  });

  await recordAuditLog({
    jobId,
    userDbId,
    action: 'ENQUEUED',
    metadata: { problemId: problem.id, language, isFullSubmit: Boolean(isFullSubmit) },
  });

  state.payloadCache.set(jobId, { problem, code, customTestCases });
  state.pendingQueue.push(jobId);
  emitJobEvent(jobId, { type: 'status', status: 'PENDING', totalCases: totalCount });

  setImmediate(pumpWorkerQueue);

  return { jobId, status: 'PENDING' };
}

export async function requeueFailedJob(jobId, adminUserId = null) {
  const rows = await db
    .select()
    .from(evaluationJobs)
    .where(eq(evaluationJobs.id, jobId))
    .limit(1);
  const job = rows[0];
  if (!job) return { error: 'Evaluation job not found.' };
  if (job.status !== 'FAILED') {
    return { error: 'Only FAILED jobs can be requeued.' };
  }
  if (!state.payloadCache.has(jobId)) {
    return { error: 'Source buffer for this archived failed job has expired. Ask the user to resubmit.' };
  }
  const problem = await getServerProblemById(job.problemId);
  if (!problem) return { error: 'Problem no longer exists.' };

  await db
    .update(evaluationJobs)
    .set({
      status: 'PENDING',
      verdict: null,
      errorCategory: null,
      errorMessage: null,
      updatedAt: new Date(),
    })
    .where(eq(evaluationJobs.id, jobId));

  await recordAuditLog({
    jobId,
    userDbId: adminUserId || job.userDbId,
    action: 'REQUEUED',
    metadata: { problemId: job.problemId },
  });

  state.pendingQueue.push(jobId);
  setImmediate(pumpWorkerQueue);
  return { ok: true, jobId, status: 'PENDING' };
}

export async function getEvaluationJobWithResult(jobId) {
  const [jobRows, resRows] = await Promise.all([
    db.select().from(evaluationJobs).where(eq(evaluationJobs.id, jobId)).limit(1),
    db.select().from(evaluationResults).where(eq(evaluationResults.jobId, jobId)).limit(1),
  ]);
  return {
    job: jobRows[0] || null,
    result: resRows[0]?.payloadJson || null,
  };
}

export async function getJudgeMonitorSnapshot() {
  const [jobs, worker, auditRows] = await Promise.all([
    db.select().from(evaluationJobs).orderBy(desc(evaluationJobs.createdAt)).limit(300),
    getWorkerStatus(),
    db.select().from(evaluationAuditLogs).orderBy(desc(evaluationAuditLogs.createdAt)).limit(30),
  ]);

  const countsByStatus = { PENDING: 0, COMPILING: 0, RUNNING: 0, COMPLETED: 0, FAILED: 0 };
  const countsByVerdict = {};
  const countsByLanguage = {};
  const errorCategories = {};
  let execSum = 0;
  let execCount = 0;
  let queueSum = 0;
  let queueCount = 0;
  let infraFailureCount = 0;

  for (const j of jobs) {
    if (countsByStatus[j.status] !== undefined) countsByStatus[j.status] += 1;
    if (j.verdict) countsByVerdict[j.verdict] = (countsByVerdict[j.verdict] || 0) + 1;
    countsByLanguage[j.language] = (countsByLanguage[j.language] || 0) + 1;
    if (j.status === 'FAILED' || j.verdict === VERDICTS.INTERNAL_ERROR) {
      infraFailureCount += 1;
      const cat = j.errorCategory || 'UNKNOWN';
      errorCategories[cat] = (errorCategories[cat] || 0) + 1;
    }
    if (j.status === 'COMPLETED') {
      execSum += Number(j.executionTimeMs) || 0;
      execCount += 1;
      queueSum += Number(j.queueTimeMs) || 0;
      queueCount += 1;
    }
  }

  const recentFailures = jobs
    .filter((j) => j.status === 'FAILED' || j.verdict === VERDICTS.INTERNAL_ERROR || j.verdict === VERDICTS.RESTRICTED_OPERATION)
    .slice(0, 20)
    .map((j) => ({
      id: j.id,
      problemId: j.problemId,
      language: j.language,
      status: j.status,
      verdict: j.verdict,
      errorCategory: j.errorCategory,
      errorMessage: j.errorMessage,
      attempts: j.attempts,
      canRequeue: j.status === 'FAILED' && state.payloadCache.has(j.id),
      createdAt: j.createdAt,
    }));

  const errorRatePct =
    jobs.length > 0 ? Math.round((infraFailureCount / jobs.length) * 1000) / 10 : 0;

  return {
    judgeVersion: JUDGE_VERSION,
    worker,
    queueDepth: state.pendingQueue.length,
    totals: {
      totalJobs: jobs.length,
      ...countsByStatus,
      acceptedCount: countsByVerdict[VERDICTS.ACCEPTED] || 0,
      infraFailureCount,
      errorRatePct,
      avgExecutionMs: execCount > 0 ? Math.round(execSum / execCount) : 0,
      avgQueueMs: queueCount > 0 ? Math.round(queueSum / queueCount) : 0,
    },
    countsByVerdict,
    countsByLanguage,
    errorCategories,
    recentFailures,
    auditLogs: auditRows.map((a) => ({
      id: a.id,
      jobId: a.jobId,
      action: a.action,
      verdict: a.verdict,
      errorCategory: a.errorCategory,
      metadata: a.metadataJson,
      createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt || ''),
    })),
    recentJobs: jobs.slice(0, 25).map((j) => ({
      id: j.id,
      problemId: j.problemId,
      language: j.language,
      status: j.status,
      verdict: j.verdict,
      compileTimeMs: j.compileTimeMs,
      executionTimeMs: j.executionTimeMs,
      peakMemoryKb: j.peakMemoryKb,
      passedCount: j.passedCount,
      totalCount: j.totalCount,
      createdAt: j.createdAt,
    })),
  };
}
