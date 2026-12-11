import { auth } from '../firebase';
import {
  CodeDiagnostic,
  Contest,
  Language,
  Problem,
  ScoreBreakdown,
  TestCase,
  TestCaseResult,
  Verdict,
} from '../types';

export interface EvaluationPlan {
  finalVerdict: Exclude<Verdict, 'IDLE' | 'COMPILING' | 'RUNNING'>;
  compilerName: string;
  diagnostics: CodeDiagnostic[];
  rawCompilerOutput?: string;
  compileErrorMsg?: string;
  detectedComplexity: string;
  totalRuntimeMs: number;
  peakMemoryKb: number;
  testOutcomes: {
    testCaseId: string;
    label: string;
    input: string;
    status: 'PASSED' | 'FAILED' | 'TLE' | 'RE';
    runtimeMs: number;
    memoryKb: number;
    actualOutput: string;
    expectedOutput: string;
    stdout?: string;
    isHidden: boolean;
  }[];
  scoreBreakdown: ScoreBreakdown;
}

function computeScoreBreakdown(
  finalVerdict: EvaluationPlan['finalVerdict'],
  peakRuntime: number,
  detectedComplexity: string,
  problem: Problem,
  contest: Contest
): ScoreBreakdown {
  if (finalVerdict !== 'ACCEPTED') {
    return {
      basePoints: 0,
      timePenalty: 0,
      runtimeBonus: 0,
      complexityBonus: 0,
      totalScore: 0,
      xpEarned: 0,
      ratingDelta: 0,
      detectedComplexity,
    };
  }

  const basePoints = problem.maxPoints;
  const timePenalty = Math.min(
    Math.round(basePoints * 0.3),
    contest.elapsedMinutes * contest.scoringWeights.timeDecayPerMin
  );
  const runtimeRatio = Math.max(0, 1 - peakRuntime / problem.timeLimitMs);
  const runtimeBonus = Math.round(runtimeRatio * contest.scoringWeights.runtimeBonusMax);
  const complexityBonus =
    detectedComplexity === problem.targetComplexity
      ? contest.scoringWeights.complexityBonusMax
      : Math.round(contest.scoringWeights.complexityBonusMax * 0.65);

  const ratingDelta =
    problem.difficulty === 'Hard' ? 42 : problem.difficulty === 'Medium' ? 28 : 16;

  return {
    basePoints,
    timePenalty,
    runtimeBonus,
    complexityBonus,
    totalScore: Math.max(120, basePoints - timePenalty + runtimeBonus + complexityBonus),
    xpEarned: problem.xpReward,
    ratingDelta,
    detectedComplexity,
  };
}

export async function runRealCompilerJudge(
  code: string,
  language: Language,
  problem: Problem,
  contest: Contest,
  isFullSubmit: boolean,
  customCases?: TestCase[]
): Promise<EvaluationPlan> {
  const casesToRun = customCases && customCases.length > 0 ? customCases : problem.testCases;
  const idToken = await auth.currentUser?.getIdToken();

  const response = await fetch('/api/judge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      language,
      code,
      problemId: problem.id,
      methodName: problem.methodName,
      targetComplexity: problem.targetComplexity,
      timeLimitMs: problem.timeLimitMs,
      testCases: casesToRun,
      isFullSubmit,
    }),
  });

  if (!response.ok) {
    let errMessage = `Judge server returned HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as { error?: string };
      if (errJson.error) errMessage = errJson.error;
    } catch {
      // ignore parse failure
    }
    return {
      finalVerdict: 'COMPILE_ERROR',
      compilerName: 'Judge Gateway',
      diagnostics: [
        {
          severity: 'error',
          line: 1,
          errorType: 'Judge Request Error',
          message: errMessage,
        },
      ],
      compileErrorMsg: errMessage,
      detectedComplexity: 'N/A',
      totalRuntimeMs: 0,
      peakMemoryKb: 0,
      testOutcomes: casesToRun.map((tc) => ({
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        status: 'FAILED',
        runtimeMs: 0,
        memoryKb: 0,
        actualOutput: errMessage,
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        isHidden: tc.isHidden,
      })),
      scoreBreakdown: computeScoreBreakdown('COMPILE_ERROR', 0, 'N/A', problem, contest),
    };
  }

  const data = (await response.json()) as Omit<EvaluationPlan, 'scoreBreakdown' | 'compileErrorMsg'>;
  const scoreBreakdown = computeScoreBreakdown(
    data.finalVerdict,
    data.totalRuntimeMs,
    data.detectedComplexity,
    problem,
    contest
  );

  const firstDiag = data.diagnostics?.[0];
  const compileErrorMsg = firstDiag
    ? `Line ${firstDiag.line}${firstDiag.column ? `, Col ${firstDiag.column}` : ''}: ${firstDiag.message}`
    : undefined;

  return {
    ...data,
    compileErrorMsg,
    scoreBreakdown,
  };
}

export function initialTestResults(problem: Problem): TestCaseResult[] {
  return problem.testCases.map((tc) => ({
    testCaseId: tc.id,
    label: tc.label,
    input: tc.input,
    expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
    status: 'PENDING',
    isHidden: tc.isHidden,
  }));
}
