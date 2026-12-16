import { apiRequest, getClientSessionToken } from './apiClient.js';

export const VERIFIED_FALLBACK_LANGUAGES = [
  { id: 'python', label: 'Python 3', shortLabel: 'Python 3.11', version: 'Python 3.11.2' },
  { id: 'cpp', label: 'C++ 20', shortLabel: 'C++20', version: 'g++ 12.2.0' },
  { id: 'cpp17', label: 'C++ 17', shortLabel: 'C++17', version: 'g++ 12.2.0' },
  { id: 'cpp23', label: 'C++ 23', shortLabel: 'C++23', version: 'g++ 12.2.0' },
  { id: 'c', label: 'C 17', shortLabel: 'C17', version: 'gcc 12.2.0' },
  { id: 'javascript', label: 'JavaScript', shortLabel: 'Node 22', version: 'Node.js v22.24.0' },
];

export function buildStarterCodeForLanguage(problem, langId) {
  if (!problem) return '';
  const stubs = problem.starterCode || {};
  if (langId === 'cpp17' || langId === 'cpp23') {
    return stubs.cpp || stubs.python || '';
  }
  if (langId === 'javascript') {
    if (stubs.javascript) return stubs.javascript;
    const params = Array.isArray(problem.params) ? problem.params : [];
    const argList = params.map((p) => p.name).join(', ');
    const methodName = problem.methodName || 'solve';
    if (problem.executionMode === 'stdin') {
      return `import fs from 'node:fs';\nconst input = fs.readFileSync(0, 'utf8').trim();\nconsole.log(input);\n`;
    }
    return `class Solution {\n    /**\n     * ${params.map((p) => `@param {${p.type}} ${p.name}`).join('\n     * ')}\n     */\n    ${methodName}(${argList}) {\n        \n    }\n}\n`;
  }
  return stubs[langId] || stubs.python || '';
}

function computeScoreBreakdown(finalVerdict, peakRuntime, detectedComplexity, problem, contest) {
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

  const basePoints = problem.maxPoints || 400;
  const elapsed = contest?.elapsedMinutes || 0;
  const timeDecay = contest?.scoringWeights?.timeDecayPerMin ?? 2;
  const runtimeBonusMax = contest?.scoringWeights?.runtimeBonusMax ?? 120;
  const complexityBonusMax = contest?.scoringWeights?.complexityBonusMax ?? 150;

  const timePenalty = Math.min(Math.round(basePoints * 0.3), elapsed * timeDecay);
  const runtimeRatio = Math.max(0, 1 - peakRuntime / Math.max(100, problem.timeLimitMs || 1000));
  const runtimeBonus = Math.round(runtimeRatio * runtimeBonusMax);
  const complexityBonus =
    detectedComplexity === problem.targetComplexity
      ? complexityBonusMax
      : Math.round(complexityBonusMax * 0.65);

  const ratingDelta =
    problem.difficulty === 'Hard' ? 42 : problem.difficulty === 'Medium' ? 28 : 16;

  return {
    basePoints,
    timePenalty,
    runtimeBonus,
    complexityBonus,
    totalScore: Math.max(120, basePoints - timePenalty + runtimeBonus + complexityBonus),
    xpEarned: problem.xpReward || 120,
    ratingDelta,
    detectedComplexity,
  };
}

function finalizeJudgePayload(data, problem, contest) {
  const scoreBreakdown = computeScoreBreakdown(
    data.finalVerdict,
    data.totalRuntimeMs || data.executionTimeMs || 1,
    data.detectedComplexity || 'N/A',
    problem,
    contest
  );
  const firstDiag = data.diagnostics?.[0];
  const compileErrorMsg = firstDiag
    ? `Line ${firstDiag.line}${firstDiag.column ? `, Col ${firstDiag.column}` : ''}: ${firstDiag.message}`
    : data.error || undefined;

  return {
    ...data,
    compileErrorMsg,
    scoreBreakdown,
  };
}

