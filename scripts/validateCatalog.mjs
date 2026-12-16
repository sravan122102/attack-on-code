import crypto from 'node:crypto';
import { ALL_DSA_TOPICS, stripProblemForClient } from '../data/catalog/catalogFactory.js';
import { EXISTING_150_PART_1 } from '../data/catalog/existing150Part1.js';
import { EXISTING_150_PART_2 } from '../data/catalog/existing150Part2.js';
import { NEW_EASY_65 } from '../data/catalog/newEasy65.js';
import { NEW_MEDIUM_43 } from '../data/catalog/newMedium43.js';
import { NEW_HARD_72 } from '../data/catalog/newHard72.js';
import {
  executeJudgeRequest,
  getJudgeCapabilities,
  validateProblemReferenceSolution,
} from '../lib/server/judgeService.js';

const ALL = [
  ...EXISTING_150_PART_1,
  ...EXISTING_150_PART_2,
  ...NEW_EASY_65,
  ...NEW_MEDIUM_43,
  ...NEW_HARD_72,
];

const VALID_DIFFICULTIES = new Set(['Easy', 'Medium', 'Hard']);
const REQUIRED_STARTERS = ['python', 'cpp', 'c', 'javascript'];

function normalizeStatement(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

console.log(`Validating ${ALL.length} DSA problems (metadata, duplicates, edge cases, starters & solutions)...`);

const ids = new Set();
const codes = new Set();
const titles = new Set();
const statementHashes = new Map();
const diffCounts = { Easy: 0, Medium: 0, Hard: 0 };
const topicCounts = Object.fromEntries(ALL_DSA_TOPICS.map((t) => [t, 0]));
const errors = [];
const warnings = [];

for (const p of ALL) {
  if (!p.id || ids.has(p.id)) errors.push(`Duplicate/missing id: ${p.id}`);
  ids.add(p.id);

  if (!p.code || codes.has(p.code)) errors.push(`Duplicate/missing code: ${p.code}`);
  codes.add(p.code);

  const normTitle = String(p.title || '').trim().toLowerCase();
  if (!normTitle || titles.has(normTitle)) errors.push(`Duplicate/missing title: ${p.title} (${p.id})`);
  titles.add(normTitle);

  if (!VALID_DIFFICULTIES.has(p.difficulty)) {
    errors.push(`Invalid difficulty "${p.difficulty}" in ${p.id}`);
  } else {
    diffCounts[p.difficulty] += 1;
  }

  for (const t of p.topics || []) {
    if (!(t in topicCounts)) errors.push(`Non-canonical topic "${t}" in ${p.id}`);
    else topicCounts[t] += 1;
  }

  if (!p.statement || p.statement.length < 20) errors.push(`Short/missing statement in ${p.id}`);
  const normStmt = normalizeStatement(p.statement);
  const stmtHash = crypto.createHash('sha256').update(normStmt).digest('hex');
  if (statementHashes.has(stmtHash)) {
    errors.push(`Duplicate problem statement between ${statementHashes.get(stmtHash)} and ${p.id}`);
  } else {
    statementHashes.set(stmtHash, p.id);
  }

  if (!Array.isArray(p.constraints) || p.constraints.length === 0) {
    errors.push(`Missing constraints in ${p.id}`);
  }
  if (!p.inputFormat || !p.outputFormat) {
    errors.push(`Missing inputFormat or outputFormat in ${p.id}`);
  }
  if (!p.targetComplexity || !p.spaceComplexity) {
    errors.push(`Missing complexity metadata in ${p.id}`);
  }
  if (!p.examples || p.examples.length < 2) errors.push(`Fewer than 2 examples in ${p.id}`);
  for (const ex of p.examples || []) {
    if (ex.input === undefined || ex.output === undefined || String(ex.output).length === 0) {
      errors.push(`Incomplete example in ${p.id}`);
    }
  }

  if (!p.publicTestCases || p.publicTestCases.length < 3) errors.push(`Fewer than 3 public cases in ${p.id}`);
  if (!p.hiddenTestCases || p.hiddenTestCases.length < 3) errors.push(`Fewer than 3 hidden cases in ${p.id}`);

  // Check starter code availability across verified languages
  for (const lang of REQUIRED_STARTERS) {
    if (!p.starterCode || !p.starterCode[lang] || p.starterCode[lang].length < 10) {
      errors.push(`Missing starterCode[${lang}] in ${p.id}`);
    }
  }

  // Edge case diversity check (test inputs across public + hidden should not all be identical)
  const serializedInputs = new Set(
    [...(p.publicTestCases || []), ...(p.hiddenTestCases || [])].map((tc) => JSON.stringify(tc.args))
  );
  if (serializedInputs.size < 4) {
    warnings.push(`Low test-case input diversity (${serializedInputs.size} unique inputs) in ${p.id}`);
  }

  if (!p.referenceSolution) errors.push(`Missing referenceSolution in ${p.id}`);

  const stripped = stripProblemForClient(p);
  if ('referenceSolution' in stripped || 'hiddenTestCases' in stripped) {
    errors.push(`Client strip leaked sensitive fields on ${p.id}`);
  }
  const hiddenLeak = stripped.testCases.some((tc) => tc.isHidden && tc.expectedOutput !== '[Hidden]');
  if (hiddenLeak) errors.push(`Client strip leaked hidden expectedOutput on ${p.id}`);
}

if (ALL.length < 320) errors.push(`Total problems ${ALL.length} < 320`);
if (diffCounts.Easy < 100) errors.push(`Easy ${diffCounts.Easy} < 100`);
if (diffCounts.Medium < 130) errors.push(`Medium ${diffCounts.Medium} < 130`);
if (diffCounts.Hard < 90) errors.push(`Hard ${diffCounts.Hard} < 90`);

for (const [topic, cnt] of Object.entries(topicCounts)) {
  if (cnt === 0) errors.push(`Topic "${topic}" has 0 problems`);
}

let passedProblems = 0;
const t0 = Date.now();
for (let i = 0; i < ALL.length; i++) {
  const p = ALL[i];
  const res = validateProblemReferenceSolution(p);
  if (!res.ok) {
    errors.push(`[EXEC FAIL] ${p.id} (${p.title}): ${res.error}`);
  } else {
    passedProblems += 1;
  }
  if ((i + 1) % 50 === 0 || i + 1 === ALL.length) {
    console.log(`  Executed ${i + 1}/${ALL.length} (${passedProblems} passed) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
}

// Multi-language harness regression check (C++, C, JavaScript)
const caps = getJudgeCapabilities();
const byId = new Map(ALL.map((p) => [p.id, p]));
const multiLangChecks = [
  {
    problemId: 'lc-1',
    language: 'cpp',
    code: `class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> mp;\n        for (int i = 0; i < (int)nums.size(); i++) {\n            int diff = target - nums[i];\n            if (mp.count(diff)) return {mp[diff], i};\n            mp[nums[i]] = i;\n        }\n        return {};\n    }\n};`,
  },
  {
    problemId: 'lc-70',
    language: 'c',
    code: `int climbStairs(int n) {\n    if (n <= 2) return n;\n    int a = 1, b = 2;\n    for (int i = 3; i <= n; i++) { int c = a + b; a = b; b = c; }\n    return b;\n}`,
  },
  {
    problemId: 'lc-53',
    language: 'javascript',
    code: `function maxSubArray(nums) {\n    let cur = nums[0], best = nums[0];\n    for (let i = 1; i < nums.length; i++) {\n        cur = Math.max(nums[i], cur + nums[i]);\n        best = Math.max(best, cur);\n    }\n    return best;\n}`,
  },
];

let multiLangPassed = 0;
for (const chk of multiLangChecks) {
  const avail = caps.verifiedLanguages.some((l) => l.id === chk.language);
  const prob = byId.get(chk.problemId);
  if (!avail || !prob) continue;
  const r = executeJudgeRequest({
    problem: prob,
    language: chk.language,
    code: chk.code,
    isFullSubmit: true,
  });
  if (r.finalVerdict !== 'ACCEPTED') {
    errors.push(`[MULTI-LANG FAIL] ${chk.problemId} (${chk.language}): ${r.finalVerdict} ${r.compileErrorMsg || ''}`);
  } else {
    multiLangPassed += 1;
  }
}

console.log('\n--- Summary ---');
console.log('Total:', ALL.length, diffCounts);
console.log('Topics covered:', Object.keys(topicCounts).filter((k) => topicCounts[k] > 0).length, '/', ALL_DSA_TOPICS.length);
console.log('Execution passed (Python refs):', passedProblems, '/', ALL.length);
console.log('Multi-language harness checks passed:', multiLangPassed, '/', multiLangChecks.length);
if (warnings.length > 0) console.log('Quality warnings:', warnings.length);

if (errors.length > 0) {
  console.error('\nValidation Errors:', errors.length);
  for (const e of errors.slice(0, 150)) console.error(' -', e);
  process.exit(1);
}
console.log('\nALL 330 PROBLEMS & MULTI-LANG HARNESS VALIDATED SUCCESSFULLY!');
