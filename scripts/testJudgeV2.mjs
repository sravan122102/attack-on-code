import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { evaluationJobs, evaluationResults, judgeReceipts, users } from '../db/schema.js';
import { getBuiltinProblemsOnly } from '../lib/server/problemsCatalogServer.js';
import { compileCStyleSubmission } from '../lib/server/judge/compiler.js';
import { evaluateSubmissionV2 } from '../lib/server/judge/evaluator.js';
import { detectJudgeCapabilities, resolveLanguageSpec, VERDICTS } from '../lib/server/judge/languages.js';
import { runStressTestSession } from '../lib/server/judge/stressTester.js';
import { enqueueEvaluationJob, getEvaluationJobWithResult, subscribeToJobEvents } from '../lib/server/judge/queueWorker.js';
import { createIsolatedWorkspace } from '../lib/server/judge/sandbox.js';

const SUBMISSIONS_ROOT = path.join(os.tmpdir(), 'aoc-judge-submissions');
const results = [];

function record(group, name, pass, detail = '') {
  results.push({ group, name, pass, detail });
  const badge = pass ? 'PASS' : 'FAIL';
  console.log(`[${badge}] (${group}) ${name}${detail ? ` — ${detail}` : ''}`);
  if (!pass) {
    throw new Error(`Test failed: (${group}) ${name}: ${detail}`);
  }
}

function percentile(sortedArr, p) {
  if (!sortedArr.length) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.max(0, Math.ceil((p / 100) * sortedArr.length) - 1));
  return sortedArr[idx];
}

