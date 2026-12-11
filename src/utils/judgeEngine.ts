import { Contest, Language, Problem, ScoreBreakdown, TestCase, TestCaseResult, Verdict } from '../types';

export interface EvaluationPlan {
  finalVerdict: Exclude<Verdict, 'IDLE' | 'COMPILING' | 'RUNNING'>;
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
    isHidden: boolean;
  }[];
  scoreBreakdown: ScoreBreakdown;
}

const LANG_SPEED_MULTIPLIER: Record<Language, number> = {
  c: 0.7,
  cpp: 0.85,
  java: 1.4,
  python: 2.1,
};

const LANG_BASE_MEMORY_KB: Record<Language, number> = {
  c: 1920,
  cpp: 3680,
  java: 28400,
  python: 9420,
};

/**
 * Strips comments and boilerplate wrapper lines to inspect whether
 * the participant actually typed real logic inside the LeetCode-style function body.
 */
function extractMeaningfulBodyLines(code: string, lang: Language): string[] {
  const withoutBlockComments = code.replace(/\/\*[\s\S]*?\*\//g, '');
  const lines = withoutBlockComments
    .split('\n')
    .map((l) => {
      if (lang === 'python') {
        return l.replace(/#.*$/, '').trim();
      }
      return l.replace(/\/\/.*$/, '').trim();
    })
    .filter((l) => l.length > 0);

  // Exclude pure signature / class / brace / placeholder lines
  return lines.filter((line) => {
    if (line === '{' || line === '}' || line === '};' || line === 'public:' || line === 'private:') {
      return false;
    }
    if (line === 'pass' || line === '...' || line === 'return;' || line === 'return {};' || line === 'return [];') {
      return false;
    }
    if (/^class\s+Solution\b/.test(line)) return false;
    if (/^def\s+\w+\s*\(/.test(line)) return false;
    if (/^(public|private|protected)?\s*(static\s+)?[\w<>\[\]*&\s]+\s+\w+\s*\([^)]*\)\s*\{?$/.test(line)) {
      return false;
    }
    return true;
  });
}

function validateFunctionOrientedSyntax(
  code: string,
  lang: Language,
  problem: Problem
): string | null {
  const trimmed = code.trim();
  if (trimmed.length < 18) {
    return `Incomplete ${lang.toUpperCase()} code — implement ${problem.methodName}(...) inside the editor.`;
  }

  if (/\bSYNTAX_ERROR\b/i.test(trimmed)) {
    return `Compiler error: undeclared identifier 'SYNTAX_ERROR' inside ${problem.methodName}.`;
  }

  if (lang === 'python') {
    if (!/\bdef\s+\w+\s*\(/.test(trimmed)) {
      return `Python function signature missing — define 'def ${problem.methodName}(self, ...):' inside class Solution.`;
    }
    // Check basic unbalanced parentheses/brackets
    let paren = 0;
    let bracket = 0;
    for (const ch of trimmed) {
      if (ch === '(') paren++;
      if (ch === ')') paren--;
      if (ch === '[') bracket++;
      if (ch === ']') bracket--;
      if (paren < 0 || bracket < 0) return `SyntaxError: unmatched closing parenthesis or bracket.`;
    }
    if (paren !== 0 || bracket !== 0) {
      return `SyntaxError: unclosed '(' or '[' in function ${problem.methodName}.`;
    }
  } else {
    // C++, Java, C brace balance & signature check
    let depth = 0;
    for (const ch of trimmed) {
      if (ch === '{') depth++;
      if (ch === '}') depth--;
      if (depth < 0) return `Syntax error: unexpected '}' before matching '{'.`;
    }
    if (depth !== 0) {
      return `Syntax error: ${depth} unclosed '{' block(s) in your function.`;
    }
    if ((lang === 'cpp' || lang === 'java') && !/\bclass\s+Solution\b/.test(trimmed)) {
      return `LeetCode-style runner expects 'class Solution' containing '${problem.methodName}(...)'.`;
    }
    if (!new RegExp(`\\b${problem.methodName}\\s*\\(`).test(trimmed)) {
      return `Function signature mismatch: expected method '${problem.methodName}(...)' to be defined.`;
    }
  }

  return null;
}

function analyzeImplementation(
  code: string,
  lang: Language,
  problem: Problem
): {
  mode: 'EMPTY' | 'OPTIMAL' | 'NLOGN' | 'TLE' | 'WA' | 'RE';
  complexity: string;
  reason?: string;
} {
  const bodyLines = extractMeaningfulBodyLines(code, lang);
  const lower = code.toLowerCase();

  // Catch untouched empty stubs immediately!
  if (bodyLines.length === 0) {
    return {
      mode: 'EMPTY',
      complexity: 'O(1)',
      reason: `Empty function body — type your ${problem.methodName}(...) algorithm before attacking!`,
    };
  }

  // Runtime error traps
  if (
    lower.includes('1/0') ||
    lower.includes('1 / 0') ||
    lower.includes('zerodivision') ||
    (lower.includes('nullptr') && lower.includes('*nullptr')) ||
    lower.includes('raise ') ||
    lower.includes('throw new ')
  ) {
    return { mode: 'RE', complexity: 'O(n)' };
  }

  // Must actually return a value (except in-place void methods like merge/rotate/setZeroes)
  const isInPlaceVoid =
    /\bvoid\b/.test(problem.starterCode.cpp) ||
    /->\s*None\b/.test(problem.starterCode.python);

  const hasReturn = /\breturn\b/.test(bodyLines.join('\n'));
  const hasMutation = /\[[^\]]+\]\s*=|\.(append|push_back|pop|swap|reverse|sort)\b/.test(
    bodyLines.join('\n')
  );

  if (!isInPlaceVoid && !hasReturn) {
    return {
      mode: 'WA',
      complexity: 'O(1)',
      reason: `Missing 'return' statement inside ${problem.methodName}(...) — returned null/undefined.`,
    };
  }

  if (isInPlaceVoid && !hasMutation && !hasReturn) {
    return {
      mode: 'WA',
      complexity: 'O(1)',
      reason: `Function '${problem.methodName}' did not modify the input array/structure in-place.`,
    };
  }

  // Single hardcoded return with zero logic/control flow -> fails hidden edge cases
  const hasControlOrOps =
    /\b(for|while|if|elif|else|switch|map|dict|set|unordered_map|HashMap|stack|queue|heap|dp|min|max|sum|sorted|sort|len|size|count|enumerate|range|zip|Counter|bisect)\b|[+\-*/%&|^]/.test(
      bodyLines.join(' ')
    );

  if (!hasControlOrOps && bodyLines.length <= 1) {
    return {
      mode: 'WA',
      complexity: 'O(1)',
      reason: `Hardcoded constant return failed test case validation.`,
    };
  }

  // Explicit bug markers
  if (code.includes('// BUG') || code.includes('# BUG')) {
    return { mode: 'WA', complexity: 'O(n)' };
  }

  // Nested loop O(n^2) detection (when target complexity is better than O(n^2))
  const targetAllowsQuadratic =
    problem.targetComplexity.includes('n^2') ||
    problem.targetComplexity.includes('m * n') ||
    problem.targetComplexity.includes('n!') ||
    problem.targetComplexity.includes('2^') ||
    problem.targetComplexity.includes('4^');

  const hasNestedLoop =
    /for\s*\([^)]*\)[\s\S]{0,180}for\s*\(/.test(code) ||
    /for\s+\w+\s+in\s+[\s\S]{0,160}for\s+\w+\s+in\s+/.test(code) ||
    /while\s*[\s\S]{0,160}while\s*/.test(code);

  if ((hasNestedLoop && !targetAllowsQuadratic) || lower.includes('brute-force')) {
    return { mode: 'TLE', complexity: 'O(n^2)' };
  }

  // Sorting detection
  if (/\bsort\s*\(|\bArrays\.sort\b|\bsorted\s*\(|\bqsort\b/.test(code)) {
    return { mode: 'NLOGN', complexity: 'O(n log n)' };
  }

  return { mode: 'OPTIMAL', complexity: problem.targetComplexity };
}

export function buildEvaluationPlan(
  code: string,
  language: Language,
  problem: Problem,
  contest: Contest,
  customCases?: TestCase[]
): EvaluationPlan {
  const casesToRun = customCases && customCases.length > 0 ? customCases : problem.testCases;
  const compileError = validateFunctionOrientedSyntax(code, language, problem);

  if (compileError) {
    return {
      finalVerdict: 'COMPILE_ERROR',
      compileErrorMsg: compileError,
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
        actualOutput: 'Compilation aborted',
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        isHidden: tc.isHidden,
      })),
      scoreBreakdown: {
        basePoints: 0,
        timePenalty: 0,
        runtimeBonus: 0,
        complexityBonus: 0,
        totalScore: 0,
        xpEarned: 0,
        ratingDelta: 0,
        detectedComplexity: 'N/A',
      },
    };
  }

  const analysis = analyzeImplementation(code, language, problem);
  const mult = LANG_SPEED_MULTIPLIER[language];
  const baseMem = LANG_BASE_MEMORY_KB[language];

  let finalVerdict: EvaluationPlan['finalVerdict'] = 'ACCEPTED';
  let peakRuntime = 0;
  let peakMemory = baseMem;

  const testOutcomes: EvaluationPlan['testOutcomes'] = casesToRun.map((tc, index) => {
    const jitter = ((index * 7 + code.length) % 7) - 2;
    let runtimeMs = Math.max(4, Math.round(tc.weightMs * mult + jitter));
    const memoryKb = baseMem + index * 290 + ((code.length * 11) % 360);

    if (analysis.mode === 'NLOGN') {
      runtimeMs = Math.round(runtimeMs * 1.35);
    }

    if (analysis.mode === 'EMPTY' && index === 0) {
      finalVerdict = 'WRONG_ANSWER';
      return {
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        status: 'FAILED',
        runtimeMs: 5,
        memoryKb,
        actualOutput: analysis.reason || 'None / Empty function body',
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        isHidden: tc.isHidden,
      };
    }

    if (analysis.mode === 'RE' && index === Math.min(1, casesToRun.length - 1)) {
      finalVerdict = 'RUNTIME_ERROR';
      return {
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        status: 'RE',
        runtimeMs: 11,
        memoryKb,
        actualOutput: 'ZeroDivisionError / SIGFPE (exit code 136)',
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        isHidden: tc.isHidden,
      };
    }

    if (analysis.mode === 'WA' && index === Math.min(2, casesToRun.length - 1)) {
      finalVerdict = 'WRONG_ANSWER';
      return {
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        status: 'FAILED',
        runtimeMs,
        memoryKb,
        actualOutput: analysis.reason || (tc.isHidden ? 'Output mismatch on hidden edge case' : 'null'),
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        isHidden: tc.isHidden,
      };
    }

    if (analysis.mode === 'TLE' && index >= Math.min(4, casesToRun.length - 1)) {
      finalVerdict = 'TIME_LIMIT_EXCEEDED';
      return {
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        status: 'TLE',
        runtimeMs: problem.timeLimitMs,
        memoryKb: memoryKb + 2400,
        actualOutput: `Exceeded ${problem.timeLimitMs}ms CPU limit (detected O(n^2) nested loop)`,
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        isHidden: tc.isHidden,
      };
    }

    peakRuntime = Math.max(peakRuntime, runtimeMs);
    peakMemory = Math.max(peakMemory, memoryKb);

    return {
      testCaseId: tc.id,
      label: tc.label,
      input: tc.input,
      status: 'PASSED',
      runtimeMs,
      memoryKb,
      actualOutput: tc.isHidden ? '[Verified Match]' : tc.expectedOutput,
      expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
      isHidden: tc.isHidden,
    };
  });

  const failIdx = testOutcomes.findIndex((t) => t.status !== 'PASSED');
  const effectiveOutcomes =
    failIdx >= 0 ? testOutcomes.slice(0, failIdx + 1) : testOutcomes;

  let scoreBreakdown: ScoreBreakdown = {
    basePoints: 0,
    timePenalty: 0,
    runtimeBonus: 0,
    complexityBonus: 0,
    totalScore: 0,
    xpEarned: 0,
    ratingDelta: 0,
    detectedComplexity: analysis.complexity,
  };

  if (finalVerdict === 'ACCEPTED') {
    const basePoints = problem.maxPoints;
    const timePenalty = Math.min(
      Math.round(basePoints * 0.3),
      contest.elapsedMinutes * contest.scoringWeights.timeDecayPerMin
    );
    const runtimeRatio = Math.max(0, 1 - peakRuntime / problem.timeLimitMs);
    const runtimeBonus = Math.round(runtimeRatio * contest.scoringWeights.runtimeBonusMax);
    const complexityBonus =
      analysis.complexity === problem.targetComplexity
        ? contest.scoringWeights.complexityBonusMax
        : Math.round(contest.scoringWeights.complexityBonusMax * 0.6);

    const ratingDelta =
      problem.difficulty === 'Hard' ? 42 : problem.difficulty === 'Medium' ? 28 : 16;

    scoreBreakdown = {
      basePoints,
      timePenalty,
      runtimeBonus,
      complexityBonus,
      totalScore: Math.max(120, basePoints - timePenalty + runtimeBonus + complexityBonus),
      xpEarned: problem.xpReward,
      ratingDelta,
      detectedComplexity: analysis.complexity,
    };
  }

  return {
    finalVerdict,
    detectedComplexity: analysis.complexity,
    totalRuntimeMs: peakRuntime,
    peakMemoryKb: peakMemory,
    testOutcomes: effectiveOutcomes,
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
