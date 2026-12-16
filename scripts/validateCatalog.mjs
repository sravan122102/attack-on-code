import { ALL_DSA_TOPICS, stripProblemForClient } from '../data/catalog/catalogFactory.js';
import { EXISTING_150_PART_1 } from '../data/catalog/existing150Part1.js';
import { EXISTING_150_PART_2 } from '../data/catalog/existing150Part2.js';
import { NEW_EASY_65 } from '../data/catalog/newEasy65.js';
import { NEW_MEDIUM_43 } from '../data/catalog/newMedium43.js';
import { NEW_HARD_72 } from '../data/catalog/newHard72.js';
import { validateProblemReferenceSolution } from '../lib/server/judgeService.js';

const ALL = [
  ...EXISTING_150_PART_1,
  ...EXISTING_150_PART_2,
  ...NEW_EASY_65,
  ...NEW_MEDIUM_43,
  ...NEW_HARD_72,
];

console.log(`Validating ${ALL.length} DSA problems...`);

const ids = new Set();
const codes = new Set();
const titles = new Set();
const diffCounts = { Easy: 0, Medium: 0, Hard: 0 };
const topicCounts = Object.fromEntries(ALL_DSA_TOPICS.map((t) => [t, 0]));
const errors = [];

for (const p of ALL) {
  if (ids.has(p.id)) errors.push(`Duplicate id: ${p.id}`);
  ids.add(p.id);

  if (codes.has(p.code)) errors.push(`Duplicate code: ${p.code}`);
  codes.add(p.code);

  const normTitle = p.title.trim().toLowerCase();
  if (titles.has(normTitle)) errors.push(`Duplicate title: ${p.title} (${p.id})`);
  titles.add(normTitle);

  diffCounts[p.difficulty] = (diffCounts[p.difficulty] || 0) + 1;

  for (const t of p.topics || []) {
    if (!(t in topicCounts)) errors.push(`Non-canonical topic "${t}" in ${p.id}`);
    else topicCounts[t] += 1;
  }

  if (!p.statement || p.statement.length < 20) errors.push(`Short statement in ${p.id}`);
  if (!p.examples || p.examples.length < 2) errors.push(`Fewer than 2 examples in ${p.id}`);
  if (!p.publicTestCases || p.publicTestCases.length < 3) errors.push(`Fewer than 3 public cases in ${p.id}`);
  if (!p.hiddenTestCases || p.hiddenTestCases.length < 3) errors.push(`Fewer than 3 hidden cases in ${p.id}`);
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

console.log('\n--- Summary ---');
console.log('Total:', ALL.length, diffCounts);
console.log('Topics covered:', Object.keys(topicCounts).filter((k) => topicCounts[k] > 0).length, '/', ALL_DSA_TOPICS.length);
console.log('Execution passed:', passedProblems, '/', ALL.length);

if (errors.length > 0) {
  console.error('\nValidation Errors:', errors.length);
  for (const e of errors.slice(0, 150)) console.error(' -', e);
  process.exit(1);
}
console.log('\nALL 330 PROBLEMS VALIDATED SUCCESSFULLY!');
