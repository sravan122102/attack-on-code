import { eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { problemEvaluationConfigs } from '../../db/schema.js';
import { evaluateSubmissionV2 } from './judge/evaluator.js';
import { detectJudgeCapabilities, VERDICTS } from './judge/languages.js';

export function getJudgeCapabilities() {
  return detectJudgeCapabilities();
}

export function executeJudgeRequest(rawPayload) {
  const problem = rawPayload?.problem;
  if (!problem || !problem.methodName) {
    throw new Error('Server problem definition is required.');
  }
  return evaluateSubmissionV2({
    problem,
    language: rawPayload.language || 'python',
    code: rawPayload.code || '',
    isFullSubmit: Boolean(rawPayload.isFullSubmit),
    customTestCases: rawPayload.customTestCases || null,
    evalConfig: rawPayload.evalConfig || null,
  });
}

export async function executeJudgeRequestWithConfig(rawPayload) {
  const problem = rawPayload?.problem;
  if (!problem || !problem.methodName) {
    throw new Error('Server problem definition is required.');
  }
  let evalConfig = rawPayload.evalConfig || null;
  if (!evalConfig) {
    try {
      const rows = await db
        .select()
        .from(problemEvaluationConfigs)
        .where(eq(problemEvaluationConfigs.problemId, problem.id))
        .limit(1);
      evalConfig = rows[0] || null;
    } catch {
      evalConfig = null;
    }
  }
  return evaluateSubmissionV2({
    problem,
    language: rawPayload.language || 'python',
    code: rawPayload.code || '',
    isFullSubmit: Boolean(rawPayload.isFullSubmit),
    customTestCases: rawPayload.customTestCases || null,
    evalConfig,
  });
}

export function validateProblemReferenceSolution(problem) {
  if (!problem?.referenceSolution || !String(problem.referenceSolution).trim()) {
    return { ok: false, error: 'Reference solution is required.' };
  }
  const result = evaluateSubmissionV2({
    problem,
    language: 'python',
    code: problem.referenceSolution,
    isFullSubmit: true,
    batchReferenceMode: true,
    enforceStaticGuard: false,
  });
  const expectedTotal =
    (problem.publicTestCases?.length || 0) + (problem.hiddenTestCases?.length || 0);
  const passedCount = (result.testOutcomes || []).filter((o) => o.status === 'PASSED').length;
  if (result.finalVerdict !== VERDICTS.ACCEPTED || passedCount !== expectedTotal) {
    return {
      ok: false,
      error: `Reference solution failed validation (${result.finalVerdict}, ${passedCount}/${expectedTotal} passed): ${
        result.diagnostics?.[0]?.message || result.rawCompilerOutput || 'Mismatch'
      }`,
      result,
    };
  }
  return {
    ok: true,
    passedCount,
    totalCount: expectedTotal,
    runtimeMs: result.totalRuntimeMs,
    peakMemoryKb: result.peakMemoryKb,
  };
}