async function main() {
  const caps = detectJudgeCapabilities(true);
  console.log('=== Judge V2 Capabilities ===');
  console.log(JSON.stringify(caps, null, 2));

  const catalog = getBuiltinProblemsOnly();
  const twoSum = catalog.find((p) => p.id === 'lc-1');
  assert(twoSum, 'lc-1 problem must exist in catalog');

  // ------------------------------------------------------------------
  // A. Compilation & Toolchain Tests
  // ------------------------------------------------------------------
  const validCodes = {
    python: `class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [seen[target - x], i]\n            seen[x] = i\n        return []`,
    cpp17: `#include <unordered_map>\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> seen;\n        for (int i = 0; i < (int)nums.size(); ++i) {\n            auto it = seen.find(target - nums[i]);\n            if (it != seen.end()) return {it->second, i};\n            seen[nums[i]] = i;\n        }\n        return {};\n    }\n};`,
    cpp: `#include <unordered_map>\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> seen;\n        for (int i = 0; i < (int)nums.size(); ++i) {\n            if (seen.contains(target - nums[i])) return {seen[target - nums[i]], i};\n            seen[nums[i]] = i;\n        }\n        return {};\n    }\n};`,
    cpp23: `#include <unordered_map>\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> seen;\n        for (int i = 0; i < (int)nums.size(); ++i) {\n            if (seen.contains(target - nums[i])) return {seen[target - nums[i]], i};\n            seen[nums[i]] = i;\n        }\n        return {};\n    }\n};`,
    c: `int* twoSum(int* nums, int numsSize, int target, int* returnSize) {\n    int* res = (int*)malloc(2 * sizeof(int));\n    *returnSize = 2;\n    for (int i = 0; i < numsSize; ++i) {\n        for (int j = i + 1; j < numsSize; ++j) {\n            if (nums[i] + nums[j] == target) { res[0] = i; res[1] = j; return res; }\n        }\n    }\n    *returnSize = 0;\n    return res;\n}`,
    javascript: `var twoSum = function(nums, target) {\n    const seen = new Map();\n    for (let i = 0; i < nums.length; i++) {\n        const need = target - nums[i];\n        if (seen.has(need)) return [seen.get(need), i];\n        seen.set(nums[i], i);\n    }\n    return [];\n};`,
  };

  for (const [lang, code] of Object.entries(validCodes)) {
    const res = evaluateSubmissionV2({ problem: twoSum, language: lang, code, isFullSubmit: true });
    record(
      'Compile',
      `Valid submission (${lang})`,
      res.finalVerdict === VERDICTS.ACCEPTED && res.testOutcomes.every((o) => o.status === 'PASSED'),
      `verdict=${res.finalVerdict}, compile=${res.compileTimeMs}ms, peakMem=${res.peakMemoryKb}KB, runtime=${res.totalRuntimeMs}ms`
    );
  }

  // C++ binary cache miss -> hit verification
  const cacheTestCpp = `#include <unordered_map>\n// cache-probe-${Date.now()}\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> seen;\n        for (int i = 0; i < (int)nums.size(); ++i) {\n            if (seen.count(target - nums[i])) return {seen[target - nums[i]], i};\n            seen[nums[i]] = i;\n        }\n        return {};\n    }\n};`;
  const missRun = evaluateSubmissionV2({ problem: twoSum, language: 'cpp', code: cacheTestCpp, isFullSubmit: false });
  const hitRun = evaluateSubmissionV2({ problem: twoSum, language: 'cpp', code: cacheTestCpp, isFullSubmit: false });
  record(
    'Compile',
    'C++ SHA-256 binary cache miss -> hit',
    missRun.compileCacheHit === false && missRun.compileTimeMs > 0 && hitRun.compileCacheHit === true && hitRun.compileTimeMs === 0,
    `miss=${missRun.compileTimeMs}ms (hit=${missRun.compileCacheHit}) -> hit=${hitRun.compileTimeMs}ms (hit=${hitRun.compileCacheHit})`
  );

  // Syntax error diagnostics across Python, C++, JS
  const pySyn = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    code: `class Solution:\n    def twoSum(self, nums, target)\n        return []`,
  });
  record(
    'Compile',
    'Python syntax diagnostic with line number',
    pySyn.finalVerdict === VERDICTS.COMPILE_ERROR && pySyn.diagnostics[0]?.line === 2,
    `line=${pySyn.diagnostics[0]?.line}, msg=${pySyn.diagnostics[0]?.message}`
  );

  const cppSyn = evaluateSubmissionV2({
    problem: twoSum,
    language: 'cpp',
    code: `class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        return {0, 1}\n    }\n};`,
  });
  record(
    'Compile',
    'C++ compile diagnostic with line number',
    cppSyn.finalVerdict === VERDICTS.COMPILE_ERROR && cppSyn.diagnostics[0]?.line >= 4,
    `line=${cppSyn.diagnostics[0]?.line}, msg=${cppSyn.diagnostics[0]?.message}`
  );

  const jsSyn = evaluateSubmissionV2({
    problem: twoSum,
    language: 'javascript',
    code: `var twoSum = function(nums, target) {\n    const x = ;\n    return [0, 1];\n};`,
  });
  record(
    'Compile',
    'JavaScript syntax diagnostic with line number',
    jsSyn.finalVerdict === VERDICTS.COMPILE_ERROR && jsSyn.diagnostics[0]?.line === 2,
    `line=${jsSyn.diagnostics[0]?.line}, msg=${jsSyn.diagnostics[0]?.message}`
  );

  // Unsupported language (java) rejected cleanly
  const javaRej = evaluateSubmissionV2({ problem: twoSum, language: 'java', code: 'class Solution {}' });
  record(
    'Compile',
    'Unsupported language (java) cleanly rejected',
    javaRej.finalVerdict === VERDICTS.COMPILE_ERROR && /not installed/i.test(javaRej.diagnostics[0]?.message || ''),
    javaRej.diagnostics[0]?.message
  );

  // Compile timeout enforcement
  const wsTimeout = createIsolatedWorkspace();
  try {
    const cppSpec = resolveLanguageSpec('cpp').spec;
    const heavyCpp = `#include <iostream>\n#include <vector>\n#include <map>\ntemplate<int N> struct Fib { static constexpr int val = Fib<N-1>::val + Fib<N-2>::val; };\ntemplate<> struct Fib<0> { static constexpr int val = 0; };\ntemplate<> struct Fib<1> { static constexpr int val = 1; };\nint main(){ std::cout << Fib<32>::val; return 0; }`;
    const timeoutRes = compileCStyleSubmission({
      langSpec: cppSpec,
      fullSource: heavyCpp,
      userCode: heavyCpp,
      srcName: 'timeout_test.cpp',
      workDir: wsTimeout.workDir,
      compileTimeoutMs: 40,
    });
    record(
      'Compile',
      'Compile timeout enforcement (100ms)',
      !timeoutRes.ok && (timeoutRes.timedOut === true || timeoutRes.diagnostics?.[0]?.errorType === 'Compile Timeout'),
      `timedOut=${timeoutRes.timedOut}, compileTimeMs=${timeoutRes.compileTimeMs}`
    );
  } finally {
    wsTimeout.cleanup();
  }

  // ------------------------------------------------------------------
  // B. Execution & Canonical Verdict Tests
  // ------------------------------------------------------------------
  const waRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    code: `class Solution:\n    def twoSum(self, nums, target):\n        return [99, 99]`,
  });
  record('Verdict', 'WRONG_ANSWER', waRes.finalVerdict === VERDICTS.WRONG_ANSWER, waRes.finalVerdict);

  const tleRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    code: `class Solution:\n    def twoSum(self, nums, target):\n        while True:\n            pass`,
    evalConfig: { timeLimitMs: 350 },
  });
  record('Verdict', 'TIME_LIMIT_EXCEEDED', tleRes.finalVerdict === VERDICTS.TIME_LIMIT_EXCEEDED, `ms=${tleRes.totalRuntimeMs}`);

  const mleRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    code: `class Solution:\n    def twoSum(self, nums, target):\n        buf = bytearray(96 * 1024 * 1024)\n        return [0, len(buf)]`,
    evalConfig: { memoryLimitMb: 64 },
  });
  record(
    'Verdict',
    'MEMORY_LIMIT_EXCEEDED (64MB cap)',
    mleRes.finalVerdict === VERDICTS.MEMORY_LIMIT_EXCEEDED,
    `verdict=${mleRes.finalVerdict}, peakMem=${mleRes.peakMemoryKb}KB`
  );

  const oleRes = evaluateSubmissionV2({
    problem: {
      id: 'test-ole-stdin',
      executionMode: 'stdin',
      publicTestCases: [{ id: 'ole-1', label: 'OLE', stdin: '1\n', input: '1\n', expected: 'ok', expectedOutput: 'ok', isHidden: false }],
      hiddenTestCases: [],
    },
    language: 'python',
    code: `for _ in range(5000):\n    print("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")`,
    evalConfig: { outputLimitKb: 32 },
  });
  record('Verdict', 'OUTPUT_LIMIT_EXCEEDED (32KB cap)', oleRes.finalVerdict === VERDICTS.OUTPUT_LIMIT_EXCEEDED, oleRes.finalVerdict);

  const reRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    code: `class Solution:\n    def twoSum(self, nums, target):\n        return [1 // 0, 1]`,
  });
  record('Verdict', 'RUNTIME_ERROR (ZeroDivisionError)', reRes.finalVerdict === VERDICTS.RUNTIME_ERROR, reRes.diagnostics[0]?.message);

  // ------------------------------------------------------------------
  // C. Security & OS Sandbox Isolation Tests (static guard disabled!)
  // ------------------------------------------------------------------
  // C1: Protect .aoc-local-db.json via uid 65534 + 0o600
  const dbFilePath = path.resolve('.aoc-local-db.json');
  const hadDbFile = fs.existsSync(dbFilePath);
  if (hadDbFile) {
    fs.chmodSync(dbFilePath, 0o600);
  }
  const pyReadSecretRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    enforceStaticGuard: !caps.sandbox.privilegeDrop,
    code: `class Solution:\n    def twoSum(self, nums, target):\n        open("${dbFilePath.replace(/\\/g, '\\\\')}", "r").read()\n        return [0, 1]`,
  });
  record(
    'Security',
    'OS permission blocks reading host DB file as nobody (65534)',
    !hadDbFile || pyReadSecretRes.finalVerdict === VERDICTS.RESTRICTED_OPERATION || pyReadSecretRes.finalVerdict === VERDICTS.RUNTIME_ERROR,
    `verdict=${pyReadSecretRes.finalVerdict}`
  );

  // C2: Node --permission blocks fs.readFileSync('/etc/passwd')
  const jsFsRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'javascript',
    enforceStaticGuard: false,
    code: `import fs from 'node:fs';\nvar twoSum = function(nums, target) {\n    const data = fs.readFileSync('/etc/passwd', 'utf8');\n    return [data.length, 1];\n};`,
  });
  record(
    'Security',
    'Node --permission blocks /etc/passwd read -> RESTRICTED_OPERATION',
    jsFsRes.finalVerdict === VERDICTS.RESTRICTED_OPERATION,
    `verdict=${jsFsRes.finalVerdict}`
  );

  // C3: Network isolation (unshare -n when supported, fallback static guard on restricted CI)
  const pyNetRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    enforceStaticGuard: !caps.sandbox.netNsIsolation,
    code: `import socket\nclass Solution:\n    def twoSum(self, nums, target):\n        s = socket.socket()\n        s.settimeout(1.0)\n        s.connect(("1.1.1.1", 80))\n        return [0, 1]`,
  });
  record(
    'Security',
    'unshare -n blocks outbound TCP socket',
    pyNetRes.finalVerdict === VERDICTS.RESTRICTED_OPERATION || pyNetRes.finalVerdict === VERDICTS.RUNTIME_ERROR,
    `verdict=${pyNetRes.finalVerdict}`
  );

  // C4: Process group kill cleans up background child processes
  const pyForkRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    enforceStaticGuard: false,
    evalConfig: { timeLimitMs: 350 },
    code: `import subprocess\nclass Solution:\n    def twoSum(self, nums, target):\n        subprocess.Popen(["/bin/sleep", "29"])\n        while True:\n            pass`,
  });
  const lingeringSleep = execSync('ps -eo args | grep "[b]in/sleep 29" || true', { encoding: 'utf8' }).trim();
  record(
    'Security',
    'Process-group cleanup kills background child processes',
    pyForkRes.finalVerdict !== VERDICTS.ACCEPTED && lingeringSleep === '',
    `verdict=${pyForkRes.finalVerdict}, lingeringProcesses=${lingeringSleep ? 'YES' : '0'}`
  );

  // C5: Scrubbed environment variables (no secrets leaked)
  const pyEnvRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    enforceStaticGuard: false,
    code: `import os\nclass Solution:\n    def twoSum(self, nums, target):\n        keys = sorted(list(os.environ.keys()))\n        print("ENV_KEYS=" + ",".join(keys))\n        return [0, 1]`,
  });
  const envOut = pyEnvRes.testOutcomes?.[0]?.stdout || '';
  const hasSecretLeak = /DATABASE_URL|RESEND_API_KEY|SMTP_PASS|ADMIN_BOOTSTRAP_SECRET|GOOGLE_CLIENT_SECRET/i.test(envOut);
  record('Security', 'Environment scrubbed (zero host secrets exposed)', !hasSecretLeak, envOut.trim());

  // C6: Guaranteed workspace cleanup (0 leftover submission folders)
  const leftoversBeforeStress = fs.existsSync(SUBMISSIONS_ROOT) ? fs.readdirSync(SUBMISSIONS_ROOT).length : 0;
  record(
    'Security',
    'Zero leftover sandbox workspaces in /tmp/aoc-judge-submissions',
    leftoversBeforeStress === 0,
    `leftoverDirs=${leftoversBeforeStress}`
  );

  // ------------------------------------------------------------------
  // D. Checkers, STDIN Mode, Hidden Masking & Subtask Partial Scoring
  // ------------------------------------------------------------------
  const stdinProblem = {
    id: 'test-stdin-sum',
    executionMode: 'stdin',
    compareMode: 'token',
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    publicTestCases: [
      { id: 'st-1', label: 'Sample 1', stdin: '3\n10 20 30\n', input: '3\n10 20 30\n', expected: '60', expectedOutput: '60', isHidden: false },
    ],
    hiddenTestCases: [
      { id: 'st-2', label: 'Hidden 1', stdin: '4\n1 2 3 4\n', input: '4\n1 2 3 4\n', expected: '10', expectedOutput: '10', isHidden: true },
    ],
  };

  const stdinCodes = {
    python: `import sys\ndata = sys.stdin.read().split()\nn = int(data[0])\nprint(sum(map(int, data[1:1+n])))`,
    cpp: `#include <iostream>\nusing namespace std;\nint main(){ int n, x; long long s = 0; if(cin >> n){ for(int i=0;i<n;i++){ cin >> x; s += x; } } cout << s << "\\n"; }`,
    c: `#include <stdio.h>\nint main(){ int n, x; long long s = 0; if(scanf("%d", &n)==1){ for(int i=0;i<n;i++){ if(scanf("%d", &x)==1) s += x; } } printf("%lld\\n", s); return 0; }`,
    javascript: `import fs from 'node:fs';\nconst parts = fs.readFileSync(0, 'utf8').trim().split(/\\s+/);\nconst n = Number(parts[0] || 0);\nlet s = 0;\nfor (let i = 1; i <= n; i++) s += Number(parts[i] || 0);\nconsole.log(s);`,
  };
  for (const [lang, code] of Object.entries(stdinCodes)) {
    const r = evaluateSubmissionV2({ problem: stdinProblem, language: lang, code, isFullSubmit: true, enforceStaticGuard: false });
    const hidMasked = r.testOutcomes[1]?.input === '[Hidden Boss Case]' && r.testOutcomes[1]?.expectedOutput === '[Hidden]';
    record('Feature', `STDIN mode + hidden masking (${lang})`, r.finalVerdict === VERDICTS.ACCEPTED && hidMasked, r.finalVerdict);
  }

  // Token checker
  const tokenProb = {
    ...stdinProblem,
    publicTestCases: [{ id: 't1', label: 'T1', stdin: '2\n1 2\n', input: '2\n1 2\n', expected: '1 2 3', expectedOutput: '1 2 3', isHidden: false }],
    hiddenTestCases: [],
  };
  const tokRes = evaluateSubmissionV2({
    problem: tokenProb,
    language: 'python',
    code: `print("1   2\\n  3  ")`,
    evalConfig: { checkerType: 'token' },
  });
  record('Feature', 'Token checker (whitespace tolerant)', tokRes.finalVerdict === VERDICTS.ACCEPTED, tokRes.finalVerdict);

  // Float epsilon checker
  const floatProb = {
    id: 'test-float',
    methodName: 'avg',
    params: [],
    returnType: 'float',
    publicTestCases: [{ id: 'f1', label: 'F1', args: [], expected: 3.14159, expectedOutput: '3.14159', input: '', isHidden: false }],
    hiddenTestCases: [],
  };
  const fltPass = evaluateSubmissionV2({
    problem: floatProb,
    language: 'python',
    code: `class Solution:\n    def avg(self):\n        return 3.141592`,
    evalConfig: { checkerType: 'float', checkerConfig: { epsilon: 1e-5 } },
  });
  const fltFail = evaluateSubmissionV2({
    problem: floatProb,
    language: 'python',
    code: `class Solution:\n    def avg(self):\n        return 3.15`,
    evalConfig: { checkerType: 'float', checkerConfig: { epsilon: 1e-5 } },
  });
  record(
    'Feature',
    'Float epsilon checker (1e-5)',
    fltPass.finalVerdict === VERDICTS.ACCEPTED && fltFail.finalVerdict === VERDICTS.WRONG_ANSWER,
    `close=${fltPass.finalVerdict}, far=${fltFail.finalVerdict}`
  );

  // Custom Python checker
  const custRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    code: `class Solution:\n    def twoSum(self, nums, target):\n        # return reversed valid pair [j, i] which custom checker accepts\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [i, seen[target - x]]\n            seen[x] = i\n        return []`,
    evalConfig: {
      checkerType: 'custom',
      checkerConfig: {
        customCheckerCode: `def check(input_data, actual, expected):\n    nums, target = input_data[0], input_data[1]\n    if not isinstance(actual, list) or len(actual) != 2:\n        return False, "Must return 2 indices"\n    i, j = actual\n    return i != j and 0 <= i < len(nums) and 0 <= j < len(nums) and nums[i] + nums[j] == target`,
      },
    },
  });
  record('Feature', 'Sandboxed custom Python checker (unordered valid pair)', custRes.finalVerdict === VERDICTS.ACCEPTED, custRes.finalVerdict);

  // Subtask partial scoring with dependencies
  const partialRes = evaluateSubmissionV2({
    problem: twoSum,
    language: 'python',
    isFullSubmit: true,
    code: `class Solution:\n    def twoSum(self, nums, target):\n        # Fails only case idx 1 or later -> block dependent subtask\n        if nums == [3, 2, 4]:\n            return [0, 0]\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [seen[target - x], i]\n            seen[x] = i\n        return []`,
    evalConfig: {
      partialScoringEnabled: true,
      testCaseGroups: [
        { id: 'g1', name: 'Sample Check', weight: 30, caseIndices: [0], dependsOn: [] },
        { id: 'g2', name: 'Core Cases', weight: 30, caseIndices: [1], dependsOn: ['g1'] },
        { id: 'g3', name: 'Full Boss', weight: 40, caseIndices: [2, 3], dependsOn: ['g2'] },
      ],
    },
  });
  const g1 = partialRes.partialScoring?.subtaskResults?.[0];
  const g3 = partialRes.partialScoring?.subtaskResults?.[2];
  record(
    'Feature',
    'Subtask partial scoring with dependencies',
    partialRes.partialScoring?.partialScore === 30 && g1?.awarded === 30 && g3?.blockedByDependency === true && g3?.awarded === 0,
    `score=${partialRes.partialScoring?.partialScore}/${partialRes.partialScoring?.maxPartialScore}, g3.blocked=${g3?.blockedByDependency}`
  );

  // ------------------------------------------------------------------
  // E. Differential Stress Tester
  // ------------------------------------------------------------------
  const stressRes = runStressTestSession({
    problem: twoSum,
    generatorCode: `def generate(seed, rng, mode):\n    n = rng.randint(4, 12)\n    nums = [rng.randint(-50, 50) for _ in range(n)]\n    i, j = rng.sample(range(n), 2)\n    return [nums, nums[i] + nums[j]]`,
    candidateLanguage: 'python',
    candidateCode: `class Solution:\n    def twoSum(self, nums, target):\n        # Deliberate bug on index >= 6\n        for i in range(min(len(nums), 5)):\n            for j in range(i + 1, len(nums)):\n                if nums[i] + nums[j] == target:\n                    return [i, j]\n        return [0, 1]`,
    count: 25,
    baseSeed: 9001,
  });
  record(
    'StressTest',
    'Differential stress tester isolates counterexample seed',
    stressRes.ok && stressRes.candidateVerdict === VERDICTS.WRONG_ANSWER && stressRes.mismatchSeed !== null,
    `passed=${stressRes.passedCount}/${stressRes.totalGenerated}, mismatchSeed=${stressRes.mismatchSeed}`
  );

  // ------------------------------------------------------------------
  // F. Concurrency & Reliability Benchmark (1, 5, 10, 20 simultaneous)
  // ------------------------------------------------------------------
  const benchUserId = `bench_${Date.now()}`;
  const [insertedUser] = await db
    .insert(users)
    .values({
      fullName: 'Judge V2 Benchmark Runner',
      userId: benchUserId,
      email: `${benchUserId}@local.test`,
      passwordHash: 'not-used-for-login',
      role: 'student',
      preferredLanguage: 'python',
    })
    .returning();

  const createdJobIds = [];
  const benchmarkSummary = [];

  try {
    for (const batchSize of [1, 5, 10, 20]) {
      const tBatchStart = performance.now();
      const jobPromises = Array.from({ length: batchSize }, async (_, idx) => {
        const isAccepted = idx % 2 === 0;
        const lang = idx % 3 === 0 ? 'cpp' : idx % 3 === 1 ? 'python' : 'javascript';
        const code = isAccepted
          ? validCodes[lang]
          : lang === 'python'
          ? `class Solution:\n    def twoSum(self, nums, target):\n        return [-1, -1]`
          : lang === 'cpp'
          ? `class Solution { public: vector<int> twoSum(vector<int>& n, int t) { return {-1, -1}; } };`
          : `var twoSum = function(nums, target) { return [-1, -1]; };`;
        const expectedVerdict = isAccepted ? VERDICTS.ACCEPTED : VERDICTS.WRONG_ANSWER;
        const tJobSubmit = performance.now();
        const { jobId } = await enqueueEvaluationJob({
          userDbId: insertedUser.id,
          problem: twoSum,
          language: lang,
          code,
          isFullSubmit: false,
        });
        createdJobIds.push(jobId);

        // Wait for terminal event via queueWorker pub/sub or DB fallback
        const terminal = await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error(`Timeout waiting for ${jobId}`)), 30000);
          let done = false;
          const unsub = subscribeToJobEvents(jobId, async (evt) => {
            if (evt.type === 'completed' && !done) {
              done = true;
              clearTimeout(timeout);
              unsub();
              resolve(evt.result);
            }
          });
          // Guard if completed synchronously/immediately before subscribe
          setTimeout(async () => {
            if (done) return;
            const snap = await getEvaluationJobWithResult(jobId);
            if (snap.job && (snap.job.status === 'COMPLETED' || snap.job.status === 'FAILED')) {
              done = true;
              clearTimeout(timeout);
              unsub();
              resolve(snap.result || { finalVerdict: snap.job.verdict });
            }
          }, 50);
        });

        const latencyMs = Math.round(performance.now() - tJobSubmit);
        return {
          jobId,
          expectedVerdict,
          actualVerdict: terminal?.finalVerdict,
          latencyMs,
          correct: terminal?.finalVerdict === expectedVerdict,
        };
      });

      const batchOutcomes = await Promise.all(jobPromises);
      const wallMs = Math.round(performance.now() - tBatchStart);
      const latencies = batchOutcomes.map((b) => b.latencyMs).sort((a, b) => a - b);
      const misclassifications = batchOutcomes.filter((b) => !b.correct).length;
      const throughput = Number(((batchSize * 1000) / Math.max(1, wallMs)).toFixed(2));
      const p50 = percentile(latencies, 50);
      const p95 = percentile(latencies, 95);

      benchmarkSummary.push({
        concurrency: batchSize,
        wallMs,
        p50Ms: p50,
        p95Ms: p95,
        throughputJobsPerSec: throughput,
        misclassifications,
      });

      record(
        'Benchmark',
        `Concurrency ${batchSize} simultaneous evaluations`,
        misclassifications === 0,
        `wall=${wallMs}ms, p50=${p50}ms, p95=${p95}ms, throughput=${throughput} jobs/s, misclassifications=${misclassifications}`
      );
    }

    const leftoversAfterBench = fs.existsSync(SUBMISSIONS_ROOT) ? fs.readdirSync(SUBMISSIONS_ROOT).length : 0;
    record(
      'Benchmark',
      'Zero leftover workspaces after concurrency bursts',
      leftoversAfterBench === 0,
      `leftoverDirs=${leftoversAfterBench}`
    );
  } finally {
    // Cleanup temporary benchmark DB artifacts
    for (const jid of createdJobIds) {
      await db.delete(evaluationResults).where(eq(evaluationResults.jobId, jid));
      await db.delete(evaluationJobs).where(eq(evaluationJobs.id, jid));
    }
    await db.delete(judgeReceipts).where(eq(judgeReceipts.userDbId, insertedUser.id));
    await db.delete(users).where(eq(users.id, insertedUser.id));
  }

  console.log('\n=== Benchmark Summary JSON ===');
  console.log(JSON.stringify({ totalPassed: results.filter((r) => r.pass).length, totalTests: results.length, benchmarkSummary }, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('TEST SUITE ERROR:', err);
    process.exit(1);
  });