async function pollJobUntilDone(jobId, maxWaitMs = 35000) {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    const statusRes = await apiRequest(`/api/judge/status/${encodeURIComponent(jobId)}`);
    if (statusRes.status === 'COMPLETED' || statusRes.status === 'FAILED') {
      return (
        statusRes.result || {
          jobId,
          finalVerdict: statusRes.verdict || 'INTERNAL_ERROR',
          compilerName: statusRes.compilerVersion || 'Judge V2',
          compilerVersion: statusRes.compilerVersion,
          judgeVersion: statusRes.judgeVersion || '2.0.0',
          compileTimeMs: statusRes.compileTimeMs || 0,
          executionTimeMs: statusRes.executionTimeMs || 0,
          totalRuntimeMs: statusRes.executionTimeMs || 0,
          peakMemoryKb: statusRes.peakMemoryKb || 0,
          partialScore: statusRes.partialScore,
          maxPartialScore: statusRes.maxPartialScore,
          receiptNonce: statusRes.receiptNonce || null,
          testOutcomes: [],
        }
      );
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Evaluation timed out waiting for worker completion.');
}

async function consumeJobStream(jobId, callbacks = {}) {
  const token = getClientSessionToken();
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const response = await fetch(`/api/judge/stream/${encodeURIComponent(jobId)}`, {
    method: 'GET',
    credentials: 'include',
    headers,
  });

  if (!response.ok || !response.body) {
    return pollJobUntilDone(jobId);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completedPayload = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx;
    while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);

      let eventName = 'message';
      let dataLines = [];
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) continue;

      let parsed = null;
      try {
        parsed = JSON.parse(dataLines.join('\n'));
      } catch {
        continue;
      }

      if (eventName === 'status') {
        callbacks.onStatus?.(parsed);
      } else if (eventName === 'case_start') {
        callbacks.onCaseStart?.(parsed);
      } else if (eventName === 'case_done') {
        callbacks.onCaseDone?.(parsed);
      } else if (eventName === 'completed') {
        completedPayload = parsed.result || parsed;
        callbacks.onCompleted?.(completedPayload);
        return completedPayload;
      }
    }
  }

  if (completedPayload) return completedPayload;
  return pollJobUntilDone(jobId);
}

export async function runRealCompilerJudge(
  code,
  language,
  problem,
  contest,
  isFullSubmit,
  customCases,
  callbacks = {}
) {
  const casesToRun =
    customCases && customCases.length > 0 ? customCases : problem.testCases || [];

  try {
    const queued = await apiRequest('/api/judge/submit', {
      method: 'POST',
      body: {
        language,
        code,
        problemId: problem.id,
        contestId: contest?.id || 'contest-titan-14',
        isFullSubmit: Boolean(isFullSubmit),
        customTestCases: !isFullSubmit && customCases ? customCases : undefined,
      },
    });

    callbacks.onQueued?.(queued);
    const resultPayload = await consumeJobStream(queued.jobId, callbacks);
    return finalizeJudgePayload({ jobId: queued.jobId, ...resultPayload }, problem, contest);
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'Judge worker unavailable';
    return {
      finalVerdict: 'INTERNAL_ERROR',
      compilerName: 'Judge V2 Gateway',
      judgeVersion: '2.0.0',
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
      compileTimeMs: 0,
      executionTimeMs: 0,
      totalRuntimeMs: 0,
      peakMemoryKb: 0,
      receiptNonce: null,
      testOutcomes: casesToRun.map((tc) => ({
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        status: 'ERR',
        runtimeMs: 0,
        memoryKb: 0,
        actualOutput: errMessage,
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        isHidden: tc.isHidden,
      })),
      scoreBreakdown: computeScoreBreakdown('INTERNAL_ERROR', 0, 'N/A', problem, contest),
    };
  }
}

export function initialTestResults(problem) {
  return (problem?.testCases || []).map((tc) => ({
    testCaseId: tc.id,
    label: tc.label,
    input: tc.input,
    expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
    status: 'PENDING',
    isHidden: tc.isHidden,
  }));
}
