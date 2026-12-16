import fs from 'node:fs';
import { formatDisplayInput, formatDisplayValue } from '../../../data/catalog/catalogFactory.js';
import { compareTestOutput } from './checkers.js';
import { evaluateSubmissionV2 } from './evaluator.js';
import { VERDICTS } from './languages.js';
import {
  createIsolatedWorkspace,
  makeFileReadableBySandbox,
  resolveSafeSandboxPath,
  runSandboxedProcess,
} from './sandbox.js';

export function generateCasesInSandbox({
  generatorCode,
  problem,
  count = 10,
  baseSeed = 1337,
  mode = 'random',
}) {
  const safeCount = Math.min(40, Math.max(1, Math.round(Number(count) || 10)));
  const seedBase = Math.trunc(Number(baseSeed) || 1337);
  const ws = createIsolatedWorkspace();

  try {
    const genPath = resolveSafeSandboxPath(ws.workDir, 'generator.py');
    const runnerPath = resolveSafeSandboxPath(ws.workDir, 'run_gen.py');

    fs.writeFileSync(genPath, `${String(generatorCode || '')}\n`, 'utf8');
    makeFileReadableBySandbox(genPath, false);

    const runnerSrc = `import json, random, sys
sys.path.insert(0, ${JSON.stringify(ws.workDir)})
import generator as _gen

seeds = [int(${seedBase}) + i for i in range(${safeCount})]
cases = []
for idx, sd in enumerate(seeds):
    rng = random.Random(sd)
    args = _gen.generate(sd, rng, "${String(mode || 'random').replace(/[^a-zA-Z0-9_-]/g, '')}")
    if not isinstance(args, list):
        args = [args]
    cases.append({"seed": sd, "args": args})
print(json.dumps({"cases": cases}))
`;
    fs.writeFileSync(runnerPath, runnerSrc, 'utf8');
    makeFileReadableBySandbox(runnerPath, false);

    const run = runSandboxedProcess({
      workDir: ws.workDir,
      command: '/usr/bin/python3',
      args: ['-I', runnerPath],
      timeLimitMs: 2500,
      memoryLimitMb: 256,
      outputLimitKb: 512,
      extraEnv: { PYTHONPATH: ws.workDir, PYTHONDONTWRITEBYTECODE: '1' },
    });

    if (!run.ok || run.timedOut || run.exitCode !== 0) {
      return {
        ok: false,
        error: run.infraError || run.stderr || 'Generator execution failed in sandbox.',
      };
    }

    const parsed = JSON.parse(run.stdout.trim());
    return {
      ok: true,
      cases: Array.isArray(parsed.cases) ? parsed.cases : [],
    };
  } catch (err) {
    return {
      ok: false,
      error: `Generator error: ${err?.message || err}`,
    };
  } finally {
    ws.cleanup();
  }
}

export function runStressTestSession({
  problem,
  generatorCode,
  referenceCode = null,
  candidateCode,
  candidateLanguage = 'python',
  count = 10,
  baseSeed = 1337,
  mode = 'random',
}) {
  const refPython = String(referenceCode || problem?.referenceSolution || '').trim();
  if (!refPython) {
    return { ok: false, error: 'Reference Python solution is required for differential stress testing.' };
  }
  if (!candidateCode || !String(candidateCode).trim()) {
    return { ok: false, error: 'Candidate solution code is required.' };
  }

  const genRes = generateCasesInSandbox({
    generatorCode,
    problem,
    count,
    baseSeed,
    mode,
  });
  if (!genRes.ok) {
    return { ok: false, error: genRes.error };
  }

  const syntheticCases = genRes.cases.map((c, idx) => ({
    id: `stress-${c.seed}-${idx}`,
    label: `Seed ${c.seed}`,
    seed: c.seed,
    args: c.args,
    expected: null,
    input: formatDisplayInput(problem.params || [], c.args),
    expectedOutput: '',
    isHidden: false,
  }));

  // Evaluate reference solution first (batched in sandbox)
  const refEvalProblem = {
    ...problem,
    publicTestCases: syntheticCases,
    hiddenTestCases: [],
  };
  const refResult = evaluateSubmissionV2({
    problem: refEvalProblem,
    language: 'python',
    code: refPython,
    isFullSubmit: false,
    batchReferenceMode: true,
    enforceStaticGuard: false,
  });

  if (
    refResult.finalVerdict === VERDICTS.COMPILE_ERROR ||
    refResult.finalVerdict === VERDICTS.RUNTIME_ERROR ||
    refResult.finalVerdict === VERDICTS.INTERNAL_ERROR
  ) {
    return {
      ok: false,
      error: `Reference solution failed on generated cases (${refResult.finalVerdict}): ${
        refResult.diagnostics?.[0]?.message || refResult.rawCompilerOutput || ''
      }`,
    };
  }

  // Extract reference outputs to build oracle expected values
  const oracleCases = syntheticCases.map((tc, idx) => {
    const refOutcome = refResult.testOutcomes[idx];
    let expectedVal = null;
    try {
      expectedVal = JSON.parse(refOutcome?.actualOutput || 'null');
    } catch {
      expectedVal = refOutcome?.actualOutput;
    }
    return {
      ...tc,
      expected: expectedVal,
      expectedOutput: formatDisplayValue(expectedVal),
    };
  });

  const candEvalProblem = {
    ...problem,
    publicTestCases: oracleCases,
    hiddenTestCases: [],
  };

  const candResult = evaluateSubmissionV2({
    problem: candEvalProblem,
    language: candidateLanguage,
    code: candidateCode,
    isFullSubmit: false,
  });

  const firstFail = (candResult.testOutcomes || []).find((o) => o.status !== 'PASSED');
  const passedCount = (candResult.testOutcomes || []).filter((o) => o.status === 'PASSED').length;

  let mismatchSeed = null;
  if (firstFail) {
    const matchedCase = oracleCases.find((c) => c.id === firstFail.testCaseId);
    mismatchSeed = matchedCase?.seed ?? null;
  }

  return {
    ok: true,
    totalGenerated: oracleCases.length,
    passedCount,
    candidateVerdict: candResult.finalVerdict,
    candidateLanguage,
    compilerName: candResult.compilerName,
    totalRuntimeMs: candResult.totalRuntimeMs,
    peakMemoryKb: candResult.peakMemoryKb,
    mismatchSeed,
    failingCase: firstFail || null,
    sampleResults: (candResult.testOutcomes || []).slice(0, 8),
  };
}
