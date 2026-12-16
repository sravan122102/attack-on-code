import fs from 'node:fs';
import { compareTestOutput, evaluateSubtasks } from './checkers.js';
import {
  compileCStyleSubmission,
  compileJsSubmission,
  compilePythonSubmission,
  parseJsDiagnostics,
  parsePythonDiagnostics,
} from './compiler.js';
import {
  buildCppOrCSource,
  buildJsFiles,
  buildPythonFiles,
  CASE_SEP,
} from './drivers.js';
import { JUDGE_VERSION, resolveLanguageSpec, VERDICTS } from './languages.js';
import {
  createIsolatedWorkspace,
  makeFileReadableBySandbox,
  resolveSafeSandboxPath,
  runSandboxedProcess,
} from './sandbox.js';

export function checkRestrictedConstructs(code, lang) {
  const lines = String(code || '').split('\n');
  const blockedPatterns =
    lang === 'python'
      ? [
          {
            regex:
              /\bimport\s+(os|subprocess|socket|shutil|urllib|http|ctypes|pty|importlib|pathlib|signal|multiprocessing|threading)\b/,
            reason: 'Restricted module import is not allowed in the sandbox.',
          },
          {
            regex:
              /\bfrom\s+(os|subprocess|socket|shutil|urllib|http|ctypes|pty|importlib|pathlib|signal|multiprocessing|threading)\b/,
            reason: 'Restricted module import is not allowed in the sandbox.',
          },
          {
            regex: /\b(__import__|eval|exec|open|compile|breakpoint)\s*\(/,
            reason: 'Restricted builtin call is disabled in the judge sandbox.',
          },
          {
            regex: /(__subclasses__|__globals__|__builtins__|__code__|sys\.modules)/,
            reason: 'Restricted runtime reflection attribute is disabled in the sandbox.',
          },
        ]
      : lang === 'javascript'
      ? [
          {
            regex: /\b(require\s*\(|child_process|node:fs|node:net|node:http|node:https|node:dgram|process\.exit|process\.kill|process\.env)\b/,
            reason: 'Restricted Node API or module is disabled in the sandbox.',
          },
        ]
      : [
          {
            regex:
              /#\s*include\s*[<"]\s*(\/dev\/|\/etc\/|\/proc\/|sys\/socket|netinet|arpa\/inet|unistd|fcntl|dlfcn)/i,
            reason: 'Restricted system header is blocked in the judge sandbox.',
          },
          {
            regex:
              /\b(system|popen|fork|vfork|execv|execl|execve|execvp|dlopen|socket|connect)\s*\(/,
            reason: 'Restricted OS syscall is blocked in the judge sandbox.',
          },
        ];

  for (let i = 0; i < lines.length; i++) {
    for (const rule of blockedPatterns) {
      const m = rule.regex.exec(lines[i]);
      if (m) {
        return {
          severity: 'error',
          line: i + 1,
          column: m.index + 1,
          errorType: 'Restricted Operation',
          message: rule.reason,
          codeLine: lines[i],
          caret: ' '.repeat(m.index) + '^',
        };
      }
    }
  }
  return null;
}

export function estimateComplexity(code, targetComplexity) {
  const src = String(code || '');
  const hasNestedLoop =
    /for\s*\([^)]*\)[\s\S]{0,200}for\s*\(/.test(src) ||
    /for\s+\w+\s+in\s+[\s\S]{0,180}for\s+\w+\s+in\s+/.test(src);
  if (hasNestedLoop && (!targetComplexity || !targetComplexity.includes('^2'))) {
    return 'O(n^2)';
  }
  if (/\bsort\s*\(|\bsorted\s*\(|\bqsort\b|\.sort\(/.test(src)) {
    return 'O(n log n)';
  }
  return targetComplexity || 'O(n)';
}

function tryParseCustomInputArgs(inputText, params) {
  if (!inputText || !Array.isArray(params) || params.length === 0) return null;
  try {
    const parsed = [];
    for (let i = 0; i < params.length; i++) {
      const pName = params[i].name;
      const nextName = params[i + 1]?.name;
      const startRegex = new RegExp(`(?:^|,\\s*|\\n\\s*)${pName}\\s*=\\s*`);
      const m = startRegex.exec(inputText);
      if (!m) return null;
      const valStart = m.index + m[0].length;
      let valEnd = inputText.length;
      if (nextName) {
        const nextRegex = new RegExp(`,\\s*${nextName}\\s*=`);
        const nm = nextRegex.exec(inputText.slice(valStart));
        if (nm) valEnd = valStart + nm.index;
      }
      const rawChunk = inputText.slice(valStart, valEnd).trim();
      parsed.push(JSON.parse(rawChunk));
    }
    return parsed;
  } catch {
    return null;
  }
}

export function resolveCasesToRun(problem, customTestCases, isFullSubmit) {
  const pub = Array.isArray(problem.publicTestCases) ? problem.publicTestCases : [];
  const hid = Array.isArray(problem.hiddenTestCases) ? problem.hiddenTestCases : [];
  if (isFullSubmit) {
    return [...pub, ...hid];
  }
  if (Array.isArray(customTestCases) && customTestCases.length > 0) {
    return customTestCases.slice(0, 6).map((tc, idx) => {
      const matchedPub = pub.find((p) => p.id === tc.id);
      if (matchedPub && (!tc.input || tc.input === matchedPub.input)) {
        return matchedPub;
      }
      const parsedArgs = Array.isArray(tc.args)
        ? tc.args
        : tryParseCustomInputArgs(tc.input, problem.params);
      let expectedVal = tc.expected;
      if (expectedVal === undefined && tc.expectedOutput && tc.expectedOutput !== '[Hidden]') {
        try {
          expectedVal = JSON.parse(tc.expectedOutput);
        } catch {
          expectedVal = tc.expectedOutput;
        }
      }
      return {
        id: tc.id || `${problem.id}-custom-${idx + 1}`,
        label: tc.label || `Custom ${idx + 1}`,
        args: parsedArgs || matchedPub?.args || [],
        expected: expectedVal !== undefined ? expectedVal : matchedPub?.expected,
        input: tc.input || matchedPub?.input || '',
        expectedOutput:
          tc.expectedOutput !== undefined ? tc.expectedOutput : matchedPub?.expectedOutput || '',
        isHidden: false,
      };
    });
  }
  return pub;
}

export function maskTestCaseOutcome(tc, outcome) {
  if (!tc.isHidden) return outcome;
  const safeActual =
    outcome.status === 'PASSED'
      ? '[Verified Match]'
      : ['TLE', 'MLE', 'OLE', 'RE', 'RESTRICTED'].includes(outcome.status)
      ? outcome.actualOutput
      : '[Hidden Case Mismatch]';
  return {
    ...outcome,
    input: '[Hidden Boss Case]',
    expectedOutput: '[Hidden]',
    actualOutput: safeActual,
    stdout: undefined,
  };
}

function classifyFailureFromRun({ runRes, stderrText, memoryLimitMb, timeLimitMs, language, userCode, headerOffset }) {
  if (runRes.infraError) {
    return {
      verdict: VERDICTS.INTERNAL_ERROR,
      statusBadge: 'ERR',
      message: 'Sandbox evaluation worker experienced a temporary internal failure.',
      diagnostics: [],
      cleanedRaw: runRes.infraError,
    };
  }

  if (runRes.outputExceeded) {
    return {
      verdict: VERDICTS.OUTPUT_LIMIT_EXCEEDED,
      statusBadge: 'OLE',
      message: 'Program output exceeded the sandbox output buffer limit.',
      diagnostics: [{ severity: 'error', line: 1, errorType: 'Output Limit Exceeded', message: 'Excessive stdout/stderr output killed process.' }],
      cleanedRaw: 'Output Limit Exceeded',
    };
  }

  const memLimitKb = Math.max(16, memoryLimitMb) * 1024;
  const combinedErr = `${stderrText || ''}`;
  const isOomText =
    /MemoryError|std::bad_alloc|OutOfMemoryError|Allocation failed|heap out of memory|Cannot allocate memory/i.test(
      combinedErr
    );
  const isMle =
    isOomText ||
    (runRes.maxRssKb > 0 && runRes.maxRssKb > memLimitKb) ||
    ((runRes.signal === 9 || runRes.signal === 11 || runRes.signal === 6) &&
      !runRes.timedOut &&
      isOomText);

  if (isMle) {
    return {
      verdict: VERDICTS.MEMORY_LIMIT_EXCEEDED,
      statusBadge: 'MLE',
      message: `Memory usage (${Math.round(runRes.maxRssKb / 1024)}MB) exceeded ${memoryLimitMb}MB limit.`,
      diagnostics: [
        {
          severity: 'error',
          line: 1,
          errorType: 'Memory Limit Exceeded',
          message: `Exceeded ${memoryLimitMb}MB peak memory limit.`,
        },
      ],
      cleanedRaw: combinedErr.slice(0, 600) || `Memory Limit Exceeded (>${memoryLimitMb}MB)`,
    };
  }

  if (runRes.timedOut) {
    return {
      verdict: VERDICTS.TIME_LIMIT_EXCEEDED,
      statusBadge: 'TLE',
      message: `Execution exceeded ${timeLimitMs}ms time limit.`,
      diagnostics: [
        {
          severity: 'error',
          line: 1,
          errorType: 'Time Limit Exceeded',
          message: `Execution exceeded ${timeLimitMs}ms CPU/wall limit.`,
        },
      ],
      cleanedRaw: `Time Limit Exceeded (>${timeLimitMs}ms)`,
    };
  }

  const isRestrictedSignalOrErr =
    runRes.signal === 31 || // SIGSYS
    /ERR_ACCESS_DENIED|AccessDenied|PermissionError|Operation not permitted|Network is unreachable|ENETUNREACH|EPERM|EACCES/i.test(
      combinedErr
    );

  if (isRestrictedSignalOrErr) {
    return {
      verdict: VERDICTS.RESTRICTED_OPERATION,
      statusBadge: 'RESTRICTED',
      message: 'Sandbox blocked restricted filesystem, network, or privilege operation.',
      diagnostics: [
        {
          severity: 'error',
          line: 1,
          errorType: 'Restricted Operation',
          message: 'Sandbox denied restricted OS/filesystem/network access.',
        },
      ],
      cleanedRaw: combinedErr.slice(0, 500) || 'Restricted operation blocked by sandbox.',
    };
  }

  // Runtime error
  if (language === 'python') {
    const parsed = parsePythonDiagnostics(combinedErr, userCode, headerOffset);
    return {
      verdict: VERDICTS.RUNTIME_ERROR,
      statusBadge: 'RE',
      message: parsed.diagnostics[0]?.message || 'Runtime Error',
      diagnostics: parsed.diagnostics,
      cleanedRaw: parsed.cleanedRaw,
    };
  }

  if (language === 'javascript') {
    const parsed = parseJsDiagnostics(combinedErr, userCode, headerOffset);
    return {
      verdict: VERDICTS.RUNTIME_ERROR,
      statusBadge: 'RE',
      message: parsed.diagnostics[0]?.message || 'Runtime Error',
      diagnostics: parsed.diagnostics,
      cleanedRaw: parsed.cleanedRaw,
    };
  }

  const sigName = runRes.signal ? `Signal ${runRes.signal}` : `Exit code ${runRes.exitCode}`;
  const cleanMsg = combinedErr.trim() || `Process terminated abnormally (${sigName})`;
  return {
    verdict: VERDICTS.RUNTIME_ERROR,
    statusBadge: 'RE',
    message: cleanMsg.slice(0, 300),
    diagnostics: [
      {
        severity: 'error',
        line: 1,
        errorType: 'Runtime Error',
        message: cleanMsg.slice(0, 300),
      },
    ],
    cleanedRaw: cleanMsg.slice(0, 800),
  };
}

export function prepareSubmissionExecution({
  problem,
  language,
  langSpec,
  code,
  casesToRun,
  workDir,
  memoryLimitMb,
}) {
  const isStdinMode = problem?.executionMode === 'stdin';
  let compileRes;
  let execCommand = '';
  let execBaseArgs = [];
  let headerOffset = 0;
  let applyAsLimit = true;
  let extraEnv = {};
  let nprocLimit = 64;

  if (language === 'python') {
    if (isStdinMode) {
      headerOffset = 0;
      compileRes = compilePythonSubmission({
        langSpec,
        wrappedSource: code,
        userCode: code,
        headerOffset: 0,
        workDir,
      });
      if (compileRes.ok) {
        execCommand = langSpec.binPath;
        execBaseArgs = ['-I', compileRes.solPath];
        extraEnv = { PYTHONDONTWRITEBYTECODE: '1', PYTHONPATH: workDir };
      }
    } else {
      const { wrappedSource, headerOffset: pyOff, casesJson, driverSource } = buildPythonFiles({
        problem,
        code,
        casesToRun,
      });
      headerOffset = pyOff;
      compileRes = compilePythonSubmission({
        langSpec,
        wrappedSource,
        userCode: code,
        headerOffset,
        workDir,
      });

      if (compileRes.ok) {
        const casesPath = resolveSafeSandboxPath(workDir, 'cases.json');
        const driverPath = resolveSafeSandboxPath(workDir, 'driver.py');
        fs.writeFileSync(casesPath, casesJson, 'utf8');
        fs.writeFileSync(driverPath, driverSource, 'utf8');
        makeFileReadableBySandbox(casesPath, false);
        makeFileReadableBySandbox(driverPath, false);
        execCommand = langSpec.binPath;
        execBaseArgs = ['-I', driverPath];
        extraEnv = { PYTHONDONTWRITEBYTECODE: '1', PYTHONPATH: workDir };
      }
    }
  } else if (language === 'javascript') {
    if (isStdinMode) {
      headerOffset = 0;
      compileRes = compileJsSubmission({
        langSpec,
        wrappedSource: code,
        userCode: code,
        headerOffset: 0,
        workDir,
      });
      if (compileRes.ok) {
        execCommand = langSpec.binPath;
        execBaseArgs = [
          '--permission',
          `--allow-fs-read=${workDir}`,
          `--max-old-space-size=${memoryLimitMb}`,
          compileRes.solPath,
        ];
        applyAsLimit = false;
        nprocLimit = 96;
      }
    } else {
      const { wrappedSource, headerOffset: jsOff, casesJson, driverSource } = buildJsFiles({
        problem,
        code,
        casesToRun,
      });
      headerOffset = jsOff;
      compileRes = compileJsSubmission({
        langSpec,
        wrappedSource,
        userCode: code,
        headerOffset,
        workDir,
      });

      if (compileRes.ok) {
        const casesPath = resolveSafeSandboxPath(workDir, 'cases.json');
        const driverPath = resolveSafeSandboxPath(workDir, 'driver.mjs');
        fs.writeFileSync(casesPath, casesJson, 'utf8');
        fs.writeFileSync(driverPath, driverSource, 'utf8');
        makeFileReadableBySandbox(casesPath, false);
        makeFileReadableBySandbox(driverPath, false);
        execCommand = langSpec.binPath;
        execBaseArgs = [
          '--permission',
          `--allow-fs-read=${workDir}`,
          `--max-old-space-size=${memoryLimitMb}`,
          driverPath,
        ];
        applyAsLimit = false; // V8 virtual pointer cage needs high VA; heap & RSS checked directly
        nprocLimit = 96;
      }
    }
  } else {
    const isCpp = language === 'cpp' || language === 'cpp17' || language === 'cpp23';
    if (isStdinMode) {
      const srcName = isCpp ? 'Solution.cpp' : 'Solution.c';
      compileRes = compileCStyleSubmission({
        langSpec,
        fullSource: code,
        userCode: code,
        srcName,
        workDir,
      });
    } else {
      const { fullSource, srcName } = buildCppOrCSource({ problem, code, casesToRun, isCpp });
      compileRes = compileCStyleSubmission({
        langSpec,
        fullSource,
        userCode: code,
        srcName,
        workDir,
      });
    }

    if (compileRes.ok) {
      execCommand = compileRes.binPath;
      execBaseArgs = [];
    }
  }

  return {
    isStdinMode,
    compileRes,
    execCommand,
    execBaseArgs,
    headerOffset,
    applyAsLimit,
    extraEnv,
    nprocLimit,
  };
}

/**
 * 12-Stage Evaluation Engine V2.0
 */
export function evaluateSubmissionV2({
  problem,
  language: rawLanguage,
  code: rawCode,
  isFullSubmit = false,
  customTestCases = null,
  evalConfig = null,
  enforceStaticGuard = true,
  batchReferenceMode = false,
  onProgress = null,
}) {
  const evalStart = performance.now();

  // Stage 1: Validate input
  if (!problem || (!problem.methodName && problem.executionMode !== 'stdin')) {
    return {
      finalVerdict: VERDICTS.INTERNAL_ERROR,
      compilerName: 'Judge V2',
      compilerVersion: 'N/A',
      judgeVersion: JUDGE_VERSION,
      compileTimeMs: 0,
      executionTimeMs: 0,
      totalRuntimeMs: 0,
      peakMemoryKb: 0,
      diagnostics: [{ severity: 'error', line: 1, errorType: 'Internal Error', message: 'Missing problem specification.' }],
      detectedComplexity: 'N/A',
      testOutcomes: [],
    };
  }

  // Stage 2: Resolve verified language runtime
  const { normalized: language, spec: langSpec } = resolveLanguageSpec(rawLanguage);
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
          message: `Runtime for "${rawLanguage}" is not installed on this judge worker.`,
        },
      ],
      rawCompilerOutput: `Unsupported language: ${rawLanguage}`,
      detectedComplexity: 'N/A',
      testOutcomes: [],
    };
  }

  const code = String(rawCode || '');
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

  // Stage 3: Load test cases
  const casesToRun = resolveCasesToRun(problem, customTestCases, isFullSubmit);

  // Stage 4: Optional static pre-filter (OS sandbox remains the primary boundary!)
  if (enforceStaticGuard) {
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
  }

  // Stage 5: Create isolated sandbox workspace
  const workspace = createIsolatedWorkspace();
  const { workDir } = workspace;

  try {
    if (typeof onProgress === 'function') {
      onProgress({ phase: 'COMPILING', language, totalCases: casesToRun.length });
    }

    // Stage 6: Prepare driver & compile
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

    // Stage 7-10: Execute cases & evaluate outputs
    const partialEnabled = Boolean(evalConfig?.partialScoringEnabled);
    const checkerType = evalConfig?.checkerType || problem.compareMode || 'exact';
    const checkerConfig = evalConfig?.checkerConfig || {};

    // Fast batched path ONLY for internal catalog validation of trusted reference solutions
    if (batchReferenceMode) {
      const runRes = runSandboxedProcess({
        workDir,
        command: execCommand,
        args: [...execBaseArgs, '--all'],
        timeLimitMs: Math.max(2500, timeLimitMs * 2),
        memoryLimitMb,
        outputLimitKb,
        applyAsLimit,
        nprocLimit,
        extraEnv,
      });

      if (!runRes.ok || runRes.timedOut || runRes.outputExceeded || runRes.exitCode !== 0 || runRes.signal) {
        const failure = classifyFailureFromRun({
          runRes,
          stderrText: runRes.stderr,
          memoryLimitMb,
          timeLimitMs,
          language,
          userCode: code,
          headerOffset,
        });
        return {
          finalVerdict: failure.verdict,
          compilerName: compilerLabel,
          compilerVersion: langSpec.version,
          judgeVersion: JUDGE_VERSION,
          compileTimeMs,
          executionTimeMs: runRes.wallMs || 0,
          totalRuntimeMs: runRes.wallMs || 0,
          peakMemoryKb: runRes.maxRssKb || 0,
          diagnostics: failure.diagnostics,
          rawCompilerOutput: failure.cleanedRaw,
          detectedComplexity: estimateComplexity(code, problem.targetComplexity),
          testOutcomes: [],
        };
      }

      const parsedLines = (runRes.stdout || '')
        .split('\n')
        .filter((l) => l.startsWith(CASE_SEP))
        .map((l) => {
          try {
            return JSON.parse(l.slice(CASE_SEP.length));
          } catch {
            return null;
          }
        })
        .filter(Boolean);

      const outcomes = [];
      let finalVerdict = VERDICTS.ACCEPTED;
      let peakMs = 0;

      for (let i = 0; i < casesToRun.length; i++) {
        const tc = casesToRun[i];
        const ran = parsedLines.find((r) => r.idx === i);
        const cmp = ran
          ? compareTestOutput({
              actualVal: ran.val,
              expectedVal: tc.expected,
              compareMode: problem.compareMode,
              checkerType,
              checkerConfig,
              inputArgs: tc.args || [],
            })
          : { passed: false, message: 'No output' };
        const ms = Math.max(1, Number(ran?.ms) || runRes.wallMs || 1);
        peakMs = Math.max(peakMs, ms);
        if (!cmp.passed && finalVerdict === VERDICTS.ACCEPTED) finalVerdict = VERDICTS.WRONG_ANSWER;
        outcomes.push(
          maskTestCaseOutcome(tc, {
            testCaseId: tc.id,
            label: tc.label,
            input: tc.input,
            status: cmp.passed ? 'PASSED' : 'FAILED',
            runtimeMs: ms,
            memoryKb: runRes.maxRssKb || 0,
            actualOutput: ran ? JSON.stringify(ran.val) : 'null',
            expectedOutput: tc.expectedOutput,
            isHidden: Boolean(tc.isHidden),
          })
        );
      }

      return {
        finalVerdict,
        compilerName: compilerLabel,
        compilerVersion: langSpec.version,
        judgeVersion: JUDGE_VERSION,
        compileTimeMs,
        executionTimeMs: runRes.wallMs || peakMs,
        totalRuntimeMs: peakMs,
        peakMemoryKb: runRes.maxRssKb || 0,
        diagnostics: [],
        detectedComplexity: estimateComplexity(code, problem.targetComplexity),
        testOutcomes: outcomes,
      };
    }

    // Standard V2 Per-Case Isolated Execution
    const outcomes = [];
    let finalVerdict = VERDICTS.ACCEPTED;
    let peakMs = 0;
    let peakMemoryKb = 0;
    let totalExecMs = 0;
    let firstFailureDiagnostics = [];
    let firstFailureRaw = undefined;

    for (let i = 0; i < casesToRun.length; i++) {
      const tc = casesToRun[i];

      if (typeof onProgress === 'function') {
        onProgress({ phase: 'CASE_START', index: i, totalCases: casesToRun.length, label: tc.label });
      }

      const runRes = runSandboxedProcess({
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
        const failure = classifyFailureFromRun({
          runRes,
          stderrText: runRes.stderr,
          memoryLimitMb,
          timeLimitMs,
          language,
          userCode: code,
          headerOffset,
        });

        const caseMemKb = Math.max(0, Number(runRes.maxRssKb) || 0);
        const caseMs = Math.max(1, Number(runRes.wallMs) || timeLimitMs);
        peakMs = Math.max(peakMs, caseMs);
        peakMemoryKb = Math.max(peakMemoryKb, caseMemKb);
        totalExecMs += caseMs;

        const masked = maskTestCaseOutcome(tc, {
          testCaseId: tc.id,
          label: tc.label,
          input: tc.input,
          status: failure.statusBadge,
          runtimeMs: caseMs,
          memoryKb: caseMemKb,
          actualOutput: failure.message,
          expectedOutput: tc.expectedOutput,
          isHidden: Boolean(tc.isHidden),
        });
        outcomes.push(masked);

        if (finalVerdict === VERDICTS.ACCEPTED) {
          finalVerdict = failure.verdict;
          firstFailureDiagnostics = failure.diagnostics;
          firstFailureRaw = failure.cleanedRaw;
        }

        if (typeof onProgress === 'function') {
          onProgress({ phase: 'CASE_DONE', index: i, totalCases: casesToRun.length, outcome: masked });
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
          .find((r) => r && (r.idx === i || r.unsupported));

        if (parsedLine?.unsupported) {
          return {
            finalVerdict: VERDICTS.COMPILE_ERROR,
            compilerName: compilerLabel,
            compilerVersion: langSpec.version,
            judgeVersion: JUDGE_VERSION,
            compileTimeMs,
            executionTimeMs: 0,
            totalRuntimeMs: 0,
            peakMemoryKb: 0,
            diagnostics: [
              {
                severity: 'error',
                line: 1,
                errorType: 'Unsupported C Return Type',
                message: 'This signature uses 2D/string-array returns best evaluated in Python, C++20, or JavaScript.',
              },
            ],
            detectedComplexity: 'N/A',
            testOutcomes: [],
          };
        }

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

      if (typeof onProgress === 'function') {
        onProgress({ phase: 'CASE_DONE', index: i, totalCases: casesToRun.length, outcome: masked });
      }

      if (!cmp.passed) {
        if (finalVerdict === VERDICTS.ACCEPTED) {
          finalVerdict = VERDICTS.WRONG_ANSWER;
        }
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
      totalPipelineMs: Math.round(performance.now() - evalStart),
      diagnostics: firstFailureDiagnostics,
      rawCompilerOutput: firstFailureRaw,
      detectedComplexity: estimateComplexity(code, problem.targetComplexity),
      testOutcomes: outcomes,
      partialScoring,
    };
  } finally {
    // Stage 12: Guaranteed workspace cleanup
    workspace.cleanup();
  }
}
