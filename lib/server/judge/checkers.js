import fs from 'node:fs';
import { createIsolatedWorkspace, makeFileReadableBySandbox, resolveSafeSandboxPath, runSandboxedProcess } from './sandbox.js';

function normalizeUnordered(val, compareMode) {
  if (val === null || val === undefined) return val;
  if (compareMode === 'unordered_int' && Array.isArray(val)) {
    return [...val].sort((a, b) => Number(a) - Number(b));
  }
  if (compareMode === 'unordered_str' && Array.isArray(val)) {
    return [...val].map(String).sort();
  }
  if (compareMode === 'unordered_2d_int' && Array.isArray(val)) {
    return val
      .map((inner) => (Array.isArray(inner) ? [...inner].sort((a, b) => Number(a) - Number(b)) : inner))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (compareMode === 'unordered_2d_str' && Array.isArray(val)) {
    return val
      .map((inner) => (Array.isArray(inner) ? [...inner].map(String).sort() : inner))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  return val;
}

function tokenizeValue(val) {
  const str = typeof val === 'string' ? val : JSON.stringify(val);
  return str
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function floatDeepEqual(a, b, epsilon) {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!floatDeepEqual(a[i], b[i], epsilon)) return false;
    }
    return true;
  }
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isFinite(na) || !Number.isFinite(nb)) {
    return a === b;
  }
  const scale = Math.max(1, Math.abs(nb));
  return Math.abs(na - nb) <= epsilon * scale;
}

function runCustomPythonChecker({ checkerCode, inputArgs, actualVal, expectedVal }) {
  const ws = createIsolatedWorkspace();
  try {
    const dataPath = resolveSafeSandboxPath(ws.workDir, 'checker_input.json');
    const scriptPath = resolveSafeSandboxPath(ws.workDir, 'custom_checker.py');

    fs.writeFileSync(
      dataPath,
      JSON.stringify({ input: inputArgs, actual: actualVal, expected: expectedVal }),
      'utf8'
    );
    makeFileReadableBySandbox(dataPath, false);

    const wrapper = `import json, math, collections
${checkerCode}

with open("checker_input.json", "r", encoding="utf-8") as f:
    payload = json.load(f)

res = check(payload["input"], payload["actual"], payload["expected"])
if isinstance(res, tuple):
    ok = bool(res[0])
    msg = str(res[1]) if len(res) > 1 else ""
else:
    ok = bool(res)
    msg = ""
print(json.dumps({"ok": ok, "message": msg}))
`;
    fs.writeFileSync(scriptPath, wrapper, 'utf8');
    makeFileReadableBySandbox(scriptPath, false);

    const run = runSandboxedProcess({
      workDir: ws.workDir,
      command: '/usr/bin/python3',
      args: ['-I', scriptPath],
      timeLimitMs: 800,
      memoryLimitMb: 128,
      outputLimitKb: 64,
    });

    if (!run.ok || run.timedOut || run.exitCode !== 0) {
      return {
        passed: false,
        infraError: run.infraError || `Custom checker failed (${run.stderr || 'error'})`,
        message: 'Custom checker error',
      };
    }

    const parsed = JSON.parse(run.stdout.trim().split('\n').pop() || '{}');
    return { passed: Boolean(parsed.ok), message: parsed.message || '' };
  } catch (err) {
    return {
      passed: false,
      infraError: `Custom checker invocation failure: ${err?.message || err}`,
      message: 'Custom checker failure',
    };
  } finally {
    ws.cleanup();
  }
}

export function compareTestOutput({
  actualVal,
  expectedVal,
  compareMode = 'exact',
  checkerType = null,
  checkerConfig = {},
  inputArgs = [],
}) {
  const mode = checkerType || compareMode || 'exact';

  if (mode === 'custom' && typeof checkerConfig?.customCheckerCode === 'string' && checkerConfig.customCheckerCode.trim()) {
    return runCustomPythonChecker({
      checkerCode: checkerConfig.customCheckerCode,
      inputArgs,
      actualVal,
      expectedVal,
    });
  }

  if (mode === 'token') {
    const ta = tokenizeValue(actualVal);
    const tb = tokenizeValue(expectedVal);
    const passed = ta.length === tb.length && ta.every((t, i) => t === tb[i]);
    return { passed, message: passed ? 'Tokens matched' : 'Token sequence mismatch' };
  }

  if (mode === 'float') {
    const eps = Number(checkerConfig?.epsilon) > 0 ? Number(checkerConfig.epsilon) : 1e-6;
    const passed = floatDeepEqual(actualVal, expectedVal, eps);
    return { passed, message: passed ? 'Within tolerance' : `Exceeded tolerance (eps=${eps})` };
  }

  if (mode.startsWith('unordered_')) {
    const normA = normalizeUnordered(actualVal, mode);
    const normB = normalizeUnordered(expectedVal, mode);
    const passed = JSON.stringify(normA) === JSON.stringify(normB);
    return { passed, message: passed ? 'Unordered set matched' : 'Mismatch' };
  }

  // Default exact (with safe trailing-newline trim when both are strings)
  if (typeof actualVal === 'string' && typeof expectedVal === 'string') {
    const aTrim = actualVal.replace(/\r\n/g, '\n').replace(/\n+$/, '');
    const bTrim = expectedVal.replace(/\r\n/g, '\n').replace(/\n+$/, '');
    return { passed: aTrim === bTrim, message: aTrim === bTrim ? 'Matched' : 'String mismatch' };
  }

  const passed = JSON.stringify(actualVal) === JSON.stringify(expectedVal);
  return { passed, message: passed ? 'Exact match' : 'Output mismatch' };
}

export function evaluateSubtasks({ cases, outcomes, evalConfig }) {
  const partialEnabled = Boolean(evalConfig?.partialScoringEnabled);
  const rawGroups = Array.isArray(evalConfig?.testCaseGroups) ? evalConfig.testCaseGroups : [];

  if (!partialEnabled || rawGroups.length === 0) {
    const total = Math.max(1, cases.length);
    const passed = outcomes.filter((o) => o.status === 'PASSED').length;
    const allPassed = passed === total;
    return {
      partialScoringEnabled: false,
      partialScore: allPassed ? 100 : 0,
      maxPartialScore: 100,
      subtaskResults: [],
    };
  }

  const outcomeByIdx = new Map();
  outcomes.forEach((o, idx) => outcomeByIdx.set(idx, o));

  const groupResultsMap = new Map();
  let totalPoints = 0;
  let maxPoints = 0;
  const subtaskResults = [];

  for (const grp of rawGroups) {
    const id = String(grp.id || `sub_${subtaskResults.length + 1}`);
    const name = String(grp.name || `Subtask ${subtaskResults.length + 1}`);
    const weight = Math.max(1, Math.round(Number(grp.weight) || 25));
    const caseIndices = Array.isArray(grp.caseIndices)
      ? grp.caseIndices.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < cases.length)
      : [];
    const dependsOn = Array.isArray(grp.dependsOn) ? grp.dependsOn.map(String) : [];

    maxPoints += weight;

    const depFailed = dependsOn.some((depId) => groupResultsMap.get(depId)?.passed !== true);
    let grpPassed = !depFailed && caseIndices.length > 0;
    let passedInGrp = 0;

    for (const idx of caseIndices) {
      const out = outcomeByIdx.get(idx);
      if (out?.status === 'PASSED') {
        passedInGrp += 1;
      } else {
        grpPassed = false;
      }
    }

    const awarded = grpPassed ? weight : 0;
    totalPoints += awarded;
    const resultObj = {
      id,
      name,
      weight,
      awarded,
      passedCount: passedInGrp,
      totalCount: caseIndices.length,
      passed: grpPassed,
      blockedByDependency: depFailed,
    };
    groupResultsMap.set(id, resultObj);
    subtaskResults.push(resultObj);
  }

  return {
    partialScoringEnabled: true,
    partialScore: totalPoints,
    maxPartialScore: Math.max(1, maxPoints),
    subtaskResults,
  };
}
